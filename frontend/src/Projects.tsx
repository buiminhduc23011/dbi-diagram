import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  App,
  Button,
  Drawer,
  Dropdown,
  Input,
  Result,
  Skeleton,
  Tooltip,
  type InputRef,
  type MenuProps,
} from "antd";
import {
  Archive,
  ArchiveRestore,
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  ChevronDown,
  Clock3,
  Copy,
  FilePlus2,
  Folder,
  FolderKanban,
  FolderPlus,
  Grid2X2,
  House,
  LayoutTemplate,
  Link2,
  List,
  Menu,
  Moon,
  MoreHorizontal,
  MoveRight,
  Pencil,
  Plus,
  Search,
  SearchX,
  ShieldCheck,
  Star,
  Sun,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import { Account, when } from "./Workspace";
import { http, editor, copyEditorLink, prefix, user } from "./api/session";
import {
  usePreviews,
  useWorkspace,
  type Project,
  type Diagram,
} from "./api/workspace";
import { WorkspaceDialogs, type Dialog } from "./components/WorkspaceDialogs";
import { DiagramPreview } from "./components/DiagramPreview";
import {
  templateIcons,
  templateTones,
  templateLabels,
} from "./components/TemplateChooser";
import { useTheme } from "./theme/useTheme";
import { matchWords, relativeTime } from "./utils/text";
import { templateCatalog } from "./utils/starterFlow";
import { useI18n } from "./i18n";
import { LanguageSwitch } from "./components/LanguageSwitch";
import "./projects.css";

const views = [
  { id: "home", label: "Overview", icon: House },
  { id: "active", label: "All projects", icon: FolderKanban },
  { id: "recent", label: "Recent diagrams", icon: Clock3 },
  { id: "starred", label: "Starred", icon: Star },
  { id: "archived", label: "Archived", icon: Archive },
];
const sortOptions = [
  { key: "latest", label: "Recently updated", icon: <Clock3 size={15} /> },
  { key: "first", label: "Oldest first", icon: <ArrowUpDown size={15} /> },
  { key: "name", label: "Name A – Z", icon: <ArrowDownAZ size={15} /> },
];

function itemName(item: Project | Diagram) {
  return "title" in item ? item.title : item.name;
}

function usePreference(key: string, fallback: string) {
  const storageKey = prefix() + key;
  const [value, set] = useState(() => {
    try {
      return localStorage.getItem(storageKey) || fallback;
    } catch {
      return fallback;
    }
  });
  return [
    value,
    (next: string) => {
      set(next);
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        /* Optional preference. */
      }
    },
  ] as const;
}

export function Projects({ id }: { id?: string }) {
  const { t, locale } = useI18n();
  const { message, modal } = App.useApp();
  const { dark, toggle } = useTheme();
  const params = new URLSearchParams(location.search);
  const [view, setView] = useState(
    () => views.find((v) => v.id === params.get("view"))?.id ?? "home",
  );
  const [search, setQuery] = useState("");
  const [listMode, setListMode] = usePreference("layout", "grid");
  const [order, setOrder] = usePreference("sort", "latest");
  const [limit, setLimit] = useState(12);
  const [drawer, setDrawer] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const query = search.trim();
  const input = useRef<InputRef>(null);
  const main = useRef<HTMLElement>(null);
  const pending = useRef(new Set<string>());
  const archive = !id && view === "archived";
  const home = !id && view === "home" && !query;
  const grid = listMode !== "list";
  const { projects, project, diagrams, loading, error, refresh, star } =
    useWorkspace(id, archive);
  const match = matchWords(search);
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const byOrder = (a: Project | Diagram, b: Project | Diagram) =>
    order === "name"
      ? itemName(a).localeCompare(itemName(b), locale, { numeric: true })
      : (order === "first" ? 1 : -1) * a.updatedAt.localeCompare(b.updatedAt);
  const foundProjects = projects
    .filter(
      (p) =>
        (view !== "starred" || p.isStarred) &&
        match(p.name + " " + (p.description ?? "")),
    )
    .sort(byOrder);
  const foundDocs = diagrams
    .filter(
      (d) =>
        (id || view !== "starred" || d.isStarred) &&
        match([d.title, d.description, names.get(d.projectId)].join(" ")),
    )
    .sort(byOrder);
  const showProjects =
    !id && view !== "recent" && (!query || foundProjects.length > 0);
  const showDocs = !archive && (id || view !== "active" || !!query);
  const visibleDocs = showDocs ? foundDocs.slice(0, home ? 8 : limit) : [];
  const preview = usePreviews(grid ? visibleDocs : []);
  const title = id
    ? project?.name
    : query
      ? t("Search results")
      : home
        ? t("Workspace")
        : t(views.find((v) => v.id === view)?.label ?? "");
  const newProject = () => setDialog({ kind: "project" });
  const create = (template?: number) =>
    setDialog({ kind: "diagram", template });
  const editProject = (p: Project) => setDialog({ kind: "project", item: p });

  function reset() {
    setQuery("");
    setDrawer(false);
    setLimit(12);
    main.current?.scrollTo(0, 0);
  }
  function navigate(tab: string) {
    const path = tab === "home" ? "/projects" : "/projects?view=" + tab;
    if (id) location.assign(path);
    else {
      if (path !== location.pathname + location.search)
        history.pushState(null, "", path);
      setView(tab);
      reset();
    }
  }

  useEffect(() => {
    document.title = (title || t("Projects")) + " · Flow Studio";
  }, [title, locale]);
  useEffect(() => {
    const update = () => {
      const next = new URLSearchParams(location.search).get("view");
      setView(views.find((v) => v.id === next)?.id ?? "home");
      reset();
    };
    function key(e: KeyboardEvent) {
      if (
        dialog ||
        drawer ||
        document.querySelector(".ant-modal-wrap:not([style*='display: none'])")
      )
        return;
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") ||
        (e.key === "/" &&
          !(e.target as HTMLElement).closest(
            "input,textarea,[contenteditable]",
          ))
      ) {
        e.preventDefault();
        input.current?.focus({ cursor: "all" });
      }
    }
    window.addEventListener("popstate", update);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("popstate", update);
      window.removeEventListener("keydown", key);
    };
  }, [dialog, drawer]);

  async function run(
    key: string,
    action: () => Promise<unknown>,
    success?: string,
  ) {
    if (pending.current.has(key)) return;
    pending.current.add(key);
    try {
      await action();
      if (success) {
        message.success(success);
        refresh();
      }
    } catch {
      message.error(t("The action did not complete. Please try again."));
    } finally {
      pending.current.delete(key);
    }
  }

  function remove(item: Project | Diagram) {
    const diagram = "title" in item;
    const path = (diagram ? "/diagrams/" : "/projects/") + item.id;
    modal.confirm({
      title: t("Delete “{name}”?", { name: itemName(item) }),
      content: diagram
        ? t(
            "The diagram and all of its versions will be deleted permanently.",
          )
        : t(
            "This will permanently delete the project, {count} diagrams and the entire version history. You can archive the project instead to keep its data.",
            { count: item.diagramCount },
          ),
      okText: diagram ? t("Delete diagram") : t("Delete project"),
      cancelText: t("Cancel"),
      okButtonProps: { danger: true },
      autoFocusButton: "cancel",
      onOk: async () => {
        try {
          await http.delete(path);
          if (id === item.id) location.assign("/projects");
          else {
            refresh();
            message.success(t("Deleted {name}", { name: itemName(item) }));
          }
        } catch (e) {
          message.error(t("Could not delete. Please try again."));
          throw e;
        }
      },
    });
  }
  function changeArchive(p: Project) {
    void run(
      p.id,
      () =>
        http.put("/projects/" + p.id, {
          name: p.name,
          description: p.description,
          color: p.color,
          isArchived: !p.isArchived,
        }),
      p.isArchived ? t("Project restored") : t("Project moved to archive"),
    );
  }
  function actions(item: Project | Diagram) {
    const diagram = "title" in item;
    const items: MenuProps["items"] = diagram
      ? [
          {
            key: "link",
            label: t("Copy link"),
            icon: <Link2 size={15} />,
          },
          { key: "rename", label: t("Rename"), icon: <Pencil size={15} /> },
          { key: "copy", label: t("Duplicate"), icon: <Copy size={15} /> },
          { key: "move", label: t("Move"), icon: <MoveRight size={15} /> },
        ]
      : [
          { key: "edit", label: t("Edit project"), icon: <Pencil size={15} /> },
          {
            key: "archive",
            label: item.isArchived ? t("Restore") : t("Archive"),
            icon: item.isArchived ? (
              <ArchiveRestore size={15} />
            ) : (
              <Archive size={15} />
            ),
          },
        ];
    items.push(
      { type: "divider" },
      {
        key: "delete",
        label: diagram ? t("Delete diagram") : t("Delete project"),
        danger: true,
        icon: <Trash2 size={15} />,
      },
    );
    const label = item.isStarred
      ? t("Unstar {name}", { name: itemName(item) })
      : t("Star {name}", { name: itemName(item) });
    return (
      <div className="item-actions">
        <Tooltip title={label}>
          <button
            className="star-button"
            aria-label={label}
            aria-pressed={item.isStarred}
            onClick={() => void run(item.id + "-star", () => star(item))}
          >
            <Star size={16} fill={item.isStarred ? "currentColor" : "none"} />
          </button>
        </Tooltip>
        <Dropdown
          trigger={["click"]}
          placement="bottomRight"
          menu={{
            items,
            onClick: ({ key }) => {
              if (key === "delete") remove(item);
              else if (diagram) {
                if (key === "link")
                  void run("link", async () => {
                    await copyEditorLink(item.id);
                    message.success(
                      t("Link copied. Access permissions stay unchanged."),
                    );
                  });
                if (key === "rename" || key === "move")
                  setDialog({ kind: key, item });
                if (key === "copy")
                  void run(
                    item.id,
                    async () => {
                      const { data } = await http.get("/diagrams/" + item.id);
                      await http.post("/diagrams", {
                        title: data.title.slice(0, 190) + t(" (copy)"),
                        description: data.description,
                        pagesJson: data.pagesJson,
                        projectId: data.projectId,
                      });
                    },
                    t("Diagram duplicated"),
                  );
              } else if (key === "edit") editProject(item);
              else if (key === "archive") changeArchive(item);
            },
          }}
        >
          <button
            aria-label={t("Actions for {name}", { name: itemName(item) })}
          >
            <MoreHorizontal size={17} />
          </button>
        </Dropdown>
      </div>
    );
  }

  const menu = (
    <nav className="project-nav" aria-label={t("Project navigation")}>
      <div className="nav-links">
        {views.map(({ id: key, label, icon: Icon }) => (
          <button
            key={key}
            aria-current={!id && view === key ? "page" : undefined}
            onClick={() => navigate(key)}
          >
            <Icon size={18} />
            {t(label)}
          </button>
        ))}
      </div>
      <div className="project-nav-label">
        {archive ? t("Archive") : t("Your projects")}
        {!archive && (
          <button
            aria-label={t("Add project")}
            onClick={() => {
              setDrawer(false);
              newProject();
            }}
          >
            <Plus size={16} />
          </button>
        )}
      </div>
      <div className="project-nav-items">
        {projects.map((p) => (
          <a
            key={p.id}
            href={"/projects/" + p.id}
            aria-current={id === p.id ? "page" : undefined}
          >
            <i style={{ background: p.color }} />
            <span title={p.name}>{p.name}</span>
            <small>{p.diagramCount}</small>
          </a>
        ))}
        {!loading && !projects.length && (
          <span>{archive ? t("Archive is empty") : t("No projects yet")}</span>
        )}
      </div>
      {!archive && (
        <button
          className="nav-templates"
          onClick={() => {
            setDrawer(false);
            create(0);
          }}
        >
          <LayoutTemplate size={17} /> {t("Template gallery")}{" "}
          <ArrowRight size={14} />
        </button>
      )}
    </nav>
  );

  const controls = (
    <div className="view-options">
      <Dropdown
        trigger={["click"]}
        menu={{
          items: sortOptions.map((item) => ({ ...item, label: t(item.label) })),
          selectable: true,
          selectedKeys: [order],
          onClick: ({ key }) => setOrder(key),
        }}
      >
        <Button
          type="text"
          aria-label={t("Sort")}
          icon={<ArrowUpDown size={15} />}
        >
          <span>
            {t(sortOptions.find((s) => s.key === order)?.label ?? "")}
          </span>
          <ChevronDown size={13} />
        </Button>
      </Dropdown>
      <div role="group" aria-label={t("View mode")} className="mode-toggle">
        <button
          aria-label={t("Grid view")}
          aria-pressed={grid}
          onClick={() => setListMode("grid")}
        >
          <Grid2X2 size={16} />
        </button>
        <button
          aria-label={t("List view")}
          aria-pressed={!grid}
          onClick={() => setListMode("list")}
        >
          <List size={17} />
        </button>
      </div>
    </div>
  );
  const showAll = (view: string) => (
    <button className="see-all" onClick={() => navigate(view)}>
      {t("See all")} <ArrowRight size={14} />
    </button>
  );
  const empty = (
    icon: ReactNode,
    heading: string,
    sub: string,
    action?: ReactNode,
  ) => (
    <div className="work-empty">
      {icon}
      <h3>{heading}</h3>
      <p>{sub}</p>
      {action}
    </div>
  );
  const newDiagram = (
    <Button type="primary" icon={<Plus size={17} />} onClick={() => create()}>
      {t("New diagram")}
    </Button>
  );
  const noMatches =
    (query || view === "starred") &&
    (!showProjects || !foundProjects.length) &&
    !visibleDocs.length;
  const shortcuts = (
    <section className="quick-templates">
      <div className="work-section-title">
        <h2>{t("Quick start")}</h2>
        <button className="see-all" onClick={() => create(0)}>
          {t("Template gallery")} <ArrowRight size={14} />
        </button>
      </div>
      <div className="quick-grid">
        <button onClick={() => create()} className="quick-blank">
          <i className="template-icon">
            <Plus size={20} />
          </i>
          <span>{t("Blank diagram")}</span>
        </button>
        {templateCatalog.slice(0, 4).map((tpl, i) => {
          const Icon = templateIcons[i];
          return (
            <button
              key={tpl.title}
              onClick={() => create(i)}
              className={templateTones[i]}
            >
              <i className="template-icon">
                <Icon size={19} />
              </i>
              <span>{t(templateLabels[i])}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
  return (
    <div className="workspace-screen dashboard">
      <header className="project-bar">
        <Button
          className="nav-toggle"
          type="text"
          aria-label={t("Open navigation")}
          onClick={() => setDrawer(true)}
          icon={<Menu size={20} />}
        />
        <a className="ws-brand-link" href="/projects">
          <img width="36" height="36" src="/icon.png" alt="" />
          Flow Studio
        </a>
        <Input
          ref={input}
          className="global-search"
          value={search}
          aria-label={id ? t("Search diagrams in project") : t("Search projects or diagrams")}
          placeholder={
            id ? t("Search diagrams in project…") : t("Search projects or diagrams…")
          }
          prefix={<Search size={17} />}
          suffix={
            search ? (
              <button
                aria-label={t("Clear search")}
                onClick={() => {
                  setQuery("");
                  input.current?.focus();
                }}
              >
                <X size={16} />
              </button>
            ) : (
              <kbd>
                {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
              </kbd>
            )
          }
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(12);
            main.current?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQuery("");
              input.current?.blur();
            }
          }}
        />
        <div className="bar-account">
          {user.role === "Admin" && (
            <Tooltip title={t("System administration")}>
              <Button
                type="text"
                href="/admin"
                aria-label={t("System administration")}
                icon={<ShieldCheck size={18} />}
              />
            </Tooltip>
          )}
          <LanguageSwitch compact />
          <Tooltip title={dark ? t("Light theme") : t("Dark theme")}>
            <Button
              type="text"
              aria-label={dark ? t("Light theme") : t("Dark theme")}
              icon={dark ? <Sun size={18} /> : <Moon size={18} />}
              onClick={toggle}
            />
          </Tooltip>
          <i className="divider" />
          <Account />
        </div>
      </header>
      <aside className="project-sidebar">{menu}</aside>
      <Drawer
        title="Flow Studio"
        placement="left"
        className="nav-drawer"
        width={285}
        open={drawer}
        onClose={() => setDrawer(false)}
      >
        {menu}
      </Drawer>
      <main ref={main} className="project-main">
        <div className="project-body">
          {id && (
            <a
              className="project-back"
              href={
                project?.isArchived ? "/projects?view=archived" : "/projects"
              }
            >
              <ArrowLeft size={14} />
              {project?.isArchived ? t("Archived") : t("Overview")}
            </a>
          )}
          {loading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : error ? (
            <Result
              status="warning"
              title={error}
              extra={<Button onClick={refresh}>{t("Retry")}</Button>}
            />
          ) : (
            <>
              <div className="project-heading">
                <div>
                  <h1>
                    {project && (
                      <Folder
                        size={25}
                        color={project.color}
                        fill={project.color}
                      />
                    )}{" "}
                    {title}
                  </h1>
                  {project?.description && <p>{project.description}</p>}
                </div>
                <div className="project-actions">
                  {project && actions(project)}
                  {project?.isArchived ? (
                    <Button
                      type="primary"
                      icon={<ArchiveRestore size={16} />}
                      onClick={() => changeArchive(project)}
                    >
                      {t("Restore")}
                    </Button>
                  ) : (
                    !archive && (
                      <>
                        {project ? (
                          <Button
                            onClick={() => create(0)}
                            icon={<LayoutTemplate size={16} />}
                          >
                            {t("Use template")}
                          </Button>
                        ) : (
                          <Button
                            onClick={newProject}
                            type={view === "active" ? "primary" : "default"}
                            icon={<FolderPlus size={16} />}
                          >
                            {t("New project")}
                          </Button>
                        )}
                        {view !== "active" && newDiagram}
                      </>
                    )
                  )}
                </div>
              </div>
              {project?.isArchived && (
                <Alert message={t("Project is archived")} showIcon type="info" />
              )}
              {home && shortcuts}
              {noMatches ? (
                query ? (
                  empty(
                    <SearchX />,
                    t("No results"),
                    t("Try another keyword or search by project name."),
                    <Button onClick={() => setQuery("")}>
                      {t("Clear search")}
                    </Button>,
                  )
                ) : (
                  empty(
                    <Star />,
                    t("Nothing starred yet"),
                    t("Click the star beside a project or diagram to find it here."),
                    <Button onClick={() => navigate("home")}>
                      {t("Back to overview")}
                    </Button>,
                  )
                )
              ) : (
                <>
                  {showProjects &&
                    (view !== "starred" || foundProjects.length > 0) && (
                      <section>
                        <div className="work-section-title">
                          <h2>
                            {t("Projects")} <small>{foundProjects.length}</small>
                          </h2>
                          {home ? showAll("active") : controls}
                        </div>
                        {foundProjects.length ? (
                          <div
                            className={grid ? "work-grid folders" : "work-list"}
                          >
                            {foundProjects
                              .slice(0, home ? 4 : limit)
                              .map((p) => (
                                <article
                                  key={p.id}
                                  className="file-card project-card"
                                >
                                  <Folder
                                    size={30}
                                    strokeWidth={1.5}
                                    fill={p.color}
                                    color={p.color}
                                  />
                                  <div className="file-info">
                                    <a
                                      href={"/projects/" + p.id}
                                      title={p.name}
                                    >
                                      {p.name}
                                    </a>
                                    <small>
                                      {t("{count} diagrams", {
                                        count: p.diagramCount,
                                      })}
                                    </small>
                                  </div>
                                  {!home && (
                                    <p title={p.description}>{p.description}</p>
                                  )}
                                  {!home && (
                                    <time
                                      dateTime={p.updatedAt}
                                      title={when(p.updatedAt, locale)}
                                    >
                                      {relativeTime(p.updatedAt)}
                                    </time>
                                  )}
                                  {actions(p)}
                                </article>
                              ))}
                          </div>
                        ) : (
                          empty(
                            <Folder />,
                            archive
                              ? t("No archived projects yet")
                              : t("Create your first project"),
                            archive
                              ? t("Archived projects will appear here.")
                              : t("Group related diagrams into one project."),
                            !archive && (
                              <Button
                                onClick={newProject}
                                icon={<Plus size={16} />}
                              >
                                {t("Create project")}
                              </Button>
                            ),
                          )
                        )}
                      </section>
                    )}
                  {showDocs &&
                  (foundDocs.length ||
                    (!query &&
                      view !== "starred" &&
                      (!home || projects.length))) ? (
                    <section>
                      <div className="work-section-title">
                        <h2>
                          {home ? t("Recent diagrams") : t("Diagrams")}{" "}
                          <small>{foundDocs.length}</small>
                        </h2>
                        {(home || !showProjects || !foundProjects.length) &&
                          controls}
                      </div>
                      {foundDocs.length ? (
                        <div
                          className={grid ? "work-grid documents" : "work-list"}
                        >
                          {visibleDocs.map((d) => {
                            const card = preview(d),
                              pages = d.pageCount ?? card?.pageCount;
                            return (
                              <article
                                key={d.id}
                                className="file-card diagram-card"
                              >
                                {grid && (
                                  <div className="card-canvas preview-bg">
                                    {card?.nodes.length === 0 &&
                                    card.pageCount ? (
                                      <span>{t("Blank diagram")}</span>
                                    ) : (
                                      <DiagramPreview data={card} />
                                    )}
                                    {!id && !!pages && (
                                      <small>
                                        {t("{count} pages", { count: pages })}
                                      </small>
                                    )}
                                  </div>
                                )}
                                {!grid && (
                                  <Workflow size={20} color="var(--accent)" />
                                )}
                                <div className="file-info">
                                  <a href={editor(d.id)} title={d.title}>
                                    {d.title}
                                  </a>
                                  <small>
                                    {id
                                      ? pages
                                        ? t("{count} pages", { count: pages })
                                        : ""
                                      : names.get(d.projectId)}
                                  </small>
                                </div>
                                <time
                                  dateTime={d.updatedAt}
                                  title={when(d.updatedAt, locale)}
                                >
                                  {relativeTime(d.updatedAt)}
                                </time>
                                {actions(d)}
                              </article>
                            );
                          })}
                        </div>
                      ) : (
                        empty(
                          <FilePlus2 />,
                          project
                            ? t("This project has no diagrams yet")
                            : t("No recent diagrams"),
                          project?.isArchived
                            ? t("Restore the project to add diagrams.")
                            : t("Use a template or start from a blank page."),
                          !project?.isArchived && (
                            <Button
                              onClick={() => create(0)}
                              icon={<LayoutTemplate size={16} />}
                            >
                              {t("Choose a template")}
                            </Button>
                          ),
                        )
                      )}
                      {home && foundDocs.length > visibleDocs.length && (
                        <div className="load-more">{showAll("recent")}</div>
                      )}
                    </section>
                  ) : null}
                  {!home &&
                    ((showProjects && foundProjects.length > limit) ||
                      (showDocs && foundDocs.length > limit)) && (
                      <div className="load-more">
                        <Button onClick={() => setLimit((n) => n + 12)}>
                          {t("Show more")}
                        </Button>
                      </div>
                    )}
                </>
              )}
            </>
          )}
        </div>
      </main>
      {dialog && (
        <WorkspaceDialogs
          dialog={dialog}
          projects={archive ? [] : projects}
          project={project?.isArchived ? undefined : project}
          refresh={refresh}
          close={() => setDialog(undefined)}
        />
      )}
    </div>
  );
}
