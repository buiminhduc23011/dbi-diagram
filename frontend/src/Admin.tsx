import { useEffect, useState } from "react";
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
  ShieldBan,
  Users,
  UserCheck,
  Workflow,
} from "lucide-react";
const statusNames: Record<string, string> = {
  Active: "Đang hoạt động",
  Blocked: "Đã chặn",
};
const activityNames: Record<string, string> = {
  BLOCK_USER: "Chặn tài khoản",
  UNBLOCK_USER: "Mở chặn tài khoản",
  DELETE_USER: "Xóa tài khoản",
  UNBLOCK_EMAIL: "Gỡ cấm email",
  CHANGE_PASSWORD: "Đổi mật khẩu",
};
const metrics = [
  ["users", "Tài khoản", Users],
  ["active", "Đang hoạt động", UserCheck],
  ["blocked", "Đã chặn", ShieldBan],
  ["projects", "Dự án", Folder],
  ["diagrams", "Sơ đồ", Workflow],
] as const;
type Row = User & {
  projectCount: number;
  diagramCount: number;
  lastLoginAt?: string;
  blockedReason?: string;
  authProvider: string;
};
export function Admin() {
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
    document.title = "Quản trị hệ thống · Flow Studio";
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
        if (!signal.aborted) setError("Không tải được dữ liệu quản trị.");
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
      message.success("Đã cập nhật");
    } catch {
      message.error(
        tab === "password"
          ? "Không đổi được mật khẩu. Hãy kiểm tra mật khẩu hiện tại."
          : "Thao tác thất bại. Vui lòng kiểm tra lại.",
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
            title: "Người dùng",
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
          { title: "Phương thức", dataIndex: "authProvider" },
          {
            title: "Vai trò",
            dataIndex: "role",
            render: (v: string) => (
              <Tag>{v === "Admin" ? "Quản trị viên" : "Thành viên"}</Tag>
            ),
          },
          {
            title: "Trạng thái",
            render: (_: unknown, r: Row) => (
              <Tooltip title={r.blockedReason}>
                <Badge
                  status={r.status === "Active" ? "success" : "error"}
                  text={statusNames[r.status] ?? r.status}
                />
              </Tooltip>
            ),
          },
          {
            title: "Dữ liệu",
            render: (_: unknown, r: Row) =>
              r.projectCount + " dự án · " + r.diagramCount + " sơ đồ",
          },
          {
            title: "Đăng nhập gần nhất",
            dataIndex: "lastLoginAt",
            render: when,
          },
          {
            title: "Thao tác",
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
                      Mở chặn
                    </Button>
                  ) : (
                    <Button onClick={() => choose(r, "block")}>Chặn</Button>
                  )}
                  <Button danger onClick={() => choose(r, "delete")}>
                    Xóa
                  </Button>
                </Space>
              ),
          },
        ]
      : tab === "blocked-emails"
        ? [
            { title: "Email", dataIndex: "email" },
            { title: "Lý do", dataIndex: "reason" },
            { title: "Ngày chặn", dataIndex: "createdAt", render: when },
            {
              title: "Thao tác",
              render: (_: unknown, r: { id: string; email?: string }) => (
                <Button
                  onClick={() =>
                    modal.confirm({
                      title: "Gỡ cấm " + r.email + "?",
                      onOk: () =>
                        run(() => http.delete("/admin/blocked-emails/" + r.id)),
                    })
                  }
                >
                  Gỡ cấm
                </Button>
              ),
            },
          ]
        : [
            { title: "Thời gian", dataIndex: "createdAt", render: when },
            { title: "Quản trị viên", dataIndex: "adminName" },
            {
              title: "Hành động",
              dataIndex: "action",
              render: (v: string) => activityNames[v] ?? v,
            },
            {
              title: "Tài khoản",
              render: (_: unknown, r: any) => r.targetEmail || r.targetUserId,
            },
            { title: "Lý do", dataIndex: "reason" },
          ];
  return (
    <main className="workspace-screen">
      <Bar />
      <section className="admin-content">
        <a className="admin-back" href="/projects">
          <ArrowLeft size={14} /> Về dự án
        </a>
        <h1>Quản trị hệ thống</h1>
        <div className="stats-grid">
          {metrics.map(([k, title, Icon]) => (
            <Card key={k} className={"metric metric-" + k}>
              <Statistic title={title} value={stats[k] ?? "—"} />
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
              <Button onClick={() => refresh((n) => n + 1)}>Thử lại</Button>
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
            ["users", "Tài khoản"],
            ["blocked-emails", "Email bị cấm"],
            ["audit-logs", "Nhật ký quản trị"],
            ["password", "Đổi mật khẩu"],
          ].map(([key, label]) => ({ key, label }))}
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
              ["currentPassword", "Mật khẩu hiện tại"],
              ["newPassword", "Mật khẩu mới"],
            ].map(([n, label]) => (
              <Form.Item
                key={n}
                name={n}
                label={label}
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: "Vui lòng nhập mật khẩu.",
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
              label="Nhập lại mật khẩu mới"
              dependencies={["newPassword"]}
              rules={[
                { required: true, message: "Vui lòng nhập lại mật khẩu." },
                ({ getFieldValue }) => ({
                  validator: (_, v) =>
                    !v || getFieldValue("newPassword") === v
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error("Mật khẩu nhập lại không khớp."),
                        ),
                }),
              ]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <p>
              Đổi mật khẩu sẽ đăng xuất tài khoản này trên các thiết bị khác.
            </p>
            <Button type="primary" htmlType="submit" loading={busy}>
              Đổi mật khẩu
            </Button>
          </Form>
        ) : (
          <>
            {tab === "users" && (
              <div className="admin-filters">
                <Input.Search
                  aria-label="Tìm tên hoặc email"
                  allowClear
                  value={search}
                  placeholder="Tìm tên hoặc email"
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Select
                  aria-label="Trạng thái tài khoản"
                  value={status}
                  allowClear
                  placeholder="Trạng thái"
                  options={Object.entries(statusNames).map(
                    ([value, label]) => ({ value, label }),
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
                emptyText: error
                  ? "Chưa tải được dữ liệu"
                  : "Chưa có bản ghi phù hợp",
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
                    }
              }
            />
          </>
        )}
        <Modal
          open={!!target}
          confirmLoading={busy}
          okText={action === "delete" ? "Xóa vĩnh viễn" : "Chặn tài khoản"}
          cancelText="Hủy"
          maskClosable={!busy}
          closable={!busy}
          keyboard={!busy}
          cancelButtonProps={{ disabled: busy }}
          title={
            (action === "delete" ? "Xóa vĩnh viễn " : "Chặn ") +
            target?.displayName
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
                message={
                  "Thao tác này sẽ xóa " +
                  target?.projectCount +
                  " dự án và " +
                  target?.diagramCount +
                  " sơ đồ. Dữ liệu sẽ không thể khôi phục."
                }
              />
              <Checkbox
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
              >
                Tôi xác nhận xóa tài khoản và toàn bộ dự án
              </Checkbox>
              {target?.email && (
                <Checkbox
                  checked={ban}
                  onChange={(e) => setBan(e.target.checked)}
                >
                  Chặn vĩnh viễn email này
                </Checkbox>
              )}
            </Space>
          ) : (
            <Input.TextArea
              aria-label="Lý do chặn"
              placeholder="Lý do chặn"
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
