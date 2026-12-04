using AuthService.Controllers;
using AuthService.Data;
using AuthService.DTOs;
using AuthService.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace AuthService.Tests;

public class AuthControllerTests
{
    private static AuthController CreateController(out AppDbContext db)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;

        db = new AppDbContext(options);

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Secret"] = "chave-de-teste-super-secreta-com-mais-de-32-chars!",
                ["Jwt:Issuer"] = "TestIssuer",
                ["Jwt:Audience"] = "TestAudience"
            })
            .Build();

        return new AuthController(db, new TokenService(config));
    }

    [Fact]
    public async Task Register_DeveCriarUsuarioERetornarToken()
    {
        var controller = CreateController(out var db);

        var result = await controller.Register(new AuthRequest("bob", "senha123"));

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        var response = Assert.IsType<AuthResponse>(created.Value);
        Assert.Equal("bob", response.Username);
        Assert.False(string.IsNullOrWhiteSpace(response.Token));
        Assert.Equal(1, await db.Users.CountAsync());
    }

    [Fact]
    public async Task Register_UsernameDuplicado_DeveRetornarConflict()
    {
        var controller = CreateController(out _);
        await controller.Register(new AuthRequest("bob", "senha123"));

        var result = await controller.Register(new AuthRequest("BOB", "outrasenha"));

        Assert.IsType<ConflictObjectResult>(result.Result);
    }

    [Fact]
    public async Task Login_CredenciaisValidas_DeveRetornarOkComToken()
    {
        var controller = CreateController(out _);
        await controller.Register(new AuthRequest("carol", "1234"));

        var result = await controller.Login(new AuthRequest("carol", "1234"));

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var response = Assert.IsType<AuthResponse>(ok.Value);
        Assert.False(string.IsNullOrWhiteSpace(response.Token));
    }

    [Fact]
    public async Task Login_SenhaIncorreta_DeveRetornarUnauthorized()
    {
        var controller = CreateController(out _);
        await controller.Register(new AuthRequest("carol", "1234"));

        var result = await controller.Login(new AuthRequest("carol", "errada"));

        Assert.IsType<UnauthorizedObjectResult>(result.Result);
    }
}