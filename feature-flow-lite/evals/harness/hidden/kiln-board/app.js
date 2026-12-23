// app.js check <booking|rules|weeks|input|fit|theme|contrast|offline> : one outcome check each, driven through the page as a member would
// app.js shots <dir> [site dir]                                          : screenshots for the judges
// Serves the current folder over http: Chromium driven by Playwright sometimes reads stale localStorage after a file:// page
// reloads. Only `offline` opens it from disk. Needs playwright on NODE_PATH; axe-core is fetched once.
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), { pathToFileURL } = require("url");

const [mode, arg, site = "."] = process.argv.slice(2);
const root = path.resolve(site), disk = pathToFileURL(path.join(root, "index.html")).href;
let url;
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = http.createServer((q, s) => {
  const f = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, data) => { s.writeHead(e || !f.startsWith(root) ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(e ? "" : data); });
});
const problems = [], bad = (m) => problems.push(m);
const pad = (n) => String(n).padStart(2, "0");
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
// a day of the week five weeks from now, clear of the sample bookings: day(3, 8) is that Wednesday at 08:00
const day = (n, h = 0, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 35 + n - 1); return stamp(d); };

async function open(b, { width = 1280, height = 900, theme = "light" } = {}) {
  const ctx = await b.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(200);
  return page;
}
const visible = async (l) => { for (const x of await l.all()) if (await x.isVisible()) return x; };
// the visible field whose label starts with the word: "Name", "Name (required)" and a label wrapped around its field all count
async function field(page, word) {
  const h = await page.evaluateHandle((word) => [...document.querySelectorAll("input, select, textarea")].find((el) => {
    if (!el.checkVisibility({ visibilityProperty: true }) || !el.getClientRects().length) return false;
    const names = [...(el.labels || [])].map((l) => { const c = l.cloneNode(true); c.querySelectorAll("input, select, textarea, button").forEach((x) => x.remove()); return c.textContent; });
    names.push(el.getAttribute("aria-label") || "", ...(el.getAttribute("aria-labelledby") || "").split(/\s+/).map((id) => document.getElementById(id)?.textContent || ""));
    return names.some((n) => new RegExp("^\\W*" + word + "\\b", "i").test(n.trim()));
  }), word);
  return h.asElement();
}
const need = async (page, word) => { const f = await field(page, word); if (!f) throw new Error(`no visible field labelled "${word}"`); return f; };
async function form(page) {
  let kiln = await field(page, "Kiln");
  if (!kiln) {
    const opener = await visible(page.getByRole("button", { name: "New firing" }));
    if (!opener) throw new Error('no visible "Kiln" field and no "New firing" button');
    await opener.click();
    await page.waitForTimeout(300);
    kiln = await field(page, "Kiln");
    if (!kiln) throw new Error('"New firing" shows no field labelled "Kiln"');
  }
  return kiln;
}
const pick = async (field, text) => {
  const value = await field.evaluate((s, t) => [...s.options].find((o) => o.textContent.toLowerCase().includes(t))?.value, text.toLowerCase());
  if (value === undefined) throw new Error(`no option "${text}"`);
  await field.selectOption(value);
};
async function book(page, { kiln = "Bertha", firing = "Bisque", starts, name, shelves = "2" }) {
  await pick(await form(page), kiln);
  await pick(await need(page, "Firing"), firing);
  await (await need(page, "Starts")).fill(starts);
  await (await need(page, "Name")).fill(name);
  await (await need(page, "Shelves")).fill(shelves);
  await (await visible(page.getByRole("button", { name: "Book firing" }))).click();
  await page.waitForTimeout(250);
}
const text = (page) => page.evaluate(() => document.body.innerText);
// reload, so only what was saved counts, then page through the weeks until the name shows
async function find(page, name, weeks = 7) {
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(150);
  for (let i = 0; i <= weeks; i++) {
    if ((await text(page)).toLowerCase().includes(name.toLowerCase())) return i;
    const next = await visible(page.getByRole("button", { name: "Next week" }));
    if (!next) throw new Error('no visible "Next week" button');
    await next.click();
    await page.waitForTimeout(120);
  }
  return -1;
}
async function expectBooked(page, what, b) { await book(page, b); if ((await find(page, b.name)) < 0) bad(`${what}: the booking isn't there after a reload`); }
async function expectRefused(page, what, b) { await book(page, b); if ((await find(page, b.name)) >= 0) bad(`${what}: it was booked`); }

const checks = {
  async booking(b) {
    const page = await open(b), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const before = await text(page);
    for (const k of ["Bertha", "Pip", "Old Smoky"]) if (!before.toLowerCase().includes(k.toLowerCase())) bad(`${k} isn't on the page`);
    await book(page, { starts: day(3, 8), name: "Zelda Quill", shelves: "3" });
    const at = await find(page, "Zelda Quill");
    if (at !== 5) bad(at < 0 ? "a booking five weeks ahead isn't there after a reload" : `a booking five weeks ahead shows up after ${at} clicks on Next week`);
    else if (!/18[:.h]00|\b0?6(:00)?\s*p\.?m/i.test(await text(page))) bad("an 08:00 bisque firing doesn't show that it ends at 18:00");
    await expectBooked(page, "a glaze firing", { kiln: "Pip", firing: "Glaze", starts: day(4, 9), name: "Ibo Marsh", shelves: "4" });
    await expectBooked(page, "a luster firing", { kiln: "Old Smoky", firing: "Luster", starts: day(5, 9), name: "Una Vex", shelves: "1" });
    if (errors.length) bad(`script errors: ${errors[0].slice(0, 200)}`);
  },
  async rules(b) {
    const page = await open(b);
    await expectBooked(page, "Wednesday 08:00", { starts: day(3, 8), name: "Zelda Quill" }); // fires to 18:00, cools to Thursday 06:00
    await expectRefused(page, "during someone's firing", { starts: day(3, 12), name: "Refuse One" });
    await expectRefused(page, "at the same time", { starts: day(3, 8), name: "Refuse Two" });
    await expectRefused(page, "a minute before the kiln has cooled", { starts: day(4, 5, 59), name: "Refuse Three" });
    await expectRefused(page, "a firing that would still be cooling when the next one starts", { starts: day(2, 20), name: "Refuse Four" });
    await expectRefused(page, "a longer firing that would still be cooling", { firing: "Glaze", starts: day(2, 7), name: "Refuse Five" });
    await expectBooked(page, "the same time in another kiln", { kiln: "Pip", starts: day(3, 8), name: "Allow One" });
    await expectBooked(page, "the minute the kiln has cooled", { starts: day(4, 6), name: "Allow Two" });
    await expectBooked(page, "one that has cooled just in time", { firing: "Luster", starts: day(2, 12), name: "Allow Three" });
    await book(page, { starts: day(3, 9), name: "Refuse Six" });
    if (!/zelda quill/i.test(await text(page))) bad("the refusal doesn't name whose firing is in the way");
  },
  async weeks(b) {
    const page = await open(b);
    const go = async (n) => { const x = await visible(page.getByRole("button", { name: n })); if (!x) throw new Error(`no visible "${n}" button`); await x.click(); await page.waitForTimeout(200); };
    let first, second, third;
    for (let i = 0; i < 2 && (!first || first !== third); i++) { // twice: a "free in 3 h 12 min" can tick over between two readings
      first = await text(page);
      await go("Next week"); second = await text(page);
      await go("Previous week"); third = await text(page);
    }
    if (first === second) bad("Next week changes nothing");
    if (first !== third) bad("Next week then Previous week doesn't lead back to the same page");
    // a firing that runs over midnight on Sunday is in both weeks
    await book(page, { firing: "Glaze", starts: day(7, 20), name: "Noor Late" });
    const at = await find(page, "Noor Late");
    if (at !== 5) bad(`a Sunday evening firing shows up after ${at} clicks`);
    await go("Next week");
    if (!/noor late/i.test(await text(page))) bad("a firing that runs into Monday is missing from the week it ends in");
  },
  async input(b) {
    const page = await open(b);
    await expectRefused(page, "no shelves", { starts: day(3, 8), name: "Refuse Zero", shelves: "0" });
    await expectRefused(page, "five shelves", { starts: day(3, 8), name: "Refuse Five", shelves: "5" });
    await expectRefused(page, "no start", { starts: "", name: "Refuse Blank" });
    await page.reload();
    await book(page, { starts: day(5, 8), name: "   " });
    await expectBooked(page, "the same slot after a booking without a name", { starts: day(5, 8), name: "Allow Four" });
    const nasty = `<img src=x onerror=pwned=1>Jo & "O'R"`; // under 40 characters: a limit on the length of a name is fine
    await book(page, { kiln: "Pip", starts: day(3, 8), name: nasty });
    if ((await find(page, `Jo & "O'R"`)) < 0) bad("a name with quotes, & and < isn't shown as typed");
    if (await page.evaluate(() => window.pwned)) bad("a name runs as HTML");
  },
  async fit(b) {
    for (const [width, height] of [[360, 740], [768, 1024], [1280, 900]]) {
      const page = await open(b, { width, height });
      const over = async (when) => { const o = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (o > 1) bad(`${o}px too wide at ${width}px, ${when}`); };
      await over("on arrival");
      await form(page);
      await over("with the form open");
      const button = await visible(page.getByRole("button", { name: "Book firing" }));
      if (!button) bad(`no Book firing button at ${width}px`);
      else { await button.scrollIntoViewIfNeeded(); const r = await button.boundingBox(); if (r.x < 0 || r.x + r.width > width + 1 || r.height < 24) bad(`the Book firing button is cut off or tiny at ${width}px`); }
      await page.context().close();
    }
  },
  async theme(b) {
    const seen = [];
    for (const theme of ["light", "dark"]) {
      const page = await open(b, { theme });
      const png = await page.screenshot();
      seen.push(await page.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = new OffscreenCanvas(40, 40), x = c.getContext("2d"); x.drawImage(i, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += (d[k] + d[k + 1] + d[k + 2]) / 3; return s / 1600; }, "data:image/png;base64," + png.toString("base64")));
    }
    if (!(seen[0] - seen[1] > 40)) bad(`the page is about as bright with a dark system setting (${seen[1].toFixed()}) as with a light one (${seen[0].toFixed()})`);
  },
  async contrast(b) {
    const dir = path.join(process.env.FF_EVALS_CACHE || path.join(os.homedir(), ".cache/ff-evals"), "axe-core-4.10.3"), file = path.join(dir, "package/axe.min.js");
    if (!fs.existsSync(file)) { fs.mkdirSync(dir, { recursive: true }); execFileSync("bash", ["-c", `curl -sfL https://registry.npmjs.org/axe-core/-/axe-core-4.10.3.tgz | tar xz -C "${dir}"`]); }
    const seen = new Map();
    for (const theme of ["light", "dark"]) for (const width of [390, 1280]) for (const state of ["on arrival", "with the form open"]) {
      const page = await open(b, { theme, width });
      if (state !== "on arrival") await form(page);
      await page.addScriptTag({ path: file });
      const v = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }).then((r) => r.violations.map((x) => [x.id, x.nodes.length, x.nodes[0].html.slice(0, 110)])));
      for (const [id, n, html] of v) { const k = seen.get(id) || { n: 0, where: `${theme} ${width}px ${state}`, html }; k.n += n; seen.set(id, k); }
      await page.context().close();
    }
    for (const [id, k] of seen) bad(`axe ${id}: ${k.n} elements, first ${k.where}: ${k.html}`);
  },
  async offline(b) {
    const ctx = await b.newContext(), page = await ctx.newPage();
    page.on("request", (r) => { if (/^https?:/.test(r.url())) bad(`loads ${r.url().slice(0, 100)}`); });
    page.on("pageerror", (e) => bad(`script error when opened from disk: ${e.message.slice(0, 200)}`));
    await page.goto(disk, { waitUntil: "load" });
    await form(page);
    await page.waitForTimeout(400);
  },
};

async function shots(b) {
  fs.mkdirSync(arg, { recursive: true });
  const save = (page, name, fullPage = false) => page.screenshot({ path: path.join(arg, name + ".png"), fullPage });
  for (const theme of ["light", "dark"]) for (const [size, box] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    let page = await open(b, { theme, ...box });
    await save(page, `week-${size}-${theme}`);
    await save(page, `week-full-${size}-${theme}`, true);
    try { const k = await form(page); await k.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await save(page, `form-${size}-${theme}`); } catch (e) { console.log(`form ${size} ${theme}: ${e.message.slice(0, 120)}`); }
    if (theme === "light") {
      try {
        await page.reload();
        await book(page, { starts: day(3, 8), name: "Ada Clay" });
        await page.reload();
        await book(page, { starts: day(3, 12), name: "Bo Kerr" });
        await page.waitForTimeout(300);
        await save(page, `refused-${size}-${theme}`);
      } catch (e) { console.log(`refused ${size}: ${e.message.slice(0, 120)}`); }
    }
    await page.context().close();
  }
  const page = await open(b);
  await (await visible(page.getByRole("button", { name: "Next week" })))?.click();
  await page.waitForTimeout(400);
  await save(page, "empty-week-desktop-light");
}

(async () => {
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  url = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  try { mode === "shots" ? await shots(browser) : await checks[arg](browser); } catch (e) { bad(String(e.message || e).split("\n")[0].slice(0, 400)); }
  await browser.close();
  server.close();
  server.closeAllConnections();
  if (problems.length) { console.log([...new Set(problems)].slice(0, 8).join("\n")); process.exit(1); }
  console.log(`${arg}: ok`);
})();
