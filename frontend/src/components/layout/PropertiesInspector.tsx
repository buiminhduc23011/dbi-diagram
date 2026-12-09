import { useId, useState } from "react";
import {
  Layout,
  Form,
  Input,
  InputNumber,
  Select,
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
  Network,
  Scan,
  Lock,
} from "lucide-react";
import { useFlowStore, removeSelection } from "../../store/useFlowStore";
import {
  shapes,
  names,
  colors,
  type Shape,
  type Page,
  type ShapeData,
  type FNode,
} from "../../model";
import { glyphs } from "../nodes/CustomShapeNode";

export const swatches = [
  "#ffffff",
  "#e4e8ef",
  "#eaf1ff",
  "#e5f5ec",
  "#fff4d8",
  "#fae5eb",
];

type Settings = { grid: number; snap: boolean; dots: boolean; map: boolean };

export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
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
          {title}
          <ChevronDown size={13} />
        </button>
      </h4>
      <div id={id} hidden={!expanded}>
        {children}
      </div>
    </section>
  );
}

const EDGE_PRESETS = ["Yes", "No", "Approved", "Rejected", "Error"];

export default function PropertiesInspector({
  page,
  settings,
  configure,
  onCollapse,
  onDuplicate,
  onAutoLayout,
  onFitView,
}: {
  page: Page;
  settings: Settings;
  configure: (x: Partial<Settings>) => void;
  onCollapse?: () => void;
  onDuplicate?: () => void;
  onAutoLayout?: (dir: "TB" | "LR") => void;
  onFitView?: () => void;
}) {
  const s = useFlowStore();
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
        if (s.selected.includes(target.id) && !lockedLayers.has(target.data.layer)) {
          fn(target);
        }
      }
    });

  const data = (patch: Partial<ShapeData>) =>
    update((target) => Object.assign(target.data, patch));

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

  return (
    <Layout.Sider width={284} theme="light" className="inspector">
      <div className="pane-heading">
        <span>Inspector</span>
        {onCollapse ? (
          <button
            type="button"
            title="Collapse inspector"
            aria-label="Collapse inspector"
            onClick={onCollapse}
          >
            <PanelRightClose size={16} />
          </button>
        ) : (
          <SlidersHorizontal size={15} />
        )}
      </div>
      <Form
        layout="vertical"
        size="small"
        className="ins-form"
        disabled={!!locked}
      >
        {isMulti ? (
          <>
            <div className="ins-identity">
              <div
                className="identity-icon"
                style={{ background: "#eef3ff", color: "#2563eb" }}
              >
                <Layers3 size={18} />
              </div>
              <div className="identity-copy">
                <strong>{selectedNodes.length} shapes selected</strong>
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
                <span>Font size</span>
                <InputNumber
                  aria-label="Batch font size"
                  prefix={<CaseSensitive size={15} />}
                  suffix="px"
                  min={8}
                  max={64}
                  value={selectedNodes[0].data.fontSize}
                  onChange={(v) =>
                    v && updateSelected((nd) => (nd.data.fontSize = v))
                  }
                />
              </div>
              <div className="field-row">
                <span>Border style</span>
                <Select
                  aria-label="Batch border style"
                  value={selectedNodes[0].data.dashed ? "Dashed" : "Solid"}
                  options={["Solid", "Dashed"].map((v) => ({ value: v }))}
                  onChange={(v) =>
                    updateSelected((nd) => (nd.data.dashed = v === "Dashed"))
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
            <div className="ins-identity">
              <div
                className="identity-icon"
                style={{ background: n.data.fill, color: n.data.stroke }}
              >
                <Icon size={19} />
              </div>
              <div className="identity-copy">
                <strong>{names[n.data.shape]}</strong>
                <small>
                  {locked ? (
                    <span className="locked-note">
                      <Lock size={10} /> Layer locked
                    </span>
                  ) : (
                    "Selected shape"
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
            <Section title="Content">
              <Form.Item label="Label">
                <Input
                  value={n.data.label}
                  onChange={(ev) => data({ label: ev.target.value })}
                />
              </Form.Item>
              <div className="field-row" style={{ marginBottom: 8 }}>
                <span>Shape type</span>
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
                      if (nextShape === "group") {
                        target.data.dashed = true;
                        target.width = Math.max(target.width ?? 172, 280);
                        target.height = Math.max(target.height ?? 54, 150);
                      } else if (nextShape === "decision") {
                        target.width = Math.max(target.width ?? 172, 186);
                        target.height = Math.max(target.height ?? 54, 88);
                      }
                    })
                  }
                />
              </div>
              <div className="field-row">
                <span>Font size</span>
                <InputNumber
                  aria-label="Font size"
                  prefix={<CaseSensitive size={15} />}
                  suffix="px"
                  min={8}
                  max={64}
                  value={n.data.fontSize}
                  onChange={(v) => v && data({ fontSize: v })}
                />
              </div>
              {n.data.shape === "module" && (
                <Form.Item label="Linked page" style={{ marginTop: 10 }}>
                  <Select
                    allowClear
                    placeholder="Select page for drill-down…"
                    value={n.data.linkedPage}
                    options={s.doc.pages
                      .filter((p) => p.id !== page.id)
                      .map((p) => ({ label: p.name, value: p.id }))}
                    onChange={(v) => data({ linkedPage: v })}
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
                <Select
                  aria-label="Border style"
                  value={n.data.dashed ? "Dashed" : "Solid"}
                  options={["Solid", "Dashed"].map((v) => ({ value: v }))}
                  onChange={(v) => data({ dashed: v === "Dashed" })}
                />
              </div>
            </Section>
            <Section title="Position & size">
              <div className="position-grid">
                {(["X", "Y", "W", "H"] as const).map((k, i) => (
                  <InputNumber
                    key={k}
                    aria-label={k}
                    prefix={<b>{k}</b>}
                    value={Math.round(
                      [
                        n.position.x,
                        n.position.y,
                        n.width ?? 172,
                        n.height ?? 54,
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
            </Section>
            <Section title="Layer">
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
            <Section title="Custom metadata">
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
                              k === "key" ? "key (e.g. status)" : "value"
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
                      Add property
                    </Button>
                  </>
                )}
              </Form.List>
            </Section>
          </>
        ) : e ? (
          <>
            <div className="ins-identity">
              <div
                className="identity-icon"
                style={{ background: "#eef3ff", color: "#2563eb" }}
              >
                <GitCommitHorizontal size={18} />
              </div>
              <div className="identity-copy">
                <strong>Connection</strong>
                <small title={`${sourceNode?.data.label ?? ""} → ${targetNode?.data.label ?? ""}`}>
                  {sourceNode?.data.label || "Source"} →{" "}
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
            <Section title="Connection properties">
              <Form.Item label="Branch / edge label">
                <Input
                  placeholder="Optional label (e.g. Yes, No)…"
                  value={String(e.label ?? "")}
                  onChange={(x) => changeEdge({ label: x.target.value })}
                />
              </Form.Item>
              <div className="preset-chips">
                {EDGE_PRESETS.map((preset) => (
                  <button
                    type="button"
                    key={preset}
                    className={
                      String(e.label ?? "") === preset ? "chip active" : "chip"
                    }
                    onClick={() =>
                      changeEdge({
                        label: String(e.label ?? "") === preset ? "" : preset,
                      })
                    }
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <Form.Item label="Routing">
                <Select
                  value={e.type ?? "smoothstep"}
                  options={["smoothstep", "straight", "default"].map(
                    (value, i) => ({
                      value,
                      label: ["SmoothStep", "Straight", "Bezier"][i],
                    }),
                  )}
                  onChange={(type) => changeEdge({ type })}
                />
              </Form.Item>
              <Form.Item label="Line style">
                <Select
                  value={e.style?.strokeDasharray ? "Dashed" : "Solid"}
                  options={[{ value: "Dashed" }, { value: "Solid" }]}
                  onChange={(v) =>
                    changeEdge({
                      style: {
                        ...e.style,
                        strokeDasharray: v === "Dashed" ? "5 4" : undefined,
                      },
                    })
                  }
                />
              </Form.Item>
              <div className="field-row">
                <span>Animated flow</span>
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
            {(onAutoLayout || onFitView) && (
              <Section title="Quick layout">
                <div className="quick-layout-btns">
                  {onAutoLayout && (
                    <>
                      <Button
                        size="small"
                        icon={<Network size={13} />}
                        onClick={() => onAutoLayout("TB")}
                      >
                        Vertical
                      </Button>
                      <Button
                        size="small"
                        icon={<Network size={13} />}
                        onClick={() => onAutoLayout("LR")}
                      >
                        Horizontal
                      </Button>
                    </>
                  )}
                  {onFitView && (
                    <Button
                      size="small"
                      icon={<Scan size={13} />}
                      onClick={onFitView}
                    >
                      Fit view
                    </Button>
                  )}
                </div>
              </Section>
            )}
            <Section title="Diagram statistics">
              <div className="stats-grid">
                <div className="stat-box">
                  <strong>{page.nodes.length}</strong>
                  <span>{page.nodes.length === 1 ? "Shape" : "Shapes"}</span>
                </div>
                <div className="stat-box">
                  <strong>{page.edges.length}</strong>
                  <span>
                    {page.edges.length === 1 ? "Connection" : "Connections"}
                  </span>
                </div>
                <div className="stat-box">
                  <strong>{page.layers.length}</strong>
                  <span>{page.layers.length === 1 ? "Layer" : "Layers"}</span>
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
