namespace FlowStudio.Api.Models;

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string AuthProvider { get; set; } = "Google";
    public string? GoogleSub { get; set; }
    public string? Username { get; set; }
    public string? Email { get; set; }
    public string? PasswordHash { get; set; }
    public string DisplayName { get; set; } = "";
    public string? AvatarUrl { get; set; }
    public string Role { get; set; } = "User";
    public string Status { get; set; } = "Active";
    public string? BlockedReason { get; set; }
    public DateTime? BlockedAt { get; set; }
    public string SecurityStamp { get; set; } = Guid.NewGuid().ToString("N");
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastLoginAt { get; set; }
}
