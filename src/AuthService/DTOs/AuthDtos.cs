using System.ComponentModel.DataAnnotations;

namespace AuthService.DTOs;

public record AuthRequest(
    [Required, MinLength(3), MaxLength(50)] string Username,
    [Required, MinLength(4)] string Password
);

public record AuthResponse(Guid UserId, string Username, string Token);

public record UserDto(Guid Id, string Username);