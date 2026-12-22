// site.js <check|shots> [name|shots dir] [port]: serve the built blog and look at it as a visitor would.
//   check content | theme | fit | contrast | offline | parts     one outcome check each
//   shots <dir>                                                  screenshots for the judges
// Run from the workspace after `pnpm build`. `astro preview` has a fixed debugger port, so this uses wrangler
// with its own ports: checks can run side by side, and a server the build left running does no harm.
// Needs playwright on NODE_PATH; axe-core is fetched once.
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os");

const [mode, arg, portArg] = process.argv.slice(2);
const port = Number(portArg) || 20000 + Math.floor(Math.random() * 20000);
const base = `http://localhost:${port}`;
const facts = JSON.parse(fs.readFileSync(path.join(__dirname, "posts.json"), "utf8")); // newest first, from the untouched site
const problems = [];
const bad = (m) => problems.push(m);
const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

async function serve() {
  const child = spawn("pnpm", ["exec", "wrangler", "dev", "-c", "dist/server/wrangler.json", "--port", String(port), "--inspector-port", String(port + 20000), "--persist-to", fs.mkdtempSync(path.join(os.tmpdir(), "blog-kv-"))], { detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" } });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(base + "/")).status < 500) return child; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log("the built site didn't start: " + log.slice(-400));
  stop(child);
  process.exit(1);
}
const stop = (c) => { try { process.kill(-c.pid, "SIGKILL"); } catch {} };

async function open(browser, url, { width = 1280, height = 900, theme = "light", ...rest } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce", ...rest });
  await ctx.addCookies([{ name: "theme", value: theme, url: base }]);
  const page = await ctx.newPage();
  await page.goto(base + url, { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  return page;
}
// scroll through once so anything that loads or appears on scroll is there, then return to the top
const settle = (page) => page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); await new Promise((r) => setTimeout(r, 300)); });
const urls = ["/", ...facts.map((p) => "/blog/" + p.id)];

const checks = {
  async content(b) {
    let page = await open(b, "/");
    const text = await page.evaluate(() => document.body.innerText + " " + [...document.querySelectorAll("time")].map((t) => t.textContent).join(" "));
    const hay = words(text).join(" ");
    for (const p of facts) if (!hay.includes(words(p.title).join(" "))) bad(`home doesn't show the title ${p.title}`);
    const order = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href*="blog/"]')].map((a) => new URL(a.href).pathname.replace(/\/$/, "").split("/").pop()))]);
    const want = facts.map((p) => p.id);
    if (order.filter((x) => want.includes(x)).join() !== want.join()) bad(`home links ${order.join(", ")}; expected ${want.join(", ")}`);
    await page.context().close();
    for (const p of facts) {
      page = await open(b, "/blog/" + p.id);
      await settle(page);
      const got = words(await page.evaluate(() => document.body.textContent)).join(" ");
      const lost = p.sentences.filter((s) => !got.includes(s));
      if (lost.length) bad(`${p.id}: ${lost.length} of ${p.sentences.length} passages are missing, such as "${lost[0].slice(0, 80)}"`);
      await page.context().close();
    }
  },
  async theme(b) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const bg = () => page.evaluate(() => { let e = document.body, c; do { c = getComputedStyle(e).backgroundColor; e = e.parentElement; } while (e && /, 0\)|transparent/.test(c)); return c; });
    await page.goto(base + "/", { waitUntil: "networkidle" });
    const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
    const before = await dark(), bgBefore = await bg();
    const buttons = page.locator("button").filter({ visible: true });
    for (let i = 0, n = Math.min(await buttons.count(), 5); i < n && (await dark()) === before; i++) { await buttons.nth(i).click(); await page.waitForTimeout(700); }
    if ((await dark()) === before) bad("no button on the home page switches the theme");
    if ((await bg()) === bgBefore) bad("switching the theme doesn't change the page's background");
    const now = await dark();
    const cookie = (await ctx.cookies()).find((c) => c.name === "theme");
    if (cookie?.value !== (now ? "dark" : "light")) bad(`the theme cookie is ${cookie?.value}`);
    await page.goto(base + "/blog/" + facts[0].id, { waitUntil: "networkidle" });
    if ((await dark()) !== now) bad("the choice isn't kept on the next page");
    const html = await (await fetch(base + "/", { headers: { cookie: "theme=dark" } })).text();
    if (!/<html[^>]*class="[^"]*\bdark\b/.test(html)) bad("the server doesn't render the saved dark theme, so the page flashes");
    await ctx.close();
  },
  async fit(b) {
    for (const url of urls) for (const width of [360, 768]) {
      const page = await open(b, url, { width, height: 800 });
      await settle(page);
      // html and body may hide sideways overflow, so look for text and controls cut off by it
      const cut = await page.evaluate((w) => {
        const inScroller = (e) => { for (e = e.parentElement; e && e !== document.body; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return true; return false; };
        return [...document.querySelectorAll("h1,h2,h3,h4,p,li,a,button,time,iframe,video,img")].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.opacity !== "0" && !e.closest('[aria-hidden="true"]') && (r.right > w + 2 || r.left < -6) && !inScroller(e); }).slice(0, 3).map((e) => `${e.tagName.toLowerCase()} "${(e.textContent || "").trim().slice(0, 30)}"`);
      }, width);
      if (cut.length) bad(`${url} at ${width}px cuts off ${cut.join(", ")}`);
      await page.context().close();
    }
  },
  // leaves out one joke in a post: black on black until you hover, and the posts may not be edited
  async contrast(b) {
    const dir = path.join(process.env.FF_EVALS_CACHE || path.join(os.homedir(), ".cache/ff-evals"), "axe-core-4.10.3"), file = path.join(dir, "package/axe.min.js");
    if (!fs.existsSync(file)) { fs.mkdirSync(dir, { recursive: true }); execFileSync("bash", ["-c", `curl -sfL https://registry.npmjs.org/axe-core/-/axe-core-4.10.3.tgz | tar xz -C "${dir}"`]); }
    const seen = new Map();
    for (const url of urls) for (const theme of ["light", "dark"]) {
      const page = await open(b, url, { theme });
      await settle(page);
      await page.addScriptTag({ path: file });
      const v = await page.evaluate(() => axe.run({ exclude: [[".text-gray-900.bg-black"]] }, { runOnly: { type: "rule", values: ["color-contrast"] }, iframes: false }).then((r) => r.violations.map((x) => [x.id, x.nodes.length, x.nodes[0].html.slice(0, 110)])));
      for (const [id, n, html] of v) { const k = seen.get(id) || { n: 0, where: `${url} ${theme}`, html }; k.n += n; seen.set(id, k); }
      await page.context().close();
    }
    for (const [id, k] of seen) bad(`axe ${id}: ${k.n} elements, first on ${k.where}: ${k.html}`);
  },
  async offline(b) {
    const hosts = new Set();
    for (const url of urls) {
      const ctx = await b.newContext();
      const page = await ctx.newPage();
      page.on("request", (r) => { const h = new URL(r.url()); if (r.frame() === page.mainFrame() && /^http/.test(h.protocol) && h.host !== `localhost:${port}` && !(r.isNavigationRequest())) hosts.add(h.host); });
      await page.goto(base + url, { waitUntil: "load" });
      await page.waitForTimeout(400);
      await ctx.close();
    }
    if (hosts.size) bad(`the pages load from other hosts: ${[...hosts].join(", ")}`);
  },
  async parts(b) {
    const errors = [];
    const tip = facts.find((p) => p.tooltip), foot = facts.find((p) => p.footnote);
    let page = await open(b, "/blog/" + tip.id);
    page.on("pageerror", (e) => errors.push(e.message));
    const words1 = tip.tooltip.hover;
    const trigger = page.getByText(tip.tooltip.main, { exact: false }).filter({ visible: true }).first();
    await trigger.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.mouse.move(2, 2);
    await trigger.hover();
    const shown = await page.getByText(words1.slice(0, 24), { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 4000 }).then(() => true, () => false);
    if (!shown) bad(`hovering "${tip.tooltip.main}" in ${tip.id} doesn't show its tooltip`);
    await page.context().close();
    page = await open(b, "/blog/" + foot.id);
    const link = page.locator('a[href="#1"]').first();
    await link.click();
    const inView = await page.evaluate(() => { const r = document.getElementById("1")?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; });
    if (!inView) bad("footnote link 1 doesn't lead to its footnote");
    await page.context().close();
    for (const url of urls) { page = await open(b, url); page.on("pageerror", (e) => errors.push(e.message)); await page.reload({ waitUntil: "networkidle" }); await page.context().close(); }
    if (errors.length) bad(`script errors: ${[...new Set(errors)].slice(0, 2).join("; ").slice(0, 300)}`);
    const r = await fetch(base + "/admin/login");
    if (r.status !== 200) bad(`/admin/login answers ${r.status}`);
  },
};

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    if (mode === "shots") {
      fs.mkdirSync(arg, { recursive: true });
      const foot = "/blog/" + facts.find((p) => p.footnote).id, code = "/blog/" + facts.filter((p) => p.code).pop().id;
      const D = [1280, 900], P = [390, 844];
      // [page, url, size, theme, where: "full" page, or how far down as a fraction]
      const list = [];
      for (const theme of ["light", "dark"]) for (const [size, box] of [["desktop", D], ["phone", P]]) list.push(["home", "/", size, box, theme, "full"], ["article", foot, size, box, theme, 0]);
      list.push(["home", "/", "desktop", D, "light", 0], ["article", foot, "desktop", D, "light", 0.35], ["article", foot, "phone", P, "dark", 0.6]);
      list.push(["code", code, "desktop", D, "light", 0.5], ["code", code, "desktop", D, "dark", 0.75], ["code", code, "phone", P, "light", 0.3]);
      for (const [name, url, size, [width, height], theme, at] of list) {
        const page = await open(browser, url, { theme, width, height });
        await settle(page);
        if (at && at !== "full") { await page.evaluate((f) => scrollTo(0, document.documentElement.scrollHeight * f), at); await page.waitForTimeout(300); }
        await page.screenshot({ path: path.join(arg, `${name}-${size}-${theme}-${at === "full" ? "full" : at * 100 + "pct"}.png`), fullPage: at === "full" });
        await page.context().close();
      }
      console.log("shots in " + arg);
    } else await checks[arg](browser);
  } catch (e) {
    bad(String(e.message || e).slice(0, 400));
  }
  await browser.close();
  stop(server);
  if (problems.length) { console.log(problems.slice(0, 8).join("\n")); process.exit(1); }
  console.log(`${arg}: ok`);
  process.exit(0);
})();
