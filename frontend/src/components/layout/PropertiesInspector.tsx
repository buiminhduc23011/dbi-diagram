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
  isEdgeLocked,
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
      <h3 className="section-kicker">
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
      </h3>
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
  ["Có", "success"],
  ["Không", "error"],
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

  const locked = e
    ? isEdgeLocked(page, e)
    : isMulti
      ? selectedNodes.every(
          (nd) => page.layers.find((l) => l.id === nd.data.layer)?.locked,
        )
      : page.layers.find((l) => l.id === n?.data.layer)?.locked;

  const update = (fn: (node: FNode) => void) =>
    s.pageEdit((p) => {
      const target = p.nodes.find((x) => x.id === n?.id);
      if (target && !locked) fn(target);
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
      if (target && !isEdgeLocked(p, target)) Object.assign(target, patch);
    });

  const reverseEdge = () => {
    if (!e || locked) return;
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
  const sourceNode = e
    ? page.nodes.find((nd) => nd.id === e.source)
    : undefined;
  const targetNode = e
    ? page.nodes.find((nd) => nd.id === e.target)
    : undefined;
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
    ? `${selectedNodes.length} khối`
    : n
      ? "Khối"
      : e
        ? "Đường nối"
        : "Vùng vẽ";

  return (
    <Layout.Sider
      width={300}
      theme="light"
      className="inspector"
      aria-label="Thuộc tính"
    >
      <div className="pane-heading">
        <span className="pane-title-group">
          <span role="heading" aria-level={2} className="pane-title">
            Thuộc tính
          </span>
          <span className="pane-context-pill">{selectionTag}</span>
        </span>
        {onCollapse ? (
          <Tooltip title="Thu bảng thuộc tính">
            <button
              type="button"
              aria-label="Thu bảng thuộc tính"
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
            <strong>{selectedNodes.length} khối được chọn</strong>
            <small>Chỉnh sửa nhiều khối</small>
          </div>
          <div className="identity-actions">
            {onDuplicate && (
              <Tooltip title="Nhân bản vùng chọn (Ctrl D)">
                <button
                  type="button"
                  disabled={!!locked}
                  aria-label="Nhân bản vùng chọn"
                  onClick={onDuplicate}
                >
                  <Copy size={14} />
                </button>
              </Tooltip>
            )}
            <Tooltip title="Xóa vùng chọn (Del)">
              <button
                type="button"
                className="danger"
                disabled={!!locked}
                aria-label="Xóa vùng chọn"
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
                  <Lock size={10} /> Lớp đã khóa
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
              <Tooltip title="Nhân bản (Ctrl D)">
                <button
                  type="button"
                  disabled={!!locked}
                  aria-label="Nhân bản khối"
                  onClick={onDuplicate}
                >
                  <Copy size={14} />
                </button>
              </Tooltip>
            )}
            <Tooltip title="Xóa (Del)">
              <button
                type="button"
                className="danger"
                disabled={!!locked}
                aria-label="Xóa khối"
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
            <strong>Đường nối</strong>
            <small
              title={`${sourceNode?.data.label ?? ""} → ${targetNode?.data.label ?? ""}`}
            >
              {sourceNode?.data.label || "Nguồn"}{" "}
              {edgeMeta.bidirectional ? "↔" : "→"}{" "}
              {targetNode?.data.label || "Đích"}
            </small>
          </div>
          <div className="identity-actions">
            <Tooltip title="Đảo chiều">
              <button
                type="button"
                aria-label="Đảo chiều kết nối"
                disabled={!!locked}
                onClick={reverseEdge}
              >
                <ArrowLeftRight size={14} />
              </button>
            </Tooltip>
            <Tooltip title="Xóa kết nối (Del)">
              <button
                type="button"
                className="danger"
                aria-label="Xóa kết nối"
                disabled={!!locked}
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
            <Section title="Kiểu hiển thị chung">
              <div className="field-row">
                <span>Màu nền</span>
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
                    aria-label={"Tô màu " + c}
                    disabled={!!locked}
                    style={{ background: c }}
                    onClick={() => updateSelected((nd) => (nd.data.fill = c))}
                  />
                ))}
              </div>
              <div className="field-row">
                <span>Kiểu viền</span>
                <SegmentedToggle
                  ariaLabel="Kiểu viền chung"
                  disabled={!!locked}
                  value={selectedNodes[0].data.dashed ? "Đứt" : "Liền"}
                  options={[
                    { value: "Liền", label: "Liền" },
                    { value: "Đứt", label: "Đứt" },
                  ]}
                  onChange={(v) =>
                    updateSelected((nd) => (nd.data.dashed = v === "Đứt"))
                  }
                />
              </div>
              <div className="field-row">
                <span>Cỡ chữ</span>
                <InputNumber
                  aria-label="Cỡ chữ chung"
                  prefix={<CaseSensitive size={14} />}
                  suffix="px"
                  min={8}
                  max={64}
                  value={selectedNodes[0].data.fontSize}
                  onChange={(v) =>
                    v &&
                    updateSelected((nd) => {
                      nd.data.fontSize = v;
                      fitNodeSize(nd);
                    })
                  }
                />
              </div>
            </Section>
            <Section title="Chuyển đến lớp">
              <Select
                aria-label="Lớp của các khối"
                style={{ width: "100%" }}
                prefix={<Layers3 size={14} />}
                value={selectedNodes[0].data.layer}
                options={page.layers.map((l) => ({
                  value: l.id,
                  label: l.name,
                  disabled: l.locked || !l.visible,
                }))}
                onChange={(layer) =>
                  updateSelected((nd) => (nd.data.layer = layer))
                }
              />
            </Section>
          </>
        ) : n ? (
          <>
            <Section title="Nội dung khối">
              <Form.Item label="Tên thao tác">
                <Input.TextArea
                  aria-label="Tên thao tác"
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
                <span>Loại khối</span>
                <Select
                  aria-label="Loại khối"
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
                <Form.Item label="Trang liên kết" style={{ marginTop: 10 }}>
                  <Select
                    aria-label="Trang liên kết"
                    allowClear
                    placeholder="Chọn trang luồng con…"
                    value={n.data.linkedPage}
                    options={s.doc.pages
                      .filter((p) => p.id !== page.id)
                      .map((p) => ({ label: p.name, value: p.id }))}
                    onChange={(v) =>
                      update((target) => {
                        target.data.linkedPage = v;
                        fitNodeSize(target);
                      })
                    }
                  />
                </Form.Item>
              )}
            </Section>

            <Section
              title="Thông số thiết bị và API"
              badge={n.data.protocol || undefined}
            >
              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Giao thức</span>
                <AutoComplete
                  aria-label="Giao thức"
                  allowClear
                  placeholder="POST, OPC-UA…"
                  value={n.data.protocol ?? ""}
                  options={PROTOCOL_OPTIONS.map((p) => ({ value: p }))}
                  onChange={(val) =>
                    data({ protocol: (val ?? "").toUpperCase() })
                  }
                />
              </div>
              <Form.Item
                label={
                  n.data.shape === "machine" || n.data.shape === "io"
                    ? "Địa chỉ PLC, thanh ghi hoặc thiết bị"
                    : n.data.shape === "group"
                      ? "Mạng hoặc mô tả vùng"
                      : "Địa chỉ API, chủ đề hoặc đích"
                }
              >
                <Input
                  aria-label="Địa chỉ hoặc mô tả"
                  className="mono-input"
                  allowClear
                  placeholder={
                    n.data.shape === "machine" || n.data.shape === "io"
                      ? "Ví dụ, PLC-01 · DB10.W0"
                      : "Ví dụ, /api/v1/partner/orders"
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
                <Form.Item label="Phụ trách">
                  <Input
                    aria-label="Phụ trách"
                    placeholder="Ví dụ, SAP, Line-A"
                    value={getMetaKey("owner")}
                    onChange={(ev) => setMetaKey("owner", ev.target.value)}
                  />
                </Form.Item>
                <Form.Item label="SLA / Chu kỳ">
                  <Input
                    aria-label="SLA hoặc chu kỳ"
                    placeholder="Ví dụ, 150ms · 3x"
                    value={n.data.sla ?? ""}
                    onChange={(ev) => data({ sla: ev.target.value })}
                  />
                </Form.Item>
              </div>

              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Trạng thái</span>
                <Select
                  aria-label="Trạng thái"
                  allowClear
                  placeholder="Không có"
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
                        <span>Dữ liệu JSON</span>
                        {payloadState === "valid" && (
                          <span
                            className="json-dot valid"
                            title="JSON hợp lệ"
                          />
                        )}
                        {payloadState === "invalid" && (
                          <span
                            className="json-dot invalid"
                            title="Cú pháp JSON không hợp lệ"
                          />
                        )}
                      </span>
                      <span className="payload-actions">
                        <button
                          type="button"
                          title="Chèn dữ liệu mẫu"
                          onClick={() =>
                            data({ payload: samplePayloadFor(n.data.shape) })
                          }
                        >
                          <Wand2 size={11} /> Mẫu
                        </button>
                        <button
                          type="button"
                          title="Định dạng JSON"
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
                              message.warning("Cú pháp JSON không hợp lệ");
                            }
                          }}
                        >
                          <Braces size={11} /> Định dạng
                        </button>
                      </span>
                    </span>
                  }
                >
                  <Input.TextArea
                    aria-label="Dữ liệu JSON"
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

            <Section title="Kiểu hiển thị">
              <div className="field-row">
                <span>Màu nền</span>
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
                    aria-label={"Tô màu " + c}
                    title={c.toUpperCase()}
                    disabled={!!locked}
                    className={n.data.fill.toLowerCase() === c ? "picked" : ""}
                    style={{ background: c }}
                    onClick={() => data({ fill: c })}
                  />
                ))}
              </div>
              <div className="field-row">
                <span>Màu viền</span>
                <ColorPicker
                  value={n.data.stroke}
                  showText={(c) => c.toHexString().toUpperCase()}
                  onChangeComplete={(c) => data({ stroke: c.toHexString() })}
                />
              </div>
              <div className="field-row">
                <span>Kiểu viền</span>
                <SegmentedToggle
                  ariaLabel="Kiểu viền"
                  disabled={!!locked}
                  value={n.data.dashed ? "Đứt" : "Liền"}
                  options={[
                    { value: "Liền", label: "Liền" },
                    { value: "Đứt", label: "Đứt" },
                  ]}
                  onChange={(v) => data({ dashed: v === "Đứt" })}
                />
              </div>
              <div className="field-row">
                <span>Cỡ chữ</span>
                <InputNumber
                  aria-label="Cỡ chữ"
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
              title="Vị trí, kích thước và lớp"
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
                aria-label="Lớp của khối"
                style={{ width: "100%" }}
                prefix={<Layers3 size={14} />}
                value={n.data.layer}
                options={page.layers.map((l) => ({
                  value: l.id,
                  label: l.name,
                  disabled: l.locked || !l.visible,
                }))}
                onChange={(layer) => data({ layer })}
              />
            </Section>

            <Section
              title="Thuộc tính bổ sung"
              badge={
                n.data.metadata.length > 0 ? n.data.metadata.length : undefined
              }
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
                            aria-label={"Thuộc tính " + k}
                            placeholder={k === "key" ? "Khóa" : "Giá trị"}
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
                          aria-label="Xóa thuộc tính"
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
                      Thêm thuộc tính
                    </Button>
                  </>
                )}
              </Form.List>
            </Section>
          </>
        ) : e && locked ? (
          <p className="locked-note">
            <Lock size={14} /> Mở khóa lớp của cả hai khối để sửa đường nối.
          </p>
        ) : e ? (
          <>
            <Section title="Tín hiệu và kết nối API">
              <Form.Item label="Loại kết nối">
                <Select
                  aria-label="Loại kết nối"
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
              <Form.Item label="Nhãn, mã HTTP hoặc tín hiệu">
                <Input
                  aria-label="Nhãn, mã HTTP hoặc tín hiệu"
                  placeholder="Ví dụ, 200 OK, Webhook, Signal ON…"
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
                        applyEdgeSemantic(target, clearing ? "default" : sem);
                      })
                    }
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Đồng bộ hai chiều</span>
                <Switch
                  aria-label="Đồng bộ hai chiều"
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
              <Form.Item label="Kiểu đường nối">
                <Select
                  aria-label="Kiểu đường nối"
                  value={e.type ?? "smoothstep"}
                  options={["smoothstep", "straight", "default"].map(
                    (value, i) => ({
                      value,
                      label: [
                        "Vuông góc bo tròn",
                        "Đường thẳng",
                        "Đường cong Bézier",
                      ][i],
                    }),
                  )}
                  onChange={(type) => changeEdge({ type })}
                />
              </Form.Item>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <span>Kiểu nét</span>
                <SegmentedToggle
                  ariaLabel="Kiểu nét"
                  value={e.style?.strokeDasharray ? "Đứt" : "Liền"}
                  options={[
                    { value: "Liền", label: "Liền" },
                    { value: "Đứt", label: "Đứt" },
                  ]}
                  onChange={(v) =>
                    changeEdge({
                      style: {
                        ...e.style,
                        strokeDasharray: v === "Đứt" ? "5 4" : undefined,
                      },
                    })
                  }
                />
              </div>
              <div className="field-row">
                <span>Hiệu ứng chuyển động</span>
                <Switch
                  aria-label="Hiệu ứng chuyển động"
                  checked={!!e.animated}
                  onChange={(animated) => changeEdge({ animated })}
                />
              </div>
            </Section>
          </>
        ) : (
          <>
            <Section title="Tùy chọn vùng vẽ">
              <div className="field-row">
                <span>Lưới (px)</span>
                <InputNumber
                  min={4}
                  max={100}
                  aria-label="Kích thước lưới (px)"
                  value={settings.grid}
                  onChange={(v) => configure({ grid: v ?? 16 })}
                />
              </div>
              {(["snap", "dots", "map"] as const).map((k, i) => (
                <div key={k} className="field-row">
                  <span>
                    {["Căn theo lưới", "Hiện lưới", "Bản đồ thu nhỏ"][i]}
                  </span>
                  <Switch
                    aria-label={
                      ["Căn theo lưới", "Hiện lưới", "Bản đồ thu nhỏ"][i]
                    }
                    checked={settings[k]}
                    onChange={(v) => configure({ [k]: v })}
                  />
                </div>
              ))}
            </Section>
            <Section title="Thống kê sơ đồ">
              <div className="stats-grid">
                <div className="stat-box">
                  <strong>
                    {
                      page.nodes.filter((nd) => nd.data.shape !== "group")
                        .length
                    }
                  </strong>
                  <span>Khối</span>
                </div>
                <div className="stat-box">
                  <strong>{page.edges.length}</strong>
                  <span>Đường nối</span>
                </div>
                <div className="stat-box">
                  <strong>
                    {
                      page.nodes.filter((nd) => nd.data.shape === "group")
                        .length
                    }
                  </strong>
                  <span>Vùng</span>
                </div>
                <div className="stat-box">
                  <strong>{s.doc.pages.length}</strong>
                  <span>{s.doc.pages.length === 1 ? "Trang" : "Trang"}</span>
                </div>
              </div>
            </Section>
          </>
        )}
      </Form>
    </Layout.Sider>
  );
}
