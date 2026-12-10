namespace FlowStudio.Api.Models;

public class BlockedEmail
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = "";
    public string? Reason { get; set; }
    public Guid BlockedByAdminId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
