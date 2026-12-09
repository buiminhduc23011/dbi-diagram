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
  const terminals = flowNodes.filter((n) => n.data.shape === "terminal");

  if (!terminals.some((n) => !p.edges.some((e) => e.target === n.id))) {
    out.push({
      severity: "error",
      title: "Missing start terminal",
      text: "Add a Start / End shape without incoming connections to begin the flow.",
    });
  }
  if (!terminals.some((n) => !p.edges.some((e) => e.source === n.id))) {
    out.push({
      severity: "warning",
      title: "Missing end terminal",
      text: "Add a Start / End shape without outgoing connections to complete the flow.",
    });
  }

  for (const n of flowNodes) {
    const outgoing = p.edges.filter((e) => e.source === n.id);
    const incoming = p.edges.filter((e) => e.target === n.id);
    const label = n.data.label.trim() || "Untitled shape";

    if (!outgoing.length && !incoming.length) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: "Shape is disconnected from the rest of the flow.",
      });
      continue;
    }

    if (n.data.shape === "decision") {
      if (outgoing.length < 2) {
        out.push({
          id: n.id,
          severity: "error",
          title: label,
          text: "Decision requires at least 2 outgoing branches (e.g. Yes and No).",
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
      n.data.shape !== "terminal" &&
      incoming.length > 0 &&
      outgoing.length === 0
    ) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: "Step ends abruptly without reaching an End terminal.",
      });
    }
  }
  return out;
}
