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
  const entryCandidates = flowNodes.filter((n) =>
    ["terminal", "event", "machine", "api"].includes(n.data.shape),
  );
  const exitCandidates = flowNodes.filter((n) =>
    ["terminal", "database", "queue", "external", "api"].includes(n.data.shape),
  );

  if (!entryCandidates.some((n) => !p.edges.some((e) => e.target === n.id))) {
    out.push({
      severity: "error",
      title: "Missing start or event trigger",
      text: "Add a Start / End or Webhook / Event block without incoming wires to trigger the flow.",
    });
  }
  if (!exitCandidates.some((n) => !p.edges.some((e) => e.source === n.id))) {
    out.push({
      severity: "warning",
      title: "Missing end / sink state",
      text: "Terminate the flow with an End block, Database, Queue, or Partner System.",
    });
  }

  for (const n of flowNodes) {
    const outgoing = p.edges.filter((e) => e.source === n.id);
    const incoming = p.edges.filter((e) => e.target === n.id);
    const label = n.data.label.trim() || "Untitled block";

    if (!outgoing.length && !incoming.length) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: "Block is isolated with no incoming or outgoing connections.",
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
          text: "Payload JSON syntax is malformed. Check quotes, commas, or brackets in Inspector.",
        });
      }
    }

    if (n.data.shape === "decision") {
      if (outgoing.length < 2) {
        out.push({
          id: n.id,
          severity: "error",
          title: label,
          text: "Condition requires at least 2 outgoing branches (e.g. Yes / No or 200 OK / Error).",
        });
      }
      for (const e of outgoing) {
        if (!String(e.label ?? "").trim()) {
          const target = p.nodes.find((t) => t.id === e.target);
          const targetName = target?.data.label.trim() || "next step";
          out.push({
            id: n.id,
            edgeId: e.id,
            severity: "warning",
            title: label,
            text: `Branch leading to "${targetName}" has no condition label.`,
          });
        }
      }
    } else if (
      !["terminal", "database", "queue", "external", "api"].includes(
        n.data.shape,
      ) &&
      incoming.length > 0 &&
      outgoing.length === 0
    ) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: "Step ends abruptly without reaching an End terminal or target sink.",
      });
    }
  }
  return out;
}
