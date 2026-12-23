import { App, Button, Dropdown, Layout, Tooltip, Typography } from "antd";
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CloudOff,
  CloudUpload,
  Code2,
  Download,
  Ellipsis,
  FileJson,
  FileCode2,
  FolderOpen,
  History,
  Image,
  Keyboard,
  LayoutTemplate,
  Moon,
  Presentation,
  Sun,
  TriangleAlert,
  Upload,
  Link2,
} from "lucide-react";
import { Account } from "../../Workspace";
import { useTheme } from "../../theme/useTheme";
import { useFlowStore, current } from "../../store/useFlowStore";
import { statusLabels, type SaveStatus } from "../../api/useDocumentSave";
import { download } from "../../utils/exportUtils";
import { copyEditorLink } from "../../api/session";
import { useI18n } from "../../i18n";
import { LanguageSwitch } from "../LanguageSwitch";

export function SaveBadge({
  status,
  save,
}: {
  status: SaveStatus;
  save: () => Promise<boolean>;
}) {
  const { t } = useI18n();
  const Icon =
    status === "Saved"
      ? CircleCheck
      : status === "Saving"
        ? CloudUpload
        : status === "Saved locally"
          ? CloudOff
          : TriangleAlert;
  return (
    <Tooltip title={t("Save now (Ctrl S)")}>
      <button
        className="save-status"
        data-status={status}
        onClick={() => void save()}
      >
        <Icon size={14} />
        <span role="status">{t(statusLabels[status])}</span>
      </button>
    </Tooltip>
  );
}

export default function EditorHeader({
  status,
  save,
  compact,
  panel,
  toggle,
  present,
  importFile,
}: {
  status: SaveStatus;
  save: () => Promise<boolean>;
  compact: boolean;
  panel: string;
  toggle: (panel: string) => void;
  present: () => void;
  importFile: () => void;
}) {
  const { t } = useI18n();
  const { doc, edit } = useFlowStore();
  const { message } = App.useApp();
  const { dark, toggle: theme } = useTheme();
  const project = "/projects/" + (doc.projectId ?? "");
  const navigate: React.MouseEventHandler<HTMLAnchorElement> = async (
    event,
  ) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    const href = event.currentTarget.href;
    if (await save()) location.assign(href);
  };
  const tools = [
    { key: "templates", name: t("Template gallery"), Icon: LayoutTemplate },
    { key: "mermaid", name: t("Mermaid code"), Icon: Code2 },
    { key: "history", name: t("Version history"), Icon: History },
    { key: "present", name: t("Present"), Icon: Presentation },
    {
      key: "theme",
      name: dark ? t("Light theme") : t("Dark theme"),
      Icon: dark ? Sun : Moon,
    },
  ];
  const run = (key: string) => {
    if (key === "present") present();
    else if (key === "theme") theme();
    else toggle(key);
  };
  return (
    <Layout.Header className="header">
      <h1 className="sr-only">{doc.title}</h1>
      <a
        className="brand"
        href="/projects"
        onClick={navigate}
        aria-label={t("Back to overview")}
      >
        <img src="/icon.png" alt="" width={32} height={32} />
        <span className="brand-name">Flow Studio</span>
      </a>
      <i className="divider" />
      <a
        className="workspace-link"
        title={doc.projectName}
        href={project}
        onClick={navigate}
      >
        {doc.projectName || t("Project")}
      </a>
      <ChevronRight size={14} className="crumb-slash" />
      <Tooltip title={t("Switch diagram")}>
        <button
          type="button"
          className="tool"
          aria-label={t("Switch diagram")}
          aria-pressed={panel === "workspace"}
          onClick={() => toggle("workspace")}
        >
          <FolderOpen size={17} />
        </button>
      </Tooltip>
      <Typography.Text
        className="doc-title"
        title={doc.title}
        tabIndex={0}
        role="button"
        aria-label={t("Rename {title}", { title: doc.title })}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            event.currentTarget.click();
          }
        }}
        editable={{
          triggerType: ["text"],
          maxLength: 200,
          onChange: (v) => {
            if (v.trim() && v.trim() !== doc.title)
              edit((d) => (d.title = v.trim()));
          },
        }}
      >
        {doc.title}
      </Typography.Text>
      {!compact && <SaveBadge status={status} save={save} />}
      <div className="header-right">
        {!compact ? (
          tools.map(({ key, name, Icon }) => (
            <Tooltip key={key} title={name}>
              <button
                className={"tool" + (panel === key ? " active" : "")}
                aria-label={name}
                onClick={() => run(key)}
              >
                <Icon size={17} />
              </button>
            </Tooltip>
          ))
        ) : (
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                ...tools.map(({ key, name, Icon }) => ({
                  key,
                  label: name,
                  icon: <Icon size={16} />,
                })),
                {
                  key: "shortcuts",
                  label: t("Keyboard shortcuts"),
                  icon: <Keyboard size={16} />,
                },
                {
                  key: "project",
                  label: (
                    <a href={project} onClick={navigate}>
                      {t("Back to project")}
                    </a>
                  ),
                  icon: <FolderOpen size={16} />,
                },
              ],
              onClick: ({ key }) => {
                if (key !== "project") run(key);
              },
            }}
          >
            <button
              type="button"
              className="tool"
              aria-label={t("More tools")}
            >
              <Ellipsis size={20} />
            </button>
          </Dropdown>
        )}
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              {
                key: "link",
                icon: <Link2 size={15} />,
                label: t("Copy page link"),
              },
              { type: "divider" },
              { key: "png", icon: <Image size={15} />, label: t("Export PNG image") },
              {
                key: "svg",
                icon: <FileCode2 size={15} />,
                label: t("Export SVG image"),
              },
              {
                key: "json",
                icon: <FileJson size={15} />,
                label: t("Export diagram JSON"),
              },
              {
                key: "mmd",
                icon: <Code2 size={15} />,
                label: t("Export Mermaid code"),
              },
              { type: "divider" },
              {
                key: "png-transparent",
                icon: <Image size={15} />,
                label: t("PNG with transparent background"),
              },
              {
                key: "svg-transparent",
                icon: <FileCode2 size={15} />,
                label: t("SVG with transparent background"),
              },
              { type: "divider" },
              {
                key: "import",
                icon: <Upload size={15} />,
                label: t("Import JSON or Mermaid…"),
              },
            ],
            onClick: async ({ key }) => {
              if (key === "import") return importFile();
              if (key === "link") {
                try {
                  await copyEditorLink(doc.id, current().id);
                  message.success(
                    t(
                      "Page link copied. Access permissions stay unchanged.",
                    ),
                  );
                } catch {
                  message.error(
                    t(
                      "Could not copy. You can use the address in your browser instead.",
                    ),
                  );
                }
                return;
              }
              try {
                await download(key, doc, current());
              } catch (error) {
                message.error(
                  error instanceof Error
                    ? error.message
                    : t("Could not export the file."),
                );
              }
            },
          }}
        >
          <Button
            type="primary"
            aria-label={t("Export and import files")}
            className="export-menu icon-export-btn"
            icon={<Download size={16} />}
          >
            <span>{t("Export")}</span>
            <ChevronDown size={12} />
          </Button>
        </Dropdown>
      </div>
      <LanguageSwitch compact />
      <Account beforeLeave={save} />
    </Layout.Header>
  );
}
