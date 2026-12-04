using ChatService.Models;
using MongoDB.Driver;

namespace ChatService.Services;

public class MongoChatRepository : IChatRepository
{
    private readonly IMongoCollection<Conversation> _conversations;
    private readonly IMongoCollection<ChatMessage> _messages;

    public MongoChatRepository(IMongoDatabase database)
    {
        _conversations = database.GetCollection<Conversation>("conversations");
        _messages = database.GetCollection<ChatMessage>("messages");

        // Índice para acelerar busca de histórico por conversa ordenado por data
        var indexKeys = Builders<ChatMessage>.IndexKeys
            .Ascending(m => m.ConversationId)
            .Descending(m => m.SentAt);
        _messages.Indexes.CreateOne(new CreateIndexModel<ChatMessage>(indexKeys));
    }

    public async Task<Conversation?> GetConversationByIdAsync(string id) =>
        await _conversations.Find(c => c.Id == id).FirstOrDefaultAsync();

    public async Task<Conversation?> FindDirectConversationAsync(string userA, string userB)
    {
        var filter = Builders<Conversation>.Filter.And(
            Builders<Conversation>.Filter.Eq(c => c.Type, "Direct"),
            Builders<Conversation>.Filter.All(c => c.Participants, new[] { userA, userB }),
            Builders<Conversation>.Filter.Size(c => c.Participants, 2)
        );
        return await _conversations.Find(filter).FirstOrDefaultAsync();
    }

    public async Task<List<Conversation>> GetUserConversationsAsync(string userId) =>
        await _conversations
            .Find(c => c.Participants.Contains(userId))
            .SortByDescending(c => c.CreatedAt)
            .ToListAsync();

    public async Task<Conversation> CreateConversationAsync(Conversation conversation)
    {
        await _conversations.InsertOneAsync(conversation);
        return conversation;
    }

    public async Task AddParticipantAsync(string conversationId, string userId)
    {
        var update = Builders<Conversation>.Update.AddToSet(c => c.Participants, userId);
        await _conversations.UpdateOneAsync(c => c.Id == conversationId, update);
    }

    public async Task<ChatMessage> SaveMessageAsync(ChatMessage message)
    {
        await _messages.InsertOneAsync(message);
        return message;
    }

    public async Task<List<ChatMessage>> GetMessagesAsync(string conversationId, int limit = 50)
    {
        var list = await _messages
            .Find(m => m.ConversationId == conversationId)
            .SortByDescending(m => m.SentAt)
            .Limit(limit)
            .ToListAsync();

        list.Reverse(); // Retorna em ordem cronológica crescente
        return list;
    }
}