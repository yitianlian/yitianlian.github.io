"""Exercise a local Astro build without running a server or making network requests."""
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright, expect

ROOT = Path("local/draft-site").resolve()
HOST = "http://localhost:4784"
URL = HOST + "/studio/"


def serve(route):
    url = urlparse(route.request.url)
    file = (ROOT / unquote(url.path).lstrip("/")).resolve()
    if file.is_dir():
        file /= "index.html"
    if url.netloc == "localhost:4784" and file.is_relative_to(ROOT) and file.is_file():
        route.fulfill(path=file)
    else:
        route.abort()


def article(page):
    page.goto(HOST + "/blog/", wait_until="networkidle")
    search = page.locator(".search input")
    search.fill("SGLang")
    post = page.locator('.story-link[href="/posts/2025/04/SGLang-veRL-Server/"]')
    expect(post).to_be_visible()
    post.click()
    expect(page.locator(".architecture[data-ready]")).to_have_count(3)
    if not (ROOT / "studio").exists():
        return
    exercise(page)


def check_background(page):
    assert page.locator(".scenery").count() == 0
    assert page.evaluate("""() => {
      const body = document.body;
      return getComputedStyle(document.documentElement).backgroundColor === getComputedStyle(body).backgroundColor
        && [null, '::before', '::after'].every(part => getComputedStyle(body, part).backgroundImage === 'none');
    }""")


def exercise(page):
    page.goto(URL, wait_until="networkidle")
    check_background(page)
    page.evaluate("document.fonts.ready")
    for width in [320, 390, 768, 1024, 1260, 1440]:
        page.set_viewport_size({"width": width, "height": 860})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
    page.set_viewport_size({"width": 390 if page.evaluate("navigator.maxTouchPoints") else 1440, "height": 860})
    reader = page.locator(".reader")
    reader.locator("summary").click()
    reader.locator('[value="large"]').click()
    reader.locator('[value="serif"]').click()
    reader.locator('[value="serif"]').press("Escape")
    expect(reader).not_to_have_attribute("open", "")
    page.reload(wait_until="networkidle")
    expect(page.locator(".story-page")).to_have_attribute("data-face", "serif")
    assert page.locator(".prose").evaluate("e => parseFloat(getComputedStyle(e).fontSize) > 20")

    switch = page.locator(".visual-switch")
    tap = 'tap' if page.evaluate('navigator.maxTouchPoints') else 'click'
    for label in ["正午", "星夜", "清晨", "黄昏"]:
        getattr(switch.get_by_role("button", name=label, exact=True), tap)()
        expect(switch.locator("figure:visible figcaption")).to_contain_text(label)
    switch.locator(".enlarge:visible").click()
    viewer = page.locator("dialog")
    expect(viewer).to_be_visible()
    viewer.get_by_role("button", name="放大").click()
    assert viewer.locator("div").evaluate("e=>e.scrollWidth>e.clientWidth")
    page.keyboard.press("Escape")
    expect(viewer).to_be_hidden()

    chart = page.locator(".article-chart")
    expect(chart.locator(".chart-track svg path")).to_have_count(2)
    chart.locator(".chart-track").press("Home")
    expect(chart.locator(".chart-index span")).to_have_text("05:00")
    chart.locator(".chart-track").press("ArrowRight")
    expect(chart.locator(".chart-key b").first).to_have_text("32")
    chart.locator('[data-type="bar"]').click()
    expect(chart.locator("rect")).to_have_count(18)
    chart.locator(".chart-key button").first.click()
    expect(chart.locator("rect")).to_have_count(9)
    chart.locator("summary").click()
    expect(chart.locator("tbody tr")).to_have_count(9)

    page.locator(".annotation summary").click()
    expect(page.locator(".annotation div")).to_be_visible()
    table = page.locator("table.sortable")
    for expected in ["21:00", "13:00", "07:00"]:
        table.locator("th button").last.click()
        expect(table.locator("tbody tr td").first).to_have_text(expected)
    slider = page.locator(".comparison input")
    slider.press("End")
    expect(slider).to_have_value("100")
    slider.press("ArrowLeft")
    expect(slider).to_have_value("99")
    page.locator(".theme").click()
    expect(page.locator("[data-night]")).to_have_attribute("src", "/images/starlight.webp")
    check_background(page)
    for i in [1, 2, 0]:
        page.locator(".pin-surface button").nth(i).click()
        expect(page.locator(".annotated details[open]")).to_have_count(1)
        expect(page.locator(".annotated details").nth(i).locator("div")).to_be_visible()
    expect(page.locator("math")).to_have_count(1)


with sync_playwright() as engine:
    browser = engine.chromium.launch()
    errors = []
    for touch in [False, True]:
        page = browser.new_page(has_touch=touch, reduced_motion="reduce" if touch else "no-preference")
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.route("**/*", serve)
        article(page)
        page.close()
    static = browser.new_page(java_script_enabled=False, viewport={"width": 360, "height": 800})
    static.route("**/*", serve)
    static.goto(URL if (ROOT / "studio").exists() else HOST + "/blog/")
    if not (ROOT / "studio").exists():
        expect(static.locator(".story").first).to_be_visible()
        assert not errors, errors
        browser.close()
        print("Public articles and search passed.")
        raise SystemExit
    expect(static.locator(".article-chart table")).to_be_visible()
    expect(static.locator(".visual-switch figure:visible")).to_have_count(4)
    expect(static.locator(".annotated summary:visible")).to_have_count(3)
    assert static.evaluate("document.documentElement.scrollWidth <= innerWidth")
    browser.close()
    assert not errors, errors
    print("Studio passed with mouse, touch-enabled viewport, reduced motion and JavaScript disabled.")
