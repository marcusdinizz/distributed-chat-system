using System.Security.Claims;
using ChatService.Controllers;
using ChatService.DTOs;
using ChatService.Models;
using ChatService.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ChatService.Tests;

public class InMemoryChatRepository : IChatRepository
{
    private readonly List<Conversation> _conversations = new();
    private readonly List<ChatMessage> _messages = new();

    public Task<Conversation?> GetConversationByIdAsync(string id) =>
        Task.FromResult(_conversations.FirstOrDefault(c => c.Id == id));

    public Task<Conversation?> FindDirectConversationAsync(string userA, string userB) =>
        Task.FromResult(_conversations.FirstOrDefault(c =>
            c.Type == "Direct" && c.Participants.Count == 2 &&
            c.Participants.Contains(userA) && c.Participants.Contains(userB)));

    public Task<List<Conversation>> GetUserConversationsAsync(string userId) =>
        Task.FromResult(_conversations.Where(c => c.Participants.Contains(userId)).ToList());

    public Task<Conversation> CreateConversationAsync(Conversation conversation)
    {
        _conversations.Add(conversation);
        return Task.FromResult(conversation);
    }

    public Task AddParticipantAsync(string conversationId, string userId)
    {
        var conv = _conversations.FirstOrDefault(c => c.Id == conversationId);
        if (conv != null && !conv.Participants.Contains(userId)) conv.Participants.Add(userId);
        return Task.CompletedTask;
    }

    public Task<ChatMessage> SaveMessageAsync(ChatMessage message)
    {
        _messages.Add(message);
        return Task.FromResult(message);
    }

    public Task<List<ChatMessage>> GetMessagesAsync(string conversationId, int limit = 50) =>
        Task.FromResult(_messages.Where(m => m.ConversationId == conversationId).TakeLast(limit).ToList());
}

public class ConversationsControllerTests
{
    private static ConversationsController CreateController(IChatRepository repo, string userId)
    {
        var controller = new ConversationsController(repo);
        var claims = new[] { new Claim(ClaimTypes.NameIdentifier, userId) };
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims)) }
        };
        return controller;
    }

    [Fact]
    public async Task CreateDirect_DeveCriarConversa1Para1EnaoDuplicar()
    {
        var repo = new InMemoryChatRepository();
        var controller = CreateController(repo, "user-1");

        var res1 = await controller.CreateOrGetDirect(new CreateDirectRequest("user-2"));
        var created = Assert.IsType<CreatedAtActionResult>(res1.Result);
        var conv1 = Assert.IsType<Conversation>(created.Value);

        var res2 = await controller.CreateOrGetDirect(new CreateDirectRequest("user-2"));
        var ok = Assert.IsType<OkObjectResult>(res2.Result);
        var conv2 = Assert.IsType<Conversation>(ok.Value);

        Assert.Equal(conv1.Id, conv2.Id);
        Assert.Equal("Direct", conv1.Type);
    }

    [Fact]
    public async Task CreateGroup_DeveIncluirCriadorEParticipantes()
    {
        var repo = new InMemoryChatRepository();
        var controller = CreateController(repo, "user-1");

        var res = await controller.CreateGroup(new CreateGroupRequest("Grupo SD", new List<string> { "user-2", "user-3" }));
        var created = Assert.IsType<CreatedAtActionResult>(res.Result);
        var group = Assert.IsType<Conversation>(created.Value);

        Assert.Equal("Group", group.Type);
        Assert.Equal(3, group.Participants.Count);
        Assert.Contains("user-1", group.Participants);
    }

    [Fact]
    public async Task GetMessages_UsuarioForaDaACL_DeveRetornarForbid()
    {
        var repo = new InMemoryChatRepository();
        var creator = CreateController(repo, "user-1");
        var res = await creator.CreateGroup(new CreateGroupRequest("Privado", new List<string> { "user-2" }));
        var group = (Conversation)((CreatedAtActionResult)res.Result!).Value!;

        var intruder = CreateController(repo, "user-99");
        var messagesRes = await intruder.GetMessages(group.Id);

        Assert.IsType<ForbidResult>(messagesRes.Result);
    }

    [Fact]
    public async Task GetMessages_ParticipanteAutorizado_DeveRetornarHistorico()
    {
        var repo = new InMemoryChatRepository();
        var controller = CreateController(repo, "user-1");
        var res = await controller.CreateGroup(new CreateGroupRequest("Geral", new List<string> { "user-2" }));
        var group = (Conversation)((CreatedAtActionResult)res.Result!).Value!;

        await repo.SaveMessageAsync(new ChatMessage { ConversationId = group.Id, SenderId = "user-1", Content = "Oi!" });

        var messagesRes = await controller.GetMessages(group.Id);
        var ok = Assert.IsType<OkObjectResult>(messagesRes.Result);
        var list = Assert.IsType<List<ChatMessage>>(ok.Value);
        Assert.Single(list);
        Assert.Equal("Oi!", list[0].Content);
    }
}