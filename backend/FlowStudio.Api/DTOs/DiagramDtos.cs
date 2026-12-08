using System.Text.Json;
using FluentValidation;
namespace FlowStudio.Api.DTOs;

public record DiagramWrite(string Title, string PagesJson, Guid? Id, string? Description, DateTime? UpdatedAt);
public record VersionWrite(string CommitMessage);
public class DiagramValidator : AbstractValidator<DiagramWrite>
{
    public DiagramValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.PagesJson).NotEmpty().Must(ValidPages).WithMessage("Provide pages with unique IDs, names, nodes, edges, layers and viewport.");
    }
    static bool ValidPages(string? value)
    {
        if (string.IsNullOrEmpty(value)) return false;
        try
        {
            using var json = JsonDocument.Parse(value);
            var ids = new HashSet<string>();
            return json.RootElement.ValueKind == JsonValueKind.Array && json.RootElement.GetArrayLength() > 0 && json.RootElement.EnumerateArray().All(p =>
                p.ValueKind == JsonValueKind.Object && p.TryGetProperty("id", out var id) && id.ValueKind == JsonValueKind.String && ids.Add(id.GetString()!) &&
                p.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String &&
                new[] { "nodes", "edges", "layers" }.All(k => p.TryGetProperty(k, out var a) && a.ValueKind == JsonValueKind.Array) &&
                p.TryGetProperty("viewport", out var v) && v.ValueKind == JsonValueKind.Object);
        }
        catch (JsonException) { return false; }
    }
}