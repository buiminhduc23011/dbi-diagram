import { blank, edge, fitNodeSize, node, type Page } from "../model";

export type StarterKind = "linear" | "decision" | "machine" | "api";

export function addStarter(page: Page, kind: StarterKind, layer: string) {
  if (page.nodes.length || page.edges.length) return;

  if (kind === "machine") {
    const sensor = node("event", "Part Detected", 160, 0);
    sensor.data.protocol = "PLC-IO";
    sensor.data.endpoint = "Sensor DI_01 = HIGH";

    const plc = node("machine", "Clamp & Vision Scan", 156, 116);
    plc.data.protocol = "OPC-UA";
    plc.data.endpoint = "PLC-01 · DB12.W0";
    plc.data.sla = "120ms";

    const check = node("decision", "Quality OK?", 156, 238);

    const reject = node("io", "Actuate Reject & Alarm", -40, 384);
    reject.data.protocol = "MODBUS";
    reject.data.endpoint = "Coil 0x20 = ON";

    const robot = node("machine", "Robot Pick to Conveyor", 356, 384);
    robot.data.protocol = "TCP/IP";
    robot.data.endpoint = "Robot-01 · Prog #2";

    const halt = node("terminal", "Line Halted", -30, 504);
    const end = node("terminal", "Cycle Done", 366, 504);

    page.nodes.push(sensor, plc, check, reject, robot, halt, end);
    page.edges.push(
      edge(sensor.id, plc.id, "bottom", "top", "Signal ON", undefined, "signal"),
      edge(plc.id, check.id),
      edge(check.id, reject.id, "left", "top", "NG / Fault", undefined, "error"),
      edge(check.id, robot.id, "right", "top", "Pass", undefined, "success"),
      edge(reject.id, halt.id),
      edge(robot.id, end.id),
    );
  } else if (kind === "api") {
    const hook = node("event", "Incoming Request", 160, 0);
    hook.data.protocol = "WEBHOOK";
    hook.data.endpoint = "/webhooks/partner-event";

    const call = node("api", "Send to Partner API", 156, 118);
    call.data.protocol = "POST";
    call.data.endpoint = "/api/v2/orders/sync";
    call.data.sla = "300ms · 3x";
    call.data.payload = '{\n  "orderId": "ORD-2026",\n  "action": "DISPATCH"\n}';

    const res = node("decision", "HTTP 200 OK?", 156, 244);

    const dlq = node("queue", "Retry / Dead-Letter", -44, 392);
    dlq.data.protocol = "AMQP";
    dlq.data.endpoint = "partner.retry.q";

    const db = node("database", "Save Sync Log", 364, 392);
    db.data.endpoint = "integration_logs";

    page.nodes.push(hook, call, res, dlq, db);
    page.edges.push(
      edge(hook.id, call.id, "bottom", "top", "Payload", undefined, "async"),
      edge(call.id, res.id),
      edge(res.id, dlq.id, "left", "top", "4xx / 5xx", undefined, "error"),
      edge(res.id, db.id, "right", "top", "200 OK", undefined, "success"),
    );
  } else if (kind === "linear") {
    const start = node("terminal", "Start", 0, 0);
    const step = node("process", "Process", 0, 112);
    const end = node("terminal", "End", 0, 224);
    page.nodes.push(start, step, end);
    page.edges.push(edge(start.id, step.id), edge(step.id, end.id));
  } else {
    const start = node("terminal", "Start", 0, 0);
    const decision = node("decision", "Approved?", -10, 112);
    const no = node("terminal", "Declined", -160, 276);
    const yes = node("terminal", "Approved", 160, 276);
    page.nodes.push(start, decision, no, yes);
    page.edges.push(
      edge(start.id, decision.id),
      edge(decision.id, no.id, "left", "top", "No", undefined, "error"),
      edge(decision.id, yes.id, "right", "top", "Yes", undefined, "success"),
    );
  }
  for (const n of page.nodes) {
    n.data.layer = layer;
    fitNodeSize(n);
  }
}

export type TemplateMeta = {
  title: string;
  category: "OT / Machine" | "API / Webhook" | "IIoT Swimlanes" | "Async Broker" | "Multi-Page";
  summary: string;
  tags: string[];
};

export const templateCatalog: TemplateMeta[] = [
  {
    title: "PLC & Machine Vision Quality Line",
    category: "OT / Machine",
    summary:
      "Automated assembly station flow: proximity sensor trigger, PLC clamp & dwell timer, AI vision inspection, robot pick-and-place, and Modbus alarm handling.",
    tags: ["PLC-IO", "OPC-UA", "Vision", "Robot"],
  },
  {
    title: "3rd-Party Partner API & Webhook Sync",
    category: "API / Webhook",
    summary:
      "End-to-end B2B API handshake: inbound webhook verification, payload transformation, REST POST to partner ERP, retry backoff, and dead-letter queue.",
    tags: ["WEBHOOK", "POST", "Retry 3x", "DLQ"],
  },
  {
    title: "Factory OT ↔ Edge ↔ Cloud MES Swimlanes",
    category: "IIoT Swimlanes",
    summary:
      "3-zone architecture mapping telemetry & command signals across Shopfloor PLC, Edge Gateway (OPC-UA to MQTT), and Cloud MES / SAP ERP.",
    tags: ["3 Zones", "OPC-UA", "MQTT", "SAP REST"],
  },
  {
    title: "Async Payment API & Callback Pipeline",
    category: "Async Broker",
    summary:
      "Decoupled order & payment gateway integration using message queue buffering, external bank API call, and asynchronous webhook status reconciliation.",
    tags: ["AMQP", "Bank API", "Callback", "SQL"],
  },
  {
    title: "Automated Warehouse AGV & Sub-flow",
    category: "Multi-Page",
    summary:
      "WMS dispatch workflow linked to a second drill-down page detailing the AGV robot navigation, docking handshake, and battery check sequence.",
    tags: ["2 Pages", "AGV Robot", "WMS API", "Drill-down"],
  },
];

export const templates = templateCatalog.map((t) => [t.title] as const);

function buildTemplatePages(index: number): Page[] {
  if (index === 0) {
    const p = blank("PLC Vision Line");
    const s1 = node("event", "Part Arrives at Station", 240, 24);
    s1.data.protocol = "PLC-IO";
    s1.data.endpoint = "PhotoSensor DI_02";
    s1.data.metadata = [{ key: "owner", value: "Station 01" }];

    const s2 = node("machine", "Pneumatic Clamp & Lock", 236, 136);
    s2.data.protocol = "OPC-UA";
    s2.data.endpoint = "PLC-Main · Q0.4 = 1";
    s2.data.sla = "80ms";

    const s3 = node("delay", "Stabilize Dwell", 250, 248);
    s3.data.endpoint = "Timer T4 · 250ms";

    const s4 = node("machine", "Vision Camera Capture", 236, 356);
    s4.data.protocol = "TCP/IP";
    s4.data.endpoint = "Cognex-Cam01 :5000";
    s4.data.payload = '{\n  "jobId": "VIS_PCB_04",\n  "confidenceMin": 0.96\n}';

    const s5 = node("decision", "Defect Free?", 236, 476);

    const ng = node("io", "Open Reject Chute & Tower Lamp", 16, 616);
    ng.data.protocol = "MODBUS";
    ng.data.endpoint = "Reg 40012 = FAULT";
    ng.data.metadata = [{ key: "status", value: "Fault" }];

    const ok = node("machine", "Robot Pick to Pallet", 456, 616);
    ok.data.protocol = "OPC-UA";
    ok.data.endpoint = "Fanuc-R2 · Prog #12";
    ok.data.metadata = [{ key: "status", value: "Live" }];

    const log = node("api", "Report OEE Cycle to MES", 456, 736);
    log.data.protocol = "POST";
    log.data.endpoint = "/api/v1/oee/cycles";

    const endNg = node("terminal", "Quarantine Bin", 26, 736);
    const endOk = node("terminal", "Cycle Complete", 466, 852);

    p.nodes = [s1, s2, s3, s4, s5, ng, ok, log, endNg, endOk];
    p.edges = [
      edge(s1.id, s2.id, "bottom", "top", "DI_02 HIGH", undefined, "signal"),
      edge(s2.id, s3.id),
      edge(s3.id, s4.id),
      edge(s4.id, s5.id),
      edge(s5.id, ng.id, "left", "top", "NG / Defect", undefined, "error"),
      edge(s5.id, ok.id, "right", "top", "Pass ≥ 96%", undefined, "success"),
      edge(ng.id, endNg.id),
      edge(ok.id, log.id),
      edge(log.id, endOk.id, "bottom", "top", "200 OK", undefined, "success"),
    ];
    return [p];
  }

  if (index === 1) {
    const p = blank("Partner API Sync");
    const hook = node("event", "Partner Order Webhook", 240, 24);
    hook.data.protocol = "WEBHOOK";
    hook.data.endpoint = "POST /webhooks/b2b/orders";
    hook.data.payload =
      '{\n  "partner": "ACME_LOGISTICS",\n  "externalOrder": "EXT-99201",\n  "items": 14\n}';

    const auth = node("decision", "HMAC Signature Valid?", 236, 144);

    const deny = node("terminal", "Return 401 Unauthorized", 16, 276);

    const map = node("process", "Normalize & Map SKU Schema", 246, 286);
    map.data.metadata = [{ key: "owner", value: "Integration Core" }];

    const call = node("api", "Push Dispatch to Partner ERP", 236, 400);
    call.data.protocol = "POST";
    call.data.endpoint = "https://api.partner.io/v2/shipments";
    call.data.sla = "1500ms · Retry 3x";

    const status = node("decision", "Partner HTTP 2xx?", 236, 520);

    const wait = node("delay", "Exponential Backoff", 16, 656);
    wait.data.endpoint = "Wait 30s · Max 3x";

    const dlq = node("queue", "Dead-Letter Queue & Alert", 16, 772);
    dlq.data.protocol = "AMQP";
    dlq.data.endpoint = "b2b.orders.dlq";
    dlq.data.metadata = [{ key: "status", value: "Fault" }];

    const saveDb = node("database", "Store Partner Tracking ID", 464, 656);
    saveDb.data.endpoint = "shipments_sync";

    const ack = node("external", "Send 200 Callback to Client", 456, 772);
    ack.data.protocol = "POST";
    ack.data.endpoint = "Client Callback URL";
    ack.data.metadata = [{ key: "status", value: "Live" }];

    p.nodes = [hook, auth, deny, map, call, status, wait, dlq, saveDb, ack];
    p.edges = [
      edge(hook.id, auth.id, "bottom", "top", "JSON", undefined, "async"),
      edge(auth.id, deny.id, "left", "top", "Invalid", undefined, "error"),
      edge(auth.id, map.id, "bottom", "top", "Verified", undefined, "success"),
      edge(map.id, call.id),
      edge(call.id, status.id),
      edge(status.id, wait.id, "left", "top", "5xx / Timeout", undefined, "error"),
      edge(wait.id, dlq.id, "bottom", "top", "Retries exhausted", undefined, "error"),
      edge(status.id, saveDb.id, "right", "top", "201 Created", undefined, "success"),
      edge(saveDb.id, ack.id, "bottom", "top", "Webhook ACK", undefined, "async"),
    ];
    return [p];
  }

  if (index === 2) {
    const p = blank("OT to Cloud Swimlanes");
    p.direction = "LR";

    const z1 = node("group", "1. Factory Floor (OT Network)", 0, 0);
    z1.width = 280;
    z1.height = 500;
    z1.data.endpoint = "VLAN 10 · PLC Zone";

    const z2 = node("group", "2. Industrial Edge Gateway", 320, 0);
    z2.width = 280;
    z2.height = 500;
    z2.data.endpoint = "Node-RED / OPC-UA Bridge";

    const z3 = node("group", "3. Cloud MES & Partner ERP", 640, 0);
    z3.width = 300;
    z3.height = 500;
    z3.data.endpoint = "HTTPS / REST Zone";

    const plc = node("machine", "CNC & Packaging PLC", 42, 84);
    plc.data.protocol = "MODBUS";
    plc.data.endpoint = "192.168.10.20 :502";

    const hmi = node("io", "Operator Barcode HMI", 48, 256);
    hmi.data.protocol = "PLC-IO";
    hmi.data.endpoint = "PanelView #03";

    const poll = node("process", "Poll & Normalize Tags", 368, 88);
    poll.data.protocol = "OPC-UA";
    poll.data.sla = "100ms";

    const broker = node("queue", "Edge MQTT Broker", 366, 252);
    broker.data.protocol = "MQTT";
    broker.data.endpoint = "factory/line1/telemetry";

    const mes = node("api", "MES Telemetry Ingest", 692, 84);
    mes.data.protocol = "POST";
    mes.data.endpoint = "/api/v1/telemetry";

    const erp = node("external", "SAP ERP Production Sync", 692, 252);
    erp.data.protocol = "POST";
    erp.data.endpoint = "/sap/opu/odata/prod";
    erp.data.metadata = [{ key: "owner", value: "SAP Cloud" }];

    const tsdb = node("database", "TimescaleDB Historian", 698, 392);
    tsdb.data.endpoint = "metrics_hypertable";

    p.nodes = [z1, z2, z3, plc, hmi, poll, broker, mes, erp, tsdb];
    p.edges = [
      edge(plc.id, poll.id, "right", "left", "Registers", undefined, "signal"),
      edge(hmi.id, broker.id, "right", "left", "Scan Event", undefined, "signal"),
      edge(poll.id, broker.id, "bottom", "top", "JSON Pub", undefined, "async"),
      edge(broker.id, mes.id, "right", "left", "MQTT TLS", undefined, "async"),
      edge(mes.id, tsdb.id, "bottom", "top", "Batch write"),
      edge(mes.id, erp.id, "bottom", "top", "Order confirm", undefined, "success"),
    ];
    return [p];
  }

  if (index === 3) {
    const p = blank("Async Payment & Callback");
    const req = node("api", "Checkout Charge API", 240, 24);
    req.data.protocol = "POST";
    req.data.endpoint = "/api/v1/payments/create";

    const q = node("queue", "Payment Dispatch Queue", 246, 144);
    q.data.protocol = "AMQP";
    q.data.endpoint = "payments.outbound";

    const bank = node("external", "External Bank Gateway", 240, 264);
    bank.data.protocol = "POST";
    bank.data.endpoint = "https://bank.partner/v3/charge";
    bank.data.sla = "3000ms";

    const cb = node("event", "Bank Async Webhook", 244, 388);
    cb.data.protocol = "WEBHOOK";
    cb.data.endpoint = "/webhooks/bank-result";

    const dec = node("decision", "Charge Settled?", 240, 504);

    const fail = node("api", "Notify Payment Failed", 24, 644);
    fail.data.protocol = "POST";
    fail.data.endpoint = "/api/v1/notify/retry";

    const okDb = node("database", "Mark Order Paid", 464, 644);
    okDb.data.endpoint = "orders.status = PAID";

    const done = node("terminal", "Fulfillment Triggered", 470, 764);

    p.nodes = [req, q, bank, cb, dec, fail, okDb, done];
    p.edges = [
      edge(req.id, q.id, "bottom", "top", "Enqueue", undefined, "async"),
      edge(q.id, bank.id),
      edge(bank.id, cb.id, "bottom", "top", "Async Callback", undefined, "async"),
      edge(cb.id, dec.id),
      edge(dec.id, fail.id, "left", "top", "Declined", undefined, "error"),
      edge(dec.id, okDb.id, "right", "top", "Settled", undefined, "success"),
      edge(okDb.id, done.id),
    ];
    return [p];
  }

  // Index 4: Multi-page AGV Warehouse Dispatch + Drill-down subflow
  const main = blank("WMS & AGV Dispatch");
  const sub = blank("AGV Dock Sequence");

  const start = node("event", "WMS Pick Task Created", 240, 24);
  start.data.protocol = "MQTT";
  start.data.endpoint = "wms/tasks/created";

  const assign = node("api", "Allocate Nearest AGV", 236, 142);
  assign.data.protocol = "POST";
  assign.data.endpoint = "/api/v1/fleet/dispatch";

  const subMod = node("module", "Execute AGV Pick & Dock", 246, 266);
  subMod.data.linkedPage = sub.id;
  subMod.data.metadata = [{ key: "owner", value: "AGV Fleet" }];

  const confirm = node("api", "Confirm Pick to Customer ERP", 236, 386);
  confirm.data.protocol = "PUT";
  confirm.data.endpoint = "/api/v2/erp/inventory";

  const finish = node("terminal", "Task Closed", 246, 506);

  main.nodes = [start, assign, subMod, confirm, finish];
  main.edges = [
    edge(start.id, assign.id, "bottom", "top", "Task JSON", undefined, "async"),
    edge(assign.id, subMod.id),
    edge(subMod.id, confirm.id, "bottom", "top", "Docked OK", undefined, "success"),
    edge(confirm.id, finish.id),
  ];

  // Sub-page
  const b1 = node("terminal", "AGV Receives Waypoint", 220, 24);
  const b2 = node("machine", "Navigate Laser SLAM Path", 210, 136);
  b2.data.protocol = "OPC-UA";
  b2.data.endpoint = "AGV-04 · NavCtrl";
  const b3 = node("decision", "Obstacle Blocked?", 210, 256);
  const b4 = node("delay", "Wait & Re-route", 16, 392);
  b4.data.endpoint = "3s Lidar Scan";
  const b5 = node("machine", "Lift Rack & Dock Conveyors", 416, 392);
  b5.data.protocol = "PLC-IO";
  b5.data.endpoint = "Dock-02 · Interlock OK";
  const b6 = node("terminal", "Return to Main Flow", 426, 512);

  sub.nodes = [b1, b2, b3, b4, b5, b6];
  sub.edges = [
    edge(b1.id, b2.id),
    edge(b2.id, b3.id),
    edge(b3.id, b4.id, "left", "top", "Blocked", undefined, "error"),
    edge(b4.id, b2.id, "top", "left", "Retry path"),
    edge(b3.id, b5.id, "right", "top", "Clear", undefined, "success"),
    edge(b5.id, b6.id),
  ];

  return [main, sub];
}

export function templatePages(index: number): Page[] {
  const pages = buildTemplatePages(index);
  // Templates set endpoints/protocols after creating nodes; grow the blocks so
  // the label plus endpoint never gets clipped by the default dimensions.
  for (const page of pages) for (const n of page.nodes) fitNodeSize(n);
  return pages;
}
