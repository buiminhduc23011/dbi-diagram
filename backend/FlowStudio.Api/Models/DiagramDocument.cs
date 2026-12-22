namespace FlowStudio.Api.Models;

public class DiagramDocument
{
    public Guid Id { get; set; }
    public Guid OwnerId { get; set; }
    public Guid ProjectId { get; set; }
    public bool IsStarred { get; set; }
    public Project? Project { get; set; }
    public string? ProjectName => Project?.Name;
    public required string Title { get; set; }
    public string? Description { get; set; }
    public string SchemaVersion { get; set; } = "1.0";
    public required string PagesJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
