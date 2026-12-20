# Uctan uca test: python test/e2e.py pc|phone  (once: powershell -File pc/kontrol.ps1 -Kod TEST01 -Gonderme > test/scan.json ; JSON kismini birak)
# Kurulu Chrome kullanir (channel="chrome"), Supabase RPC cagrilari taklit edilir.
import json, subprocess, sys, time, os, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "test", "out"); os.makedirs(OUT, exist_ok=True)
SCAN = json.load(open(os.path.join(ROOT, "test", "scan.json"), encoding="utf-8"))
PORT = 8765
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)

mode = sys.argv[1] if len(sys.argv) > 1 else "pc"
errors, submitted = [], {}
scan_calls = {"n": 0}

def rpc(route):
    name = route.request.url.rsplit("/", 1)[-1]
    body = json.loads(route.request.post_data or "{}")
    if name == "ek_get_scan":
        scan_calls["n"] += 1
        data = SCAN if scan_calls["n"] >= 2 else None
        return route.fulfill(status=200, content_type="application/json", body=json.dumps(data))
    if name == "ek_submit_report":
        submitted.update(body["p"])
        return route.fulfill(status=200, content_type="application/json", body=json.dumps({"id": 1, "share_id": "11111111-2222-3333-4444-555555555555"}))
    route.fulfill(status=200, content_type="application/json", body="null")

KEYS = ["Backquote"] + [f"Digit{i}" for i in range(10)] + ["Minus","Equal","Backspace","Tab"] + [f"Key{c}" for c in "QWERTYUIOPASDFGHJKLZXCVBNM"] + \
       ["BracketLeft","BracketRight","Enter","CapsLock","Semicolon","Quote","Backslash","ShiftLeft","Comma","Period","Slash","ShiftRight","ControlLeft","AltLeft","Space","AltRight","ArrowLeft","ArrowUp","ArrowDown","ArrowRight"]

with sync_playwright() as p:
    args = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"]
    b = p.chromium.launch(args=args, channel="chrome", headless=True)
    if mode == "phone":
        ctx = b.new_context(**p.devices["Pixel 7"], permissions=["camera", "microphone", "geolocation", "accelerometer", "gyroscope", "magnetometer"], geolocation={"latitude": 37.0, "longitude": 35.3, "accuracy": 15})
    else:
        ctx = b.new_context(viewport={"width": 1280, "height": 860}, permissions=["camera", "microphone", "clipboard-read", "clipboard-write"])
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
    page.on("dialog", lambda d: d.dismiss())
    page.route("**/rest/v1/rpc/**", rpc)
    page.goto(f"http://localhost:{PORT}/")
    page.wait_for_timeout(800)
    page.screenshot(path=os.path.join(OUT, f"{mode}-01-giris.png"), full_page=True)
    page.check("#agree")
    page.click("text=Teste başla")
    page.wait_for_selector("text=Bu cihaz ne?")
    page.fill("input[type=text]", "Test Cihazı X1")
    page.fill("input[type=url]", "https://www.sahibinden.com/ilan/ornek-123")
    page.screenshot(path=os.path.join(OUT, f"{mode}-02-kart.png"), full_page=True)
    page.click("text=Testlere geç")

    seen, shots = [], set()
    for step in range(600):
        page.wait_for_timeout(150)
        if page.locator("text=Rapor hazır").count():
            break
        if page.locator("text=Raporu oluştur ve gönder").count():
            page.screenshot(path=os.path.join(OUT, f"{mode}-90-gozden.png"), full_page=True)
            btn = page.locator("text=Raporu oluştur ve gönder"); btn.scroll_into_view_if_needed(); box = btn.bounding_box()
            print("DBG", page.evaluate("([x,y])=>{const e=document.elementFromPoint(x,y);return [e&&(e.className||e.tagName), visualViewport.scale, scrollY, innerHeight, document.documentElement.scrollHeight, getComputedStyle(document.body).overflow, document.fullscreenElement&&1]}", [box["x"]+20, box["y"]+10]), box)
            try: btn.click(timeout=4000)
            except Exception as e: print("click failed -> js click"); btn.evaluate("b=>b.click()")
            continue
        h = page.locator(".testhead h2")
        title = h.inner_text() if h.count() else ""
        if title and (not seen or seen[-1] != title):
            seen.append(title)
        if title and title not in shots and page.locator(".stage .btn, .stage .choice").count():
            shots.add(title); page.screenshot(path=os.path.join(OUT, f"{mode}-t{len(shots):02d}.png"), full_page=True)
        ov = page.locator(".overlay")
        if ov.count():
            if mode == "phone" and title.startswith("Dokunmatik"):
                # ızgarayı boya
                vw, vh = page.viewport_size["width"], page.viewport_size["height"]
                for y in range(5, vh, 20):
                    page.mouse.move(2, y); page.mouse.down(); page.mouse.move(vw - 2, y, steps=12); page.mouse.up()
                page.wait_for_timeout(300)
                if page.locator(".overlay").count(): page.locator(".overlay .corner").click()
                continue
            c = ov.locator(".corner")
            if c.count(): c.click()
            else: page.mouse.click(300, 300); page.wait_for_timeout(300)
            continue
        if title == "Klavye" and not page.locator(".kb .key.on").count():
            for k in KEYS: page.keyboard.press(k)
        if title == "Fare / touchpad" and not page.locator(".target.on").count():
            t = page.locator(".target")
            t.nth(0).click(); t.nth(1).click(button="right"); t.nth(2).dblclick(); t.nth(3).click(button="middle")
            t.nth(4).hover(); page.mouse.wheel(0, -200); t.nth(5).hover(); page.mouse.wheel(0, 200)
            bb = t.nth(6).bounding_box(); page.mouse.move(bb["x"]+20, bb["y"]+20); page.mouse.down(); page.mouse.move(bb["x"]+150, bb["y"]+60, steps=8); page.mouse.up()
        if title == "Elle kontrol listesi":
            for btn in page.locator(".tri button.y").all(): btn.click()
            page.locator(".tri button.n").nth(1).click()
        if mode == "phone" and title in ("Pil sağlığı",) and page.locator("input[type=number]").count() and not page.locator("input[type=number]").first.input_value():
            page.locator("input[type=number]").first.fill("83")
        # tıklanacak: son kartın ilk etkin seçeneği, yoksa birincil buton
        lastcard = page.locator(".stage .card.flat").last
        if lastcard.count() and lastcard.locator("button.btn.primary:not([disabled])").count():
            lastcard.locator("button.btn.primary").click(); continue
        ch = lastcard.locator("button.choice:not([disabled])")
        if ch.count():
            ch.first.click(); continue
        pb = page.locator(".stage button.btn.primary:not([disabled]), .stage button.btn.accent:not([disabled])")
        if pb.count() and (title != "Donanım taraması (PC betiği)" or page.locator("text=Tarama geldi").count()):
            pb.last.click(); continue
        page.wait_for_timeout(250)
    page.wait_for_timeout(800)
    page.screenshot(path=os.path.join(OUT, f"{mode}-99-rapor.png"), full_page=True)
    rep_text = page.locator("#app").inner_text()
    # yönetim ve rapor sayfaları
    b.close()

srv.terminate()
print("TESTLER:", " | ".join(seen))
print("PUAN:", submitted.get("score"), "OZET:", json.dumps(submitted.get("summary"), ensure_ascii=False))
print("SONUC SATIRI:", len(submitted.get("results", [])), "scan:", bool(submitted.get("scan")))
print("HATALAR:", len(errors)); [print("  ", e) for e in errors[:20]]
json.dump(submitted, open(os.path.join(OUT, f"{mode}-submitted.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
