import { useState } from "react";
import { Layout, Button, Input, Tooltip } from "antd";
import {
  Shapes,
  Layers3,
  PanelLeftClose,
  LayoutTemplate,
  Search,
  GripVertical,
  MousePointer2,
  Plus,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ChevronDown,
} from "lucide-react";
import {
  shapes,
  names,
  colors,
  shapeCategory,
  categoryLabels,
  shapeKeywords,
  uid,
  type Shape,
  type ShapeCategory,
  type Page,
} from "../../model";
import { useFlowStore } from "../../store/useFlowStore";
import { ShapeSvg } from "../nodes/shapeSvgs";
import { matchWords } from "../../utils/text";

const shapeHints: Record<Shape, string> = {
  terminal: "Điểm bắt đầu hoặc kết thúc của luồng",
  process: "Bước xử lý, tác vụ hoặc phép tính",
  decision: "Rẽ nhánh theo điều kiện, kết quả hoặc mã phản hồi",
  delay: "Bộ đếm thời gian, khoảng chờ PLC hoặc thời gian thử lại",
  machine: "PLC, máy CNC, cánh tay robot hoặc camera",
  io: "Đọc cảm biến, ghi thanh ghi, quét mã hoặc tín hiệu HMI",
  api: "Gửi yêu cầu hoặc nhận phản hồi HTTP, REST, gRPC, SOAP",
  event: "Webhook, sự kiện MQTT, callback hoặc cảnh báo PLC",
  queue: "Hàng đợi, Kafka, RabbitMQ hoặc chủ đề MQTT",
  database: "Cơ sở dữ liệu SQL, bộ nhớ đệm Redis hoặc kho lưu trữ",
  external: "Hệ thống ERP, cổng thanh toán hoặc dịch vụ đối tác",
  module: "Luồng tái sử dụng có thể liên kết đến trang khác",
  group: "Nhóm khối theo hệ thống, mạng hoặc bộ phận",
};

const CATEGORIES: ("all" | ShapeCategory)[] = [
  "all",
  "machine",
  "api",
  "logic",
  "architecture",
];

const SHORT_CAT_LABELS: Record<"all" | ShapeCategory, string> = {
  all: "Tất cả",
  machine: "PLC",
  api: "API",
  logic: "Logic",
  architecture: "Vùng",
};

export default function ShapePalette({
  page,
  onAdd,
  onTemplates,
  onCollapse,
}: {
  page: Page;
  onAdd: (s: Shape) => void;
  onTemplates: () => void;
  onCollapse: () => void;
}) {
  const [tab, setTab] = useState("Shapes");
  const [query, search] = useState("");
  const [cat, setCat] = useState<"all" | ShapeCategory>("all");
  const [collapsed, setCollapsed] = useState<
    Partial<Record<ShapeCategory, boolean>>
  >({});
  const s = useFlowStore();

  const toggleGroup = (grp: ShapeCategory) =>
    setCollapsed((prev) => ({ ...prev, [grp]: !prev[grp] }));

  const match = matchWords(query);
  const matches = shapes.filter((k) => {
    if (cat !== "all" && shapeCategory[k] !== cat) return false;
    return match(`${names[k]} ${shapeKeywords[k]} ${shapeHints[k]}`);
  });

  const orderedGroups: ShapeCategory[] =
    cat === "all" ? ["logic", "machine", "api", "architecture"] : [cat];

  return (
    <Layout.Sider
      width={256}
      theme="light"
      className="palette"
      aria-label="Thư viện khối"
    >
      <div className="pane-heading">
        <span role="heading" aria-level={2} className="pane-title">
          Thư viện
        </span>
        <div className="pane-heading-actions">
          <Tooltip title="Mẫu tự động hóa và API">
            <button
              type="button"
              className="pane-pill-btn"
              aria-label="Mẫu"
              onClick={onTemplates}
            >
              <LayoutTemplate size={13} />
              <span>Mẫu</span>
            </button>
          </Tooltip>
          <Tooltip title="Thu thư viện">
            <button
              type="button"
              aria-label="Thu thư viện"
              onClick={onCollapse}
            >
              <PanelLeftClose size={16} />
            </button>
          </Tooltip>
        </div>
      </div>
      <div className="palette-tabs">
        {[Shapes, Layers3].map((I, i) => {
          const name = i ? "Layers" : "Shapes";
          return (
            <button
              type="button"
              key={name}
              className={tab === name ? "active" : ""}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              <I size={14} />
              {name === "Shapes" ? "Khối" : "Lớp"}
              {name === "Layers" && (
                <span className="tab-count">{page.layers.length}</span>
              )}
            </button>
          );
        })}
      </div>
      {tab === "Shapes" ? (
        <>
          <div className="palette-controls">
            <Input
              prefix={<Search size={13} />}
              aria-label="Lọc khối"
              placeholder="Tìm khối, PLC, API…"
              value={query}
              onChange={(e) => search(e.target.value)}
              allowClear
            />
            <div className="cat-pills" role="tablist" aria-label="Nhóm khối">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={cat === c}
                  className={cat === c ? "cat-pill active" : "cat-pill"}
                  onClick={() => setCat(c)}
                >
                  {SHORT_CAT_LABELS[c]}
                </button>
              ))}
            </div>
          </div>

          <div className="palette-content">
            {orderedGroups.map((grp) => {
              const groupShapes = matches.filter(
                (k) => shapeCategory[k] === grp,
              );
              if (!groupShapes.length) return null;
              const isOpen = query.trim().length > 0 || !collapsed[grp];
              return (
                <div
                  key={grp}
                  className={`palette-group${isOpen ? "" : " is-collapsed"}`}
                >
                  <button
                    type="button"
                    className="palette-group-header"
                    aria-expanded={isOpen}
                    onClick={() => toggleGroup(grp)}
                  >
                    <ChevronDown size={12} className="group-chevron" />
                    <span className="group-title">{categoryLabels[grp]}</span>
                    <span className="group-count">{groupShapes.length}</span>
                  </button>
                  {isOpen && (
                    <div className="shape-grid">
                      {groupShapes.map((k) => (
                        <Tooltip
                          key={k}
                          title={shapeHints[k]}
                          placement="right"
                          mouseEnterDelay={0.45}
                        >
                          <button
                            type="button"
                            className="shape-card"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData("shape", k);
                              e.dataTransfer.effectAllowed = "copy";
                            }}
                            onClick={() => onAdd(k)}
                          >
                            <GripVertical className="card-grip" size={11} />
                            <div className={"sample sample-" + k}>
                              <ShapeSvg
                                shape={k}
                                fill={colors[k][0]}
                                stroke={colors[k][1]}
                                mini
                              />
                            </div>
                            <span className="shape-card-label">{names[k]}</span>
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {matches.length === 0 && (
              <div className="palette-empty" role="status">
                <p>Không có khối khớp với "{query.trim()}"</p>
                <button
                  type="button"
                  className="palette-reset-btn"
                  onClick={() => {
                    search("");
                    setCat("all");
                  }}
                >
                  Xóa bộ lọc
                </button>
              </div>
            )}
          </div>

          <div className="palette-footer">
            <MousePointer2 size={12} />
            <span>
              Nhấn, kéo thả hoặc bấm <kbd>/</kbd>
            </span>
          </div>
        </>
      ) : (
        <div className="palette-content">
          <h3 className="section-kicker">
            <span>Lớp trên trang</span>
            <button
              type="button"
              className="add-layer-btn"
              title="Thêm lớp"
              onClick={() =>
                s.pageEdit((p) =>
                  p.layers.push({
                    id: uid(),
                    name: "Lớp " + (p.layers.length + 1),
                    visible: true,
                    locked: false,
                  }),
                )
              }
            >
              <Plus size={14} /> Thêm
            </button>
          </h3>
          {page.layers.map((l) => {
            const count = page.nodes.filter(
              (n) => n.data.layer === l.id,
            ).length;
            const fallback = page.layers.find(
              (x) => x.id !== l.id && x.visible && !x.locked,
            );
            const needsLayer = count > 0 && !fallback;
            return (
              <div
                className={
                  "layer-card" +
                  (!l.visible ? " is-hidden" : "") +
                  (l.locked ? " is-locked" : "")
                }
                key={l.id}
              >
                <div className="layer-row">
                  <Input
                    size="small"
                    value={l.name}
                    aria-label="Tên lớp"
                    onChange={(e) =>
                      s.pageEdit((p) => {
                        p.layers.find((x) => x.id === l.id)!.name =
                          e.target.value;
                      })
                    }
                  />
                  <span className="layer-count" title={`${count} khối`}>
                    {count}
                  </span>
                  {(["visible", "locked"] as const).map((k) => (
                    <button
                      type="button"
                      key={k}
                      className={
                        k === "locked" && l.locked
                          ? "layer-icon warn"
                          : "layer-icon"
                      }
                      title={
                        k === "visible"
                          ? l.visible
                            ? "Ẩn lớp"
                            : "Hiện lớp"
                          : l.locked
                            ? "Mở khóa lớp"
                            : "Khóa lớp"
                      }
                      onClick={() => {
                        s.pageEdit((p) => {
                          p.layers.find((x) => x.id === l.id)![k] = !l[k];
                        });
                        if (k === "visible" && l.visible) s.select([]);
                      }}
                    >
                      {k === "visible" ? (
                        l.visible ? (
                          <Eye size={14} />
                        ) : (
                          <EyeOff size={14} />
                        )
                      ) : l.locked ? (
                        <Lock size={14} />
                      ) : (
                        <Unlock size={14} />
                      )}
                    </button>
                  ))}
                  {page.layers.length > 1 && (
                    <button
                      type="button"
                      className="layer-icon danger"
                      title={
                        l.locked
                          ? "Mở khóa trước khi xóa lớp"
                          : needsLayer
                            ? "Hãy hiện và mở khóa một lớp khác để nhận các khối"
                            : count
                              ? `Xóa lớp và chuyển ${count} khối đến ${fallback?.name}`
                              : "Xóa lớp trống"
                      }
                      disabled={l.locked || needsLayer}
                      onClick={() =>
                        s.pageEdit((p) => {
                          const remaining = p.layers.filter(
                            (x) => x.id !== l.id,
                          );
                          if (!remaining.length || needsLayer || l.locked)
                            return;
                          if (fallback) {
                            for (const n of p.nodes) {
                              if (n.data.layer === l.id)
                                n.data.layer = fallback.id;
                            }
                          }
                          p.layers = remaining;
                        })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
                {s.selected.length > 0 && (
                  <Button
                    size="small"
                    block
                    className="layer-assign-btn"
                    disabled={l.locked || !l.visible}
                    onClick={() =>
                      s.pageEdit((p) =>
                        p.nodes
                          .filter(
                            (n) =>
                              s.selected.includes(n.id) &&
                              !p.layers.find((x) => x.id === n.data.layer)
                                ?.locked,
                          )
                          .forEach((n) => (n.data.layer = l.id)),
                      )
                    }
                  >
                    Chuyển {s.selected.length} khối đến đây
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Layout.Sider>
  );
}
