import { blank, edge, fitNodeSize, node, type Page } from "../model";
import { t } from "../i18n";

export type StarterKind = "linear" | "decision" | "machine" | "api";

export function addStarter(page: Page, kind: StarterKind, layer: string) {
  if (page.nodes.length || page.edges.length) return;

  if (kind === "machine") {
    const sensor = node("event", t("Product detected"), 160, 0);
    sensor.data.protocol = "PLC-IO";
    sensor.data.endpoint = "Sensor DI_01 = HIGH";

    const plc = node("machine", t("Clamp and capture image"), 156, 116);
    plc.data.protocol = "OPC-UA";
    plc.data.endpoint = "PLC-01 · DB12.W0";
    plc.data.sla = "120ms";

    const check = node("decision", t("Passed inspection?"), 156, 238);

    const reject = node("io", t("Reject and raise fault"), -40, 384);
    reject.data.protocol = "MODBUS";
    reject.data.endpoint = "Coil 0x20 = ON";

    const robot = node("machine", t("Robot loads onto conveyor"), 356, 384);
    robot.data.protocol = "TCP/IP";
    robot.data.endpoint = "Robot-01 · Prog #2";

    const halt = node("terminal", t("Stop production line"), -30, 504);
    const end = node("terminal", t("End cycle"), 366, 504);

    page.nodes.push(sensor, plc, check, reject, robot, halt, end);
    page.edges.push(
      edge(
        sensor.id,
        plc.id,
        "bottom",
        "top",
        t("Signal detected"),
        undefined,
        "signal",
      ),
      edge(plc.id, check.id),
      edge(check.id, reject.id, "left", "top", t("Fail"), undefined, "error"),
      edge(check.id, robot.id, "right", "top", t("Pass"), undefined, "success"),
      edge(reject.id, halt.id),
      edge(robot.id, end.id),
    );
  } else if (kind === "api") {
    const hook = node("event", t("Receive request"), 160, 0);
    hook.data.protocol = "WEBHOOK";
    hook.data.endpoint = "/webhooks/partner-event";

    const call = node("api", t("Send to partner API"), 156, 118);
    call.data.protocol = "POST";
    call.data.endpoint = "/api/v2/orders/sync";
    call.data.sla = "300ms · 3x";
    call.data.payload =
      '{\n  "orderId": "ORD-2026",\n  "action": "DISPATCH"\n}';

    const res = node("decision", t("HTTP 200 OK?"), 156, 244);

    const dlq = node("queue", t("Retry or move to DLQ"), -44, 392);
    dlq.data.protocol = "AMQP";
    dlq.data.endpoint = "partner.retry.q";

    const db = node("database", t("Save sync log"), 364, 392);
    db.data.endpoint = "integration_logs";

    page.nodes.push(hook, call, res, dlq, db);
    page.edges.push(
      edge(hook.id, call.id, "bottom", "top", "Payload", undefined, "async"),
      edge(call.id, res.id),
      edge(res.id, dlq.id, "left", "top", "4xx / 5xx", undefined, "error"),
      edge(res.id, db.id, "right", "top", "200 OK", undefined, "success"),
    );
  } else if (kind === "linear") {
    const start = node("terminal", t("Start"), 0, 0);
    const step = node("process", t("Process"), 0, 112);
    const end = node("terminal", t("End"), 0, 224);
    page.nodes.push(start, step, end);
    page.edges.push(edge(start.id, step.id), edge(step.id, end.id));
  } else {
    const start = node("terminal", t("Start"), 0, 0);
    const decision = node("decision", t("Approved?"), -10, 112);
    const no = node("terminal", t("Rejected"), -160, 276);
    const yes = node("terminal", t("Approved"), 160, 276);
    page.nodes.push(start, decision, no, yes);
    page.edges.push(
      edge(start.id, decision.id),
      edge(decision.id, no.id, "left", "top", t("No"), undefined, "error"),
      edge(decision.id, yes.id, "right", "top", t("Yes"), undefined, "success"),
    );
  }
  for (const n of page.nodes) {
    n.data.layer = layer;
    fitNodeSize(n);
  }
}

export type TemplateMeta = {
  title: string;
  category:
    | "OT / Machine"
    | "API / Webhook"
    | "IIoT Swimlanes"
    | "Async Broker"
    | "Multi-Page";
  summary: string;
  tags: string[];
};

export const templateCatalog: TemplateMeta[] = [
  {
    title: "PLC Quality Inspection",
    category: "OT / Machine",
    summary:
      "From sensor to inspection camera, the robot picks passed parts and raises a fault when something fails.",
    tags: ["PLC-IO", "OPC-UA", "Vision", "Robot"],
  },
  {
    title: "Partner API Sync",
    category: "API / Webhook",
    summary:
      "Verify webhooks, transform data and send orders to ERP. Retry on errors and store unprocessed requests.",
    tags: ["Webhook", "REST", "Retry", "DLQ"],
  },
  {
    title: "Connect Factory to MES",
    category: "IIoT Swimlanes",
    summary:
      "Track data and control commands between shop-floor PLCs, protocol gateways and cloud MES.",
    tags: ["OPC-UA", "MQTT", "SAP REST"],
  },
  {
    title: "Asynchronous Payment",
    category: "Async Broker",
    summary:
      "Queue payment requests, call the bank API and update order status when the result arrives.",
    tags: ["AMQP", "Bank API", "Callback", "SQL"],
  },
  {
    title: "AGV Fleet Dispatch",
    category: "Multi-Page",
    summary:
      "Dispatch vehicles from the warehouse system. The second page shows navigation, obstacle handling and pickup.",
    tags: ["AGV", "WMS", "MQTT"],
  },
];

export const templates = templateCatalog.map((t) => [t.title] as const);

function buildTemplatePages(index: number): Page[] {
  if (index === 0) {
    const p = blank(t("Camera inspection"));
    const s1 = node("event", t("Product arrives at station"), 240, 24);
    s1.data.protocol = "PLC-IO";
    s1.data.endpoint = "PhotoSensor DI_02";
    s1.data.metadata = [{ key: "owner", value: "Station 01" }];

    const s2 = node("machine", t("Pneumatic clamp"), 236, 136);
    s2.data.protocol = "OPC-UA";
    s2.data.endpoint = "PLC-Main · Q0.4 = 1";
    s2.data.sla = "80ms";

    const s3 = node("delay", t("Wait to settle"), 250, 248);
    s3.data.endpoint = "Timer T4 · 250ms";

    const s4 = node("machine", t("Capture inspection image"), 236, 356);
    s4.data.protocol = "TCP/IP";
    s4.data.endpoint = "Cognex-Cam01 :5000";
    s4.data.payload = '{\n  "jobId": "VIS_PCB_04",\n  "confidenceMin": 0.96\n}';

    const s5 = node("decision", t("Passed?"), 236, 476);

    const ng = node("io", t("Open reject chute and turn on light"), 16, 616);
    ng.data.protocol = "MODBUS";
    ng.data.endpoint = "Reg 40012 = FAULT";
    ng.data.metadata = [{ key: "status", value: "Fault" }];

    const ok = node("machine", t("Robot places on pallet"), 456, 616);
    ok.data.protocol = "OPC-UA";
    ok.data.endpoint = "Fanuc-R2 · Prog #12";
    ok.data.metadata = [{ key: "status", value: "Live" }];

    const log = node("api", t("Send OEE to MES"), 456, 736);
    log.data.protocol = "POST";
    log.data.endpoint = "/api/v1/oee/cycles";

    const endNg = node("terminal", t("Reject bin"), 26, 736);
    const endOk = node("terminal", t("Cycle complete"), 466, 852);

    p.nodes = [s1, s2, s3, s4, s5, ng, ok, log, endNg, endOk];
    p.edges = [
      edge(s1.id, s2.id, "bottom", "top", "DI_02 HIGH", undefined, "signal"),
      edge(s2.id, s3.id),
      edge(s3.id, s4.id),
      edge(s4.id, s5.id),
      edge(s5.id, ng.id, "left", "top", t("Fail"), undefined, "error"),
      edge(s5.id, ok.id, "right", "top", t("Pass ≥ 96%"), undefined, "success"),
      edge(ng.id, endNg.id),
      edge(ok.id, log.id),
      edge(log.id, endOk.id, "bottom", "top", "200 OK", undefined, "success"),
    ];
    return [p];
  }

  if (index === 1) {
    const p = blank(t("Partner API sync"));
    const hook = node("event", t("Receive order via webhook"), 240, 24);
    hook.data.protocol = "WEBHOOK";
    hook.data.endpoint = "POST /webhooks/b2b/orders";
    hook.data.payload =
      '{\n  "partner": "ACME_LOGISTICS",\n  "externalOrder": "EXT-99201",\n  "items": 14\n}';

    const auth = node("decision", t("Valid HMAC signature?"), 236, 144);

    const deny = node("terminal", t("Return 401 error"), 16, 276);

    const map = node("process", t("Normalize SKU codes"), 214, 286);
    map.width = 240;
    map.data.metadata = [{ key: "owner", value: "Integration Core" }];

    const call = node("api", t("Send command to partner ERP"), 236, 400);
    call.data.protocol = "POST";
    call.data.endpoint = "https://api.partner.io/v2/shipments";
    call.data.sla = "1500ms · Retry 3x";

    const status = node("decision", t("HTTP 2xx?"), 236, 520);

    const wait = node("delay", t("Wait before retrying"), 16, 656);
    wait.data.endpoint = "Wait 30s · Max 3x";

    const dlq = node("queue", t("Move to DLQ and alert"), 16, 772);
    dlq.data.protocol = "AMQP";
    dlq.data.endpoint = "b2b.orders.dlq";
    dlq.data.metadata = [{ key: "status", value: "Fault" }];

    const saveDb = node("database", t("Save tracking number"), 464, 656);
    saveDb.data.endpoint = "shipments_sync";

    const ack = node("external", t("Respond to sender"), 456, 772);
    ack.data.protocol = "POST";
    ack.data.endpoint = "Client Callback URL";
    ack.data.metadata = [{ key: "status", value: "Live" }];

    p.nodes = [hook, auth, deny, map, call, status, wait, dlq, saveDb, ack];
    p.edges = [
      edge(hook.id, auth.id, "bottom", "top", "JSON", undefined, "async"),
      edge(auth.id, deny.id, "left", "top", t("Invalid"), undefined, "error"),
      edge(auth.id, map.id, "bottom", "top", t("Valid"), undefined, "success"),
      edge(map.id, call.id),
      edge(call.id, status.id),
      edge(
        status.id,
        wait.id,
        "left",
        "top",
        "5xx / Timeout",
        undefined,
        "error",
      ),
      edge(
        wait.id,
        dlq.id,
        "bottom",
        "top",
        t("Retries exhausted"),
        undefined,
        "error",
      ),
      edge(
        status.id,
        saveDb.id,
        "right",
        "top",
        "201 Created",
        undefined,
        "success",
      ),
      edge(
        saveDb.id,
        ack.id,
        "bottom",
        "top",
        "Webhook ACK",
        undefined,
        "async",
      ),
    ];
    return [p];
  }

  if (index === 2) {
    const p = blank(t("Factory to MES"));
    p.direction = "LR";

    const z1 = node("group", t("1. Factory OT network"), 0, 0);
    z1.width = 280;
    z1.height = 500;
    z1.data.endpoint = "VLAN 10 · PLC Zone";

    const z2 = node("group", t("2. Industrial gateway"), 320, 0);
    z2.width = 280;
    z2.height = 500;
    z2.data.endpoint = "Node-RED / OPC-UA Bridge";

    const z3 = node("group", t("3. MES and partner ERP"), 640, 0);
    z3.width = 356;
    z3.height = 500;
    z3.data.endpoint = "HTTPS / REST Zone";

    const plc = node("machine", t("Packaging PLC and CNC"), 42, 84);
    plc.data.protocol = "MODBUS";
    plc.data.endpoint = "192.168.10.20 :502";

    const hmi = node("io", t("HMI barcode scan"), 48, 256);
    hmi.data.protocol = "PLC-IO";
    hmi.data.endpoint = "PanelView #03";

    const poll = node("process", t("Read and normalize data"), 368, 88);
    poll.data.protocol = "OPC-UA";
    poll.data.sla = "100ms";

    const broker = node("queue", t("MQTT broker"), 366, 252);
    broker.data.protocol = "MQTT";
    broker.data.endpoint = "factory/line1/telemetry";

    const mes = node("api", t("MES receives data"), 674, 84);
    mes.data.protocol = "POST";
    mes.data.endpoint = "/api/v1/telemetry";

    const erp = node("external", t("Sync with SAP ERP"), 674, 252);
    erp.data.protocol = "POST";
    erp.data.endpoint = "/sap/opu/odata/prod";
    erp.data.metadata = [{ key: "owner", value: "SAP Cloud" }];

    const tsdb = node("database", t("TimescaleDB data store"), 680, 392);
    tsdb.data.endpoint = "metrics_hypertable";

    const storageRoute = {
      ...edge(mes.id, tsdb.id, "right", "right", t("Batch write")),
      pathOptions: { offset: 56 },
    };
    p.nodes = [z1, z2, z3, plc, hmi, poll, broker, mes, erp, tsdb];
    p.edges = [
      edge(plc.id, poll.id, "right", "left", t("Registers"), undefined, "signal"),
      edge(hmi.id, broker.id, "right", "left", t("Barcode scan"), undefined, "signal"),
      edge(poll.id, broker.id, "bottom", "top", "JSON Pub", undefined, "async"),
      edge(broker.id, mes.id, "right", "left", "MQTT TLS", undefined, "async"),
      storageRoute,
      edge(mes.id, erp.id, "bottom", "top", t("Confirmation"), undefined, "success"),
    ];
    return [p];
  }

  if (index === 3) {
    const p = blank(t("Payment and response"));
    const req = node("api", t("Payment API"), 240, 24);
    req.data.protocol = "POST";
    req.data.endpoint = "/api/v1/payments/create";

    const q = node("queue", t("Payment queue"), 246, 144);
    q.data.protocol = "AMQP";
    q.data.endpoint = "payments.outbound";

    const bank = node("external", t("Bank gateway"), 240, 264);
    bank.data.protocol = "POST";
    bank.data.endpoint = "https://bank.partner/v3/charge";
    bank.data.sla = "3000ms";

    const cb = node("event", t("Bank webhook"), 244, 388);
    cb.data.protocol = "WEBHOOK";
    cb.data.endpoint = "/webhooks/bank-result";

    const dec = node("decision", t("Successful?"), 240, 504);

    const fail = node("api", t("Report failed transaction"), 24, 644);
    fail.data.protocol = "POST";
    fail.data.endpoint = "/api/v1/notify/retry";

    const okDb = node("database", t("Record payment received"), 464, 644);
    okDb.data.endpoint = "orders.status = PAID";

    const done = node("terminal", t("Start order processing"), 470, 764);

    p.nodes = [req, q, bank, cb, dec, fail, okDb, done];
    p.edges = [
      edge(req.id, q.id, "bottom", "top", t("Enqueue"), undefined, "async"),
      edge(q.id, bank.id),
      edge(bank.id, cb.id, "bottom", "top", t("Response"), undefined, "async"),
      edge(cb.id, dec.id),
      edge(dec.id, fail.id, "left", "top", t("Declined"), undefined, "error"),
      edge(
        dec.id,
        okDb.id,
        "right",
        "top",
        t("Paid"),
        undefined,
        "success",
      ),
      edge(okDb.id, done.id),
    ];
    return [p];
  }

  // Index 4: Multi-page AGV Warehouse Dispatch + Drill-down subflow
  const main = blank(t("AGV dispatch"));
  const sub = blank(t("Vehicle station entry flow"));

  const start = node("event", t("Receive pickup task"), 240, 24);
  start.data.protocol = "MQTT";
  start.data.endpoint = "wms/tasks/created";

  const assign = node("api", t("Assign nearest AGV"), 236, 142);
  assign.data.protocol = "POST";
  assign.data.endpoint = "/api/v1/fleet/dispatch";

  const subMod = node("module", t("Drive vehicle into station"), 222, 266);
  subMod.width = 224;
  subMod.data.linkedPage = sub.id;
  subMod.data.metadata = [{ key: "owner", value: "AGV Fleet" }];

  const confirm = node("api", t("Confirm with ERP"), 236, 386);
  confirm.data.protocol = "PUT";
  confirm.data.endpoint = "/api/v2/erp/inventory";

  const finish = node("terminal", t("Complete"), 246, 506);

  main.nodes = [start, assign, subMod, confirm, finish];
  main.edges = [
    edge(start.id, assign.id, "bottom", "top", "Task JSON", undefined, "async"),
    edge(assign.id, subMod.id),
    edge(
      subMod.id,
      confirm.id,
      "bottom",
      "top",
      t("Arrived at station"),
      undefined,
      "success",
    ),
    edge(confirm.id, finish.id),
  ];

  // Sub-page
  const b1 = node("terminal", t("AGV receives coordinates"), 220, 24);
  const b2 = node("machine", t("Navigate using SLAM"), 210, 136);
  b2.data.protocol = "OPC-UA";
  b2.data.endpoint = "AGV-04 · NavCtrl";
  const b3 = node("decision", t("Obstacle detected?"), 210, 256);
  const b4 = node("delay", t("Wait and find a new path"), 16, 392);
  b4.data.endpoint = "3s Lidar Scan";
  const b5 = node("machine", t("Lift shelf onto conveyor"), 416, 392);
  b5.data.protocol = "PLC-IO";
  b5.data.endpoint = "Dock-02 · Interlock OK";
  const b6 = node("terminal", t("Return to main flow"), 426, 512);

  sub.nodes = [b1, b2, b3, b4, b5, b6];
  sub.edges = [
    edge(b1.id, b2.id),
    edge(b2.id, b3.id),
    edge(b3.id, b4.id, "left", "top", t("Yes"), undefined, "error"),
    edge(b4.id, b2.id, "left", "left", t("Retry")),
    edge(b3.id, b5.id, "right", "top", t("No"), undefined, "success"),
    edge(b5.id, b6.id),
  ];

  return [main, sub];
}

export function templatePages(index: number): Page[] {
  const pages = buildTemplatePages(index);
  // Templates set endpoints/protocols after creating nodes; grow the blocks so
  // the label plus endpoint never gets clipped by the default dimensions.
  for (const page of pages) {
    for (const n of page.nodes) {
      if (n.data.shape === "group") continue;
      // The authored coordinates describe the center lines of each branch.
      // Preserve them when a translated title or endpoint widens a block.
      const column = n.position.x + n.width! / 2;
      fitNodeSize(n);
      n.position.x = Math.round(column - n.width! / 2);
    }
  }
  return pages;
}
