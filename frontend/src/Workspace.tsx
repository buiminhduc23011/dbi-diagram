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
import { LanguageSwitch } from "./components/LanguageSwitch";
import { dateLocale, useI18n } from "./i18n";
import "./workspace.css";

export const when = (s?: string, locale?: "en" | "vi") =>
  s
    ? new Date(s).toLocaleString(dateLocale(locale), {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";

export function Account({
  beforeLeave,
}: { beforeLeave?: () => Promise<boolean> } = {}) {
  const { t, locale } = useI18n();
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
              label: t("Projects"),
            },
            ...(user.role === "Admin"
              ? [
                  {
                    key: "admin",
                    icon: <ShieldCheck size={15} />,
                    label: t("System administration"),
                  },
                ]
              : []),
            {
              key: "tokens",
              icon: <KeyRound size={15} />,
              label: t("Personal tokens (MCP + API)"),
            },
            {
              key: "theme",
              icon: dark ? <Sun size={15} /> : <Moon size={15} />,
              label: dark ? t("Light theme") : t("Dark theme"),
            },
            { type: "divider" },
            {
              key: "logout",
              icon: <LogOut size={15} />,
              label: t("Sign out"),
            },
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
                message.error(
                  t("Could not sign out. Please try again."),
                ),
              );
            if (key === "projects") location.assign("/projects");
          },
        }}
      >
        <Button type="text" aria-label={t("Account")} className="account-btn">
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
        title={t("Personal tokens (MCP + API)")}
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
          {t(
            "Tokens work with both MCP and the REST API, with full permissions of the signed-in account (projects, diagrams, versions…).",
          )}
        </Typography.Paragraph>
        {failed && (
          <Alert
            type="warning"
            message={t("Could not load the token list")}
            action={
              <Button size="small" onClick={() => void load()}>
                {t("Retry")}
              </Button>
            }
          />
        )}
        {!failed && !tokens.length && (
          <Typography.Text type="secondary">
            {loading ? t("Loading…") : t("You have not created any tokens yet.")}
          </Typography.Text>
        )}
        {!failed &&
          tokens.map((token) => (
            <div className="token-row" key={token.id}>
              <span>
                <b>{token.name}</b>
                <small>
                  {t("Created {time}", {
                    time: when(token.createdAt, locale),
                  })}
                </small>
              </span>
              <Button
                danger
                size="small"
                disabled={creating || loading}
                aria-label={t("Revoke {name}", { name: token.name })}
                onClick={() =>
                  modal.confirm({
                    title: t('Revoke "{name}"?', { name: token.name }),
                    content: t(
                      "Apps using this token will lose access immediately.",
                    ),
                    okText: t("Revoke"),
                    cancelText: t("Cancel"),
                    autoFocusButton: "cancel",
                    okButtonProps: { danger: true },
                    onOk: async () => {
                      try {
                        await http.delete("/auth/tokens/" + token.id);
                        setSecret("");
                        message.success(t("Token revoked"));
                        await load();
                      } catch {
                        message.error(t("Could not revoke the token."));
                      }
                    },
                  })
                }
              >
                {t("Revoke")}
              </Button>
            </div>
          ))}
        <Space.Compact style={{ width: "100%", marginTop: 10 }}>
          <Input
            aria-label={t("Token name")}
            placeholder={t("Token name, for example Cursor MCP")}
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
                message.error(t("Could not create the token"));
              } finally {
                setCreating(false);
              }
            }}
          >
            {t("Create token")}
          </Button>
        </Space.Compact>
        {secret && (
          <Alert
            className="token-secret"
            style={{ marginTop: 12 }}
            type="success"
            message={t("Copy the token now. This value is shown only once.")}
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
  const { t } = useI18n();
  const { dark, toggle } = useTheme();
  return (
    <header className="workspace-bar">
      <a href="/projects" className="ws-brand-link">
        <img width="30" height="30" src="/icon.png" alt="" />
        <span>Flow Studio</span>
      </a>
      {children}
      <span style={{ flex: 1 }} />
      <LanguageSwitch compact />
      <Button
        type="text"
        aria-label={dark ? t("Light theme") : t("Dark theme")}
        icon={dark ? <Sun size={16} /> : <Moon size={16} />}
        onClick={toggle}
      />
      <Account />
    </header>
  );
}
