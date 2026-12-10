import { useState, useEffect } from "react";
import { http } from "../../api/session";
import {
  App,
  Select,
  Drawer,
  Modal,
  Input,
  Button,
  Empty,
  Tooltip,
} from "antd";
import {
  CheckCircle2,
  Play,
  Pause,
  RotateCcw,
  StepBack,
  History,
  FileText,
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
import { blank, uid, names, protocolTone, type Doc } from "../../model";
import { issues } from "../../utils/flowValidator";
import { toMermaid, fromMermaid } from "../../utils/mermaidConverter";
import { api, read, list, destroy } from "../../api/diagramApi";
import { glyphs } from "../nodes/CustomShapeNode";

type Version = {
  id: string;
  commitMessage: string;
  versionNumber: number;
  pagesJson: string;
  createdAt: string;
};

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
  useEffect(() => {
    if (kind === "workspace")
      void http
        .get("/projects")
        .then((r) => setProjects(r.data))
        .catch(() => {});
  }, [kind]);
  useEffect(() => {
    if (kind === "workspace") void list(projectId).then(setDocs);
  }, [kind, projectId]);
  const [draft, setDraft] = useState(""),
    [copied, setCopied] = useState(false),
    [versions, setVersions] = useState<Version[]>([]),
    [docs, setDocs] = useState<{ id: string; title: string }[]>([]),
    [trace, setTrace] = useState<TraceStep[]>([]),
    [autoPlay, setAutoPlay] = useState(false),
    [simSpeed, setSimSpeed] = useState<number>(680),
    [stopped, stop] = useState(false);

  const errors = issues(p),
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
      message.warning(
        "Add a Start / End or Webhook / Event trigger block to simulate this flow.",
      );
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

  async function reload() {
    try {
      setVersions(
        (await api.get<Version[]>("/" + s.doc.id + "/versions")).data,
      );
    } catch {
      message.error("Version history requires a connection to the server.");
    }
  }

  useEffect(() => {
    setDraft("");
    setAutoPlay(false);
    if (kind === "history") void reload();

    if (kind === "simulate") start(!!simRequest);
    return () =>
      onSimChange({ activeNode: "", visitedNodes: [], visitedEdges: [] });
  }, [kind, p.id, s.doc.id, simRequest]);

  const mermaid = toMermaid(p);
  useEffect(() => {
    if (kind === "mermaid") setDraft(mermaid);
  }, [kind, mermaid]);

  const applyMermaid = () => {
    try {
      s.pageEdit((page) => fromMermaid(draft, page));
      message.success("Canvas updated from Mermaid");
    } catch (e) {
      message.error(String(e));
    }
  };

  if (!kind) return null;

  const isFinished = !!here && !stopped && next.length === 0;
  const isDecision = !!here && !stopped && next.length > 1;
  const simStatus = !here
    ? "No trigger"
    : stopped
      ? "Paused"
      : isFinished
        ? "Completed"
        : isDecision
          ? "Awaiting branch"
          : autoPlay
            ? "Auto-running"
            : "Stepping";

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
          <strong>Canvas is empty</strong>
          <p>
            Add automation or API blocks onto the canvas to run structural &
            payload checks.
          </p>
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
                <strong>
                  {errors.length} {errors.length === 1 ? "issue" : "issues"}{" "}
                  detected
                </strong>
                <small>
                  {errorCount
                    ? `${errorCount} error${errorCount > 1 ? "s" : ""}`
                    : ""}
                  {errorCount && warnCount ? " · " : ""}
                  {warnCount
                    ? `${warnCount} warning${warnCount > 1 ? "s" : ""}`
                    : ""}
                  {" — click an item to locate on canvas"}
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
                    <span className="issue-locate" title="Focus on canvas">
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
                Edit selected in Inspector
              </Button>
            )}
          </>
        ) : (
          <div className="panel-result">
            <CheckCircle2 size={30} />
            <h3>Flow & Payloads Validated</h3>
            <p>
              All {p.nodes.length} {p.nodes.length === 1 ? "block" : "blocks"}{" "}
              and {p.edges.length}{" "}
              {p.edges.length === 1 ? "connection" : "connections"} passed
              structural and JSON syntax checks.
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
            {autoPlay ? "Pause" : "Auto-run"}
          </Button>
          <Tooltip title="Step back one block">
            <Button
              size="small"
              icon={<StepBack size={15} />}
              disabled={trace.length <= 1}
              onClick={stepBack}
            />
          </Tooltip>
          <Tooltip title="Restart from trigger">
            <Button
              size="small"
              icon={<RotateCcw size={15} />}
              onClick={() => start(false, false)}
            />
          </Tooltip>
          <Select
            size="small"
            aria-label="Simulation speed"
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
              <span className="sim-step-num">Step {trace.length}</span>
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
              <h3>{here?.data.label ?? "No trigger block"}</h3>
              <small>
                {here
                  ? [names[here.data.shape], ownerMeta, here.data.sla]
                      .filter(Boolean)
                      .join(" · ")
                  : "Add a Start or Event block to run"}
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
                <span>Payload / Signal Inspector</span>
              </div>
              <pre>{here.data.payload.trim()}</pre>
            </div>
          )}

          {here && !stopped && next.length > 0 && (
            <div className="sim-branches">
              <span className="sim-prompt">
                {next.length > 1
                  ? "Select response / signal branch:"
                  : "Dispatch next step:"}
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
                      {target?.data.label || "Next step"}
                    </span>
                    <ArrowRight size={14} />
                  </button>
                );
              })}
            </div>
          )}

          {isFinished && (
            <p className="sim-complete-msg">
              <CheckCircle2 size={14} /> Process sequence completed cleanly.
            </p>
          )}
          {stopped && (
            <p className="sim-stopped-msg">
              Simulation paused. Click Restart or choose any trace step below to
              resume.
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
            Simulate from selected block
          </Button>
        )}

        <div className="trace-section">
          <div className="section-kicker">
            <span>Execution trace</span>
            <span>{trace.length} visited</span>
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
                  title="Click to rewind simulation to this step"
                  onClick={() => jumpToStep(i)}
                >
                  <span className="trace-index">{i + 1}</span>
                  <span className="trace-name">
                    {nodeObj?.data.protocol
                      ? `[${nodeObj.data.protocol}] `
                      : ""}
                    {nodeObj?.data.label ?? "Deleted block"}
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
        <span>Bidirectional Mermaid flowchart syntax</span>
        <button
          type="button"
          className="copy-link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(draft);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            } catch {
              message.warning("Clipboard unavailable");
            }
          }}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <Input.TextArea
        spellCheck={false}
        className="mermaid-textarea"
        aria-label="Mermaid source"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            applyMermaid();
          }
        }}
      />
      <Button type="primary" block onClick={applyMermaid}>
        Apply to canvas
      </Button>
    </div>
  );

  const dockedTitles: Record<string, string> = {
    validate: "Flow validation",
    simulate: "Dry-run simulation",
    mermaid: "Mermaid code",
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
          <span>{dockedTitles[kind]}</span>
          <button
            type="button"
            aria-label={"Close " + dockedTitles[kind]}
            title="Close panel (Esc)"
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
        "Fast Flow Building",
        [
          ["Quick-insert block at cursor", "Tab or /"],
          ["Spawn & connect new block", "Drag wire to empty space"],
          ["Find block, API endpoint or PLC tag", `${mod} K`],
          ["Edit block or wire label inline", "Double-click"],
        ],
      ],
      [
        "Navigation & Tools",
        [
          ["Temporary pan (hold)", "Space + Drag"],
          ["Pan canvas", "Middle-mouse drag"],
          ["Pan / zoom canvas", "Scroll / Pinch"],
          ["Reset zoom to 100%", "Click zoom %"],
        ],
      ],
      [
        "Editing",
        [
          ["Select all", `${mod} A`],
          ["Copy / Cut / Paste", `${mod} C / X / V`],
          ["Duplicate selection", `${mod} D`],
          ["Delete selection", "Delete / Backspace"],
          ["Undo / Redo", `${mod} Z / Y`],
          ["Save now", `${mod} S`],
        ],
      ],
    ];
    return (
      <Modal
        open
        title="Keyboard shortcuts & pro workflows"
        footer={null}
        width={460}
        onCancel={close}
      >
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

  const drawerTitles: Record<string, string> = {
    workspace: "Workspaces",
    history: "Version history",
  };

  return (
    <Drawer
      width={365}
      open={!!drawerTitles[kind]}
      mask={kind === "workspace"}
      title={drawerTitles[kind]}
      placement={kind === "workspace" ? "left" : "right"}
      rootClassName={kind === "history" ? "non-modal-drawer" : undefined}
      onClose={close}
    >
      {kind === "history" && (
        <>
          <label className="drawer-field-label">Snapshot message</label>
          <div className="panel-actions">
            <Input
              maxLength={300}
              placeholder="e.g. Added PLC fault retry & webhook callback"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPressEnter={async () => {
                if (!draft.trim()) return;
                if (!(await save())) return;
                try {
                  await api.post("/" + s.doc.id + "/versions", {
                    commitMessage: draft.trim(),
                  });
                  setDraft("");
                  message.success("Version snapshot saved");
                  await reload();
                } catch {
                  message.error("Could not create snapshot.");
                }
              }}
            />
            <Button
              type="primary"
              icon={<History size={14} />}
              disabled={!draft.trim()}
              onClick={async () => {
                if (!(await save())) return;
                try {
                  await api.post("/" + s.doc.id + "/versions", {
                    commitMessage: draft.trim(),
                  });
                  setDraft("");
                  message.success("Version snapshot saved");
                  await reload();
                } catch {
                  message.error("Could not create snapshot.");
                }
              }}
            >
              Save
            </Button>
          </div>
          {versions.length ? (
            versions.map((v) => (
              <div className="doc-item" key={v.id}>
                <FileText size={17} />
                <div>
                  <strong>{v.commitMessage}</strong>
                  <small>
                    v{v.versionNumber} ·{" "}
                    {new Date(v.createdAt).toLocaleString()}
                  </small>
                </div>
                <Button
                  size="small"
                  onClick={() => {
                    s.edit((d) => (d.pages = JSON.parse(v.pagesJson)));
                    message.success(`Restored v${v.versionNumber}`);
                    close();
                  }}
                >
                  Restore
                </Button>
              </div>
            ))
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="No saved snapshots yet"
            />
          )}
        </>
      )}
      {kind === "workspace" && (
        <>
          <Select
            aria-label="Dự án"
            style={{ width: "100%", marginBottom: 12 }}
            value={projectId}
            onChange={setProjectId}
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
          />
          <label className="drawer-field-label">Tạo sơ đồ mới</label>
          <div className="panel-actions">
            <Input
              maxLength={200}
              placeholder="Tên sơ đồ…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPressEnter={() => {
                if (!draft.trim()) return;
                openDoc({
                  projectId,
                  id: uid(),
                  title: draft.trim(),
                  pages: [blank()],
                });
                close();
              }}
            />
            <Button
              type="primary"
              icon={<Plus size={14} />}
              disabled={!draft.trim()}
              onClick={() => {
                openDoc({
                  projectId,
                  id: uid(),
                  title: draft.trim(),
                  pages: [blank()],
                });
                close();
              }}
            >
              Create
            </Button>
          </div>
          <div className="section-kicker" style={{ marginTop: 18 }}>
            <span>Saved diagrams</span>
            <span>{docs.length}</span>
          </div>
          {docs.length ? (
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
                    onClick={async () => {
                      if (isCurrent) {
                        close();
                        return;
                      }
                      if (!(await save())) return;
                      try {
                        openDoc(await read(d.id));
                        close();
                      } catch {
                        message.error("Could not open workspace.");
                      }
                    }}
                  >
                    <span>{d.title}</span>
                    {isCurrent && <em className="current-pill">Open</em>}
                  </Button>
                  {docs.length > 1 && (
                    <button
                      type="button"
                      className="doc-del-btn"
                      aria-label={"Delete " + d.title}
                      title="Delete diagram"
                      onClick={() =>
                        modal.confirm({
                          title: `Delete "${d.title}"?`,
                          content:
                            "This diagram and its version snapshots will be permanently deleted.",
                          okText: "Delete",
                          okButtonProps: { danger: true },
                          onOk: async () => {
                            try {
                              await destroy(d.id);
                              const nextDocs = docs.filter(
                                (x) => x.id !== d.id,
                              );
                              setDocs(nextDocs);
                              if (isCurrent && nextDocs[0]) {
                                openDoc(await read(nextDocs[0].id));
                              }
                              message.success("Diagram deleted");
                            } catch {
                              message.error("Could not delete diagram.");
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
              description="No diagrams in this project"
            />
          )}
        </>
      )}
    </Drawer>
  );
}
