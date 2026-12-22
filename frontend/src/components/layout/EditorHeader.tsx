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

export function SaveBadge({
  status,
  save,
}: {
  status: SaveStatus;
  save: () => Promise<boolean>;
}) {
  const Icon =
    status === "Saved"
      ? CircleCheck
      : status === "Saving"
        ? CloudUpload
        : status === "Saved locally"
          ? CloudOff
          : TriangleAlert;
  return (
    <Tooltip title="Lưu ngay (Ctrl S)">
      <button
        className="save-status"
        data-status={status}
        onClick={() => void save()}
      >
        <Icon size={14} />
        <span role="status">{statusLabels[status]}</span>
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
    { key: "templates", name: "Thư viện mẫu", Icon: LayoutTemplate },
    { key: "mermaid", name: "Mã Mermaid", Icon: Code2 },
    { key: "history", name: "Lịch sử phiên bản", Icon: History },
    { key: "present", name: "Trình chiếu", Icon: Presentation },
    {
      key: "theme",
      name: dark ? "Giao diện sáng" : "Giao diện tối",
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
        aria-label="Về tổng quan"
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
        {doc.projectName || "Dự án"}
      </a>
      <ChevronRight size={14} className="crumb-slash" />
      <Tooltip title="Chuyển sơ đồ">
        <button
          type="button"
          className="tool"
          aria-label="Chuyển sơ đồ"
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
        aria-label={"Đổi tên " + doc.title}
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
                  label: "Phím tắt",
                  icon: <Keyboard size={16} />,
                },
                {
                  key: "project",
                  label: (
                    <a href={project} onClick={navigate}>
                      Về dự án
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
            <button type="button" className="tool" aria-label="Công cụ khác">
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
                label: "Sao chép liên kết trang",
              },
              { type: "divider" },
              { key: "png", icon: <Image size={15} />, label: "Xuất ảnh PNG" },
              {
                key: "svg",
                icon: <FileCode2 size={15} />,
                label: "Xuất ảnh SVG",
              },
              {
                key: "json",
                icon: <FileJson size={15} />,
                label: "Xuất sơ đồ JSON",
              },
              {
                key: "mmd",
                icon: <Code2 size={15} />,
                label: "Xuất mã Mermaid",
              },
              { type: "divider" },
              {
                key: "png-transparent",
                icon: <Image size={15} />,
                label: "PNG nền trong suốt",
              },
              {
                key: "svg-transparent",
                icon: <FileCode2 size={15} />,
                label: "SVG nền trong suốt",
              },
              { type: "divider" },
              {
                key: "import",
                icon: <Upload size={15} />,
                label: "Nhập JSON hoặc Mermaid…",
              },
            ],
            onClick: async ({ key }) => {
              if (key === "import") return importFile();
              if (key === "link") {
                try {
                  await copyEditorLink(doc.id, current().id);
                  message.success(
                    "Đã sao chép liên kết trang. Quyền truy cập vẫn giữ nguyên.",
                  );
                } catch {
                  message.error(
                    "Không sao chép được. Bạn có thể dùng địa chỉ trên trình duyệt.",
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
                    : "Không xuất được tệp.",
                );
              }
            },
          }}
        >
          <Button
            type="primary"
            aria-label="Xuất và nhập tệp"
            className="export-menu icon-export-btn"
            icon={<Download size={16} />}
          >
            <span>Xuất</span>
            <ChevronDown size={12} />
          </Button>
        </Dropdown>
      </div>
      <Account beforeLeave={save} />
    </Layout.Header>
  );
}
