"""End-to-end workspace/editor journeys against an isolated SQLite database.

Run after building the API and frontend. Requires playwright and Edge.
"""
from pathlib import Path
import json
import re
import unittest
from xml.etree import ElementTree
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
        page.get_by_label("Username").fill("ducne")
        page.get_by_label("Password", exact=True).fill("202699")
        page.get_by_role("button", name="Sign in", exact=True).click()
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
        self.button("Page options").click()
        self.item(name).click()

    def test_project_templates_pages_and_search(self):
        p = self.page
        p.goto(self.server.url + "/projects")
        self.button("New project").click()
        p.get_by_label("Project name", exact=True).fill("Dây chuyền thử nghiệm")
        p.get_by_role("dialog").get_by_role("button", name="Create project", exact=True).click()
        expect(p.get_by_role("heading", name="Dây chuyền thử nghiệm")).to_be_visible()
        project_url = p.url
        self.button("Star Dây chuyền thử nghiệm").click()
        expect(self.button("Unstar Dây chuyền thử nghiệm")).to_be_visible()
        self.button("Use template").click()
        p.get_by_role("button", name=re.compile("AGV Fleet Dispatch")).click()
        expect(p.locator(".template-tabs button")).to_have_count(2)
        self.button("Vehicle station entry flow").click()
        expect(p.locator(".template-canvas svg text").first).to_be_visible()
        self.button("Zoom in preview").click()
        p.wait_for_function("() => {const el=document.querySelector('.preview-scroll'); return el.scrollWidth>el.clientWidth && el.scrollTop>0}")
        self.button("Fit preview to frame").click()
        expect(self.button("Zoom out preview")).to_be_disabled()
        p.get_by_label("Diagram name", exact=True).fill("Vận chuyển tự động")
        self.button("Create diagram").click()
        tabs = p.locator('.page-tabs [role="tab"]')
        expect(tabs).to_have_count(2, timeout=12000)
        module = p.locator(".kind-module")
        link = self.button("Open page Vehicle station entry flow")
        expect(link).to_be_visible()
        self.assertTrue(module.evaluate("""node => {
          const link = node.querySelector('.drill').getBoundingClientRect();
          const owner = node.querySelector('.node-owner').getBoundingClientRect();
          return link.bottom <= owner.top || link.left >= owner.right;
        }"""))
        link.click()
        expect(tabs.last).to_have_attribute("aria-selected", "true")
        self.page_menu("Duplicate page")
        expect(tabs).to_have_count(3)
        self.page_menu("Rename page")
        p.get_by_label("Page name", exact=True).fill("Bản chạy thử")
        self.button("Rename").click()
        self.page_menu("Move left")
        expect(tabs.nth(1)).to_have_text("Bản chạy thử")
        p.context.grant_permissions(["clipboard-read", "clipboard-write"])
        self.button("Export and import files").click()
        self.item("Copy page link").click()
        expect(p.locator(".ant-message")).to_contain_text("Page link copied")
        self.assertEqual(p.evaluate("navigator.clipboard.readText()"), p.url)
        self.assertIn("&page=", p.url)
        self.saved()
        p.reload()
        expect(tabs.nth(1)).to_have_attribute("aria-selected", "true")
        tabs.last.click()
        self.page_menu("Delete page")
        expect(p.get_by_role("dialog")).to_contain_text("lose their link")
        p.get_by_role("dialog").get_by_role("button", name="Delete page", exact=True).click()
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
        self.button("Star Vận chuyển tự động").click()
        expect(self.button("Unstar Vận chuyển tự động")).to_be_visible()
        self.button("Starred").click()
        expect(p.locator(".diagram-card")).to_have_count(1)
        expect(p.locator(".project-card")).to_have_count(1)
        p.keyboard.press("Control+k")
        field = p.get_by_label("Search projects or diagrams")
        expect(field).to_be_focused()
        field.fill("van chuyen tu dong")
        expect(p.locator(".project-card")).to_have_count(0)
        expect(p.locator(".diagram-card")).to_have_count(1)
        self.button("List view").click()
        expect(p.locator(".work-list .diagram-card")).to_have_count(1)
        self.button("Actions for Vận chuyển tự động").click()
        self.item("Duplicate").click()
        expect(p.locator(".ant-message")).to_contain_text("Diagram duplicated")
        p.goto(project_url)
        expect(p.locator(".work-list .diagram-card")).to_have_count(2)
        self.button("Actions for Dây chuyền thử nghiệm").click()
        self.item("Archive").click()
        expect(p.get_by_text("Project is archived", exact=True)).to_be_visible()
        self.button("Archived").click()
        expect(p.locator(".project-card")).to_contain_text("Dây chuyền thử nghiệm")
        self.button("Actions for Dây chuyền thử nghiệm").click()
        self.item("Restore").click()
        expect(p.locator(".project-card")).to_have_count(0)

    def test_history_restores_with_safety_snapshot(self):
        p = self.page
        doc = self.open_doc("Phiên bản thử")
        self.button("Version history").click()
        field = p.get_by_label("Version note")
        field.fill("Bản đã duyệt")
        self.button("Save").click()
        expect(p.locator(".version-row")).to_contain_text("Bản đã duyệt")
        p.locator(".ant-drawer-close").click()
        self.button("Add page").click()
        tabs = p.locator('.page-tabs [role="tab"]')
        expect(tabs).to_have_count(2)
        self.button("Version history").click()
        self.button("View").click()
        expect(p.locator(".version-modal svg text")).to_contain_text("Start")
        self.button("Restore v1").click()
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
        p.get_by_role("combobox",name="Search blocks, APIs or commands").fill("kiem tra")
        p.keyboard.press("Enter")
        self.button("Close Validate flow").click()
        self.button("Simulate flow").click()
        self.button("Stop simulation").click()
        p.keyboard.press("/")
        picker = p.locator(".quick-picker input")
        picker.fill("dieu kien")
        picker.press("Enter")
        expect(p.locator(".shape-node")).to_have_count(2)
        p.keyboard.press("Control+z")
        expect(p.locator(".shape-node")).to_have_count(1)
        self.saved()
        exported = None
        for label, ext in [("Export diagram JSON", "json"), ("Export Mermaid code", "mmd"),
                           ("Export PNG image", "png"), ("Export SVG image", "svg")]:
            self.button("Export and import files").click()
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
        expect(p.locator(".ant-message")).to_contain_text("at least one page")
        self.assertIn(doc["id"], p.url)
        file_input.set_input_files(dict(name="Copy.json",mimeType="application/json",buffer=exported))
        p.wait_for_url(lambda url: "diagram=" in url and doc["id"] not in url)
        expect(p.locator(".shape-node")).to_have_count(1)
        self.assertEqual(len(json.loads(self.server.http("/api/diagrams/"+doc["id"])[1]["pagesJson"])), 2)

    def test_vector_export_limits_content_to_the_visible_drawing(self):
        p = self.page
        data = pages()
        first = data[0]
        first["name"] = "Quản lý kho"
        start = first["nodes"][0]
        start["data"].update(label="Nhận <đơn> & xử lý", payload="LOCAL_PAYLOAD_ONLY")
        first["layers"].append(dict(id="hidden", name="Hidden", visible=False, locked=False))
        first["nodes"].append(dict(start, id="hidden-task", position=dict(x=4000, y=2000),
            data=dict(start["data"], label="HIDDEN_LABEL", layer="hidden")))
        first["nodes"].append(dict(start, id="result", position=dict(x=0, y=160),
            data=dict(start["data"], shape="queue", label="Chuyển tiếp", endpoint="orders.q")))
        first["edges"].extend([
            dict(id="back", type="smoothstep", source="start", target="result",
                 sourceHandle="left", targetHandle="left", label="Kiểm tra lần nữa"),
            dict(id="private", source="start", target="hidden-task", label="HIDDEN_EDGE")])
        doc = self.server.http("/api/diagrams", dict(title="Vùng xuất", pagesJson=json.dumps(data)))[1]
        p.goto(self.server.url + "/?diagram=" + doc["id"])
        expect(p.locator(".react-flow__edge-text")).to_have_text("Kiểm tra lần nữa")
        p.locator(".shape-node").first.click()
        owner = p.get_by_label("Owner", exact=True)
        sla = p.get_by_label("SLA or cycle", exact=True)
        expect(owner).to_be_visible()
        self.assertAlmostEqual(owner.bounding_box()["y"], sla.bounding_box()["y"], delta=1)
        self.button("Export and import files").click()
        with p.expect_download() as result:
            self.item("SVG with transparent background").click()
        content = Path(result.value.path()).read_bytes()
        svg = ElementTree.fromstring(content)
        ns = "{http://www.w3.org/2000/svg}"
        self.assertEqual(svg.tag, ns + "svg")
        self.assertEqual(svg.find(ns + "rect").get("fill"), "none")
        self.assertLess(float(svg.get("width")), 600)
        self.assertFalse(svg.findall(".//" + ns + "foreignObject"))
        self.assertFalse(svg.findall(".//" + ns + "script"))
        texts = [element.text for element in svg.iter(ns + "text")]
        self.assertIn("Nhận <đơn> & xử lý", texts)
        self.assertIn("orders.q", texts)
        self.assertIn("Kiểm tra lần nữa", texts)
        self.assertLess(float(svg.get("viewBox").split()[0]), -60)
        for value in (b"HIDDEN_LABEL", b"HIDDEN_EDGE", b"LOCAL_PAYLOAD_ONLY", b"react-flow"):
            self.assertNotIn(value, content)

    def test_locked_layer_protects_connections_across_layers(self):
        p = self.page
        data = pages()
        first = data[0]
        start = first["nodes"][0]
        first["layers"].append(dict(id="out", name="Đầu ra", visible=True, locked=True))
        first["nodes"].append(dict(start, id="result", position=dict(x=0, y=200),
            data=dict(start["data"], layer="out", label="Kết quả")))
        first["edges"].append(dict(id="both", type="smoothstep", source="start", target="result",
            sourceHandle="bottom", targetHandle="top"))
        doc = self.server.http("/api/diagrams", dict(title="Khóa đường nối", pagesJson=json.dumps(data)))[1]
        p.goto(self.server.url + "/?diagram=" + doc["id"])
        path = p.locator(".react-flow__edge-path")
        expect(path).to_have_count(1)
        p.locator(".palette-tabs").get_by_role("button", name=re.compile("^Layers")).click()
        expect(p.locator(".layer-card .danger").first).to_be_disabled()
        x, y = path.evaluate("""line => {
          const middle = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM())
          return [middle.x, middle.y]
        }""")
        p.mouse.dblclick(x, y)
        expect(p.locator(".edge-popover")).to_have_count(0)
        expect(self.button("Delete connection")).to_be_disabled()
        expect(self.button("Reverse connection direction")).to_be_disabled()
        p.keyboard.press("Delete")
        expect(path).to_have_count(1)
        p.mouse.click(x, y, button="right")
        expect(self.item("Connection belongs to a locked layer")).to_be_disabled()
        p.keyboard.press("Escape")
        p.get_by_title("Unlock layer", exact=True).click()
        expect(p.locator(".layer-card .danger").first).to_be_enabled()
        p.mouse.click(x, y)
        expect(self.button("Delete connection")).to_be_enabled()
        p.keyboard.press("Delete")
        expect(path).to_have_count(0)
        p.keyboard.press("Control+z")
        expect(path).to_have_count(1)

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
        expect(p.get_by_role("dialog")).to_contain_text("unsynced draft")
        self.button("Recover as copy").click()
        p.wait_for_url(lambda url: url != original and "diagram=" in url)
        expect(p.locator(".doc-title")).to_contain_text("Bản nháp trên máy (recovered)")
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

    def test_undo_while_save_pending_keeps_draft_until_confirmed(self):
        p = self.page
        doc = self.open_doc("Trước khi đổi tên")
        path = "/api/diagrams/" + doc["id"]
        held = []
        def delay(route):
            if route.request.method == "PUT" and not held:
                held.append(route)
            else:
                route.continue_()
        p.route("**"+path, delay)
        with p.expect_request(lambda req: req.method=="PUT"):
            self.rename("Tên tạm")
        p.keyboard.press("Control+z")
        expect(p.locator(".doc-title")).to_contain_text(doc["title"])
        expect(p.locator(".save-status:visible")).to_have_attribute("data-status", "Saving", timeout=1200)
        draft = p.evaluate("""id => {
          const key = Object.keys(localStorage).find(k => k.endsWith(".draft." + id))
          return key && JSON.parse(localStorage.getItem(key)).title
        }""", doc["id"])
        self.assertEqual(draft, doc["title"])
        with p.expect_response(lambda r:r.request.method=="PUT" and r.url.endswith(path)):
            held[0].continue_()
        self.saved()
        self.assertEqual(self.server.http(path)[1]["title"], doc["title"])
        p.reload()
        expect(p.locator(".doc-title")).to_contain_text(doc["title"])
        expect(p.get_by_role("dialog")).to_have_count(0)

    def test_lost_save_response_does_not_drop_undo(self):
        self.check_lost_response(False)

    def test_lost_save_response_then_offline_preserves_undo_after_reconnect(self):
        self.check_lost_response(True)

    def check_lost_response(self, offline):
        p = self.page
        doc = self.open_doc("Tên cần giữ")
        path = "/api/diagrams/" + doc["id"]
        held = []
        disconnected = False
        def delay(route):
            if disconnected:
                route.abort("internetdisconnected")
            elif route.request.method == "PUT" and not held:
                held.append(route)
            else:
                route.continue_()
        p.route("**"+path, delay)
        with p.expect_request(lambda req: req.method=="PUT"):
            self.rename("Đã ghi nhưng rớt mạng")
        for _ in range(100):
            if held: break
            p.wait_for_timeout(20)
        response = held[0].fetch()
        self.assertEqual(response.status, 200)
        p.keyboard.press("Control+z")
        expect(p.locator(".doc-title")).to_contain_text(doc["title"])
        disconnected = offline
        held[0].abort("connectionreset")
        if offline:
            expect(p.locator(".save-status:visible")).to_have_attribute("data-status", "Saved locally")
            expect(p.locator(".sync-warning")).to_be_visible()
            self.assertEqual(self.server.http(path)[1]["title"], "Đã ghi nhưng rớt mạng")
            disconnected = False
            p.evaluate("window.dispatchEvent(new Event('online'))")
        self.saved()
        self.assertEqual(self.server.http(path)[1]["title"], doc["title"])
        expect(p.locator(".doc-title")).to_contain_text(doc["title"])

    def test_live_update_arriving_before_save_response_is_preserved(self):
        p = self.page
        received = []
        def socket_opened(socket):
            socket.on("framereceived", lambda data: received.append(data) if '"target":"Saved"' in str(data) else None)
        p.on("websocket", socket_opened)
        doc = self.open_doc("Trước khi chỉnh sửa")
        path = "/api/diagrams/" + doc["id"]
        held = []
        def delay_response(route):
            if route.request.method == "PUT":
                held.append(route)
            else:
                route.continue_()
        p.route("**"+path, delay_response)
        with p.expect_request(lambda req: req.method=="PUT"):
            self.rename("Renamed here")
        for _ in range(100):
            if held: break
            p.wait_for_timeout(20)
        response = held[0].fetch()
        self.assertEqual(response.status, 200)
        latest = response.json()
        changed = json.loads(latest["pagesJson"])
        changed[0]["nodes"][0]["data"]["label"] = "Máy khác vừa sửa"
        status, _ = self.server.http(path, dict(title=latest["title"], pagesJson=json.dumps(changed),
                                     updatedAt=latest["updatedAt"]), method="PUT")
        self.assertEqual(status, 200)
        for _ in range(100):
            if len(received) >= 2: break
            p.wait_for_timeout(30)
        self.assertEqual(len(received), 2)
        held[0].fulfill(response=response)
        self.saved()
        expect(p.locator(".doc-title")).to_contain_text("Renamed here")
        expect(p.locator(".shape-node")).to_contain_text("Máy khác vừa sửa", timeout=2500)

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
            self.rename("Rename")
        expect(p.locator(".save-status:visible")).to_have_attribute("data-status", "Saving")
        self.button("Add page").click()
        remote_edit(doc["title"], "Thay đổi từ máy khác")
        take_request().continue_()
        p.unroute("**"+path, delay)
        self.saved()
        value = self.server.http(path)[1]
        self.assertEqual(value["title"], "Rename")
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
        expect(p.locator(".sync-warning")).to_contain_text("overlapping changes")
        self.button("Save copy").click()
        p.wait_for_url(lambda url: "diagram=" in url and doc["id"] not in url)
        expect(p.locator(".doc-title")).to_contain_text("Bản cục bộ")
        self.assertEqual(self.server.http(path)[1]["title"], "Bản trực tuyến")

    def test_toolbar_modes_layers_and_quick_insert(self):
        p = self.page
        self.open_doc("Thử bàn phím")
        p.keyboard.press("h")
        expect(self.button("Pan (H)")).to_have_attribute("aria-pressed", "true")
        p.keyboard.press("v")
        expect(self.button("Select (V)")).to_have_attribute("aria-pressed", "true")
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
        p.locator(".palette-tabs").get_by_role("button", name=re.compile("^Layers")).click()
        p.get_by_title("Lock layer", exact=True).click()
        p.locator(".shape-node").first.click()
        p.keyboard.press("Control+d")
        p.keyboard.press("Delete")
        expect(p.locator(".shape-node")).to_have_count(1)
        p.get_by_title("Unlock layer", exact=True).click()
        self.button("Present").click()
        box = p.locator(".shape-node").first.bounding_box()
        p.mouse.dblclick(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
        expect(p.locator(".shape-node textarea")).to_have_count(0)
        p.keyboard.press("Escape")
        expect(self.button("Present")).to_be_visible()

    def test_mobile_and_dark_mode(self):
        p = self.page
        p.set_viewport_size(dict(width=390, height=844))
        self.open_doc("Kiểm thử giao diện di động với tên sơ đồ dài")
        self.button("More tools").click()
        self.item("Dark theme").click()
        expect(p.locator("html")).to_have_attribute("data-theme", "dark")
        for width,height in ((320,600), (390,844), (844,390), (960,720), (1280,800)):
            p.set_viewport_size(dict(width=width,height=height))
            p.wait_for_timeout(270)
            self.assertEqual(p.evaluate("""() => [...document.querySelectorAll(
              '.header,.command-bar,.work,.statusbar,.inspector .ins-form,.palette .cat-pills'
              )].filter(e=>e.scrollWidth > e.clientWidth+1).map(e=>e.className)"""), [], width)
        p.set_viewport_size(dict(width=390, height=844))
        p.goto(self.server.url + "/projects")
        self.button("Open navigation").click()
        p.locator(".ant-drawer").get_by_role("button",name="Template gallery").click()
        submit = self.button("Create diagram")
        expect(submit).to_be_in_viewport(ratio=1)
        self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"), 390)

    def test_workspace_load_retry_and_token_revocation(self):
        p = self.page
        p.route("**/api/projects?*", lambda route: route.fulfill(status=503))
        p.goto(self.server.url + "/projects")
        expect(p.get_by_text(re.compile("Could not load data"))).to_be_visible()
        p.unroute("**/api/projects?*")
        self.button("Retry").click()
        expect(p.get_by_role("heading",name="Workspace")).to_be_visible()
        self.button("Account").click()
        self.item("Personal tokens (MCP + API)").click()
        p.get_by_label("Token name",exact=True).fill("QA local")
        self.button("Create token").click()
        expect(p.locator(".token-secret")).to_be_visible()
        self.button("Revoke QA local").click()
        self.button("Cancel").click()
        expect(self.button("Revoke QA local")).to_be_visible()
        self.button("Revoke QA local").click()
        self.button("Revoke").click()
        expect(p.locator(".token-row")).to_have_count(0)
        expect(p.locator(".token-secret")).not_to_be_visible()
        self.assertEqual(self.server.http("/api/auth/tokens")[1], [])
        p.goto(self.server.url + "/admin")
        expect(p.get_by_role("cell",name="Local")).to_be_visible()
        p.get_by_role("tab", name="Change password").click()
        p.get_by_label("Current password", exact=True).fill("test")
        p.get_by_label("New password", exact=True).fill("value1")
        p.get_by_label("Re-enter new password", exact=True).fill("value2")
        self.button("Change password").click()
        expect(p.get_by_text("The passwords do not match.", exact=True)).to_be_visible()


if __name__ == "__main__":
    unittest.main(verbosity=2)
