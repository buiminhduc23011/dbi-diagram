# SPECIFICATION: QUẢN LÝ DỰ ÁN, TÀI KHOẢN GOOGLE & QUẢN TRỊ ADMIN (FLOW STUDIO v2)

> **Phạm vi:** Nâng cấp ứng dụng Flow Studio (`ASP.NET Core 10 + SQLite + SignalR + React 18 + Ant Design v5`) từ mô hình dùng chung không xác thực (shared-instance) sang mô hình **đa người dùng dùng riêng (multi-tenant personal workspaces)** với đăng nhập **Google OAuth 2.0**, phân cấp **Quản lý theo Dự án (Projects)**, và hệ thống **Quản trị Admin mặc định (`ducne` / `202699`)** để chặn hoặc xóa tài khoản.

---

## 1. Phân tích hiện trạng (Current State Audit)

Qua khảo sát mã nguồn hiện tại trong repository:

| Thành phần | Hiện trạng | Khoảng trống cần bổ sung |
| --- | --- | --- |
| **Database (`AppDbContext.cs`)** | Chỉ có 2 bảng: `Diagrams` và `Versions` (SQLite). | Thiếu `Users`, `UserSessions`, `Projects`, `BlockedEmails`, `AdminAuditLogs`, và cột `OwnerId` / `ProjectId` trên `Diagrams`. |
| **Xác thực & Phân quyền** | Không có Auth. Mọi endpoint `/api/diagrams` và SignalR `/hubs/diagram` đều mở công khai cho mọi client. | Thiếu Google OAuth 2.0, Local Admin login, Cookie/Session auth, kiểm tra quyền sở hữu (ownership) trên từng API & SignalR group. |
| **Quản lý công việc** | Danh sách phẳng (flat list) các Diagram trong Drawer `Workspace`. | Thiếu khái niệm **Dự án (Project)** để gom nhóm diagram, lọc, sắp xếp, đổi tên/mô tả dự án, di chuyển diagram giữa các dự án. |
| **Frontend (`App.tsx`, `diagramApi.ts`)** | Không có màn hình Login, không có trang Dashboard dự án. `localStorage` lưu chung các key `flow.doc.*`, `flow.current` không phân biệt user. | Cần màn hình Login, Project Dashboard, User menu, Admin Console, và phân tách namespace `localStorage` theo `userId`. |
| **MCP (`/mcp`)** | `McpAccess.cs` dùng loopback hoặc `Mcp:ApiKey` toàn cục, truy cập toàn bộ diagram. | Cần định nghĩa rõ phạm vi truy cập MCP (gắn với user/project hoặc admin scope) để không làm lộ dữ liệu giữa các user. |

---

## 2. Mục tiêu & Nguyên tắc thiết kế

1. **Tách biệt dữ liệu tuyệt đối (Strict Data Isolation):** Mỗi người dùng đăng nhập bằng Google chỉ nhìn thấy và thao tác trên các Dự án và Diagram của riêng mình. Không thể đọc/sửa/xóa tài nguyên của user khác kể cả khi biết `Guid`.
2. **Đăng ký tự động qua Google (Just-in-Time Provisioning):** Người dùng bấm **"Đăng nhập với Google"**. Nếu email chưa tồn tại và không nằm trong danh sách chặn (`BlockedEmails`), hệ thống tự động tạo tài khoản mới (`Role = User`, `Status = Active`) kèm 1 dự án mặc định (`My First Project`) để trải nghiệm ngay.
3. **Quản lý theo Dự án trực quan:** Phân cấp rõ ràng: `User (1) ── (N) Project (1) ── (N) Diagram (1) ── (N) DiagramVersion`.
4. **Admin mặc định an toàn (`ducne` / `202699`):**
   - Tự động seed khi khởi động nếu chưa tồn tại.
   - Mật khẩu **bắt buộc băm (hash)** bằng `PasswordHasher<User>` (PBKDF2-HMAC-SHA512 chuẩn ASP.NET Core), **tuyệt đối không lưu plaintext** trong DB.
   - Có quyền **Chặn (Block)**, **Mở chặn (Unblock)**, và **Xóa (Remove)** tài khoản người dùng (kèm tùy chọn chặn vĩnh viễn email để ngăn đăng ký lại).
5. **Tương thích ngược (Backward Compatibility):** Khi nâng cấp DB hiện có, các `DiagramDocument` cũ chưa có chủ sở hữu sẽ được gom vào một dự án `"Legacy Diagrams"` thuộc tài khoản Admin `ducne` để không mất dữ liệu.

---

## 3. Kiến trúc Xác thực & Phân quyền (Authentication & Authorization)

### 3.1. Cơ chế Session (Khuyến nghị: Secure HttpOnly Cookie + Server-side Session Table)

Thay vì lưu JWT trong `localStorage` (dễ bị XSS và khó thu hồi ngay lập tức khi Admin bấm Block), sử dụng **ASP.NET Core Cookie Authentication** kết hợp bảng `UserSessions` (hoặc `SecurityStamp`) trong SQLite:

- **Cookie:** `FlowStudio.Session`, thuộc tính `HttpOnly = true`, `SameSite = Lax`, `Secure = CookieSecurePolicy.SameAsRequest` (Production bắt buộc HTTPS).
- **Thời hạn:** Sliding expiration `7 ngày` (tối đa `30 ngày`).
- **Thu hồi tức thì (Instant Revocation):**
  - Mỗi user có trường `SecurityStamp` (`Guid`).
  - Trong `CookieAuthenticationEvents.OnValidatePrincipal`, kiểm tra nhanh (có cache ngắn hoặc query nhẹ SQLite) xem `User.Status == Active` và `SecurityStamp` còn khớp không.
  - Khi Admin bấm **Block** hoặc **Delete** một user: hệ thống đổi `SecurityStamp`, xóa toàn bộ `UserSessions` của user đó, và ngắt kết nối SignalR đang mở của user đó. Mọi request tiếp theo từ user bị chặn lập tức nhận `401 Unauthorized` / `403 Account Blocked`.
- **Tương thích Frontend & SignalR:**
  - `axios` dùng chung origin qua Vite proxy (`/api`) hoặc `withCredentials: true` — tự động gửi cookie.
  - SignalR `/hubs/diagram` tự động nhận cookie xác thực mà không cần truyền token qua query string.

### 3.2. Luồng đăng nhập Google OAuth 2.0 (User thường)

Sử dụng package chuẩn `Microsoft.AspNetCore.Authentication.Google` (hoặc OIDC):

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant BE as ASP.NET Core API
    participant Google as Google OAuth 2.0
    participant DB as SQLite DB

    User->>FE: Bấm "Đăng nhập bằng Google"
    FE->>BE: Redirect GET /api/auth/google/login?returnUrl=/
    BE->>Google: Redirect tới Google Consent Screen (scope: openid, email, profile)
    User->>Google: Chọn tài khoản & đồng ý
    Google->>BE: Callback GET /api/auth/google/callback?code=...
    BE->>Google: Đổi code lấy ID Token / UserInfo (sub, email, name, picture)
    BE->>DB: Kiểm tra BlockedEmails (email)
    alt Email nằm trong danh sách cấm vĩnh viễn
        BE-->>FE: Redirect /login?error=email_blocked
    else Hợp lệ
        BE->>DB: Tìm User theo GoogleSub hoặc Email
        alt User đã tồn tại
            alt User.Status == Blocked
                BE-->>FE: Redirect /login?error=account_blocked
            else User.Status == Active
                BE->>DB: Cập nhật DisplayName, AvatarUrl, LastLoginAt
            end
        else User mới (Đăng ký tự động)
            BE->>DB: Tạo User (Role=User, Status=Active) + Project mặc định "Personal Project"
        end
        BE->>FE: Set HttpOnly Cookie & Redirect tới returnUrl
    end
```

**Cấu hình cần thiết (`appsettings.json` / Environment Variables):**
- `Auth__Google__ClientId`
- `Auth__Google__ClientSecret`
- `Auth__Google__CallbackPath` (mặc định `/api/auth/google/callback`)
- `Auth__FrontendBaseUrl` (mặc định `http://localhost:5173` ở Dev)

### 3.3. Luồng đăng nhập Admin mặc định (`ducne` / `202699`)

- **Seed tự động khi khởi động (`AdminSeeder.cs`):**
  - Kiểm tra bảng `Users` đã có user `Username == "ducne"` chưa.
  - Nếu chưa có: tạo user với:
    - `Username`: đọc từ `Auth:DefaultAdmin:Username` (mặc định `"ducne"`).
    - `PasswordHash`: băm từ `Auth:DefaultAdmin:Password` (mặc định `"202699"`).
    - `Role`: `Admin`
    - `AuthProvider`: `Local`
    - `Status`: `Active`
    - `DisplayName`: `"System Admin"`
- **Đăng nhập:** `POST /api/auth/admin/login` với `{ username, password }`.
  - Áp dụng **Rate Limiting** (ASP.NET Core `AddRateLimiter`): tối đa 5 lần sai / 15 phút theo IP + username để chống brute-force mật khẩu `202699`.
  - Admin có thể đổi mật khẩu của chính mình qua `POST /api/auth/admin/change-password`.
- **Phân quyền (Roles & Policies):**
  - `RequireAuthenticated`: mọi user `Active` (bao gồm cả `User` và `Admin`).
  - `RequireAdmin`: chỉ tài khoản có `Role == Admin` và `Status == Active`.

---

## 4. Thiết kế Cơ sở dữ liệu (Database Schema & EF Core Migration)

### 4.1. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    Users ||--o{ Projects : owns
    Users ||--o{ Diagrams : owns
    Users ||--o{ AdminAuditLogs : performs
    Projects ||--o{ Diagrams : contains
    Diagrams ||--o{ Versions : has

    Users {
        TEXT Id PK
        TEXT AuthProvider "Google | Local"
        TEXT GoogleSub UK "Nullable for Local"
        TEXT Username UK "Nullable for Google, 'ducne' for Admin"
        TEXT Email UK "Nullable for Local Admin"
        TEXT PasswordHash "Nullable for Google"
        TEXT DisplayName
        TEXT AvatarUrl
        TEXT Role "User | Admin"
        TEXT Status "Active | Blocked"
        TEXT BlockedReason
        TEXT BlockedAt
        TEXT SecurityStamp
        TEXT CreatedAt
        TEXT LastLoginAt
    }

    Projects {
        TEXT Id PK
        TEXT OwnerId FK
        TEXT Name "Max 150"
        TEXT Description "Max 500"
        TEXT Color "Hex color tag"
        INTEGER IsArchived "0 | 1"
        TEXT CreatedAt
        TEXT UpdatedAt
    }

    Diagrams {
        TEXT Id PK
        TEXT OwnerId FK
        TEXT ProjectId FK
        TEXT Title "Max 200"
        TEXT Description
        TEXT SchemaVersion
        TEXT PagesJson
        TEXT CreatedAt
        TEXT UpdatedAt
    }

    Versions {
        TEXT Id PK
        TEXT DiagramId FK
        INTEGER VersionNumber
        TEXT CommitMessage
        TEXT PagesJson
        TEXT CreatedAt
    }

    BlockedEmails {
        TEXT Id PK
        TEXT Email UK
        TEXT Reason
        TEXT BlockedByAdminId FK
        TEXT CreatedAt
    }

    AdminAuditLogs {
        TEXT Id PK
        TEXT AdminId FK
        TEXT Action "BLOCK_USER | UNBLOCK_USER | DELETE_USER | UNBLOCK_EMAIL | CHANGE_PASSWORD"
        TEXT TargetUserId
        TEXT TargetEmail
        TEXT Reason
        TEXT CreatedAt
    }
```

### 4.2. Chi tiết các Entity mới & chỉnh sửa

1. **`User`** (`Models/User.cs`):
   - `Id` (`Guid`, PK)
   - `AuthProvider` (`string`: `"Google"` | `"Local"`)
   - `GoogleSub` (`string?`, unique index where not null) — ID định danh bất biến từ Google (không dùng Email làm khóa chính duy nhất vì Google Workspace có thể đổi email).
   - `Username` (`string?`, unique index where not null, max 100) — dùng cho Local Admin (`ducne`).
   - `Email` (`string?`, unique index where not null, max 256, luôn chuẩn hóa lowercase).
   - `PasswordHash` (`string?`) — chỉ có giá trị với `AuthProvider == "Local"`.
   - `DisplayName` (`string`, max 150)
   - `AvatarUrl` (`string?`, max 500)
   - `Role` (`string`: `"User"` | `"Admin"`, mặc định `"User"`)
   - `Status` (`string`: `"Active"` | `"Blocked"`, mặc định `"Active"`)
   - `BlockedReason` (`string?`, max 500)
   - `BlockedAt` (`DateTime?`, UTC)
   - `SecurityStamp` (`string`, `Guid.NewGuid().ToString("N")`)
   - `CreatedAt` (`DateTime`, UTC)
   - `LastLoginAt` (`DateTime?`, UTC)

2. **`Project`** (`Models/Project.cs`):
   - `Id` (`Guid`, PK)
   - `OwnerId` (`Guid`, FK -> `Users.Id`, `ON DELETE CASCADE`)
   - `Name` (`string`, required, max 150)
   - `Description` (`string?`, max 500)
   - `Color` (`string`, default `"#2563EB"`, max 20)
   - `IsArchived` (`bool`, default `false`)
   - `CreatedAt` (`DateTime`, UTC)
   - `UpdatedAt` (`DateTime`, UTC)
   - Index: `(OwnerId, IsArchived, UpdatedAt DESC)`

3. **`DiagramDocument`** (Cập nhật `Models/DiagramDocument.cs`):
   - Thêm `OwnerId` (`Guid`, FK -> `Users.Id`, `ON DELETE CASCADE`)
   - Thêm `ProjectId` (`Guid`, FK -> `Projects.Id`, `ON DELETE CASCADE`)
   - Index: `(OwnerId, ProjectId, UpdatedAt DESC)`

4. **`BlockedEmail`** (`Models/BlockedEmail.cs`):
   - Lưu danh sách email bị cấm vĩnh viễn khi Admin chọn **"Xóa tài khoản & chặn đăng ký lại"**.
   - `Id` (`Guid`, PK), `Email` (`string`, unique, lowercase), `Reason` (`string?`), `BlockedByAdminId` (`Guid`, FK -> `Users.Id`), `CreatedAt` (`DateTime`, UTC).

5. **`AdminAuditLog`** (`Models/AdminAuditLog.cs`):
   - Ghi nhận mọi thao tác quản trị của Admin để tra soát.

### 4.3. Chiến lược Migration dữ liệu cũ (SQLite)

Vì SQLite không hỗ trợ `ALTER TABLE ADD COLUMN ... NOT NULL REFERENCES ...` trực tiếp nếu bảng đã có dữ liệu:
1. Tạo migration mới `20261210000000_AddAuthAndProjects`:
   - Tạo các bảng `Users`, `Projects`, `BlockedEmails`, `AdminAuditLogs`.
   - Seed user Admin `ducne` (hoặc tạo bản ghi tạm trong migration rồi `AdminSeeder` đảm bảo hash chuẩn lúc startup).
   - Tạo 1 project `"Legacy Workspace"` thuộc Admin `ducne` nếu bảng `Diagrams` đang có bản ghi.
   - Rebuild bảng `Diagrams` (chuẩn SQLite: tạo bảng tạm có `OwnerId`, `ProjectId` -> copy dữ liệu cũ gán về Admin & `Legacy Workspace` -> drop bảng cũ -> rename bảng tạm -> tạo lại index & foreign key `Versions`).

---

## 5. Thiết kế API Contract (REST Endpoints & SignalR)

### 5.1. Auth Endpoints (`/api/auth`)

| Method | Endpoint | Auth | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/auth/google/login` | Public | Khởi chạy Google OAuth challenge. Query: `?returnUrl=/`. |
| `GET` | `/api/auth/google/callback` | Public | Callback từ Google; kiểm tra blocklist, tạo/cập nhật User, cấp cookie session, redirect về frontend. |
| `POST` | `/api/auth/admin/login` | Public (Rate-limited) | Đăng nhập Local Admin `{ username, password }`. Trả `200 OK` + user profile hoặc `401`. |
| `POST` | `/api/auth/logout` | Authenticated | Xóa cookie session hiện tại. |
| `GET` | `/api/auth/me` | Authenticated | Trả về thông tin user hiện tại `{ id, displayName, email, username, avatarUrl, role, status }`. Trả `401` nếu chưa đăng nhập. |
| `POST` | `/api/auth/admin/change-password` | Admin | Đổi mật khẩu Admin `{ currentPassword, newPassword }`, làm mới `SecurityStamp`. |

### 5.2. Project Endpoints (`/api/projects`) — Yêu cầu `Authenticated`

Mọi endpoint đều tự động lọc theo `OwnerId == CurrentUserId`:

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/projects?archived=false&q=` | Danh sách dự án của user hiện tại kèm `diagramCount` và `updatedAt`. |
| `GET` | `/api/projects/{projectId}` | Chi tiết dự án + danh sách tóm tắt các diagram bên trong (`id`, `title`, `description`, `updatedAt`). |
| `POST` | `/api/projects` | Tạo dự án mới `{ name, description?, color? }`. Validate: `name` bắt buộc, 1–150 ký tự. |
| `PUT` | `/api/projects/{projectId}` | Cập nhật `{ name, description?, color?, isArchived? }`. |
| `DELETE` | `/api/projects/{projectId}` | Xóa dự án và toàn bộ diagram + version bên trong (yêu cầu xác nhận trên UI). |

### 5.3. Diagram Endpoints (`/api/diagrams`) — Cập nhật phân quyền & gắn Project

Mọi endpoint yêu cầu `Authenticated` và kiểm tra `doc.OwnerId == CurrentUserId` (trả `404` nếu không tồn tại hoặc không thuộc sở hữu để tránh lộ sự tồn tại của ID):

| Method | Endpoint | Thay đổi so với v1 |
| --- | --- | --- |
| `GET` | `/api/diagrams?projectId={guid}&q=` | Chỉ trả về diagram của `CurrentUserId`. Hỗ trợ lọc theo `projectId` và từ khóa tìm kiếm `q`. |
| `GET` | `/api/diagrams/{id}` | Kiểm tra `OwnerId == CurrentUserId`. Trả kèm `projectId` và `projectName`. |
| `POST` | `/api/diagrams` | Body `DiagramWrite` thêm `ProjectId` (`Guid?`). Nếu truyền `ProjectId`, kiểm tra project thuộc `CurrentUserId`; nếu bỏ trống, tự gắn vào dự án mặc định (hoặc tạo dự án `"Personal Project"` nếu user chưa có dự án nào). |
| `PUT` | `/api/diagrams/{id}` | Kiểm tra `OwnerId == CurrentUserId`. Cho phép cập nhật `Title`, `PagesJson`, `Description`, `ProjectId` (di chuyển sang dự án khác thuộc cùng user). |
| `PATCH` | `/api/diagrams/{id}/move` | Endpoint chuyên biệt `{ targetProjectId }` để di chuyển nhanh diagram giữa các dự án. |
| `DELETE` | `/api/diagrams/{id}` | Kiểm tra `OwnerId == CurrentUserId` trước khi xóa. |
| `GET/POST` | `/api/diagrams/{id}/versions` | Kiểm tra `OwnerId == CurrentUserId`. |

### 5.4. Admin Endpoints (`/api/admin`) — Yêu cầu `Role == Admin`

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/admin/users?status=&q=&page=1&pageSize=20` | Danh sách tài khoản (trừ password hash), kèm thống kê `projectCount`, `diagramCount`, `lastLoginAt`, `status`, `blockedReason`. |
| `GET` | `/api/admin/users/{userId}` | Chi tiết 1 tài khoản (metadata & danh sách tên dự án — không cần lộ nội dung nhạy cảm trừ khi cần audit). |
| `POST` | `/api/admin/users/{userId}/block` | Chặn tài khoản `{ reason? }`. Không cho phép tự chặn chính mình (`400`). Cập nhật `Status = Blocked`, đổi `SecurityStamp`, ngắt kết nối SignalR, ghi `AdminAuditLog`. |
| `POST` | `/api/admin/users/{userId}/unblock` | Mở chặn tài khoản. Đặt `Status = Active`, xóa `BlockedReason`/`BlockedAt`, ghi `AdminAuditLog`. |
| `DELETE` | `/api/admin/users/{userId}?banEmail=true\|false` | Xóa vĩnh viễn tài khoản + cascade toàn bộ Projects/Diagrams/Versions của user đó. Không cho phép tự xóa chính mình (`400`). Nếu `banEmail=true` và user có email, thêm email vào `BlockedEmails` để ngăn đăng nhập Google tạo lại tài khoản. Ghi `AdminAuditLog`. |
| `GET` | `/api/admin/blocked-emails` | Danh sách email bị cấm vĩnh viễn. |
| `DELETE` | `/api/admin/blocked-emails/{id}` | Gỡ email khỏi danh sách cấm để cho phép đăng ký lại. |
| `GET` | `/api/admin/audit-logs?page=1&pageSize=50` | Xem nhật ký các thao tác quản trị. |

### 5.5. SignalR Hub (`/hubs/diagram`) — Bổ sung Bảo mật

- Gắn `[Authorize]` lên `DiagramHub`.
- Khi client gọi `Join(Guid diagramId)`:
  - Kiểm tra `diagram.OwnerId == CurrentUserId` trong DB. Nếu không có quyền -> ném `HubException("Forbidden")`.
- Quản lý ánh xạ `UserId -> ConnectionIds` (hoặc dùng `IHubContext.Clients.User(userId)` với `IUserIdProvider` trả về `ClaimTypes.NameIdentifier`):
  - Khi Admin bấm **Block** hoặc **Delete** user `X`, server gửi event `ForceLogout("Account blocked by administrator")` tới `Clients.User(userId)` và đóng kết nối.

### 5.6. Ảnh hưởng tới MCP (`/mcp`)

- Hiện tại `/mcp` dùng `Mcp:ApiKey` toàn cục. Khi bật multi-user:
  - **Giai đoạn 1 (Ngắn hạn, an toàn ngay):** Cấu hình `Mcp:OwnerUsername` (mặc định `"ducne"` hoặc cấu hình rõ user) để mọi thao tác MCP chạy trong phạm vi tài khoản đó thay vì đọc/ghi chéo toàn bộ user. Thêm tham số tùy chọn `projectId` cho `list_diagrams` và `create_diagram`.
  - **Giai đoạn 2 (Mở rộng):** Cho phép từng user tự tạo Personal Access Token (PAT) trong phần Settings để dùng MCP riêng cho tài khoản của mình.

---

## 6. Thiết kế Giao diện & Trải nghiệm Người dùng (Frontend UI/UX)

Giữ nguyên hệ thống thiết kế **Light / Industrial Gray** (`Ant Design v5`, `Inter`, `#2563EB`, `#F4F5F7`, `#FFFFFF`, `#E2E8F0`) và hỗ trợ Dark Mode hiện có (`useTheme.tsx`).

### 6.1. Điều hướng & Cấu trúc màn hình

Bổ sung định tuyến nhẹ (hoặc thêm `react-router-dom` v6/v7) với 4 view chính:

1. **`/login` — Màn hình Đăng nhập**
   - Card tối giản ở trung tâm, logo Flow Studio.
   - **Tab 1 (Mặc định — Người dùng):** Nút lớn **"Tiếp tục với Google"** (hiển thị icon Google chuẩn). Ghi chú: *"Tài khoản sẽ được tự động tạo khi bạn đăng nhập lần đầu."*
   - **Tab 2 (Quản trị viên — Admin):** Form đăng nhập bằng `Username` & `Password` (dành cho `ducne`).
   - Hiển thị `<Alert type="error" />` rõ ràng nếu redirect về với `?error=account_blocked` hoặc `?error=email_blocked`.

2. **`/projects` — Trang Quản lý Dự án (Project Dashboard)**
   - **Top Bar:** Logo Flow Studio, ô tìm kiếm nhanh dự án/diagram, nút **"+ Dự án mới"**, nút **"Admin Panel"** (chỉ hiện khi `user.role === 'Admin'`), và **Avatar Dropdown** (Tên, Email, Đổi giao diện Sáng/Tối, Đăng xuất).
   - **Sidebar trái (240px):**
     - `Tất cả dự án` (Active)
     - `Gần đây` (Recent Diagrams)
     - `Đã lưu trữ` (Archived Projects)
     - Danh sách nhanh các Dự án (có chấm màu `Color` và badge số lượng diagram).
   - **Khu vực chính (Grid / List View):**
     - Khi ở **Tất cả dự án**: Hiển thị lưới các thẻ Dự án (`Card`) gồm: màu nhận diện, Tên dự án, Mô tả ngắn, số lượng Diagram, thời gian cập nhật, menu `...` (Sửa thông tin, Lưu trữ/Khôi phục, Xóa dự án).
     - Khi bấm vào **1 Dự án (`/projects/:projectId`)**:
       - Header hiển thị Breadcrumb `Dự án / <Tên dự án>`, mô tả dự án, nút **"+ Tạo Diagram mới"**, nút **"Sửa dự án"**.
       - Danh sách các Diagram trong dự án dạng Card/Table: Tên, số trang, lần sửa cuối, nút mở Editor, menu `...` (Đổi tên, **Di chuyển sang dự án khác**, Nhân bản, Xóa).

3. **`/?diagram={id}` hoặc `/editor/{id}` — Trình chỉnh sửa Flowchart (Editor hiện tại)**
   - **Cập nhật Top Header (`App.tsx`):**
     - Thêm nút quay về Project (`← <Tên dự án>`) ở góc trái, cạnh nút mở Drawer Workspace.
     - Trong Drawer `Workspace` (`Panels.tsx`): đổi từ danh sách phẳng sang **lọc theo Dự án hiện tại** (có `<Select>` chuyển nhanh sang dự án khác ngay trong Drawer).
     - Thêm Avatar user ở góc phải header (hiển thị thông tin tài khoản, link về Dashboard, Đăng xuất).
   - **Cách ly `localStorage` (`diagramApi.ts`):**
     - Đổi prefix từ `flow.doc.<id>` thành `flow.<userId>.doc.<id>` (tương tự cho `current`, `rev`, `synced`).
     - Khi đăng xuất hoặc nhận `ForceLogout` từ SignalR, xóa sạch state trong Zustand và không hiển thị dữ liệu cũ.
   - **Deep Link `/?diagram=<id>`:**
     - Nếu chưa đăng nhập -> lưu `returnUrl = /?diagram=<id>` và chuyển tới `/login`; sau khi đăng nhập Google thành công tự động mở lại đúng diagram đó (nếu thuộc quyền sở hữu).

4. **`/admin` — Bảng điều khiển Quản trị (Admin Console — Chỉ dành cho `Admin`)**
   - **Thanh thống kê nhanh (KPI Cards):** Tổng số tài khoản, Đang hoạt động, Đang bị chặn, Tổng số Dự án, Tổng số Diagram.
   - **Tab 1: Quản lý tài khoản (Users)**
     - Bộ lọc: Tìm theo tên/email, lọc trạng thái (`Tất cả`, `Active`, `Blocked`).
     - Bảng (`<Table>`):
       - Người dùng (Avatar + DisplayName + Email / Username)
       - Phương thức (`Google` / `Local`)
       - Vai trò (`Tag`: Admin / User)
       - Trạng thái (`Badge`: Active xanh / Blocked đỏ + tooltip lý do chặn)
       - Thống kê (`X dự án · Y diagram`)
       - Đăng nhập gần nhất
       - Hành động:
         - Nếu `Active` (và không phải chính mình): nút **Chặn (Block)** -> mở Modal nhập lý do chặn.
         - Nếu `Blocked`: nút **Mở chặn (Unblock)**.
         - Nút **Xóa (Remove)** -> mở Modal xác nhận nguy hiểm (nhập email/tên hoặc tick xác nhận) kèm Checkbox: ☑ *"Chặn vĩnh viễn email này (ngăn đăng ký lại bằng Google)"*.
   - **Tab 2: Email bị cấm (Blocked Emails)**
     - Danh sách email trong `BlockedEmails`, lý do, ngày chặn, nút **Gỡ cấm**.
   - **Tab 3: Nhật ký quản trị (Audit Logs)**
     - Bảng lịch sử: Thời gian, Admin thực hiện, Hành động, Tài khoản mục tiêu, Lý do.
   - **Tab 4: Bảo mật Admin**
     - Form đổi mật khẩu cho tài khoản `ducne`.

---

## 7. Yêu cầu Bảo mật & Edge Cases cần xử lý

1. **Chống tự khóa hệ thống (Anti-Lockout):** Backend bắt buộc từ chối nếu Admin cố tình Block hoặc Delete chính `CurrentUserId` (trả `400 Bad Request`).
2. **Bảo vệ mật khẩu mặc định `ducne` / `202699`:**
   - Hỗ trợ ghi đè bằng biến môi trường `Auth__DefaultAdmin__Password` khi deploy production.
   - Bắt buộc Rate Limiting trên `/api/auth/admin/login`.
   - Hiển thị banner nhắc nhở nhẹ trong `/admin` nếu phát hiện mật khẩu vẫn đang là mặc định (tùy chọn).
3. **Chống IDOR (Insecure Direct Object Reference):**
   - Mọi query `Diagrams`, `Versions`, `Projects` đều phải có điều kiện `.Where(x => x.OwnerId == currentUserId)`.
   - Khi trả lỗi không có quyền truy cập `diagramId`/`projectId`, ưu tiên trả `404 Not Found` để kẻ tấn công không dò được ID hợp lệ.
4. **Chống CSRF:**
   - Với Cookie Auth, bật kiểm tra `Origin` / `Referer` hoặc dùng header tùy chỉnh `X-Requested-With: XMLHttpRequest` cho các request `POST/PUT/PATCH/DELETE` từ SPA.
5. **Xử lý khi User bị Block giữa chừng đang vẽ trên Canvas:**
   - SignalR đẩy sự kiện `ForceLogout`.
   - Axios interceptor bắt `401` / `403` (với mã lỗi `ACCOUNT_BLOCKED`).
   - Frontend hiển thị thông báo *"Tài khoản của bạn đã bị quản trị viên tạm khóa"*, ngừng autosave, và điều hướng về `/login`.
6. **Xử lý Offline / Local Cache:**
   - Khi đã có xác thực, chỉ bật offline cache cho user đã đăng nhập với key gắn `userId`. Nếu chưa đăng nhập, không tự động tạo diagram mẫu lưu vào server.

---

## 8. Cấu trúc tệp dự kiến (File Plan)

### Backend (`backend/FlowStudio.Api/`)
- `Models/User.cs`, `Models/Project.cs`, `Models/BlockedEmail.cs`, `Models/AdminAuditLog.cs`
- `Models/DiagramDocument.cs` *(thêm `OwnerId`, `ProjectId`)*
- `Data/AppDbContext.cs` *(thêm DbSets, indexes, relationships)*
- `Data/Migrations/20261210000000_AddAuthAndProjects.cs`
- `Services/AdminSeeder.cs` *(seed `ducne` / `202699` với hash)*
- `Services/AuthService.cs`, `Services/ProjectService.cs`, `Services/AdminService.cs`
- `Services/DiagramService.cs` *(bổ sung kiểm tra `OwnerId` và `ProjectId`)*
- `Endpoints/AuthEndpoints.cs`, `Endpoints/ProjectEndpoints.cs`, `Endpoints/AdminEndpoints.cs`
- `Endpoints/DiagramEndpoints.cs` *(thêm `[Authorize]` & `OwnerId` filtering)*
- `Hubs/DiagramHub.cs` *(thêm `[Authorize]` & ownership check)*
- `FlowStudio.Api.csproj` *(thêm `Microsoft.AspNetCore.Authentication.Google`)*

### Frontend (`frontend/src/`)
- `store/useAuthStore.ts` *(trạng thái user hiện tại, `fetchMe`, `logout`)*
- `api/authApi.ts`, `api/projectApi.ts`, `api/adminApi.ts`
- `api/diagramApi.ts` *(thêm `projectId`, namespace `localStorage` theo `userId`, interceptor xử lý `401`/`403`)*
- `pages/LoginPage.tsx`
- `pages/ProjectsPage.tsx` & `pages/ProjectDetailPage.tsx`
- `pages/AdminPage.tsx`
- `App.tsx` *(tích hợp router, bảo vệ route, nút quay về Project & User menu trên Top Header)*
- `components/panels/Panels.tsx` *(cập nhật Workspace drawer theo Project)*

---

## 9. Lộ trình triển khai & Tiêu chí nghiệm thu (Acceptance Criteria)

### Giai đoạn 1: Database & Authentication
- [ ] Migration SQLite chạy tự động không lỗi trên cả DB mới lẫn DB đã có dữ liệu cũ.
- [ ] Khởi động app tự tạo admin `ducne` / `202699` (mật khẩu lưu dạng hash trong DB).
- [ ] Đăng nhập `ducne` / `202699` thành công; sai mật khẩu quá 5 lần bị rate-limit `429`.
- [ ] Đăng nhập Google OAuth tạo tài khoản mới + dự án mặc định ở lần đầu, và đăng nhập lại bình thường ở các lần sau.

### Giai đoạn 2: Quản lý Dự án & Cô lập dữ liệu
- [ ] User A tạo Dự án và Diagram bên trong; User B đăng nhập không thấy Dự án/Diagram của User A và bị từ chối khi truy cập trực tiếp qua API/URL/SignalR.
- [ ] Hỗ trợ đầy đủ CRUD Dự án (tạo, sửa tên/mô tả/màu, lưu trữ, xóa) và di chuyển Diagram giữa các Dự án.
- [ ] Autosave, Undo/Redo, Version History, Mermaid, Simulator vẫn hoạt động ổn định trong ngữ cảnh Project.

### Giai đoạn 3: Quản trị Admin (Block / Unblock / Remove)
- [ ] Tài khoản `User` thường truy cập `/admin` hoặc `/api/admin/*` bị chặn `403 Forbidden`.
- [ ] Admin `ducne` xem được danh sách user kèm số lượng dự án/diagram.
- [ ] Admin bấm **Block** một user -> user đó bị văng ra khỏi app ngay lập tức (kể cả đang mở Canvas) và không thể đăng nhập Google lại.
- [ ] Admin bấm **Unblock** -> user đăng nhập lại bình thường, dữ liệu vẫn nguyên vẹn.
- [ ] Admin bấm **Remove** (không chọn ban email) -> xóa toàn bộ tài khoản + dự án + diagram của user đó.
- [ ] Admin bấm **Remove + Ban Email** -> xóa toàn bộ dữ liệu và ngăn email đó đăng nhập/đăng ký lại cho đến khi Admin gỡ khỏi danh sách `BlockedEmails`.
- [ ] Admin không thể tự Block hoặc tự Delete chính mình.
