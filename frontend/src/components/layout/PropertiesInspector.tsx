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
} from "antd";
import {
  SlidersHorizontal,
  ChevronDown,
  Plus,
  Trash2,
  Layers3,
  Square,
  CaseSensitive,
} from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";
import { names, type Page, type ShapeData, type FNode } from "../../model";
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
export default function PropertiesInspector({
  page,
  settings,
  configure,
}: {
  page: Page;
  settings: Settings;
  configure: (x: Partial<Settings>) => void;
}) {
  const s = useFlowStore(),
    n = page.nodes.find((n) => n.id === s.selected[0]),
    e = page.edges.find((e) => e.id === s.edgeId),
    locked = page.layers.find((l) => l.id === n?.data.layer)?.locked;
  const update = (fn: (n: FNode) => void) =>
    s.pageEdit((p) => {
      const target = p.nodes.find((x) => x.id === n?.id);
      if (target) fn(target);
    });
  const data = (patch: Partial<ShapeData>) =>
    update((n) => Object.assign(n.data, patch));
  const changeEdge = (patch: object) =>
    s.pageEdit((p) =>
      Object.assign(p.edges.find((a) => a.id === e?.id)!, patch),
    );
  const Icon = n ? glyphs[n.data.shape] : Square;
  return (
    <Layout.Sider width={280} theme="light" className="inspector">
      <div className="pane-heading">
        Inspector
        <SlidersHorizontal size={15} />
      </div>
      <Form
        layout="vertical"
        size="small"
        className="ins-form"
        disabled={!!locked}
      >
        {n ? (
          <>
            <div className="ins-identity">
              <div
                className="identity-icon"
                style={{ background: n.data.fill, color: n.data.stroke }}
              >
                <Icon size={20} />
              </div>
              <div>
                <strong>{names[n.data.shape]}</strong>
                <small>Selected shape</small>
              </div>
            </div>
            <Section title="Content">
              <Form.Item label="Label">
                <Input
                  value={n.data.label}
                  onChange={(e) => data({ label: e.target.value })}
                />
              </Form.Item>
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
                <Form.Item label="Linked page">
                  <Select
                    allowClear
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
                    disabled={locked}
                    className={n.data.fill.toLowerCase() === c ? "picked" : ""}
                    style={{ background: c }}
                    onClick={() => data({ fill: c })}
                  />
                ))}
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
                        update((n) => {
                          if (k === "X") n.position.x = v;
                          if (k === "Y") n.position.y = v;
                          if (k === "W") n.width = v;
                          if (k === "H") n.height = v;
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
                            placeholder={k}
                            value={m[k]}
                            onChange={(e) =>
                              update((n) => {
                                n.data.metadata[i][k] = e.target.value;
                              })
                            }
                          />
                        ))}
                        <button
                          type="button"
                          disabled={locked}
                          aria-label="Remove property"
                          onClick={() =>
                            update((n) => n.data.metadata.splice(i, 1))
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
          <Section title="Connection">
            <Form.Item label="Label">
              <Input
                value={String(e.label ?? "")}
                onChange={(x) => changeEdge({ label: x.target.value })}
              />
            </Form.Item>
            <Form.Item label="Routing">
              <Select
                value={e.type}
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
              Animated flow
              <Switch
                checked={e.animated}
                onChange={(animated) => changeEdge({ animated })}
              />
            </div>
          </Section>
        ) : (
          <>
            <Section title="Canvas">
              <div className="field-row">
                Grid size
                <InputNumber
                  min={4}
                  max={100}
                  value={settings.grid}
                  onChange={(v) => configure({ grid: v ?? 16 })}
                />
              </div>
              {(["snap", "dots", "map"] as const).map((k, i) => (
                <div key={k} className="field-row">
                  {["Snap to grid", "Background grid", "Minimap"][i]}
                  <Switch
                    checked={settings[k]}
                    onChange={(v) => configure({ [k]: v })}
                  />
                </div>
              ))}
            </Section>
            <Section title="Diagram statistics">
              {[
                page.nodes.length + " shapes",
                page.edges.length + " connections",
                s.doc.pages.length + " pages",
              ].map((v) => (
                <p key={v}>{v}</p>
              ))}
            </Section>
          </>
        )}
      </Form>
    </Layout.Sider>
  );
}
