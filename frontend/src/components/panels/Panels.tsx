import { useState, useEffect } from "react";
import { App, Drawer, Input, Button, Empty } from "antd";
import {
  CheckCircle2,
  Play,
  History,
  FileText,
  Plus,
  Trash2,
  FolderOpen,
  ArrowRight,
} from "lucide-react";
import { useReactFlow } from "@xyflow/react";
import { useFlowStore, current } from "../../store/useFlowStore";
import { blank, uid, type Doc } from "../../model";
import { issues } from "../../utils/flowValidator";
import { toMermaid, fromMermaid } from "../../utils/mermaidConverter";
import { api, read, list, destroy } from "../../api/diagramApi";
type Version = {
  id: string;
  commitMessage: string;
  versionNumber: number;
  pagesJson: string;
  createdAt: string;
};
export function Panels({
  kind,
  close,
  onToken,
  save,
  openDoc,
}: {
  kind: string;
  close: () => void;
  onToken: (id: string) => void;
  save: () => Promise<boolean>;
  openDoc: (d: Doc) => void;
}) {
  const s = useFlowStore(),
    p = current(),
    rf = useReactFlow(),
    { message, modal } = App.useApp();
  const [draft, setDraft] = useState(""),
    [versions, setVersions] = useState<Version[]>([]),
    [docs, setDocs] = useState<{ id: string; title: string }[]>([]),
    [trace, setTrace] = useState<string[]>([]),
    [stopped, stop] = useState(false);
  const errors = issues(p),
    here = p.nodes.find((n) => n.id === trace.at(-1)),
    next = p.edges.filter((e) => e.source === here?.id);
  const focus = (id?: string) => {
    const n = p.nodes.find((n) => n.id === id);
    if (n) {
      s.select([n.id]);
      rf.setCenter(
        n.position.x + (n.width ?? 172) / 2,
        n.position.y + (n.height ?? 54) / 2,
        { zoom: 1.1, duration: 250 },
      );
    }
  };
  function step(id: string) {
    setTrace((t) => [...t, id]);
    onToken(id);
    focus(id);
  }
  function start() {
    const n = p.nodes.find(
      (n) =>
        n.data.shape === "terminal" && !p.edges.some((e) => e.target === n.id),
    );
    setTrace([]);
    stop(false);
    if (n) step(n.id);
    else message.warning("Add a start terminal to run the flow.");
  }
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
    if (kind === "history") void reload();
    if (kind === "workspace") list().then(setDocs);
    if (kind === "simulate") start();
    return () => onToken("");
  }, [kind, p.id, s.doc.id]);
  const mermaid = toMermaid(p);
  useEffect(() => {
    if (kind === "mermaid") setDraft(mermaid);
  }, [kind, mermaid]);
  const titles: Record<string, string> = {
    workspace: "Workspaces",
    history: "Version history",
    validate: "Flow validation",
    simulate: "Flow simulation",
    mermaid: "Mermaid code",
    shortcuts: "Keyboard shortcuts",
  };
  if (kind === "mermaid")
    return (
      <div className="code-panel">
        <div className="pane-heading">
          Mermaid code<button onClick={close}>×</button>
        </div>
        <Input.TextArea
          spellCheck={false}
          aria-label="Mermaid source"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button
          type="primary"
          onClick={() => {
            try {
              s.pageEdit((page) => fromMermaid(draft, page));
              message.success("Canvas updated");
            } catch (e) {
              message.error(String(e));
            }
          }}
        >
          Apply to canvas
        </Button>
      </div>
    );
  return (
    <Drawer
      width={365}
      open={!!titles[kind]}
      title={titles[kind]}
      placement={kind === "workspace" ? "left" : "right"}
      onClose={close}
    >
      {kind === "validate" &&
        (errors.length ? (
          errors.map((err, i) => (
            <Button
              block
              className="issue"
              key={i}
              onClick={() => {
                focus(err.id);
                if (err.id) close();
              }}
            >
              {err.text}
            </Button>
          ))
        ) : (
          <div className="panel-result">
            <CheckCircle2 size={32} />
            <h3>Flow validated</h3>
            <p>All {p.nodes.length} shapes passed the structural checks.</p>
          </div>
        ))}
      {kind === "simulate" && (
        <>
          <div className="panel-card">
            <Play size={18} />
            <h3>{here?.data.label ?? "No start terminal"}</h3>
            {here &&
              !stopped &&
              (next.length ? (
                next.map((e) => (
                  <Button
                    key={e.id}
                    onClick={() => step(e.target)}
                    icon={<ArrowRight size={13} />}
                  >
                    {e.label ? String(e.label) : "Next step"}
                  </Button>
                ))
              ) : (
                <p>End of flow</p>
              ))}
          </div>
          <h4>Execution trace</h4>
          {trace.map((id, i) => (
            <div key={i} className="trace">
              <span>{i + 1}</span>
              {p.nodes.find((n) => n.id === id)?.data.label}
            </div>
          ))}
          <div className="panel-actions">
            <Button onClick={start}>Restart</Button>
            <Button
              onClick={() => {
                stop(true);
                onToken("");
              }}
            >
              Stop
            </Button>
          </div>
        </>
      )}
      {kind === "history" && (
        <>
          <label>Snapshot message</label>
          <Input
            maxLength={300}
            placeholder="Describe this version"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button
            className="panel-action"
            type="primary"
            icon={<History size={15} />}
            disabled={!draft.trim()}
            onClick={async () => {
              if (!(await save())) return;
              try {
                await api.post("/" + s.doc.id + "/versions", {
                  commitMessage: draft,
                });
                setDraft("");
                await reload();
              } catch {
                message.error("Could not create snapshot.");
              }
            }}
          >
            Save version
          </Button>
          {versions.length ? (
            versions.map((v) => (
              <div className="doc-item" key={v.id}>
                <FileText size={18} />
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
                    close();
                  }}
                >
                  Restore
                </Button>
              </div>
            ))
          ) : (
            <Empty description="No saved versions" />
          )}
        </>
      )}
      {kind === "workspace" && (
        <>
          <div className="panel-actions">
            <Input
              maxLength={200}
              placeholder="Workspace name"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button
              type="primary"
              icon={<Plus size={14} />}
              disabled={!draft.trim()}
              onClick={() => {
                openDoc({ id: uid(), title: draft.trim(), pages: [blank()] });
                close();
              }}
            >
              Create
            </Button>
          </div>
          {docs.map((d) => (
            <div className="doc-item" key={d.id}>
              <FolderOpen size={17} />
              <button
                onClick={async () => {
                  try {
                    openDoc(await read(d.id));
                    close();
                  } catch {
                    message.error("Could not open workspace.");
                  }
                }}
              >
                {d.title}
              </button>
              <button
                title="Delete workspace"
                onClick={() =>
                  modal.confirm({
                    title: "Delete " + d.title + "?",
                    okText: "Delete",
                    okButtonProps: { danger: true },
                    onOk: async () => {
                      await destroy(d.id);
                      const remaining = await list();
                      if (s.doc.id === d.id)
                        openDoc(
                          remaining[0]
                            ? await read(remaining[0].id)
                            : {
                                id: uid(),
                                title: "Untitled workspace",
                                pages: [blank()],
                              },
                        );
                      setDocs(remaining);
                    },
                  })
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </>
      )}
      {kind === "shortcuts" &&
        [
          ["Undo", "Ctrl Z"],
          ["Redo", "Ctrl Y"],
          ["Duplicate", "Ctrl D"],
          ["Save", "Ctrl S"],
          ["Delete selection", "Delete"],
          ["Select tool", "V"],
          ["Pan tool", "H"],
          [
            "Find a shape",
            /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K",
          ],
        ].map(([n, k]) => (
          <div className="field-row" key={n}>
            {n}
            <kbd>{k}</kbd>
          </div>
        ))}
    </Drawer>
  );
}
