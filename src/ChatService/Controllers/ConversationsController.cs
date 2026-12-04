using System.Security.Claims;
using ChatService.DTOs;
using ChatService.Models;
using ChatService.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ChatService.Controllers;

[ApiController]
[Route("api/conversations")]
[Authorize]
public class ConversationsController : ControllerBase
{
    private readonly IChatRepository _repo;

    public ConversationsController(IChatRepository repo)
    {
        _repo = repo;
    }

    private string CurrentUserId =>
        User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new UnauthorizedAccessException();

    [HttpGet]
    public async Task<ActionResult<List<Conversation>>> GetMyConversations()
    {
        var list = await _repo.GetUserConversationsAsync(CurrentUserId);
        return Ok(list);
    }

    [HttpPost("direct")]
    public async Task<ActionResult<Conversation>> CreateOrGetDirect(CreateDirectRequest request)
    {
        if (request.TargetUserId == CurrentUserId)
            return BadRequest(new { message = "Não é possível criar conversa direta consigo mesmo." });

        var existing = await _repo.FindDirectConversationAsync(CurrentUserId, request.TargetUserId);
        if (existing is not null)
            return Ok(existing);

        var conversation = new Conversation
        {
            Type = "Direct",
            Name = string.Empty,
            Participants = new List<string> { CurrentUserId, request.TargetUserId }
        };

        await _repo.CreateConversationAsync(conversation);
        return CreatedAtAction(nameof(GetMessages), new { id = conversation.Id }, conversation);
    }

    [HttpPost("group")]
    public async Task<ActionResult<Conversation>> CreateGroup(CreateGroupRequest request)
    {
        var participants = request.ParticipantIds
            .Append(CurrentUserId)
            .Distinct()
            .ToList();

        var conversation = new Conversation
        {
            Type = "Group",
            Name = request.Name.Trim(),
            Participants = participants
        };

        await _repo.CreateConversationAsync(conversation);
        return CreatedAtAction(nameof(GetMessages), new { id = conversation.Id }, conversation);
    }

    [HttpPost("{id}/members")]
    public async Task<IActionResult> AddMember(string id, AddMemberRequest request)
    {
        var conversation = await _repo.GetConversationByIdAsync(id);
        if (conversation is null) return NotFound();
        if (conversation.Type != "Group") return BadRequest(new { message = "Apenas grupos aceitam novos membros." });
        if (!conversation.Participants.Contains(CurrentUserId)) return Forbid();

        await _repo.AddParticipantAsync(id, request.UserId);
        return NoContent();
    }

    [HttpGet("{id}/messages")]
    public async Task<ActionResult<List<ChatMessage>>> GetMessages(string id, [FromQuery] int limit = 50)
    {
        var conversation = await _repo.GetConversationByIdAsync(id);
        if (conversation is null) return NotFound();
        if (!conversation.Participants.Contains(CurrentUserId)) return Forbid();

        var messages = await _repo.GetMessagesAsync(id, limit);
        return Ok(messages);
    }
}