using System.Security.Claims;
using ChatService.Models;
using ChatService.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace ChatService.Hubs;

[Authorize]
public class ChatHub : Hub
{
    private readonly IChatRepository _repo;

    public ChatHub(IChatRepository repo)
    {
        _repo = repo;
    }

    private string CurrentUserId =>
        Context.User?.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new HubException("Usuário não autenticado.");

    private string CurrentUsername =>
        Context.User?.FindFirstValue(ClaimTypes.Name) ?? "unknown";

    public override async Task OnConnectedAsync()
    {
        // Inscreve o socket em todas as conversas das quais o usuário já participa
        var conversations = await _repo.GetUserConversationsAsync(CurrentUserId);
        foreach (var conv in conversations)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, conv.Id);
        }

        await base.OnConnectedAsync();
    }

    public async Task JoinConversation(string conversationId)
    {
        var conversation = await _repo.GetConversationByIdAsync(conversationId);
        if (conversation is null || !conversation.Participants.Contains(CurrentUserId))
            throw new HubException("Acesso negado à conversa.");

        await Groups.AddToGroupAsync(Context.ConnectionId, conversationId);
    }

    public async Task SendMessage(string conversationId, string content)
    {
        if (string.IsNullOrWhiteSpace(content))
            throw new HubException("Mensagem vazia.");

        var conversation = await _repo.GetConversationByIdAsync(conversationId);
        if (conversation is null || !conversation.Participants.Contains(CurrentUserId))
            throw new HubException("Acesso negado à conversa.");

        var message = new ChatMessage
        {
            ConversationId = conversationId,
            SenderId = CurrentUserId,
            SenderUsername = CurrentUsername,
            Content = content.Trim(),
            SentAt = DateTime.UtcNow
        };

        await _repo.SaveMessageAsync(message);

        // Envia para todos na sala — o Redis Backplane propaga para outras réplicas automaticamente
        await Clients.Group(conversationId).SendAsync("ReceiveMessage", message);
    }
}