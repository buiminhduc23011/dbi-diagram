namespace FlowStudio.Api.Models;

public class DiagramVersion
{
    public Guid Id { get; set; }
    public Guid DiagramId { get; set; }
    public int VersionNumber { get; set; }
    public required string CommitMessage { get; set; }
    public required string PagesJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}