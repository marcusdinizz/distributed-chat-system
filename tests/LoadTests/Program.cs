using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;

const string BaseUrl = "http://localhost:8080";
const int TotalUsers = 100;
const int TotalGroups = 20;
const int MessagesPerUser = 5;

var runId = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
var http = new HttpClient { BaseAddress = new Uri(BaseUrl) };

var authInstances = new ConcurrentDictionary<string, int>();
var chatInstances = new ConcurrentDictionary<string, int>();

void TrackHeader(HttpResponseMessage resp, ConcurrentDictionary<string, int> dict)
{
    if (resp.Headers.TryGetValues("X-Served-By", out var values))
    {
        var inst = values.FirstOrDefault() ?? "unknown";
        dict.AddOrUpdate(inst, 1, (_, c) => c + 1);
    }
}

Console.WriteLine($"=== INICIANDO TESTE DE INTEGRACAO E CARGA ({TotalUsers} usuarios, {TotalGroups} grupos) ===\n");
var totalSw = Stopwatch.StartNew();

// 1. Registrar 100 usuarios simultaneamente (AuthService via Nginx)
var authSw = Stopwatch.StartNew();
var users = new ConcurrentBag<UserSession>();

await Parallel.ForEachAsync(Enumerable.Range(1, TotalUsers), new ParallelOptions { MaxDegreeOfParallelism = 25 }, async (i, _) =>
{
    var username = $"loaduser_{runId}_{i:D3}";
    var resp = await http.PostAsJsonAsync("/api/auth/register", new { username, password = "password123" });
    resp.EnsureSuccessStatusCode();
    TrackHeader(resp, authInstances);

    var data = await resp.Content.ReadFromJsonAsync<AuthResp>();
    users.Add(new UserSession(data!.UserId, data.Username, data.Token));
});
authSw.Stop();
var userList = users.OrderBy(u => u.Username).ToList();
Console.WriteLine($"[1/5] {userList.Count} usuarios registrados em {authSw.Elapsed.TotalSeconds:F2}s");

// 2. Criar 20 grupos (5 usuarios por grupo) via ChatService REST
var groupSw = Stopwatch.StartNew();
var groups = new ConcurrentBag<(string GroupId, List<UserSession> Members)>();
var usersPerGroup = TotalUsers / TotalGroups;

await Parallel.ForEachAsync(Enumerable.Range(0, TotalGroups), new ParallelOptions { MaxDegreeOfParallelism = 10 }, async (g, _) =>
{
    var members = userList.Skip(g * usersPerGroup).Take(usersPerGroup).ToList();
    var creator = members[0];
    var others = members.Skip(1).Select(m => m.UserId).ToList();

    using var req = new HttpRequestMessage(HttpMethod.Post, "/api/conversations/group");
    req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", creator.Token);
    req.Content = JsonContent.Create(new { name = $"Grupo_{runId}_{g + 1:D2}", participantIds = others });

    var resp = await http.SendAsync(req);
    resp.EnsureSuccessStatusCode();
    TrackHeader(resp, chatInstances);

    var conv = await resp.Content.ReadFromJsonAsync<ConvResp>();
    groups.Add((conv!.Id, members));
});
groupSw.Stop();
var groupList = groups.ToList();
Console.WriteLine($"[2/5] {groupList.Count} grupos criados em {groupSw.Elapsed.TotalSeconds:F2}s");

// 3. Conectar todos os 100 usuarios via SignalR WebSockets (skipNegotiation = true)
var wsSw = Stopwatch.StartNew();
var connections = new ConcurrentDictionary<string, HubConnection>();
long totalReceived = 0;

await Parallel.ForEachAsync(userList, new ParallelOptions { MaxDegreeOfParallelism = 25 }, async (u, _) =>
{
    var conn = new HubConnectionBuilder()
        .WithUrl($"{BaseUrl}/hubs/chat", opts =>
        {
            opts.SkipNegotiation = true;
            opts.Transports = HttpTransportType.WebSockets;
            opts.AccessTokenProvider = () => Task.FromResult<string?>(u.Token);
        })
        .Build();

    conn.On<object>("ReceiveMessage", _ => Interlocked.Increment(ref totalReceived));
    await conn.StartAsync();
    connections[u.UserId] = conn;
});
wsSw.Stop();
Console.WriteLine($"[3/5] {connections.Count} conexoes WebSocket (SignalR) abertas em {wsSw.Elapsed.TotalSeconds:F2}s");

// 4. Enviar mensagens concorrentes (100 usuarios * 5 msgs = 500 msgs enviadas; 500 * 5 membros = 2500 entregas)
var msgSw = Stopwatch.StartNew();
var latenciesMs = new ConcurrentBag<double>();
long totalSent = 0;

var sendTasks = new List<Task>();
foreach (var (groupId, members) in groupList)
{
    foreach (var member in members)
    {
        sendTasks.Add(Task.Run(async () =>
        {
            var conn = connections[member.UserId];
            for (int m = 1; m <= MessagesPerUser; m++)
            {
                var sw = Stopwatch.StartNew();
                await conn.InvokeAsync("SendMessage", groupId, $"Msg {m} de {member.Username}");
                sw.Stop();
                latenciesMs.Add(sw.Elapsed.TotalMilliseconds);
                Interlocked.Increment(ref totalSent);
            }
        }));
    }
}

await Task.WhenAll(sendTasks);
await Task.Delay(1500); // Aguarda propagacao final via Redis Backplane
msgSw.Stop();

// 5. Validar persistencia no MongoDB consultando o historico de todos os 20 grupos
long persistedMessages = 0;
foreach (var (groupId, members) in groupList)
{
    using var req = new HttpRequestMessage(HttpMethod.Get, $"/api/conversations/{groupId}/messages?limit=100");
    req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", members[0].Token);
    var resp = await http.SendAsync(req);
    resp.EnsureSuccessStatusCode();
    TrackHeader(resp, chatInstances);

    var msgs = await resp.Content.ReadFromJsonAsync<List<object>>();
    persistedMessages += msgs?.Count ?? 0;
}

// Encerrar conexoes
await Parallel.ForEachAsync(connections.Values, async (c, _) => await c.DisposeAsync());
totalSw.Stop();

var sortedLat = latenciesMs.OrderBy(x => x).ToList();
double avgLat = sortedLat.Average();
double p95Lat = sortedLat[(int)(sortedLat.Count * 0.95)];
double maxLat = sortedLat.Last();
long expectedDeliveries = totalSent * usersPerGroup;

Console.WriteLine($"[4/5] Mensagens enviadas: {totalSent} | Entregas em tempo real: {totalReceived}/{expectedDeliveries} | Tempo: {msgSw.Elapsed.TotalSeconds:F2}s");
Console.WriteLine($"[5/5] Mensagens persistidas no MongoDB: {persistedMessages}/{totalSent}");
Console.WriteLine("\n=== RESUMO PARA O RELATORIO ===");
Console.WriteLine($"Tempo total do teste: {totalSw.Elapsed.TotalSeconds:F2}s");
Console.WriteLine($"Latencia de envio (Media / P95 / Max): {avgLat:F1} ms / {p95Lat:F1} ms / {maxLat:F1} ms");
Console.WriteLine($"Throughput de envio: {totalSent / msgSw.Elapsed.TotalSeconds:F1} msgs/s");
Console.WriteLine($"Balanceamento AuthService: {string.Join(", ", authInstances.Select(kv => $"{kv.Key}={kv.Value}"))}");
Console.WriteLine($"Balanceamento ChatService (REST): {string.Join(", ", chatInstances.Select(kv => $"{kv.Key}={kv.Value}"))}");

record AuthResp(string UserId, string Username, string Token);
record ConvResp(string Id, string Name);
record UserSession(string UserId, string Username, string Token);