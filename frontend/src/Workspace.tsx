import { useState } from "react";
import {
  App,
  Alert,
  Avatar,
  Button,
  Dropdown,
  Input,
  Modal,
  Space,
  Typography,
} from "antd";
import {
  Sun,
  Moon,
  LogOut,
  KeyRound,
  ShieldCheck,
  FolderKanban,
  ChevronDown,
} from "lucide-react";
import { http, user, logout } from "./api/session";
import { useTheme } from "./theme/useTheme";
import "./workspace.css";

export const when = (s?: string) =>
  s
    ? new Date(s).toLocaleString("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";

export function Account({
  beforeLeave,
}: { beforeLeave?: () => Promise<boolean> } = {}) {
  const { dark, toggle } = useTheme();
  const [settings, show] = useState(false),
    [tokens, setTokens] = useState<
      { id: string; name: string; createdAt: string }[]
    >([]),
    [loading, setLoading] = useState(false),
    [failed, setFailed] = useState(false),
    [creating, setCreating] = useState(false),
    [name, setName] = useState(""),
    [secret, setSecret] = useState("");
  const { message, modal } = App.useApp();
  async function load() {
    setLoading(true);
    setFailed(false);
    try {
      setTokens((await http.get("/auth/tokens")).data);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        menu={{
          items: [
            {
              key: "profile",
              disabled: true,
              label: user.email || user.username,
            },
            { type: "divider" },
            {
              key: "projects",
              icon: <FolderKanban size={15} />,
              label: "Dự án",
            },
            ...(user.role === "Admin"
              ? [
                  {
                    key: "admin",
                    icon: <ShieldCheck size={15} />,
                    label: "Quản trị hệ thống",
                  },
                ]
              : []),
            {
              key: "tokens",
              icon: <KeyRound size={15} />,
              label: "Token cá nhân (MCP + API)",
            },
            {
              key: "theme",
              icon: dark ? <Sun size={15} /> : <Moon size={15} />,
              label: dark ? "Giao diện sáng" : "Giao diện tối",
            },
            { type: "divider" },
            { key: "logout", icon: <LogOut size={15} />, label: "Đăng xuất" },
          ],
          onClick: async ({ key }) => {
            if (
              beforeLeave &&
              ["logout", "projects", "admin"].includes(key) &&
              !(await beforeLeave())
            )
              return;
            if (key === "tokens") {
              show(true);
              void load();
            }
            if (key === "theme") toggle();
            if (key === "admin") location.assign("/admin");
            if (key === "logout")
              void logout().catch(() =>
                message.error("Không thể đăng xuất. Hãy thử lại."),
              );
            if (key === "projects") location.assign("/projects");
          },
        }}
      >
        <Button type="text" aria-label="Tài khoản" className="account-btn">
          <Avatar
            size={30}
            style={{
              background: "var(--bg-accent)",
              color: "var(--accent)",
              fontWeight: 700,
            }}
            src={user.avatarUrl}
          >
            {user.displayName[0]?.toUpperCase()}
          </Avatar>
          <span className="account-name">{user.displayName}</span>
          <ChevronDown size={14} />
        </Button>
      </Dropdown>
      <Modal
        title="Token cá nhân (MCP + API)"
        open={settings}
        footer={null}
        closable={!creating}
        maskClosable={!creating && !secret}
        keyboard={!creating}
        onCancel={() => {
          show(false);
          setSecret("");
          setName("");
        }}
      >
        <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
          Token hoạt động cho cả MCP và REST API, với đầy đủ quyền của tài khoản
          đang đăng nhập (dự án, sơ đồ, phiên bản…).
        </Typography.Paragraph>
        {failed && (
          <Alert
            type="warning"
            message="Không tải được danh sách token"
            action={
              <Button size="small" onClick={() => void load()}>
                Thử lại
              </Button>
            }
          />
        )}
        {!failed && !tokens.length && (
          <Typography.Text type="secondary">
            {loading ? "Đang tải…" : "Bạn chưa tạo token nào."}
          </Typography.Text>
        )}
        {!failed &&
          tokens.map((t) => (
            <div className="token-row" key={t.id}>
              <span>
                <b>{t.name}</b>
                <small>Tạo lúc {when(t.createdAt)}</small>
              </span>
              <Button
                danger
                size="small"
                disabled={creating || loading}
                aria-label={"Thu hồi " + t.name}
                onClick={() =>
                  modal.confirm({
                    title: "Thu hồi “" + t.name + "”?",
                    content:
                      "Các ứng dụng đang dùng token này sẽ mất quyền truy cập ngay.",
                    okText: "Thu hồi",
                    cancelText: "Hủy",
                    autoFocusButton: "cancel",
                    okButtonProps: { danger: true },
                    onOk: async () => {
                      try {
                        await http.delete("/auth/tokens/" + t.id);
                        setSecret("");
                        message.success("Đã thu hồi token");
                        await load();
                      } catch {
                        message.error("Không thu hồi được token.");
                      }
                    },
                  })
                }
              >
                Thu hồi
              </Button>
            </div>
          ))}
        <Space.Compact style={{ width: "100%", marginTop: 10 }}>
          <Input
            aria-label="Tên token"
            placeholder="Tên token, ví dụ Cursor MCP"
            disabled={creating}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            type="primary"
            disabled={!name.trim() || loading || failed}
            loading={creating}
            onClick={async () => {
              if (creating) return;
              setCreating(true);
              try {
                setSecret(
                  (await http.post("/auth/tokens", { name: name.trim() })).data
                    .token,
                );
                setName("");
                await load();
              } catch {
                message.error("Không tạo được token");
              } finally {
                setCreating(false);
              }
            }}
          >
            Tạo token
          </Button>
        </Space.Compact>
        {secret && (
          <Alert
            className="token-secret"
            style={{ marginTop: 12 }}
            type="success"
            message="Sao chép token ngay. Giá trị này chỉ hiển thị một lần."
            description={
              <Typography.Text copyable code>
                {secret}
              </Typography.Text>
            }
          />
        )}
      </Modal>
    </>
  );
}

export function Bar({ children }: { children?: React.ReactNode }) {
  const { dark, toggle } = useTheme();
  return (
    <header className="workspace-bar">
      <a href="/projects" className="ws-brand-link">
        <img width="30" height="30" src="/icon.png" alt="" />
        <span>Flow Studio</span>
      </a>
      {children}
      <span style={{ flex: 1 }} />
      <Button
        type="text"
        aria-label={dark ? "Giao diện sáng" : "Giao diện tối"}
        icon={dark ? <Sun size={16} /> : <Moon size={16} />}
        onClick={toggle}
      />
      <Account />
    </header>
  );
}
