import {
  cloneElement,
  useEffect,
  useState,
  type ReactElement,
} from "react";
import {
  Alert,
  App,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Tooltip,
} from "antd";
import { Bar, when } from "./Workspace";
import { http, user, type User } from "./api/session";
import {
  ArrowLeft,
  Folder,
  Search,
  ShieldBan,
  Users,
  UserCheck,
  Workflow,
} from "lucide-react";
import { useI18n } from "./i18n";
const statusNames: Record<string, string> = {
  Active: "Active",
  Blocked: "Blocked",
};
const activityNames: Record<string, string> = {
  BLOCK_USER: "Block account",
  UNBLOCK_USER: "Unblock account",
  DELETE_USER: "Delete account",
  UNBLOCK_EMAIL: "Remove email ban",
  CHANGE_PASSWORD: "Change password",
};
const metrics = [
  ["users", "Accounts", Users],
  ["active", "Active", UserCheck],
  ["blocked", "Blocked", ShieldBan],
  ["projects", "Projects", Folder],
  ["diagrams", "Diagrams", Workflow],
] as const;
type Row = User & {
  projectCount: number;
  diagramCount: number;
  lastLoginAt?: string;
  blockedReason?: string;
  authProvider: string;
};
export function Admin() {
  const { t, locale } = useI18n();
  const { message, modal } = App.useApp();
  const [tab, setTab] = useState("users"),
    [q, setQ] = useState(""),
    [status, setStatus] = useState<string>(),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [rows, setRows] = useState<any[]>([]),
    [stats, setStats] = useState<Record<string, number>>({}),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState(""),
    [target, setTarget] = useState<Row>(),
    [reason, setReason] = useState(""),
    [confirm, setConfirm] = useState(false),
    [ban, setBan] = useState(false),
    [revision, refresh] = useState(0);
  const [form] = Form.useForm();
  useEffect(() => {
    document.title = t("System administration") + " · Flow Studio";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setQ(search.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    Promise.all([
      http.get("/admin/stats", { signal }),
      tab === "password"
        ? null
        : http.get("/admin/" + tab, {
            params: { q: q || undefined, status, page, pageSize: 20 },
            signal,
          }),
    ])
      .then(([s, r]) => {
        if (!signal.aborted) {
          setStats(s.data);
          setRows(r?.data.items || r?.data || []);
          setTotal(r?.data.total || 0);
          setError("");
        }
      })
      .catch(() => {
        if (!signal.aborted) setError(t("Could not load administration data."));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tab, q, status, page, revision]);
  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      refresh((n) => n + 1);
      message.success(t("Updated"));
    } catch {
      message.error(
        tab === "password"
          ? t(
              "Could not change the password. Check the current password.",
            )
          : t("Action failed. Please check and try again."),
      );
    } finally {
      setBusy(false);
    }
  }
  function choose(r: Row, a: string) {
    setTarget(r);
    setAction(a);
    setReason("");
    setConfirm(false);
    setBan(false);
  }
  const columns =
    tab === "users"
      ? [
          {
            title: t("User"),
            render: (_: unknown, r: Row) => (
              <Space>
                <Avatar src={r.avatarUrl}>{r.displayName[0]}</Avatar>
                <div>
                  {r.displayName}
                  <br />
                  {r.email || r.username}
                </div>
              </Space>
            ),
          },
          { title: t("Provider"), dataIndex: "authProvider" },
          {
            title: t("Role"),
            dataIndex: "role",
            render: (v: string) => (
              <Tag>{v === "Admin" ? t("Administrator") : t("Member")}</Tag>
            ),
          },
          {
            title: t("Status"),
            render: (_: unknown, r: Row) => (
              <Tooltip title={r.blockedReason}>
                <Badge
                  status={r.status === "Active" ? "success" : "error"}
                  text={t(statusNames[r.status] ?? r.status)}
                />
              </Tooltip>
            ),
          },
          {
            title: t("Data"),
            render: (_: unknown, r: Row) =>
              t("{projects} projects · {diagrams} diagrams", {
                projects: r.projectCount,
                diagrams: r.diagramCount,
              }),
          },
          {
            title: t("Last sign-in"),
            dataIndex: "lastLoginAt",
            render: (value?: string) => when(value, locale),
          },
          {
            title: t("Actions"),
            render: (_: unknown, r: Row) =>
              r.id !== user.id && (
                <Space>
                  {r.status === "Blocked" ? (
                    <Button
                      onClick={() =>
                        void run(() =>
                          http.post("/admin/users/" + r.id + "/unblock"),
                        )
                      }
                    >
                      {t("Unblock")}
                    </Button>
                  ) : (
                    <Button onClick={() => choose(r, "block")}>
                      {t("Block")}
                    </Button>
                  )}
                  <Button danger onClick={() => choose(r, "delete")}>
                    {t("Delete")}
                  </Button>
                </Space>
              ),
          },
        ]
      : tab === "blocked-emails"
        ? [
            { title: "Email", dataIndex: "email" },
            { title: t("Reason"), dataIndex: "reason" },
            {
              title: t("Blocked on"),
              dataIndex: "createdAt",
              render: (value?: string) => when(value, locale),
            },
            {
              title: t("Actions"),
              render: (_: unknown, r: { id: string; email?: string }) => (
                <Button
                  onClick={() =>
                    modal.confirm({
                      title: t("Unban {email}?", { email: r.email ?? "" }),
                      onOk: () =>
                        run(() => http.delete("/admin/blocked-emails/" + r.id)),
                    })
                  }
                >
                  {t("Unban")}
                </Button>
              ),
            },
          ]
        : [
            {
              title: t("Time"),
              dataIndex: "createdAt",
              render: (value?: string) => when(value, locale),
            },
            { title: t("Administrator"), dataIndex: "adminName" },
            {
              title: t("Action"),
              dataIndex: "action",
              render: (v: string) => (activityNames[v] ? t(activityNames[v]) : v),
            },
            {
              title: t("Account"),
              render: (_: unknown, r: any) => r.targetEmail || r.targetUserId,
            },
            { title: t("Reason"), dataIndex: "reason" },
          ];
  return (
    <main className="workspace-screen">
      <Bar />
      <section className="admin-content">
        <a className="admin-back" href="/projects">
          <ArrowLeft size={14} /> {t("Back to projects")}
        </a>
        <h1>{t("System administration")}</h1>
        <div className="stats-grid">
          {metrics.map(([k, title, Icon]) => (
            <Card key={k} className={"metric metric-" + k}>
              <Statistic title={t(title)} value={stats[k] ?? "—"} />
              <span>
                <Icon size={19} />
              </span>
            </Card>
          ))}
        </div>
        {error && (
          <Alert
            message={error}
            type="error"
            action={
              <Button onClick={() => refresh((n) => n + 1)}>
                {t("Retry")}
              </Button>
            }
          />
        )}
        <Tabs
          activeKey={tab}
          onChange={(k) => {
            setTab(k);
            setPage(1);
            setRows([]);
            setSearch("");
            setQ("");
            setStatus(undefined);
            form.resetFields();
          }}
          items={[
            ["users", "Accounts"],
            ["blocked-emails", "Blocked emails"],
            ["audit-logs", "Admin audit log"],
            ["password", "Change password"],
          ].map(([key, label]) => ({ key, label: t(label) }))}
        />
        {tab === "password" ? (
          <Form
            form={form}
            layout="vertical"
            className="password-card"
            disabled={busy}
            onFinish={({ currentPassword, newPassword }) =>
              void run(async () => {
                await http.post("/auth/admin/change-password", {
                  currentPassword,
                  newPassword,
                });
                form.resetFields();
              })
            }
          >
            {[
              ["currentPassword", "Current password"],
              ["newPassword", "New password"],
            ].map(([n, label]) => (
              <Form.Item
                key={n}
                name={n}
                label={t(label)}
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: t("Please enter a password."),
                  },
                ]}
              >
                <Input.Password
                  autoComplete={
                    n === "newPassword" ? "new-password" : "current-password"
                  }
                />
              </Form.Item>
            ))}
            <Form.Item
              name="confirmPassword"
              label={t("Re-enter new password")}
              dependencies={["newPassword"]}
              rules={[
                {
                  required: true,
                  message: t("Please re-enter the password."),
                },
                ({ getFieldValue }) => ({
                  validator: (_, v) =>
                    !v || getFieldValue("newPassword") === v
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error(t("The passwords do not match.")),
                        ),
                }),
              ]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <p>
              {t(
                "Changing the password signs this account out on other devices.",
              )}
            </p>
            <Button type="primary" htmlType="submit" loading={busy}>
              {t("Change password")}
            </Button>
          </Form>
        ) : (
          <>
            {tab === "users" && (
              <div className="admin-filters">
                <Input
                  aria-label={t("Search name or email")}
                  allowClear
                  prefix={<Search size={16} />}
                  value={search}
                  placeholder={t("Search name or email")}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Select
                  aria-label={t("Account status")}
                  value={status}
                  allowClear
                  placeholder={t("Status")}
                  options={Object.entries(statusNames).map(
                    ([value, label]) => ({ value, label: t(label) }),
                  )}
                  onChange={(v) => {
                    setStatus(v);
                    setPage(1);
                  }}
                />
              </div>
            )}
            <Table
              rowKey="id"
              loading={loading}
              locale={{
                emptyText: error ? t("Could not load data") : t("No matching records"),
              }}
              columns={columns}
              dataSource={rows}
              scroll={{ x: true }}
              pagination={
                tab === "blocked-emails"
                  ? false
                  : {
                      current: page,
                      total,
                      pageSize: 20,
                      showSizeChanger: false,
                      onChange: setPage,
                      itemRender: (_current, type, original) =>
                        type === "prev" || type === "next"
                          ? cloneElement(
                              original as ReactElement<
                                Record<string, unknown>
                              >,
                              {
                                "aria-label": t(
                                  type === "prev"
                                    ? "Previous page"
                                    : "Next page",
                                ),
                              },
                            )
                          : original,
                    }
              }
            />
          </>
        )}
        <Modal
          open={!!target}
          confirmLoading={busy}
          okText={
            action === "delete"
              ? t("Delete permanently")
              : t("Block account")
          }
          cancelText={t("Cancel")}
          maskClosable={!busy}
          closable={!busy}
          keyboard={!busy}
          cancelButtonProps={{ disabled: busy }}
          title={
            (action === "delete"
              ? t("Delete permanently ")
              : t("Block ") + (target?.displayName ?? ""))
          }
          okButtonProps={{
            danger: true,
            disabled: action === "delete" && !confirm,
          }}
          onCancel={() => setTarget(undefined)}
          onOk={() =>
            void run(async () => {
              const url = "/admin/users/" + target!.id;
              if (action === "delete")
                await http.delete(url, { params: { banEmail: ban } });
              else await http.post(url + "/block", { reason });
              setTarget(undefined);
            })
          }
        >
          {action === "delete" ? (
            <Space direction="vertical">
              <Alert
                type="warning"
                showIcon
                message={t(
                  "This action will delete {projects} projects and {diagrams} diagrams. The data cannot be recovered.",
                  {
                    projects: target?.projectCount ?? 0,
                    diagrams: target?.diagramCount ?? 0,
                  },
                )}
              />
              <Checkbox
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
              >
                {t("I confirm deleting the account and all projects")}
              </Checkbox>
              {target?.email && (
                <Checkbox
                  checked={ban}
                  onChange={(e) => setBan(e.target.checked)}
                >
                  {t("Ban this email permanently")}
                </Checkbox>
              )}
            </Space>
          ) : (
            <Input.TextArea
              aria-label={t("Block reason")}
              placeholder={t("Block reason")}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Modal>
      </section>
    </main>
  );
}
