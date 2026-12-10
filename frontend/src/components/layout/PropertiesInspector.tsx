import { useId, useState } from "react";
import {
  App as AntApp,
  Layout,
  Form,
  Input,
  InputNumber,
  Select,
  AutoComplete,
  ColorPicker,
  Switch,
  Button,
  Tooltip,
} from "antd";
import {
  PanelRightClose,
  SlidersHorizontal,
  ChevronDown,
  Plus,
  Trash2,
  Copy,
  Layers3,
  Square,
  CaseSensitive,
  GitCommitHorizontal,
  ArrowLeftRight,
  Lock,
  Braces,
  Wand2,
} from "lucide-react";
import { useFlowStore, removeSelection } from "../../store/useFlowStore";
import {
  shapes,
  names,
  colors,
  defaultDimensions,
  PROTOCOL_OPTIONS,
  EDGE_SEMANTICS,
  applyEdgeSemantic,
  fitNodeSize,
  type Shape,
  type Page,
  type ShapeData,
  type FNode,
  type EdgeSemantic,
  type EdgeMeta,
} from "../../model";
import { glyphs } from "../nodes/CustomShapeNode";

export const swatches = [
  "#ffffff",
  "#e4e8ef",
  "#dbeafe",
  "#e0f2fe",
  "#e5f5ec",
  "#fff4d8",
  "#fae8ff",
  "#ffe4e6",
];

type Settings = { grid: number; snap: boolean; dots: boolean; map: boolean };

export function Section({
  title,
  badge,
  defaultOpen = true,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="ins-section">
      <h4 className="section-kicker">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="section-kicker-left">
            <span>{title}</span>
            {badge !== undefined && badge !== null && badge !== "" && (
              <span className="section-badge">{badge}</span>
            )}
          </span>
          <ChevronDown size={13} className="section-chevron" />
        </button>
      </h4>
      <div id={id} hidden={!expanded}>
        {children}
      </div>
    </section>
  );
}

function SegmentedToggle({
  options,
  value,
  disabled,
  ariaLabel,
  onChange,
}: {
  options: { value: string; label: string }[];
  value: string;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (val: string) => void;
}) {
  return (
    <div className="ins-segmented" role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          disabled={disabled}
          className={value === opt.value ? "active" : ""}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

const EDGE_PRESETS: [string, EdgeSemantic][] = [
  ["200 OK", "success"],
  ["4xx / 5xx", "error"],
  ["Yes", "success"],
  ["No", "error"],
  ["Pass", "success"],
  ["NG / Fail", "error"],
  ["Webhook", "async"],
  ["Signal ON", "signal"],
  ["Retry", "default"],
  ["Timeout", "error"],
];

const STATUS_OPTIONS = ["Ready", "Live", "Draft", "Testing", "Fault"];

function samplePayloadFor(shape: Shape): string {
  if (shape === "machine" || shape === "io") {
    return JSON.stringify(
      {
        plcId: "PLC_LINE_01",
        register: "DB10.DBD4",
        signal: "PART_CLAMPED",
        cycleMs: 120,
      },
      null,
      2,
    );
  }
  if (shape === "event" || shape === "queue") {
    return JSON.stringify(
      {
        event: "order.dispatched",
        timestamp: "2026-12-10T11:15:00Z",
        traceId: "evt_98a12f",
        data: { orderId: "ORD-1042", status: "READY" },
      },
      null,
      2,
    );
  }
  return JSON.stringify(
    {
      requestId: "req_2026_01",
      partnerCode: "SAP_MES",
      payload: {
        workOrder: "WO-8821",
        quantity: 120,
        priority: "HIGH",
      },
    },
    null,
    2,
  );
}

export default function PropertiesInspector({
  page,
  settings,
  configure,
  onCollapse,
  onDuplicate,
}: {
  page: Page;
  settings: Settings;
  configure: (x: Partial<Settings>) => void;
  onCollapse?: () => void;
  onDuplicate?: () => void;
}) {
  const s = useFlowStore();
  const { message } = AntApp.useApp();
  const selectedNodes = page.nodes.filter((nd) => s.selected.includes(nd.id));
  const isMulti = selectedNodes.length > 1;
  const n = selectedNodes.length === 1 ? selectedNodes[0] : undefined;
  const e = page.edges.find((ed) => ed.id === s.edgeId);

  const locked = isMulti
    ? selectedNodes.every(
        (nd) => page.layers.find((l) => l.id === nd.data.layer)?.locked,
      )
    : page.layers.find((l) => l.id === n?.data.layer)?.locked;

  const update = (fn: (node: FNode) => void) =>
    s.pageEdit((p) => {
      const target = p.nodes.find((x) => x.id === n?.id);
      if (target) fn(target);
    });

  const updateSelected = (fn: (node: FNode) => void) =>
    s.pageEdit((p) => {
      const lockedLayers = new Set(
        p.layers.filter((l) => l.locked).map((l) => l.id),
      );
      for (const target of p.nodes) {
        if (
          s.selected.includes(target.id) &&
          !lockedLayers.has(target.data.layer)
        ) {
          fn(target);
        }
      }
    });

  const data = (patch: Partial<ShapeData>) =>
    update((target) => Object.assign(target.data, patch));

  const setMetaKey = (key: string, val: string) =>
    update((target) => {
      const idx = target.data.metadata.findIndex(
        (m) => m.key.trim().toLowerCase() === key.toLowerCase(),
      );
      if (!val.trim()) {
        if (idx >= 0) target.data.metadata.splice(idx, 1);
      } else if (idx >= 0) {
        target.data.metadata[idx].value = val;
      } else {
        target.data.metadata.push({ key, value: val });
      }
    });

  const getMetaKey = (key: string) =>
    n?.data.metadata.find(
      (m) => m.key.trim().toLowerCase() === key.toLowerCase(),
    )?.value ?? "";

  const changeEdge = (patch: object) =>
    s.pageEdit((p) => {
      const target = p.edges.find((a) => a.id === e?.id);
      if (target) Object.assign(target, patch);
    });

  const reverseEdge = () => {
    if (!e) return;
    s.pageEdit((p) => {
      const target = p.edges.find((a) => a.id === e.id);
      if (!target) return;
      const oldSource = target.source;
      const oldSourceHandle = target.sourceHandle;
      target.source = target.target;
      target.target = oldSource;
      target.sourceHandle = target.targetHandle;
      target.targetHandle = oldSourceHandle;
    });
  };

  const Icon = n ? glyphs[n.data.shape] : Square;
  const sourceNode = e ? page.nodes.find((nd) => nd.id === e.source) : undefined;
  const targetNode = e ? page.nodes.find((nd) => nd.id === e.target) : undefined;
  const edgeMeta = (e?.data ?? {}) as EdgeMeta;

  const payloadRaw = n?.data.payload?.trim() ?? "";
  let payloadState: "empty" | "valid" | "invalid" = "empty";
  if (payloadRaw) {
    try {
      JSON.parse(payloadRaw);
      payloadState = "valid";
    } catch {
      payloadState = "invalid";
    }
  }

  const selectionTag = isMulti
    ? `${selectedNodes.length} blocks`
    : n
      ? "Block"
      : e
        ? "Wire"
        : "Canvas";

  return (
    <Layout.Sider width={300} theme="light" className="inspector">
      <div className="pane-heading">
        <span className="pane-title-group">
          <span className="pane-title">Inspector</span>
          <span className="pane-context-pill">{selectionTag}</span>
        </span>
        {onCollapse ? (
          <Tooltip title="Collapse inspector">
            <button
              type="button"
              aria-label="Collapse inspector"
              onClick={onCollapse}
            >
              <PanelRightClose size={16} />
            </button>
          </Tooltip>
        ) : (
          <SlidersHorizontal size={15} />
        )}
      </div>

      {isMulti && (
        <div className="ins-identity">
          <div
            className="identity-icon"
            style={{ background: "var(--bg-accent)", color: "#2563eb" }}
          >
            <Layers3 size={17} />
          </div>
          <div className="identity-copy">
            <strong>{selectedNodes.length} blocks selected</strong>
            <small>Batch editing mode</small>
          </div>
          <div className="identity-actions">
            {onDuplicate && (
              <Tooltip title="Duplicate selected (Ctrl D)">
                <button
                  type="button"
                  disabled={!!locked}
                  aria-label="Duplicate selected"
                  onClick={onDuplicate}
                >
                  <Copy size={14} />
                </button>
              </Tooltip>
            )}
            <Tooltip title="Delete selected (Del)">
              <button
                type="button"
                className="danger"
                disabled={!!locked}
                aria-label="Delete selected"
                onClick={removeSelection}
              >
                <Trash2 size={14} />
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      {!isMulti && n && (
        <div className="ins-identity">
          <div
            className="identity-icon"
            style={{
              background: n.data.fill,
              color: n.data.stroke,
              borderColor: n.data.stroke + "44",
            }}
          >
            <Icon size={18} />
          </div>
          <div className="identity-copy">
            <strong title={n.data.label || names[n.data.shape]}>
              {n.data.label?.trim() || names[n.data.shape]}
            </strong>
            <small>
              {locked ? (
                <span className="locked-note">
                  <Lock size={10} /> Layer locked
                </span>
              ) : (
                <span className="identity-sub">
                  <span>{names[n.data.shape]}</span>
                  {n.data.protocol && (
                    <span className="identity-proto">{n.data.protocol}</span>
                  )}
                </span>
              )}
            </small>
          </div>
          <div className="identity-actions">
            {onDuplicate && (
              <Tooltip title="Duplicate (Ctrl D)">
                <button
                  type="button"
                  disabled={!!locked}
                  aria-label="Duplicate shape"
                  onClick={onDuplicate}
                >
                  <Copy size={14} />
                </button>
              </Tooltip>
            )}
            <Tooltip title="Delete (Del)">
              <button
                type="button"
                className="danger"
                disabled={!!locked}
                aria-label="Delete shape"
                onClick={removeSelection}
              >
                <Trash2 size={14} />
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      {!isMulti && !n && e && (
        <div className="ins-identity">
          <div
            className="identity-icon"
            style={{ background: "var(--bg-accent)", color: "#2563eb" }}
          >
            <GitCommitHorizontal size={17} />
          </div>
          <div className="identity-copy">
            <strong>Connection Wire</strong>
            <small
              title={`${sourceNode?.data.label ?? ""} → ${targetNode?.data.label ?? ""}`}
            >
              {sourceNode?.data.label || "Source"}{" "}
              {edgeMeta.bidirectional ? "↔" : "→"}{" "}
              {targetNode?.data.label || "Target"}
            </small>
          </div>
          <div className="identity-actions">
            <Tooltip title="Reverse direction">
              <button
                type="button"
                aria-label="Reverse connection"
                onClick={reverseEdge}
              >
                <ArrowLeftRight size={14} />
              </button>
            </Tooltip>
            <Tooltip title="Delete connection (Del)">
              <button
                type="button"
                className="danger"
                aria-label="Delete connection"
                onClick={removeSelection}
              >
                <Trash2 size={14} />
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      <Form
        layout="vertical"
        size="small"
        className="ins-form"
        disabled={!!locked}
      >
        {isMulti ? (
          <>
            <Section title="Batch appearance">
              <div className="field-row">
                <span>Fill color</span>
                <ColorPicker
                  value={selectedNodes[0].data.fill}
                  showText={(c) => c.toHexString().toUpperCase()}
                  onChangeComplete={(c) =>
                    updateSelected((nd) => (nd.data.fill = c.toHexString()))
                  }
                />
              </div>
              <div className="swatches">
                {swatches.map((c) => (
                  <button
                    type="button"
                    key={c}
                    aria-label={"Fill " + c}
                    disabled={!!locked}
                    style={{ background: c }}
                    onClick={() => updateSelected((nd) => (nd.data.fill = c))}
                  />
                ))}
              </div>
              <div className="field-row">
                <span>Border style</span>
                <SegmentedToggle
                  ariaLabel="Batch border style"
                  disabled={!!locked}
                  value={selectedNodes[0].data.dashed ? "Dashed" : "Solid"}
                  options={[
                    { value: "Solid", label: "Solid" },
                    { value: "Dashed", label: "Dashed" },
                  ]}
                  onChange={(v) =>
                    updateSelected((nd) => (nd.data.dashed = v === "Dashed"))
                  }
                />
              </div>
              <div className="field-row">
                <span>Font size</span>
                <InputNumber
                  aria-label="Batch font size"
                  prefix={<CaseSensitive size={14} />}
                  suffix="px"
                  min={8}
                  max={64}
                  value={selectedNodes[0].data.fontSize}
                  onChange={(v) =>
                    v && updateSelected((nd) => (nd.data.fontSize = v))
                  }
                />
              </div>
            </Section>
            <Section title="Move to layer">
              <Select
                style={{ width: "100%" }}
                prefix={<Layers3 size={14} />}
                value={selectedNodes[0].data.layer}
                options={page.layers.map((l) => ({
                  value: l.id,
                  label: l.name,
                }))}
                onChange={(layer) =>
                  updateSelected((nd) => (nd.data.layer = layer))
                }
              />
            </Section>
          </>
        ) : n ? (
          <>
            <Section title="Block content">
              <Form.Item label="Title / Action label">
                <Input.TextArea
                  autoSize={{ minRows: 1, maxRows: 4 }}
                  value={n.data.label}
                  onChange={(ev) =>
                    update((target) => {
                      target.data.label = ev.target.value;
                      fitNodeSize(target);
                    })
                  }
                />
              </Form.Item>
              <div className="field-row">
                <span>Block type</span>
                <Select
                  aria-label="Shape type"
                  value={n.data.shape}
                  options={shapes.map((sh) => ({
                    value: sh,
                    label: names[sh],
                  }))}
                  onChange={(nextShape: Shape) =>
                    update((target) => {
                      const prevDefault = colors[target.data.shape];
                      const nextDefault = colors[nextShape];
                      const usingDefaultColors =
                        target.data.fill.toLowerCase() ===
                          prevDefault[0].toLowerCase() &&
                        target.data.stroke.toLowerCase() ===
                          prevDefault[1].toLowerCase();
                      target.data.shape = nextShape;
                      if (usingDefaultColors) {
                        target.data.fill = nextDefault[0];
                        target.data.stroke = nextDefault[1];
                      }
                      const [dw, dh] = defaultDimensions(nextShape);
                      if (nextShape === "group") {
                        target.data.dashed = true;
                        target.width = Math.max(target.width ?? 176, dw);
                        target.height = Math.max(target.height ?? 56, dh);
                      } else {
                        target.data.dashed = nextShape === "external";
                        target.width = Math.max(target.width ?? 176, dw);
                        target.height = Math.max(target.height ?? 56, dh);
                      }
                      fitNodeSize(target);
                    })
                  }
                />
              </div>
              {n.data.shape === "module" && (
                <Form.Item label="Drill-down linked page" style={{ marginTop: 10 }}>
                  <Select
                    allowClear
                    placeholder="Select sub-flow page…"
                    value={n.data.linkedPage}
                    options={s.doc.pages
                      .filter((p) => p.id !== page.id)
                      .map((p) => ({ label: p.name, value: p.id }))}
                    onChange={(v) => data({ linkedPage: v })}
                  />
                </Form.Item>
              )}
            </Section>

            <Section title="Automation & API spec" badge={n.data.protocol || undefined}>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Protocol / Method</span>
                <AutoComplete
                  allowClear
                  placeholder="POST, OPC-UA…"
                  value={n.data.protocol ?? ""}
                  options={PROTOCOL_OPTIONS.map((p) => ({ value: p }))}
                  onChange={(val) => data({ protocol: val.toUpperCase() })}
                />
              </div>
              <Form.Item
                label={
                  n.data.shape === "machine" || n.data.shape === "io"
                    ? "PLC Address / Register / Device"
                    : n.data.shape === "group"
                      ? "Network / Zone subtitle"
                      : "Endpoint URL / Topic / Target"
                }
              >
                <Input
                  className="mono-input"
                  allowClear
                  placeholder={
                    n.data.shape === "machine" || n.data.shape === "io"
                      ? "e.g. PLC-01 · DB10.W0"
                      : "e.g. /api/v1/partner/orders"
                  }
                  value={n.data.endpoint ?? ""}
                  onChange={(ev) =>
                    update((target) => {
                      target.data.endpoint = ev.target.value;
                      fitNodeSize(target);
                    })
                  }
                />
              </Form.Item>

              <div className="spec-two-col">
                <Form.Item label="System / Owner">
                  <Input
                    placeholder="e.g. SAP, Line-A"
                    value={getMetaKey("owner")}
                    onChange={(ev) => setMetaKey("owner", ev.target.value)}
                  />
                </Form.Item>
                <Form.Item label="SLA / Cycle">
                  <Input
                    placeholder="e.g. 150ms · 3x"
                    value={n.data.sla ?? ""}
                    onChange={(ev) => data({ sla: ev.target.value })}
                  />
                </Form.Item>
              </div>

              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Status badge</span>
                <Select
                  allowClear
                  placeholder="None"
                  value={getMetaKey("status") || undefined}
                  options={STATUS_OPTIONS.map((st) => ({ value: st }))}
                  onChange={(val) => setMetaKey("status", val ?? "")}
                />
              </div>

              {n.data.shape !== "group" && (
                <Form.Item
                  className="payload-form-item"
                  label={
                    <span className="payload-label-row">
                      <span className="payload-label-title">
                        <span>Payload JSON</span>
                        {payloadState === "valid" && (
                          <span className="json-dot valid" title="Valid JSON" />
                        )}
                        {payloadState === "invalid" && (
                          <span className="json-dot invalid" title="Invalid JSON syntax" />
                        )}
                      </span>
                      <span className="payload-actions">
                        <button
                          type="button"
                          title="Insert sample JSON spec"
                          onClick={() =>
                            data({ payload: samplePayloadFor(n.data.shape) })
                          }
                        >
                          <Wand2 size={11} /> Sample
                        </button>
                        <button
                          type="button"
                          title="Format JSON"
                          onClick={() => {
                            const raw = n.data.payload?.trim();
                            if (!raw) return;
                            try {
                              data({
                                payload: JSON.stringify(
                                  JSON.parse(raw),
                                  null,
                                  2,
                                ),
                              });
                            } catch {
                              message.warning("Invalid JSON syntax");
                            }
                          }}
                        >
                          <Braces size={11} /> Format
                        </button>
                      </span>
                    </span>
                  }
                >
                  <Input.TextArea
                    className={`mono-textarea${payloadState === "invalid" ? " is-invalid" : ""}`}
                    spellCheck={false}
                    autoSize={{ minRows: 3, maxRows: 8 }}
                    placeholder='{"orderId": "1024", "signal": "READY"}'
                    value={n.data.payload ?? ""}
                    onChange={(ev) => data({ payload: ev.target.value })}
                  />
                </Form.Item>
              )}
            </Section>

            <Section title="Appearance">
              <div className="field-row">
                <span>Fill color</span>
                <ColorPicker
                  value={n.data.fill}
                  showText={(c) => c.toHexString().toUpperCase()}
                  onChangeComplete={(c) => data({ fill: c.toHexString() })}
                />
              </div>
              <div className="swatches">
                {swatches.map((c) => (
                  <button
                    type="button"
                    key={c}
                    aria-label={"Fill " + c}
                    title={c.toUpperCase()}
                    disabled={!!locked}
                    className={n.data.fill.toLowerCase() === c ? "picked" : ""}
                    style={{ background: c }}
                    onClick={() => data({ fill: c })}
                  />
                ))}
              </div>
              <div className="field-row">
                <span>Border color</span>
                <ColorPicker
                  value={n.data.stroke}
                  showText={(c) => c.toHexString().toUpperCase()}
                  onChangeComplete={(c) => data({ stroke: c.toHexString() })}
                />
              </div>
              <div className="field-row">
                <span>Border style</span>
                <SegmentedToggle
                  ariaLabel="Border style"
                  disabled={!!locked}
                  value={n.data.dashed ? "Dashed" : "Solid"}
                  options={[
                    { value: "Solid", label: "Solid" },
                    { value: "Dashed", label: "Dashed" },
                  ]}
                  onChange={(v) => data({ dashed: v === "Dashed" })}
                />
              </div>
              <div className="field-row">
                <span>Font size</span>
                <InputNumber
                  aria-label="Font size"
                  prefix={<CaseSensitive size={14} />}
                  suffix="px"
                  min={8}
                  max={64}
                  value={n.data.fontSize}
                  onChange={(v) =>
                    v &&
                    update((target) => {
                      target.data.fontSize = v;
                      fitNodeSize(target);
                    })
                  }
                />
              </div>
            </Section>

            <Section
              title="Geometry & layer"
              badge={`${Math.round(n.width ?? 176)}×${Math.round(n.height ?? 56)}`}
              defaultOpen={false}
            >
              <div className="position-grid" style={{ marginBottom: 10 }}>
                {(["X", "Y", "W", "H"] as const).map((k, i) => (
                  <InputNumber
                    key={k}
                    aria-label={k}
                    prefix={<b>{k}</b>}
                    value={Math.round(
                      [
                        n.position.x,
                        n.position.y,
                        n.width ?? 176,
                        n.height ?? 56,
                      ][i],
                    )}
                    min={i > 1 ? 24 : undefined}
                    onChange={(v) => {
                      if (v !== null)
                        update((target) => {
                          if (k === "X") target.position.x = v;
                          if (k === "Y") target.position.y = v;
                          if (k === "W") target.width = v;
                          if (k === "H") target.height = v;
                        });
                    }}
                  />
                ))}
              </div>
              <Select
                style={{ width: "100%" }}
                prefix={<Layers3 size={14} />}
                value={n.data.layer}
                options={page.layers.map((l) => ({
                  value: l.id,
                  label: l.name,
                }))}
                onChange={(layer) => data({ layer })}
              />
            </Section>

            <Section
              title="Extra metadata tags"
              badge={n.data.metadata.length > 0 ? n.data.metadata.length : undefined}
              defaultOpen={n.data.metadata.length > 0}
            >
              <Form.List name="metadata">
                {() => (
                  <>
                    {n.data.metadata.map((m, i) => (
                      <div className="meta-row" key={i}>
                        {(["key", "value"] as const).map((k) => (
                          <Input
                            key={k}
                            aria-label={"Metadata " + k}
                            placeholder={
                              k === "key" ? "key (e.g. auth)" : "value"
                            }
                            value={m[k]}
                            onChange={(ev) =>
                              update((target) => {
                                target.data.metadata[i][k] = ev.target.value;
                              })
                            }
                          />
                        ))}
                        <button
                          type="button"
                          disabled={!!locked}
                          aria-label="Remove property"
                          onClick={() =>
                            update((target) =>
                              target.data.metadata.splice(i, 1),
                            )
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                    <Button
                      type="dashed"
                      block
                      icon={<Plus size={13} />}
                      onClick={() =>
                        data({
                          metadata: [
                            ...n.data.metadata,
                            { key: "", value: "" },
                          ],
                        })
                      }
                    >
                      Add custom tag
                    </Button>
                  </>
                )}
              </Form.List>
            </Section>
          </>
        ) : e ? (
          <>
            <Section title="Signal & API wire semantics">
              <Form.Item label="Connection type">
                <Select
                  value={edgeMeta.semantic ?? "default"}
                  options={(Object.keys(EDGE_SEMANTICS) as EdgeSemantic[]).map(
                    (k) => ({
                      value: k,
                      label: EDGE_SEMANTICS[k].label,
                    }),
                  )}
                  onChange={(sem: EdgeSemantic) =>
                    s.pageEdit((pg) => {
                      const target = pg.edges.find((a) => a.id === e.id);
                      if (target) applyEdgeSemantic(target, sem);
                    })
                  }
                />
              </Form.Item>
              <Form.Item label="Label / HTTP status / Signal">
                <Input
                  placeholder="e.g. 200 OK, Webhook, Signal ON…"
                  value={String(e.label ?? "")}
                  onChange={(x) => changeEdge({ label: x.target.value })}
                />
              </Form.Item>
              <div className="preset-chips">
                {EDGE_PRESETS.map(([preset, sem]) => (
                  <button
                    type="button"
                    key={preset}
                    className={
                      String(e.label ?? "") === preset ? "chip active" : "chip"
                    }
                    onClick={() =>
                      s.pageEdit((pg) => {
                        const target = pg.edges.find((a) => a.id === e.id);
                        if (!target) return;
                        const clearing = String(target.label ?? "") === preset;
                        target.label = clearing ? "" : preset;
                        applyEdgeSemantic(
                          target,
                          clearing ? "default" : sem,
                        );
                      })
                    }
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Two-way sync (↔)</span>
                <Switch
                  checked={!!edgeMeta.bidirectional}
                  onChange={(bidi) =>
                    s.pageEdit((pg) => {
                      const target = pg.edges.find((a) => a.id === e.id);
                      if (target)
                        applyEdgeSemantic(
                          target,
                          edgeMeta.semantic ?? "default",
                          bidi,
                        );
                    })
                  }
                />
              </div>
              <Form.Item label="Wire routing">
                <Select
                  value={e.type ?? "smoothstep"}
                  options={["smoothstep", "straight", "default"].map(
                    (value, i) => ({
                      value,
                      label: ["Orthogonal (SmoothStep)", "Straight", "Curved (Bezier)"][i],
                    }),
                  )}
                  onChange={(type) => changeEdge({ type })}
                />
              </Form.Item>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Line style</span>
                <SegmentedToggle
                  ariaLabel="Line style"
                  value={e.style?.strokeDasharray ? "Dashed" : "Solid"}
                  options={[
                    { value: "Solid", label: "Solid" },
                    { value: "Dashed", label: "Dashed" },
                  ]}
                  onChange={(v) =>
                    changeEdge({
                      style: {
                        ...e.style,
                        strokeDasharray: v === "Dashed" ? "5 4" : undefined,
                      },
                    })
                  }
                />
              </div>
              <div className="field-row">
                <span>Animated packet stream</span>
                <Switch
                  checked={!!e.animated}
                  onChange={(animated) => changeEdge({ animated })}
                />
              </div>
            </Section>
          </>
        ) : (
          <>
            <Section title="Canvas preferences">
              <div className="field-row">
                <span>Grid size</span>
                <InputNumber
                  min={4}
                  max={100}
                  suffix="px"
                  value={settings.grid}
                  onChange={(v) => configure({ grid: v ?? 16 })}
                />
              </div>
              {(["snap", "dots", "map"] as const).map((k, i) => (
                <div key={k} className="field-row">
                  <span>{["Snap to grid", "Background grid", "Minimap"][i]}</span>
                  <Switch
                    checked={settings[k]}
                    onChange={(v) => configure({ [k]: v })}
                  />
                </div>
              ))}
            </Section>
            <Section title="Diagram overview">
              <div className="stats-grid">
                <div className="stat-box">
                  <strong>
                    {page.nodes.filter((nd) => nd.data.shape !== "group").length}
                  </strong>
                  <span>Blocks</span>
                </div>
                <div className="stat-box">
                  <strong>{page.edges.length}</strong>
                  <span>Wires</span>
                </div>
                <div className="stat-box">
                  <strong>
                    {page.nodes.filter((nd) => nd.data.shape === "group").length}
                  </strong>
                  <span>Zones</span>
                </div>
                <div className="stat-box">
                  <strong>{s.doc.pages.length}</strong>
                  <span>{s.doc.pages.length === 1 ? "Page" : "Pages"}</span>
                </div>
              </div>
            </Section>
          </>
        )}
      </Form>
    </Layout.Sider>
  );
}
