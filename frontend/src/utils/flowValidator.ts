import type { Page } from "../model";

export type ValidationIssue = {
  id?: string;
  edgeId?: string;
  severity: "error" | "warning";
  title: string;
  text: string;
};

export function issues(p: Page): ValidationIssue[] {
  const flowNodes = p.nodes.filter((n) => n.data.shape !== "group");
  if (!flowNodes.length) return [];

  const out: ValidationIssue[] = [];
  const targets = new Set<string>();
  const outgoingByNode = new Map<string, Page["edges"]>();
  const nodes = new Map(p.nodes.map((n) => [n.id, n]));
  for (const edge of p.edges) {
    targets.add(edge.target);
    const outgoing = outgoingByNode.get(edge.source) ?? [];
    outgoing.push(edge);
    outgoingByNode.set(edge.source, outgoing);
  }
  const entryCandidates = flowNodes.filter((n) =>
    ["terminal", "event", "machine", "api"].includes(n.data.shape),
  );
  const exitCandidates = flowNodes.filter((n) =>
    ["terminal", "database", "queue", "external", "api"].includes(n.data.shape),
  );

  if (!entryCandidates.some((n) => !targets.has(n.id))) {
    out.push({
      severity: "error",
      title: "Thiếu điểm bắt đầu",
      text: "Thêm khối đầu, sự kiện, PLC hoặc API không có đường nối đi vào.",
    });
  }
  if (!exitCandidates.some((n) => !outgoingByNode.has(n.id))) {
    out.push({
      severity: "warning",
      title: "Thiếu điểm kết thúc",
      text: "Kết thúc bằng khối cuối, cơ sở dữ liệu, hàng đợi, API hoặc hệ thống đối tác.",
    });
  }

  for (const n of flowNodes) {
    const outgoing = outgoingByNode.get(n.id) ?? [];
    const incoming = targets.has(n.id);
    const label = n.data.label.trim() || "Khối chưa đặt tên";

    if (!outgoing.length && !incoming) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: "Khối chưa có kết nối vào hoặc ra.",
      });
      continue;
    }

    const rawPayload = n.data.payload?.trim();
    if (
      rawPayload &&
      (rawPayload.startsWith("{") || rawPayload.startsWith("["))
    ) {
      try {
        JSON.parse(rawPayload);
      } catch {
        out.push({
          id: n.id,
          severity: "warning",
          title: label,
          text: "JSON không hợp lệ. Kiểm tra dấu ngoặc, dấu phẩy và dấu nháy trong bảng thuộc tính.",
        });
      }
    }

    if (n.data.shape === "decision") {
      if (outgoing.length < 2) {
        out.push({
          id: n.id,
          severity: "error",
          title: label,
          text: "Điều kiện cần ít nhất hai nhánh ra, chẳng hạn Đạt và Không đạt.",
        });
      }
      for (const e of outgoing) {
        if (!String(e.label ?? "").trim()) {
          const target = nodes.get(e.target);
          const targetName = target?.data.label.trim() || "bước tiếp theo";
          out.push({
            id: n.id,
            edgeId: e.id,
            severity: "warning",
            title: label,
            text: `Nhánh đến “${targetName}” chưa có nhãn điều kiện.`,
          });
        }
      }
    } else if (
      !["terminal", "database", "queue", "external", "api"].includes(
        n.data.shape,
      ) &&
      incoming &&
      outgoing.length === 0
    ) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: "Bước này chưa kết nối tới điểm kết thúc.",
      });
    }
  }
  return out;
}
