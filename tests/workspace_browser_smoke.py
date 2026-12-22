"""End-to-end workspace/editor journeys against an isolated SQLite database.

Run after building the API and frontend. Requires playwright and Edge.
"""
from pathlib import Path
import json
import re
import unittest
from playwright.sync_api import expect, sync_playwright
from mcp_smoke import Server, pages


class WorkspaceBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = Server(web_assets=True)
        cls.addClassCleanup(cls.server.close)
        cls.playwright = sync_playwright().start()
        cls.addClassCleanup(cls.playwright.stop)
        cls.browser = cls.playwright.chromium.launch(channel="msedge", headless=True)
        cls.addClassCleanup(cls.browser.close)
        context = cls.browser.new_context()
        page = context.new_page()
        page.goto(cls.server.url + "/login")
        page.get_by_label("Tên đăng nhập").fill("ducne")
        page.get_by_label("Mật khẩu", exact=True).fill("202699")
        page.get_by_role("button", name="Đăng nhập", exact=True).click()
        page.wait_for_url("**/projects")
        cls.storage = context.storage_state()
        context.close()

    def setUp(self):
        self.errors = []
        self.page = self.browser.new_page(storage_state=self.storage, color_scheme="light", viewport=dict(width=1440, height=900))
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(10000)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))

    def tearDown(self):
        self.assertFalse(self.errors)

    def button(self, name):
        return self.page.get_by_role("button", name=name, exact=True)

    def open_doc(self, title):
        doc = self.server.http("/api/diagrams", dict(title=title, pagesJson=json.dumps(pages())))[1]
        self.page.goto(self.server.url + "/?diagram=" + doc["id"])
        expect(self.page.locator(".shape-node").first).to_be_visible(timeout=12000)
        return doc

    def rename(self, title):
        self.page.locator(".doc-title").first.click()
        field = self.page.locator(".header textarea")
        field.fill(title)
        field.press("Enter")

    def saved(self):
        expect(self.page.locator('.save-status:visible')).to_have_attribute("data-status", "Saved", timeout=10000)

    def item(self, name):
        return self.page.get_by_role("menuitem", name=name, exact=True)

    def page_menu(self, name):
        self.button("Tùy chọn trang").click()
        self.item(name).click()

    def test_project_templates_pages_and_search(self):
        p = self.page
        p.goto(self.server.url + "/projects")
        self.button("Dự án mới").click()
        p.get_by_label("Tên dự án", exact=True).fill("Dây chuyền thử nghiệm")
        p.get_by_role("dialog").get_by_role("button", name="Tạo dự án", exact=True).click()
        expect(p.get_by_role("heading", name="Dây chuyền thử nghiệm")).to_be_visible()
        project_url = p.url
        self.button("Đánh dấu Dây chuyền thử nghiệm").click()
        expect(self.button("Bỏ đánh dấu Dây chuyền thử nghiệm")).to_be_visible()
        self.button("Dùng mẫu").click()
        p.get_by_role("button", name=re.compile("Điều phối xe tự hành")).click()
        expect(p.locator(".template-tabs button")).to_have_count(2)
        self.button("Quy trình xe vào trạm").click()
        expect(p.locator(".template-canvas svg text").first).to_be_visible()
        self.button("Phóng to bản xem trước").click()
        p.wait_for_function("() => {const el=document.querySelector('.preview-scroll'); return el.scrollWidth>el.clientWidth && el.scrollTop>0}")
        self.button("Vừa khung xem trước").click()
        expect(self.button("Thu nhỏ bản xem trước")).to_be_disabled()
        p.get_by_label("Tên sơ đồ", exact=True).fill("Vận chuyển tự động")
        self.button("Tạo sơ đồ").click()
        tabs = p.locator('.page-tabs [role="tab"]')
        expect(tabs).to_have_count(2, timeout=12000)
        tabs.last.click()
        self.page_menu("Nhân bản trang")
        expect(tabs).to_have_count(3)
        self.page_menu("Đổi tên trang")
        p.get_by_label("Tên trang", exact=True).fill("Bản chạy thử")
        self.button("Đổi tên").click()
        self.page_menu("Chuyển sang trái")
        expect(tabs.nth(1)).to_have_text("Bản chạy thử")
        p.context.grant_permissions(["clipboard-read", "clipboard-write"])
        self.button("Xuất và nhập tệp").click()
        self.item("Sao chép liên kết trang").click()
        expect(p.locator(".ant-message")).to_contain_text("Đã sao chép liên kết trang")
        self.assertEqual(p.evaluate("navigator.clipboard.readText()"), p.url)
        self.assertIn("&page=", p.url)
        self.saved()
        p.reload()
        expect(tabs.nth(1)).to_have_attribute("aria-selected", "true")
        tabs.last.click()
        self.page_menu("Xóa trang")
        expect(p.get_by_role("dialog")).to_contain_text("mất liên kết")
        p.get_by_role("dialog").get_by_role("button", name="Xóa trang", exact=True).click()
        expect(tabs).to_have_count(2)
        expect(p.get_by_role("dialog")).to_have_count(0)
        p.keyboard.press("Control+z")
        expect(tabs).to_have_count(3)
        self.saved()
        p.reload()
        expect(tabs).to_have_count(3)
        expect(tabs.nth(1)).to_have_text("Bản chạy thử")
        p.goto(project_url)
        expect(p.locator(".diagram-card .diagram-preview")).to_be_visible()
        self.button("Đánh dấu Vận chuyển tự động").click()
        expect(self.button("Bỏ đánh dấu Vận chuyển tự động")).to_be_visible()
        self.button("Đã đánh dấu").click()
        expect(p.locator(".diagram-card")).to_have_count(1)
        expect(p.locator(".project-card")).to_have_count(1)
        p.keyboard.press("Control+k")
        field = p.get_by_label("Tìm dự án hoặc sơ đồ")
        expect(field).to_be_focused()
        field.fill("van chuyen tu dong")
        expect(p.locator(".project-card")).to_have_count(0)
        expect(p.locator(".diagram-card")).to_have_count(1)
        self.button("Dạng danh sách").click()
        expect(p.locator(".work-list .diagram-card")).to_have_count(1)
        self.button("Thao tác với Vận chuyển tự động").click()
        self.item("Nhân bản").click()
        expect(p.locator(".ant-message")).to_contain_text("Đã nhân bản")
        p.goto(project_url)
        expect(p.locator(".work-list .diagram-card")).to_have_count(2)
        self.button("Thao tác với Dây chuyền thử nghiệm").click()
        self.item("Lưu trữ").click()
        expect(p.get_by_text("Dự án đã được lưu trữ", exact=True)).to_be_visible()
        self.button("Đã lưu trữ").click()
        expect(p.locator(".project-card")).to_contain_text("Dây chuyền thử nghiệm")
        self.button("Thao tác với Dây chuyền thử nghiệm").click()
        self.item("Khôi phục").click()
        expect(p.locator(".project-card")).to_have_count(0)

    def test_history_restores_with_safety_snapshot(self):
        p = self.page
        doc = self.open_doc("Phiên bản thử")
        self.button("Lịch sử phiên bản").click()
        field = p.get_by_label("Ghi chú phiên bản")
        field.fill("Bản đã duyệt")
        self.button("Lưu").click()
        expect(p.locator(".version-row")).to_contain_text("Bản đã duyệt")
        p.locator(".ant-drawer-close").click()
        self.button("Thêm trang").click()
        tabs = p.locator('.page-tabs [role="tab"]')
        expect(tabs).to_have_count(2)
        self.button("Lịch sử phiên bản").click()
        self.button("Xem").click()
        expect(p.locator(".version-modal svg text")).to_contain_text("Start")
        self.button("Khôi phục v1").click()
        expect(tabs).to_have_count(1)
        self.saved()
        path = "/api/diagrams/" + doc["id"]
        versions = self.server.http(path + "/versions")[1]
        self.assertEqual(len(versions), 2)
        self.assertEqual(len(json.loads(versions[0]["pagesJson"])), 2)
        self.assertEqual(len(json.loads(self.server.http(path)[1]["pagesJson"])), 1)
        p.keyboard.press("Control+z")
        expect(tabs).to_have_count(2)
        self.saved()

    def test_exports_imports_and_shortcuts(self):
        p = self.page
        doc = self.open_doc("Mẫu xuất tệp")
        p.keyboard.press("Control+k")
        p.get_by_role("combobox",name="Tìm khối, API hoặc lệnh").fill("kiem tra")
        p.keyboard.press("Enter")
        self.button("Đóng Kiểm tra luồng").click()
        self.button("Mô phỏng luồng").click()
        self.button("Dừng mô phỏng").click()
        p.keyboard.press("/")
        picker = p.locator(".quick-picker input")
        picker.fill("dieu kien")
        picker.press("Enter")
        expect(p.locator(".shape-node")).to_have_count(2)
        p.keyboard.press("Control+z")
        expect(p.locator(".shape-node")).to_have_count(1)
        self.saved()
        exported = None
        for label, ext in [("Xuất sơ đồ JSON", "json"), ("Xuất mã Mermaid", "mmd"),
                           ("Xuất ảnh PNG", "png"), ("Xuất ảnh SVG", "svg")]:
            self.button("Xuất và nhập tệp").click()
            with p.expect_download(timeout=18000) as download:
                self.item(label).click()
            self.assertTrue(download.value.suggested_filename.endswith("." + ext))
            data = Path(download.value.path()).read_bytes()
            if ext == "json":
                exported = data
                self.assertEqual(json.loads(data)["id"], doc["id"])
            elif ext == "mmd":
                self.assertIn(b"flowchart TB", data)
            elif ext == "png":
                self.assertTrue(data.startswith(b"\x89PNG") and len(data)>500)
            else:
                self.assertIn(b"Start", data)
        file_input = p.locator('input[type="file"]')
        file_input.set_input_files(dict(name="Giao nhận.mmd",mimeType="text/plain",
            buffer=b"flowchart LR\nA[Start] --> B[Done]"))
        expect(p.locator('.page-tabs [aria-selected="true"]')).to_contain_text("Giao nhận")
        expect(p.locator(".shape-node")).to_have_count(2)
        self.saved()
        file_input.set_input_files(dict(name="invalid.json",mimeType="application/json",buffer=b'{"pages":[]}'))
        expect(p.locator(".ant-message")).to_contain_text("ít nhất một trang")
        self.assertIn(doc["id"], p.url)
        file_input.set_input_files(dict(name="Copy.json",mimeType="application/json",buffer=exported))
        p.wait_for_url(lambda url: "diagram=" in url and doc["id"] not in url)
        expect(p.locator(".shape-node")).to_have_count(1)
        self.assertEqual(len(json.loads(self.server.http("/api/diagrams/"+doc["id"])[1]["pagesJson"])), 2)

    def test_offline_recovery_and_storage_quota(self):
        p = self.page
        doc = self.open_doc("Bản gốc")
        path = "/api/diagrams/" + doc["id"]
        original = p.url
        def fail(route):
            if route.request.method == "PUT":
                route.fulfill(status=503)
            else:
                route.continue_()
        p.route("**/api/diagrams/*", fail)
        self.rename("Bản nháp trên máy")
        expect(p.locator(".sync-warning")).to_be_visible()
        p.on("dialog", lambda d:d.accept())
        p.unroute("**/api/diagrams/*", fail)
        p.reload()
        expect(p.get_by_role("dialog")).to_contain_text("Có bản nháp")
        self.button("Khôi phục thành bản sao").click()
        p.wait_for_url(lambda url: url != original and "diagram=" in url)
        expect(p.locator(".doc-title")).to_contain_text("Bản nháp trên máy (khôi phục)")
        self.assertEqual(self.server.http(path)[1]["title"], "Bản gốc")
        p.add_init_script("""const set = Storage.prototype.setItem;
          Storage.prototype.setItem = function(k, v) {
            if (k.includes('draft.') || k.includes('synced.')) throw new Error('test storage full');
            return set.call(this, k, v);
          }""")
        p.goto(original)
        with p.expect_response(lambda r:r.request.method=="PUT" and r.url.endswith(path)):
            self.rename("Đã đồng bộ")
        self.saved()
        self.assertEqual(self.server.http(path)[1]["title"], "Đã đồng bộ")

    def test_server_merge_during_slow_save_and_overlapping_conflict(self):
        p = self.page
        doc = self.open_doc("Kiểm tra đồng bộ")
        path = "/api/diagrams/" + doc["id"]
        held = []
        def delay(route):
            if route.request.method == "PUT":
                held.append(route)
            else:
                route.continue_()

        def take_request():
            # The request notification can precede the interception callback.
            for _ in range(100):
                if held:
                    return held.pop()
                p.wait_for_timeout(20)
            self.fail("PUT was not intercepted")

        def remote_edit(title, name):
            value = self.server.http(path)[1]
            data = json.loads(value["pagesJson"])
            data[0]["nodes"][0]["data"]["label"] = name
            status, _ = self.server.http(path, dict(title=title, pagesJson=json.dumps(data),
                                         updatedAt=value["updatedAt"]), method="PUT")
            self.assertEqual(status, 200)

        # Keep typing while the first PUT is in flight. The second PUT must
        # include the peer's change even when it was absent from our canvas.
        p.route("**"+path, delay)
        with p.expect_request(lambda req: req.method=="PUT"):
            self.rename("Đổi tên")
        expect(p.locator(".save-status:visible")).to_have_attribute("data-status", "Saving")
        self.button("Thêm trang").click()
        remote_edit(doc["title"], "Thay đổi từ máy khác")
        take_request().continue_()
        p.unroute("**"+path, delay)
        self.saved()
        value = self.server.http(path)[1]
        self.assertEqual(value["title"], "Đổi tên")
        data = json.loads(value["pagesJson"])
        self.assertEqual(len(data), 2)
        self.assertEqual(data[0]["nodes"][0]["data"]["label"], "Thay đổi từ máy khác")

        # Same-field edits need a user decision and can be saved as a copy.
        p.route("**"+path, delay)
        with p.expect_request(lambda req: req.method=="PUT"):
            self.rename("Bản cục bộ")
        remote_edit("Bản trực tuyến", "Thay đổi từ máy khác")
        take_request().continue_()
        p.unroute("**"+path, delay)
        expect(p.locator(".sync-warning")).to_contain_text("thay đổi trùng")
        self.button("Lưu bản sao").click()
        p.wait_for_url(lambda url: "diagram=" in url and doc["id"] not in url)
        expect(p.locator(".doc-title")).to_contain_text("Bản cục bộ")
        self.assertEqual(self.server.http(path)[1]["title"], "Bản trực tuyến")

    def test_toolbar_modes_layers_and_quick_insert(self):
        p = self.page
        self.open_doc("Thử bàn phím")
        p.keyboard.press("h")
        expect(self.button("Di chuyển (H)")).to_have_attribute("aria-pressed", "true")
        p.keyboard.press("v")
        expect(self.button("Chọn (V)")).to_have_attribute("aria-pressed", "true")
        p.keyboard.press("f")
        expect(p.locator(".palette")).not_to_be_visible()
        p.keyboard.press("f")
        pane = p.locator(".react-flow__pane")
        pane.dblclick(position={"x":130, "y":130})
        picker = p.locator(".quick-picker input")
        expect(picker).to_be_focused()
        picker.press("Enter")
        expect(p.locator(".shape-node")).to_have_count(2)
        p.keyboard.press("Control+z")
        expect(p.locator(".shape-node")).to_have_count(1)
        p.locator(".palette-tabs").get_by_role("button", name=re.compile("^Lớp")).click()
        p.get_by_title("Khóa lớp", exact=True).click()
        p.locator(".shape-node").first.click()
        p.keyboard.press("Control+d")
        p.keyboard.press("Delete")
        expect(p.locator(".shape-node")).to_have_count(1)
        p.get_by_title("Mở khóa lớp", exact=True).click()
        self.button("Trình chiếu").click()
        box = p.locator(".shape-node").first.bounding_box()
        p.mouse.dblclick(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
        expect(p.locator(".shape-node textarea")).to_have_count(0)
        p.keyboard.press("Escape")
        expect(self.button("Trình chiếu")).to_be_visible()

    def test_mobile_and_dark_mode(self):
        p = self.page
        p.set_viewport_size(dict(width=390, height=844))
        self.open_doc("Kiểm thử giao diện di động với tên sơ đồ dài")
        self.button("Công cụ khác").click()
        self.item("Giao diện tối").click()
        expect(p.locator("html")).to_have_attribute("data-theme", "dark")
        for width,height in ((320,600), (390,844), (844,390), (960,720), (1280,800)):
            p.set_viewport_size(dict(width=width,height=height))
            p.wait_for_timeout(270)
            self.assertEqual(p.evaluate("""() => [...document.querySelectorAll(
              '.header,.command-bar,.work,.statusbar,.inspector .ins-form,.palette .cat-pills'
              )].filter(e=>e.scrollWidth > e.clientWidth+1).map(e=>e.className)"""), [], width)
        p.set_viewport_size(dict(width=390, height=844))
        p.goto(self.server.url + "/projects")
        self.button("Mở điều hướng").click()
        p.locator(".ant-drawer").get_by_role("button",name="Thư viện mẫu").click()
        submit = self.button("Tạo sơ đồ")
        expect(submit).to_be_in_viewport(ratio=1)
        self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"), 390)

    def test_workspace_load_retry_and_token_revocation(self):
        p = self.page
        p.route("**/api/projects?*", lambda route: route.fulfill(status=503))
        p.goto(self.server.url + "/projects")
        expect(p.get_by_text(re.compile("Không tải được dữ liệu"))).to_be_visible()
        p.unroute("**/api/projects?*")
        self.button("Thử lại").click()
        expect(p.get_by_role("heading",name="Không gian làm việc")).to_be_visible()
        self.button("Tài khoản").click()
        self.item("Token cá nhân (MCP + API)").click()
        p.get_by_label("Tên token",exact=True).fill("QA local")
        self.button("Tạo token").click()
        expect(p.locator(".token-secret")).to_be_visible()
        self.button("Thu hồi QA local").click()
        self.button("Hủy").click()
        expect(self.button("Thu hồi QA local")).to_be_visible()
        self.button("Thu hồi QA local").click()
        self.button("Thu hồi").click()
        expect(p.locator(".token-row")).to_have_count(0)
        expect(p.locator(".token-secret")).not_to_be_visible()
        self.assertEqual(self.server.http("/api/auth/tokens")[1], [])
        p.goto(self.server.url + "/admin")
        expect(p.get_by_role("cell",name="Local")).to_be_visible()
        p.get_by_role("tab", name="Đổi mật khẩu").click()
        p.get_by_label("Mật khẩu hiện tại", exact=True).fill("test")
        p.get_by_label("Mật khẩu mới", exact=True).fill("value1")
        p.get_by_label("Nhập lại mật khẩu mới", exact=True).fill("value2")
        self.button("Đổi mật khẩu").click()
        expect(p.get_by_text("Mật khẩu nhập lại không khớp.", exact=True)).to_be_visible()


if __name__ == "__main__":
    unittest.main(verbosity=2)
