import { useState, useEffect, useMemo } from "react";
import { http } from "../../api/session";
import {
  App,
  Select,
  Drawer,
  Modal,
  Input,
  Button,
  Empty,
  Spin,
  Tooltip,
} from "antd";
import {
  CheckCircle2,
  Play,
  Pause,
  RotateCcw,
  StepBack,
  Plus,
  Trash2,
  FolderOpen,
  ArrowRight,
  AlertTriangle,
  AlertCircle,
  Copy,
  Check,
  X,
  Crosshair,
  SlidersHorizontal,
  Braces,
} from "lucide-react";
import { useReactFlow } from "@xyflow/react";
import { useFlowStore, current } from "../../store/useFlowStore";
import { blank, names, protocolTone, type Doc } from "../../model";
import { issues } from "../../utils/flowValidator";
import { toMermaid, fromMermaid } from "../../utils/mermaidConverter";
import { createDiagram, read, list, destroy } from "../../api/diagramApi";
import { glyphs } from "../nodes/CustomShapeNode";

import { VersionHistory } from "./VersionHistory";

export type SimState = {
  activeNode: string;
  visitedNodes: string[];
  visitedEdges: string[];
};

type TraceStep = {
  nodeId: string;
  edgeId?: string;
  branchLabel?: string;
};

export const DOCKED_PANELS = new Set(["simulate", "validate", "mermaid"]);

export function Panels({
  kind,
  simRequest,
  compact = false,
  close,
  onOpenInspector,
  onSimChange,
  save,
  openDoc,
}: {
  simRequest?: number;
  kind: string;
  compact?: boolean;
  close: () => void;
  onOpenInspector?: () => void;
  onSimChange: (sim: SimState) => void;
  save: () => Promise<boolean>;
  openDoc: (d: Doc) => void;
}) {
  const s = useFlowStore(),
    p = current(),
    rf = useReactFlow(),
    { message, modal } = App.useApp();

  const [projectId, setProjectId] = useState(s.doc.projectId);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (kind !== "workspace") return;
    setProjectId(s.doc.projectId);
    const controller = new AbortController();
    void http
      .get("/projects", { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (
          s.doc.projectId &&
          !data.some((item: { id: string }) => item.id === s.doc.projectId)
        )
          data.push({
            id: s.doc.projectId,
            name: s.doc.projectName ?? "Dự án hiện tại",
          });
        setProjects(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          message.error("Không tải được danh sách dự án.");
      });
    return () => controller.abort();
  }, [kind, s.doc.projectId, s.doc.projectName, message]);
  useEffect(() => {
    if (kind !== "workspace") return;
    let live = true;
    setLoading(true);
    void list(projectId)
      .then((data) => {
        if (live) setDocs(data);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [kind, projectId]);

  async function openDiagram(id?: string) {
    if (busy || (!id && !draft.trim())) return;
    if (id === s.doc.id) return close();
    setBusy(true);
    try {
      if (!(await save())) {
        message.warning("Hãy đồng bộ sơ đồ hiện tại trước khi chuyển.");
        return;
      }
      const currentDoc = useFlowStore.getState().doc;
      const nextDoc = id
        ? await read(id)
        : await createDiagram(draft.trim(), [blank()], projectId);
      if (currentDoc !== useFlowStore.getState().doc) {
        message.info("Sơ đồ vừa thay đổi. Đã giữ lại trang đang mở.");
        if (!id) setDocs(await list(projectId));
        return;
      }
      openDoc(nextDoc);
      close();
    } catch {
      message.error(id ? "Không mở được sơ đồ." : "Không thể tạo sơ đồ.");
    } finally {
      setBusy(false);
    }
  }
  const [draft, setDraft] = useState(""),
    [copied, setCopied] = useState(false),
    [docs, setDocs] = useState<{ id: string; title: string }[]>([]),
    [trace, setTrace] = useState<TraceStep[]>([]),
    [autoPlay, setAutoPlay] = useState(false),
    [simSpeed, setSimSpeed] = useState<number>(680),
    [stopped, stop] = useState(false);

  const errors = useMemo(
      () => (kind === "validate" ? issues(p) : []),
      [kind, p],
    ),
    currentStep = trace.at(-1),
    here = p.nodes.find((n) => n.id === currentStep?.nodeId),
    next = p.edges.filter((e) => e.source === here?.id);

  const focus = (id?: string, edgeId?: string) => {
    const n = p.nodes.find((n) => n.id === id);
    if (edgeId) {
      s.select([], edgeId);
    } else if (n) {
      s.select([n.id]);
    }
    if (n) {
      rf.setCenter(
        n.position.x + (n.width ?? 176) / 2,
        n.position.y + (n.height ?? 56) / 2,
        { zoom: Math.max(rf.getZoom(), 0.95), duration: 250 },
      );
    }
  };

  const ensureVisible = (id?: string) => {
    const n = p.nodes.find((x) => x.id === id);
    if (!n) return;
    s.select([n.id]);
    const container = document.querySelector(".canvas");
    if (container) {
      const rect = container.getBoundingClientRect();
      const topLeft = rf.flowToScreenPosition({
        x: n.position.x,
        y: n.position.y,
      });
      const bottomRight = rf.flowToScreenPosition({
        x: n.position.x + (n.width ?? 176),
        y: n.position.y + (n.height ?? 56),
      });
      const inside =
        topLeft.x >= rect.left + 44 &&
        bottomRight.x <= rect.right - 44 &&
        topLeft.y >= rect.top + 62 &&
        bottomRight.y <= rect.bottom - 54;
      if (inside) return;
    }
    rf.setCenter(
      n.position.x + (n.width ?? 176) / 2,
      n.position.y + (n.height ?? 56) / 2,
      { zoom: Math.max(rf.getZoom(), 0.9), duration: 260 },
    );
  };

  function pushStep(nodeId: string, edgeId?: string, branchLabel?: string) {
    setTrace((t) => [...t, { nodeId, edgeId, branchLabel }]);
    ensureVisible(nodeId);
  }

  function findStartNode(preferSelected = false) {
    if (preferSelected && s.selected[0]) {
      const sel = p.nodes.find(
        (n) => n.id === s.selected[0] && n.data.shape !== "group",
      );
      if (sel) return sel;
    }
    return (
      p.nodes.find(
        (n) =>
          (n.data.shape === "terminal" || n.data.shape === "event") &&
          !p.edges.some((e) => e.target === n.id),
      ) ??
      p.nodes.find(
        (n) =>
          n.data.shape !== "group" && !p.edges.some((e) => e.target === n.id),
      )
    );
  }

  function start(preferSelected = false, auto = false) {
    const n = findStartNode(preferSelected);
    setTrace([]);
    stop(false);
    setAutoPlay(auto);
    if (n) {
      setTrace([{ nodeId: n.id }]);
      ensureVisible(n.id);
    } else {
      setAutoPlay(false);
      message.warning("Thêm điểm bắt đầu hoặc sự kiện để mô phỏng luồng.");
    }
  }

  function stepBack() {
    setAutoPlay(false);
    stop(false);
    setTrace((prev) => {
      if (prev.length <= 1) return prev;
      const sliced = prev.slice(0, -1);
      const targetId = sliced.at(-1)?.nodeId;
      if (targetId) ensureVisible(targetId);
      return sliced;
    });
  }

  function jumpToStep(index: number) {
    setAutoPlay(false);
    stop(false);
    setTrace((prev) => {
      const sliced = prev.slice(0, index + 1);
      const targetId = sliced.at(-1)?.nodeId;
      if (targetId) ensureVisible(targetId);
      return sliced;
    });
  }

  useEffect(() => {
    if (kind !== "simulate" || stopped || !trace.length) {
      onSimChange({ activeNode: "", visitedNodes: [], visitedEdges: [] });
      return;
    }
    onSimChange({
      activeNode: here?.id ?? "",
      visitedNodes: trace.map((t) => t.nodeId),
      visitedEdges: trace.flatMap((t) => (t.edgeId ? [t.edgeId] : [])),
    });
  }, [kind, trace, stopped, here?.id]);

  useEffect(() => {
    if (kind !== "simulate" || !autoPlay || stopped || !here) return;
    if (next.length !== 1 || trace.length > 50) {
      setAutoPlay(false);
      return;
    }
    const timer = setTimeout(() => {
      const e = next[0];
      pushStep(e.target, e.id, e.label ? String(e.label) : undefined);
    }, simSpeed);
    return () => clearTimeout(timer);
  }, [kind, autoPlay, stopped, here?.id, next.length, trace.length, simSpeed]);

  useEffect(() => {
    setDraft("");
    setAutoPlay(false);

    if (kind === "simulate") start(!!simRequest);
    return () =>
      onSimChange({ activeNode: "", visitedNodes: [], visitedEdges: [] });
  }, [kind, p.id, s.doc.id, simRequest]);

  const mermaid = useMemo(
    () => (kind === "mermaid" ? toMermaid(p) : ""),
    [kind, p],
  );
  useEffect(() => {
    if (kind === "mermaid") setDraft(mermaid);
  }, [kind, mermaid, s.doc.id, p.id]);

  const applyMermaid = () => {
    if (draft === mermaid || !draft.trim()) return;
    if (
      p.nodes.some((n) =>
        p.layers.some((l) => l.id === n.data.layer && (l.locked || !l.visible)),
      )
    ) {
      message.info(
        "Hãy hiện và mở khóa các lớp trước khi thay đổi toàn trang.",
      );
      return;
    }
    try {
      const changed = structuredClone(p);
      fromMermaid(draft, changed);
      const apply = () => {
        if (current() !== p) {
          message.warning("Trang đã thay đổi. Hãy kiểm tra lại nội dung.");
          return;
        }
        s.pageEdit((page) => Object.assign(page, changed));
        s.select([]);
        setTimeout(() => void rf.fitView({ padding: 0.23, maxZoom: 1.1 }), 60);
        message.success("Đã cập nhật sơ đồ từ mã Mermaid");
      };
      const removed = p.nodes.filter(
        (n) => !changed.nodes.some((x) => x.id === n.id),
      ).length;
      const removedEdges = p.edges.filter(
        (e) => !changed.edges.some((x) => x.id === e.id),
      ).length;
      if (removed || removedEdges)
        modal.confirm({
          title: "Thay đổi nội dung trang?",
          content:
            "Mã mới sẽ loại bỏ " +
            removed +
            " khối và " +
            removedEdges +
            " kết nối. Bạn có thể hoàn tác.",
          okText: "Áp dụng",
          cancelText: "Hủy",
          autoFocusButton: "cancel",
          onOk: apply,
        });
      else apply();
    } catch (e) {
      message.error(
        e instanceof Error
          ? e.message.slice(0, 200)
          : "Mã Mermaid không hợp lệ.",
      );
    }
  };

  if (!kind) return null;

  const isFinished = !!here && !stopped && next.length === 0;
  const isDecision = !!here && !stopped && next.length > 1;
  const simStatus = !here
    ? "Thiếu điểm đầu"
    : stopped
      ? "Đang tạm dừng"
      : isFinished
        ? "Đã hoàn tất"
        : isDecision
          ? "Chờ chọn nhánh"
          : autoPlay
            ? "Đang chạy"
            : "Từng bước";

  const simStatusTone = isFinished
    ? "ok"
    : isDecision
      ? "warn"
      : stopped || !here
        ? "muted"
        : "live";

  const renderValidateContent = () => {
    const errorCount = errors.filter((e) => e.severity === "error").length;
    const warnCount = errors.length - errorCount;
    if (!p.nodes.filter((n) => n.data.shape !== "group").length) {
      return (
        <div className="panel-empty-box">
          <CheckCircle2 size={28} />
          <strong>Vùng vẽ đang trống</strong>
          <p>Thêm khối để kiểm tra cấu trúc luồng và dữ liệu JSON.</p>
        </div>
      );
    }
    return (
      <div className="docked-body">
        {errors.length ? (
          <>
            <div className="val-summary has-issues">
              <AlertTriangle size={16} />
              <div>
                <strong>Phát hiện {errors.length} vấn đề</strong>
                <small>
                  {errorCount} lỗi · {warnCount} cảnh báo
                </small>
              </div>
            </div>
            <div className="issue-list">
              {errors.map((err, i) => (
                <div
                  key={i}
                  className={"issue-card sev-" + err.severity}
                  onClick={() => focus(err.id, err.edgeId)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      focus(err.id, err.edgeId);
                    }
                  }}
                >
                  <span className="issue-icon">
                    {err.severity === "error" ? (
                      <AlertCircle size={15} />
                    ) : (
                      <AlertTriangle size={15} />
                    )}
                  </span>
                  <div className="issue-copy">
                    <strong>{err.title}</strong>
                    <p>{err.text}</p>
                  </div>
                  {(err.id || err.edgeId) && (
                    <span className="issue-locate" title="Định vị trên sơ đồ">
                      <Crosshair size={13} />
                    </span>
                  )}
                </div>
              ))}
            </div>
            {onOpenInspector && (s.selected.length > 0 || s.edgeId) && (
              <Button
                block
                size="small"
                icon={<SlidersHorizontal size={13} />}
                onClick={onOpenInspector}
              >
                Sửa trong bảng thuộc tính
              </Button>
            )}
          </>
        ) : (
          <div className="panel-result">
            <CheckCircle2 size={30} />
            <h3>Không phát hiện vấn đề</h3>
            <p>
              Đã kiểm tra cấu trúc và cú pháp JSON của {p.nodes.length} khối và{" "}
              {p.edges.length} đường nối.
            </p>
          </div>
        )}
      </div>
    );
  };

  const renderSimulateContent = () => {
    const HereIcon = here ? glyphs[here.data.shape] : Play;
    const ownerMeta = here?.data.metadata.find(
      (m) => m.key.trim().toLowerCase() === "owner" && m.value.trim(),
    )?.value;
    return (
      <div className="docked-body">
        <div className="sim-toolbar">
          <Button
            size="small"
            type={autoPlay ? "primary" : "default"}
            icon={autoPlay ? <Pause size={15} /> : <Play size={15} />}
            disabled={!here || isFinished || isDecision}
            onClick={() => {
              if (stopped) stop(false);
              setAutoPlay((a) => !a);
            }}
          >
            {autoPlay ? "Tạm dừng" : "Tự chạy"}
          </Button>
          <Tooltip title="Quay lại một bước">
            <Button
              size="small"
              icon={<StepBack size={15} />}
              disabled={trace.length <= 1}
              onClick={stepBack}
            />
          </Tooltip>
          <Tooltip title="Chạy lại từ đầu">
            <Button
              size="small"
              icon={<RotateCcw size={15} />}
              onClick={() => start(false, false)}
            />
          </Tooltip>
          <Select
            size="small"
            aria-label="Tốc độ mô phỏng"
            style={{ width: 74 }}
            value={simSpeed}
            onChange={setSimSpeed}
            options={[
              { value: 1150, label: "0.5×" },
              { value: 680, label: "1.0×" },
              { value: 340, label: "2.0×" },
            ]}
          />
        </div>

        <div className={"sim-stage tone-" + simStatusTone}>
          <div className="sim-stage-top">
            <span className={"sim-badge tone-" + simStatusTone}>
              {simStatus}
            </span>
            {trace.length > 0 && (
              <span className="sim-step-num">Bước {trace.length}</span>
            )}
          </div>
          <div className="sim-node-title">
            {here && (
              <span
                className="sim-shape-chip"
                style={{ background: here.data.fill, color: here.data.stroke }}
              >
                <HereIcon size={15} />
              </span>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <h3>{here?.data.label ?? "Chưa có điểm bắt đầu"}</h3>
              <small>
                {here
                  ? [names[here.data.shape], ownerMeta, here.data.sla]
                      .filter(Boolean)
                      .join(" · ")
                  : "Thêm khối đầu hoặc sự kiện để chạy"}
              </small>
            </div>
          </div>

          {here && (here.data.protocol || here.data.endpoint) && (
            <div className="sim-tech-bar">
              {here.data.protocol && (
                <span
                  className={
                    "finder-proto proto-" + protocolTone(here.data.protocol)
                  }
                >
                  {here.data.protocol}
                </span>
              )}
              {here.data.endpoint && (
                <code className="sim-endpoint">{here.data.endpoint}</code>
              )}
            </div>
          )}

          {here?.data.payload?.trim() && (
            <div className="sim-payload-box">
              <div className="sim-payload-head">
                <Braces size={11} />
                <span>Dữ liệu và tín hiệu</span>
              </div>
              <pre>{here.data.payload.trim()}</pre>
            </div>
          )}

          {here && !stopped && next.length > 0 && (
            <div className="sim-branches">
              <span className="sim-prompt">
                {next.length > 1 ? "Chọn nhánh phản hồi" : "Bước tiếp theo"}
              </span>
              {next.map((e) => {
                const target = p.nodes.find((n) => n.id === e.target);
                const branchLabel = String(e.label ?? "").trim();
                return (
                  <button
                    key={e.id}
                    type="button"
                    className={
                      "sim-branch-btn" + (next.length === 1 ? " primary" : "")
                    }
                    onClick={() => {
                      setAutoPlay(false);
                      pushStep(e.target, e.id, branchLabel || undefined);
                    }}
                  >
                    {branchLabel && (
                      <span className="branch-pill">{branchLabel}</span>
                    )}
                    <span className="branch-target">
                      {target?.data.label || "Bước tiếp theo"}
                    </span>
                    <ArrowRight size={14} />
                  </button>
                );
              })}
            </div>
          )}

          {isFinished && (
            <p className="sim-complete-msg">
              <CheckCircle2 size={14} /> Đã đi đến cuối nhánh.
            </p>
          )}
          {stopped && (
            <p className="sim-stopped-msg">
              Đã tạm dừng. Chạy lại hoặc chọn một bước trong lịch sử để tiếp
              tục.
            </p>
          )}
        </div>

        {s.selected[0] && s.selected[0] !== here?.id && (
          <Button
            size="small"
            block
            className="sim-from-sel"
            onClick={() => start(true, false)}
          >
            Mô phỏng từ khối đã chọn
          </Button>
        )}

        <div className="trace-section">
          <div className="section-kicker">
            <span>Lịch sử chạy</span>
            <span>{trace.length} bước</span>
          </div>
          <div className="trace-list">
            {trace.map((item, i) => {
              const nodeObj = p.nodes.find((n) => n.id === item.nodeId);
              const active = i === trace.length - 1 && !stopped;
              return (
                <button
                  key={i}
                  type="button"
                  className={"trace-item" + (active ? " active" : "")}
                  title="Quay lại bước này"
                  onClick={() => jumpToStep(i)}
                >
                  <span className="trace-index">{i + 1}</span>
                  <span className="trace-name">
                    {nodeObj?.data.protocol
                      ? `[${nodeObj.data.protocol}] `
                      : ""}
                    {nodeObj?.data.label ?? "Khối đã xóa"}
                  </span>
                  {item.branchLabel && (
                    <span className="trace-branch">{item.branchLabel}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderMermaidContent = () => (
    <div className="docked-body mermaid-body">
      <div className="mermaid-hint">
        <span>Mã luồng Mermaid</span>
        <button
          type="button"
          className="copy-link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(draft);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            } catch {
              message.warning("Không truy cập được bộ nhớ tạm");
            }
          }}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Đã sao chép" : "Sao chép"}
        </button>
      </div>
      <Input.TextArea
        spellCheck={false}
        className="mermaid-textarea"
        aria-label="Mã nguồn Mermaid"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            applyMermaid();
          }
        }}
      />
      <Button
        type="primary"
        block
        disabled={draft === mermaid || !draft.trim()}
        onClick={applyMermaid}
      >
        Áp dụng vào sơ đồ
      </Button>
    </div>
  );

  const dockedTitles: Record<string, string> = {
    validate: "Kiểm tra luồng",
    simulate: "Mô phỏng",
    mermaid: "Mã Mermaid",
  };

  if (DOCKED_PANELS.has(kind)) {
    const body =
      kind === "validate"
        ? renderValidateContent()
        : kind === "simulate"
          ? renderSimulateContent()
          : renderMermaidContent();

    if (compact) {
      return (
        <Drawer
          open
          mask={false}
          title={dockedTitles[kind]}
          placement="right"
          width="min(330px, 90vw)"
          rootClassName="non-modal-drawer"
          onClose={close}
        >
          {body}
        </Drawer>
      );
    }

    return (
      <aside className="docked-panel" aria-label={dockedTitles[kind]}>
        <div className="pane-heading docked-heading">
          <span role="heading" aria-level={2}>
            {dockedTitles[kind]}
          </span>
          <button
            type="button"
            aria-label={"Đóng " + dockedTitles[kind]}
            title="Đóng bảng (Esc)"
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
        {body}
      </aside>
    );
  }

  if (kind === "shortcuts") {
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
    const mod = isMac ? "⌘" : "Ctrl";
    const groups: [string, [string, string][]][] = [
      [
        "Vẽ sơ đồ",
        [
          ["Thêm khối tại con trỏ", "/"],
          ["Thêm khối nối tiếp", "Kéo dây ra vùng trống"],
          ["Tìm khối, API, PLC hoặc lệnh", `${mod} K`],
          ["Sửa nhãn khối hoặc đường nối", "Nhấp đúp"],
        ],
      ],
      [
        "Điều hướng",
        [
          ["Di chuyển tạm thời", "Space + kéo"],
          ["Chọn / Di chuyển vùng vẽ", "V / H"],
          ["Vừa khung", "Shift 1"],
          ["Chế độ tập trung", "F"],
          ["Xem phím tắt", "?"],
          ["Thu phóng", "Cuộn / Chụm ngón"],
          ["Đặt lại tỷ lệ 100%", "Nhấn vào tỷ lệ %"],
        ],
      ],
      [
        "Chỉnh sửa",
        [
          ["Chọn tất cả", `${mod} A`],
          ["Sao chép / Cắt / Dán", `${mod} C / X / V`],
          ["Nhân bản vùng chọn", `${mod} D`],
          ["Xóa vùng chọn", "Delete / Backspace"],
          ["Hoàn tác / Làm lại", `${mod} Z / Y`],
          ["Lưu ngay", `${mod} S`],
        ],
      ],
    ];
    return (
      <Modal open title="Phím tắt" footer={null} width={460} onCancel={close}>
        <div className="shortcuts-grid">
          {groups.map(([group, rows]) => (
            <div key={group} className="shortcut-group">
              <h4 className="section-kicker">{group}</h4>
              {rows.map(([label, key]) => (
                <div className="shortcut-row" key={label}>
                  <span>{label}</span>
                  <kbd>{key}</kbd>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Modal>
    );
  }

  if (kind === "history")
    return <VersionHistory key={s.doc.id} close={close} save={save} />;
  if (kind !== "workspace") return null;

  return (
    <Drawer
      width={365}
      open
      title="Chuyển sơ đồ"
      placement="left"
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
      onClose={close}
    >
      <Select
        disabled={busy}
        aria-label="Dự án"
        style={{ width: "100%", marginBottom: 12 }}
        value={projectId}
        onChange={setProjectId}
        options={projects.map((p) => ({ value: p.id, label: p.name }))}
      />
      <label htmlFor="new-diagram" className="drawer-field-label">
        Tạo sơ đồ mới
      </label>
      <form
        className="panel-actions"
        onSubmit={(e) => {
          e.preventDefault();
          void openDiagram();
        }}
      >
        <Input
          id="new-diagram"
          maxLength={200}
          placeholder="Tên sơ đồ…"
          value={draft}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button
          type="primary"
          icon={<Plus size={14} />}
          loading={busy}
          disabled={!draft.trim()}
          htmlType="submit"
        >
          Tạo
        </Button>
      </form>
      <div className="section-kicker" style={{ marginTop: 18 }}>
        <span>Sơ đồ đã lưu</span>
        <span>{docs.length}</span>
      </div>
      {loading ? (
        <Spin />
      ) : docs.length ? (
        docs.map((d) => {
          const isCurrent = d.id === s.doc.id;
          return (
            <div
              className={"doc-item" + (isCurrent ? " is-current" : "")}
              key={d.id}
            >
              <Button
                type="text"
                className="doc-open-btn"
                icon={<FolderOpen size={15} />}
                disabled={busy}
                onClick={() => void openDiagram(d.id)}
              >
                <span>{d.title}</span>
                {isCurrent && <em className="current-pill">Đang mở</em>}
              </Button>
              {!isCurrent && !busy && (
                <button
                  type="button"
                  className="doc-del-btn"
                  aria-label={"Xóa " + d.title}
                  title="Xóa sơ đồ"
                  onClick={() =>
                    modal.confirm({
                      title: `Xóa “${d.title}”?`,
                      content:
                        "Sơ đồ và lịch sử phiên bản sẽ bị xóa vĩnh viễn.",
                      okText: "Xóa",
                      okButtonProps: { danger: true },
                      autoFocusButton: "cancel",
                      onOk: async () => {
                        try {
                          await destroy(d.id);
                          const nextDocs = docs.filter((x) => x.id !== d.id);
                          setDocs(nextDocs);
                          message.success("Đã xóa sơ đồ");
                        } catch {
                          message.error("Không thể xóa sơ đồ.");
                        }
                      },
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          );
        })
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Chưa có sơ đồ nào trong dự án này"
        />
      )}
    </Drawer>
  );
}
