using System.Text.Json;

namespace FlowStudio.Api.DTOs;

// A card only needs geometry. Never send labels, payloads, metadata or hidden layers.
public record PreviewBlock(double X, double Y, double W, double H, string Shape);
public record PreviewWire(int From, int To);
public record DiagramPreview(Guid Id, int PageCount, List<PreviewBlock> Nodes, List<PreviewWire> Edges)
{
    public static DiagramPreview Create(Guid id, string pagesJson)
    {
        try
        {
            using var document = JsonDocument.Parse(pagesJson);
            var pages = document.RootElement;
            var preview = new DiagramPreview(id, pages.GetArrayLength(), [], []);
            foreach (var page in pages.EnumerateArray())
            {
                var visible = page.GetProperty("layers").EnumerateArray()
                    .Where(layer => layer.GetProperty("visible").GetBoolean())
                    .Select(layer => Text(layer, "id")).ToHashSet();
                var indices = new Dictionary<string, int>();
                foreach (var n in page.GetProperty("nodes").EnumerateArray())
                {
                    var data = n.GetProperty("data");
                    if (!visible.Contains(Text(data, "layer"))) continue;
                    var position = n.GetProperty("position");
                    indices[Text(n, "id")] = preview.Nodes.Count;
                    preview.Nodes.Add(new(Number(position, "x", 0), Number(position, "y", 0),
                        Number(n, "width", 176), Number(n, "height", 56), Text(data, "shape")));
                    if (preview.Nodes.Count == 120) break;
                }
                if (preview.Nodes.Count == 0) continue;
                foreach (var edge in page.GetProperty("edges").EnumerateArray())
                {
                    if (indices.TryGetValue(Text(edge, "source"), out var from)
                        && indices.TryGetValue(Text(edge, "target"), out var to))
                        preview.Edges.Add(new(from, to));
                    if (preview.Edges.Count == 180) break;
                }
                break;
            }
            return preview;
        }
        catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            // An unreadable legacy document should not break the other cards.
            return new(id, 0, [], []);
        }
    }

    private static string Text(JsonElement element, string key) => element.GetProperty(key).GetString() ?? "";
    private static double Number(JsonElement element, string key, int fallback) =>
        element.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Number
        && v.TryGetDouble(out var number) && double.IsFinite(number) ? number : fallback;
}
