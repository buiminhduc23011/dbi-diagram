import { blank, edge, node, type Page } from "../model";

export function addStarter(
  page: Page,
  kind: "linear" | "decision",
  layer: string,
) {
  if (page.nodes.length || page.edges.length) return;
  const start = node("terminal", "Start", 0, 0);
  if (kind === "linear") {
    const step = node("process", "Process", 0, 110);
    const end = node("terminal", "End", 0, 220);
    page.nodes.push(start, step, end);
    page.edges.push(edge(start.id, step.id), edge(step.id, end.id));
  } else {
    const decision = node("decision", "Approved?", -7, 110);
    const no = node("terminal", "Declined", -150, 270);
    const yes = node("terminal", "Approved", 150, 270);
    page.nodes.push(start, decision, no, yes);
    page.edges.push(
      edge(start.id, decision.id),
      edge(decision.id, no.id, "left", "top", "No"),
      edge(decision.id, yes.id, "right", "top", "Yes"),
    );
  }
  for (const n of page.nodes) n.data.layer = layer;
}

export const templates = [
  [
    "Order Fulfillment",
    "Order received",
    "Check inventory",
    "In stock?",
    "Prepare shipment",
    "Order fulfilled",
    "Notify customer",
    "On hold",
  ],
  [
    "CI/CD Release & Rollback",
    "Commit received",
    "Test and approve staging",
    "Production healthy?",
    "Monitor release",
    "Release complete",
    "Roll back deployment",
    "Release reverted",
  ],
  [
    "Authentication & MFA Flow",
    "Login requested",
    "Verify credentials and MFA",
    "Authenticated?",
    "Issue session",
    "Signed in",
    "Check attempt limit",
    "Access denied",
  ],
  [
    "Cross-Team Approval Swimlanes",
    "Request created",
    "Submit request",
    "Approved?",
    "Authorize payment",
    "Payment approved",
    "Return request",
    "Request closed",
  ],
  [
    "Incident Triage & Escalation",
    "Alert received",
    "Classify incident and SLA",
    "P1 severity?",
    "Page on-call lead",
    "Postmortem complete",
    "Queue P2 response",
    "Review complete",
  ],
] as const;

export function templatePages(index: number): Page[] {
  const [title, start, action, test, yes, done, no, halt] = templates[index];
  const p = blank(title);
  const steps = [
    node("terminal", start, 250, 40),
    node("process", action, 250, 150),
    node("decision", test, 243, 280),
    node(index === 0 ? "module" : "process", yes, 490, 450),
    node("terminal", done, 490, 570),
    node("process", no, 10, 450),
    node("terminal", halt, 10, 570),
  ];
  const [a, b, c, d, e, f, g] = steps;
  p.nodes = [...steps];
  p.edges = [
    edge(a.id, b.id),
    edge(b.id, c.id),
    edge(c.id, d.id, "right", "top", "Yes"),
    edge(c.id, f.id, "left", "top", "No"),
    edge(d.id, e.id),
    edge(f.id, g.id),
  ];
  if (index === 1) {
    const deploy = node("process", "Deploy to production", 250, 248);
    c.position.y += 100;
    for (const n of [d, e, f, g]) n.position.y += 100;
    p.edges[1].target = deploy.id;
    p.nodes.push(deploy);
    p.edges.push(edge(deploy.id, c.id));
  }
  if (index === 2) {
    const limit = node("decision", "Attempt limit reached?", 0, 560);
    g.position.y = 720;
    g.position.x = -100;
    g.data.label = "Temporarily locked";
    const retry = node("terminal", "Retry available", 145, 720);
    p.edges.pop();
    p.nodes.push(limit, retry);
    p.edges.push(
      edge(f.id, limit.id),
      edge(limit.id, g.id, "left", "top", "Yes"),
      edge(limit.id, retry.id, "right", "top", "No"),
    );
  }
  const owners = [
    "Operations",
    "Release engineering",
    "Identity",
    "Requester",
    "Incident response",
  ];
  steps.forEach((n) => {
    n.data.metadata = [
      { key: "owner", value: owners[index] },
      { key: "status", value: "Ready" },
    ];
  });
  if (index === 3) {
    const lanes = [
      ["Requester", [a, b]],
      ["Manager", [c, f, g]],
      ["Finance", [d, e]],
    ] as const;
    lanes.forEach(([owner, members], i) => {
      const x = i * 310;
      const group = node("group", owner, x, 0);
      group.width = 290;
      group.height = 700;
      p.nodes.unshift(group);
      members.forEach((n) => {
        n.position.x = x + 55;
        n.data.metadata[0].value = owner;
      });
    });
  }
  if (index === 0) {
    const detail = blank("Shipment preparation");
    addStarter(detail, "linear", "main");
    detail.nodes[1].data.label = "Pack order and print shipping label";
    d.data.linkedPage = detail.id;
    return [p, detail];
  }
  return [p];
}
