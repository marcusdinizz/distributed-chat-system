using System.ComponentModel.DataAnnotations;

namespace ChatService.DTOs;

public record CreateDirectRequest([Required] string TargetUserId);

public record CreateGroupRequest(
    [Required, MinLength(2), MaxLength(80)] string Name,
    [Required] List<string> ParticipantIds
);

public record AddMemberRequest([Required] string UserId);