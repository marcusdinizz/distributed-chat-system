using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace ChatService.Models;

public class Conversation
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = ObjectId.GenerateNewId().ToString();

    public string Type { get; set; } = "Direct"; // "Direct" ou "Group"
    public string Name { get; set; } = string.Empty;
    public List<string> Participants { get; set; } = new(); // ACL: lista de UserIds (Guid como string)
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}