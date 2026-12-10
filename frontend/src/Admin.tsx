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
  const [action, setAction] = useState(""),
    [target, setTarget] = useState<Row>(),
    [reason, setReason] = useState(""),
    [confirm, setConfirm] = useState(false),
    [ban, setBan] = useState(false),
    [revision, refresh] = useState(0);
  const [form] = Form.useForm();
  useEffect(() => {
    let live = true;
    Promise.all([
      http.get("/admin/stats"),
      tab === "password"
        ? null
        : http.get("/admin/" + tab, {
            params: { q: q || undefined, status, page, pageSize: 20 },
          }),
    ])
      .then(([s, r]) => {
        if (live) {
          setStats(s.data);
          setRows(r?.data.items || r?.data || []);
          setTotal(r?.data.total || 0);
          setError("");
        }
      })
      .catch(() => {
        if (live) setError("Không tải được dữ liệu quản trị.");
      });
    return () => {
      live = false;
    };
  }, [tab, q, status, page, revision]);
  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      refresh((n) => n + 1);
      message.success("Đã cập nhật");
    } catch {
      message.error("Thao tác thất bại. Vui lòng kiểm tra lại.");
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
            render: (v: string) => <Tag>{v}</Tag>,
          },
          {
            title: "Trạng thái",
            render: (_: unknown, r: Row) => (
              <Tooltip title={r.blockedReason}>
                <Badge
                  status={r.status === "Active" ? "success" : "error"}
                  text={r.status}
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
            { title: "Hành động", dataIndex: "action" },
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
        <h1>Quản trị hệ thống</h1>
        <div className="stats-grid">
          {Object.entries({
            users: "Tài khoản",
            active: "Đang hoạt động",
            blocked: "Đang bị chặn",
            projects: "Dự án",
            diagrams: "Sơ đồ",
          }).map(([k, title]) => (
            <Card key={k}>
              <Statistic title={title} value={stats[k] ?? 0} />
            </Card>
          ))}
        </div>
        {error && <Alert message={error} type="error" />}
        <Tabs
          activeKey={tab}
          onChange={(k) => {
            setTab(k);
            setPage(1);
            setRows([]);
          }}
          items={[
            ["users", "Tài khoản"],
            ["blocked-emails", "Email bị cấm"],
            ["audit-logs", "Nhật ký quản trị"],
            ["password", "Bảo mật Admin"],
          ].map(([key, label]) => ({ key, label }))}
        />
        {tab === "password" ? (
          <Form
            form={form}
            layout="vertical"
            style={{ maxWidth: 400 }}
            onFinish={(v) =>
              void run(async () => {
                await http.post("/auth/admin/change-password", v);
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
                rules={[{ required: true }]}
              >
                <Input.Password />
              </Form.Item>
            ))}
            <Button type="primary" htmlType="submit">
              Đổi mật khẩu
            </Button>
          </Form>
        ) : (
          <>
            {tab === "users" && (
              <Space>
                <Input.Search
                  placeholder="Tìm tên hoặc email"
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                />
                <Select
                  allowClear
                  placeholder="Trạng thái"
                  options={["Active", "Blocked"].map((value) => ({ value }))}
                  onChange={(v) => {
                    setStatus(v);
                    setPage(1);
                  }}
                />
              </Space>
            )}
            <Table
              rowKey="id"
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
