using System.Text.Json;
using FluentValidation;
namespace FlowStudio.Api.DTOs;

public record DiagramWrite(string Title, string PagesJson, Guid? Id, string? Description, DateTime? UpdatedAt, Guid? ProjectId = null);
public record VersionWrite(string CommitMessage, DateTime? ExpectedUpdatedAt = null);
public class DiagramValidator : AbstractValidator<DiagramWrite>
{
    private static readonly string[] OptionalNodeText = ["protocol", "endpoint", "sla", "payload", "linkedPage"];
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
            var pages = json.RootElement;
            if (pages.ValueKind != JsonValueKind.Array || pages.GetArrayLength() == 0) return false;
            var pageIds = new HashSet<string>();
            foreach (var p in pages.EnumerateArray())
            {
                if (!UniqueId(p, pageIds) || !Text(p, "name") || !Array(p, "nodes") || !Array(p, "edges") || !Array(p, "layers")) return false;
                var viewport = p.GetProperty("viewport");
                if (!Number(viewport, "x") || !Number(viewport, "y") || !Number(viewport, "zoom") || viewport.GetProperty("zoom").GetDouble() <= 0) return false;
                var layers = new HashSet<string>();
                foreach (var l in p.GetProperty("layers").EnumerateArray())
                    if (!UniqueId(l, layers) || !Text(l, "name") || !Boolean(l, "locked") || !Boolean(l, "visible")) return false;
                if (layers.Count == 0) return false;
                var nodes = new HashSet<string>();
                foreach (var n in p.GetProperty("nodes").EnumerateArray())
                {
                    if (!UniqueId(n, nodes) || !Text(n, "type") || n.GetProperty("type").GetString() != "shape") return false;
                    var pos = n.GetProperty("position");
                    var d = n.GetProperty("data");
                    if (!Number(pos, "x") || !Number(pos, "y") || !Text(d, "shape") ||
                        !new[] { "terminal", "process", "decision", "io", "module", "database", "group", "api", "event", "machine", "queue", "delay", "external" }.Contains(d.GetProperty("shape").GetString()) ||
                        !Text(d, "label") || !Text(d, "fill") || !Text(d, "stroke") || !Number(d, "fontSize") ||
                        !Text(d, "layer") || !layers.Contains(d.GetProperty("layer").GetString()!) || !Array(d, "metadata")) return false;
                    foreach (var key in OptionalNodeText)
                        if (d.TryGetProperty(key, out var field) && field.ValueKind is not (JsonValueKind.String or JsonValueKind.Null)) return false;
                    foreach (var m in d.GetProperty("metadata").EnumerateArray())
                        if (!Text(m, "key") || !Text(m, "value")) return false;
                }
                var edges = new HashSet<string>();
                foreach (var e in p.GetProperty("edges").EnumerateArray())
                    if (!UniqueId(e, edges) || !Text(e, "source") || !Text(e, "target") ||
                        !nodes.Contains(e.GetProperty("source").GetString()!) || !nodes.Contains(e.GetProperty("target").GetString()!) ||
                        (e.TryGetProperty("label", out var label) && label.ValueKind is not (JsonValueKind.String or JsonValueKind.Null))) return false;
            }
            return true;
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException or KeyNotFoundException or FormatException) { return false; }
    }
    static bool Text(JsonElement e, string key) => e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String;
    static bool Array(JsonElement e, string key) => e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Array;
    static bool Boolean(JsonElement e, string key) => e.TryGetProperty(key, out var v) && v.ValueKind is JsonValueKind.True or JsonValueKind.False;
    static bool Number(JsonElement e, string key) => e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var number) && double.IsFinite(number);
    static bool UniqueId(JsonElement e, HashSet<string> ids) => Text(e, "id") && !string.IsNullOrWhiteSpace(e.GetProperty("id").GetString()) && ids.Add(e.GetProperty("id").GetString()!);
}
