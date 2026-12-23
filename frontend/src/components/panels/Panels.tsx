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
import { useI18n } from "../../i18n";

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
  const { t } = useI18n();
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
            name: s.doc.projectName ?? t("Current project"),
          });
        setProjects(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          message.error(t("Could not load the project list."));
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        message.warning(t("Sync the current diagram before switching."));
        return;
      }
      const currentDoc = useFlowStore.getState().doc;
      const nextDoc = id
        ? await read(id)
        : await createDiagram(draft.trim(), [blank()], projectId);
      if (currentDoc !== useFlowStore.getState().doc) {
        message.info(
          t("The diagram just changed. The open page was kept."),
        );
        if (!id) setDocs(await list(projectId));
        return;
      }
      openDoc(nextDoc);
      close();
    } catch {
      message.error(
        id
          ? t("Could not open the diagram.")
          : t("Could not create the diagram."),
      );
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
      message.warning(
        t("Add a start or event block to simulate the flow."),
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
        t("Show and unlock layers before replacing the whole page."),
      );
      return;
    }
    try {
      const changed = structuredClone(p);
      fromMermaid(draft, changed);
      const apply = () => {
        if (current() !== p) {
          message.warning(
            t("The page changed. Review the content again."),
          );
          return;
        }
        s.pageEdit((page) => Object.assign(page, changed));
        s.select([]);
        setTimeout(() => void rf.fitView({ padding: 0.23, maxZoom: 1.1 }), 60);
        message.success(t("Diagram updated from Mermaid code"));
      };
      const removed = p.nodes.filter(
        (n) => !changed.nodes.some((x) => x.id === n.id),
      ).length;
      const removedEdges = p.edges.filter(
        (e) => !changed.edges.some((x) => x.id === e.id),
      ).length;
      if (removed || removedEdges)
        modal.confirm({
          title: t("Replace page content?"),
          content: t(
            "The new code will remove {blocks} blocks and {edges} connections. You can undo this.",
            { blocks: removed, edges: removedEdges },
          ),
          okText: t("Apply"),
          cancelText: t("Cancel"),
          autoFocusButton: "cancel",
          onOk: apply,
        });
      else apply();
    } catch (e) {
      message.error(
        e instanceof Error
          ? e.message.slice(0, 200)
          : t("Invalid Mermaid code."),
      );
    }
  };

  if (!kind) return null;

  const isFinished = !!here && !stopped && next.length === 0;
  const isDecision = !!here && !stopped && next.length > 1;
  const simStatus = !here
    ? t("Missing start point")
    : stopped
      ? t("Paused")
      : isFinished
        ? t("Completed")
        : isDecision
          ? t("Waiting for branch")
          : autoPlay
            ? t("Running")
            : t("Step by step");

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
          <strong>{t("The canvas is empty")}</strong>
          <p>
            {t(
              "Add blocks to validate the flow structure and JSON data.",
            )}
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
                  {t("Found {count} issues", { count: errors.length })}
                </strong>
                <small>
                  {t("{errors} errors · {warnings} warnings", {
                    errors: errorCount,
                    warnings: warnCount,
                  })}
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
                    <span
                      className="issue-locate"
                      title={t("Locate on the diagram")}
                    >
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
                {t("Edit in properties panel")}
              </Button>
            )}
          </>
        ) : (
          <div className="panel-result">
            <CheckCircle2 size={30} />
            <h3>{t("No issues found")}</h3>
            <p>
              {t(
                "Validated the structure and JSON syntax of {blocks} blocks and {edges} connections.",
                { blocks: p.nodes.length, edges: p.edges.length },
              )}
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
            {autoPlay ? t("Pause") : t("Auto run")}
          </Button>
          <Tooltip title={t("Go back one step")}>
            <Button
              size="small"
              icon={<StepBack size={15} />}
              disabled={trace.length <= 1}
              onClick={stepBack}
            />
          </Tooltip>
          <Tooltip title={t("Restart from the beginning")}>
            <Button
              size="small"
              icon={<RotateCcw size={15} />}
              onClick={() => start(false, false)}
            />
          </Tooltip>
          <Select
            size="small"
            aria-label={t("Simulation speed")}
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
              <span className="sim-step-num">
                {t("Step {step}", { step: trace.length })}
              </span>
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
              <h3>
                {here?.data.label ?? t("No start point yet")}
              </h3>
              <small>
                {here
                  ? [t(names[here.data.shape]), ownerMeta, here.data.sla]
                      .filter(Boolean)
                      .join(" · ")
                  : t("Add a start block or event to run")}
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
                <span>{t("Data and signals")}</span>
              </div>
              <pre>{here.data.payload.trim()}</pre>
            </div>
          )}

          {here && !stopped && next.length > 0 && (
            <div className="sim-branches">
              <span className="sim-prompt">
                {next.length > 1
                  ? t("Choose a response branch")
                  : t("Next step")}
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
                      {target?.data.label || t("Next step")}
                    </span>
                    <ArrowRight size={14} />
                  </button>
                );
              })}
            </div>
          )}

          {isFinished && (
            <p className="sim-complete-msg">
              <CheckCircle2 size={14} /> {t("Reached the end of the branch.")}
            </p>
          )}
          {stopped && (
            <p className="sim-stopped-msg">
              {t(
                "Paused. Run again or choose a step from the history to continue.",
              )}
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
            {t("Simulate from the selected block")}
          </Button>
        )}

        <div className="trace-section">
          <div className="section-kicker">
            <span>{t("Run history")}</span>
            <span>{t("{count} steps", { count: trace.length })}</span>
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
                  title={t("Return to this step")}
                  onClick={() => jumpToStep(i)}
                >
                  <span className="trace-index">{i + 1}</span>
                  <span className="trace-name">
                    {nodeObj?.data.protocol
                      ? `[${nodeObj.data.protocol}] `
                      : ""}
                    {nodeObj?.data.label ?? t("Deleted block")}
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
        <span>{t("Mermaid flow code")}</span>
        <button
          type="button"
          className="copy-link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(draft);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            } catch {
              message.warning(t("Could not access the clipboard"));
            }
          }}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? t("Copied") : t("Copy")}
        </button>
      </div>
      <Input.TextArea
        spellCheck={false}
        className="mermaid-textarea"
        aria-label={t("Mermaid source code")}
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
        {t("Apply to diagram")}
      </Button>
    </div>
  );

  const dockedTitles: Record<string, string> = {
    validate: t("Validate flow"),
    simulate: t("Simulate"),
    mermaid: t("Mermaid code"),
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
            aria-label={t("Close {panel}", { panel: dockedTitles[kind] })}
            title={t("Close panel (Esc)")}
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
        t("Draw diagrams"),
        [
          [t("Insert block at pointer"), "/"],
          [t("Add connected block"), t("Drag wire to empty canvas")],
          [t("Find blocks, APIs, PLCs or commands"), `${mod} K`],
          [t("Edit block or connection label"), t("Double-click")],
        ],
      ],
      [
        t("Navigation"),
        [
          [t("Pan temporarily"), t("Space + drag")],
          [t("Select / Pan canvas"), "V / H"],
          [t("Fit to frame"), "Shift 1"],
          [t("Focus mode"), "F"],
          [t("Show shortcuts"), "?"],
          [t("Zoom"), t("Scroll / Pinch")],
          [t("Reset zoom to 100%"), t("Click the % value")],
        ],
      ],
      [
        t("Editing"),
        [
          [t("Select all"), `${mod} A`],
          [t("Copy / Cut / Paste"), `${mod} C / X / V`],
          [t("Duplicate selection"), `${mod} D`],
          [t("Delete selection"), "Delete / Backspace"],
          [t("Undo / Redo"), `${mod} Z / Y`],
          [t("Save now"), `${mod} S`],
        ],
      ],
    ];
    return (
      <Modal
        open
        title={t("Keyboard shortcuts")}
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

  if (kind === "history")
    return <VersionHistory key={s.doc.id} close={close} save={save} />;
  if (kind !== "workspace") return null;

  return (
    <Drawer
      width={365}
      open
      title={t("Switch diagram")}
      placement="left"
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
      onClose={close}
    >
      <Select
        disabled={busy}
        aria-label={t("Project")}
        style={{ width: "100%", marginBottom: 12 }}
        value={projectId}
        onChange={setProjectId}
        options={projects.map((p) => ({ value: p.id, label: p.name }))}
      />
      <label htmlFor="new-diagram" className="drawer-field-label">
        {t("Create new diagram")}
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
          placeholder={t("Diagram name…")}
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
          {t("Create")}
        </Button>
      </form>
      <div className="section-kicker" style={{ marginTop: 18 }}>
        <span>{t("Saved diagrams")}</span>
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
                {isCurrent && (
                  <em className="current-pill">{t("Open")}</em>
                )}
              </Button>
              {!isCurrent && !busy && (
                <button
                  type="button"
                  className="doc-del-btn"
                  aria-label={t("Delete {title}", { title: d.title })}
                  title={t("Delete diagram")}
                  onClick={() =>
                    modal.confirm({
                      title: t("Delete “{title}”?", { title: d.title }),
                      content: t(
                        "The diagram and its version history will be deleted permanently.",
                      ),
                      okText: t("Delete"),
                      okButtonProps: { danger: true },
                      autoFocusButton: "cancel",
                      onOk: async () => {
                        try {
                          await destroy(d.id);
                          const nextDocs = docs.filter((x) => x.id !== d.id);
                          setDocs(nextDocs);
                          message.success(t("Diagram deleted"));
                        } catch {
                          message.error(t("Could not delete the diagram."));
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
          description={t("No diagrams in this project yet")}
        />
      )}
    </Drawer>
  );
}
