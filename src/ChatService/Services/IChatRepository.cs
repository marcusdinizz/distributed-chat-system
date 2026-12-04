using ChatService.Models;

namespace ChatService.Services;

public interface IChatRepository
{
    Task<Conversation?> GetConversationByIdAsync(string id);
    Task<Conversation?> FindDirectConversationAsync(string userA, string userB);
    Task<List<Conversation>> GetUserConversationsAsync(string userId);
    Task<Conversation> CreateConversationAsync(Conversation conversation);
    Task AddParticipantAsync(string conversationId, string userId);
    Task<ChatMessage> SaveMessageAsync(ChatMessage message);
    Task<List<ChatMessage>> GetMessagesAsync(string conversationId, int limit = 50);
}