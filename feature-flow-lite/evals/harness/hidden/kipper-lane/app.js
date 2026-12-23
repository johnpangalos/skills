// app.js check <order|proof|price|case|rules|line|input|fit|theme|contrast|offline> : one outcome check each, driven through the page as a customer would
// app.js shots <dir> [site dir]                                                    : screenshots for the judges
// Serves the site over http; only `offline` opens it from disk. Needs playwright on NODE_PATH; axe-core is fetched once.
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
const squash = (s) => s.toLowerCase().replace(/[\s\u00ad\u200b]+/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const text = (page) => page.evaluate(() => document.body.innerText);
// asks again for a few seconds, so a slow machine or a short animation isn't a failure
async function until(fn, ms = 3000) { for (const end = Date.now() + ms; ;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((ok) => setTimeout(ok, 100)); } }

// Finds things by their names inside the page. Only names the prompt gives are used.
const helpers = () => {
  const shown = (el) => el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;
  const byId = (ids) => (ids || "").split(/\s+/).map((id) => document.getElementById(id)?.textContent || "").join(" ");
  const names = (el) => {
    const labels = [...(el.labels || [])].map((l) => { const c = l.cloneNode(true); c.querySelectorAll("input, select, textarea, button, [aria-hidden=true]").forEach((x) => x.remove()); return c.textContent; });
    const own = el.matches("fieldset") ? el.querySelector(":scope > legend")?.textContent : el.matches("figure") ? el.querySelector("figcaption")?.textContent : el.matches("[role=radio]") ? el.textContent : "";
    return [...labels, el.getAttribute("aria-label") || "", byId(el.getAttribute("aria-labelledby")), own || ""];
  };
  const starts = (el, word) => names(el).some((n) => new RegExp("^\\W*" + word + "\\b", "i").test(n.trim()));
  window.kl = {
    names, starts,
    field: (word) => [...document.querySelectorAll("input:not([type=radio], [type=checkbox], [type=hidden]), textarea, select")].find((el) => shown(el) && starts(el, word)),
    options(word) {
      const select = [...document.querySelectorAll("select")].find((el) => shown(el) && starts(el, word));
      if (select) return { select, all: [...select.options] };
      const groups = [...document.querySelectorAll("fieldset, [role=radiogroup], [role=group]")].filter((el) => starts(el, word));
      for (const group of groups) { const all = [...group.querySelectorAll("input[type=radio], [role=radio]")]; if (all.length) return { group, all }; }
    },
    // the smallest shown thing labelled Proof that has something in it
    proof: () => [...document.querySelectorAll("figure, section, aside, div, article, [role], svg")].filter((el) => shown(el) && starts(el, "Proof") && el.getBoundingClientRect().height > 60).pop(),
    said: (el) => [el, ...el.querySelectorAll("*")].flatMap((x) => [x.getAttribute("aria-label") || "", x.getAttribute("alt") || ""]).concat(el.textContent).join(" | "),
  };
};

async function open(b, { width = 1280, height = 900, theme = "light" } = {}) {
  const ctx = await b.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce" });
  await ctx.addInitScript(helpers);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("dialog", (d) => d.accept().catch(() => {})); // "Cancel this order?" is a fair question
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(200);
  return page;
}
const visible = async (l) => { for (const x of await l.all()) if (await x.isVisible()) return x; };
async function field(page, word) {
  const f = await until(async () => (await page.evaluateHandle((w) => kl.field(w), word)).asElement());
  if (!f) throw new Error(`no visible field labelled "${word}"`);
  return f;
}
// picks an option by name, in a select or a group of radio buttons; false when the page doesn't let you
async function choose(page, word, option) {
  const r = await page.evaluate(([word, option]) => {
    const found = kl.options(word);
    if (!found) return "no group";
    const text = (o) => found.select ? [o.textContent] : kl.names(o);
    const o = found.all.find((o) => text(o).some((n) => new RegExp("^\\W*" + option + "\\b", "i").test(n.trim())));
    if (!o) return "no option";
    if (o.matches(":disabled, [aria-disabled=true]")) return "disabled";
    if (found.select) return { value: o.value };
    o.focus();
    if (document.activeElement !== o) return "no focus";
    o.click();
    return "ok";
  }, [word, option]);
  if (r === "no group") throw new Error(`no select and no group of radio buttons labelled "${word}"`);
  if (r === "no focus") throw new Error(`"${option}" under "${word}" can't be reached with a keyboard`);
  if (r.value === undefined) return r === "ok";
  await (await field(page, word)).selectOption(r.value);
  return true;
}
const poster = { headline: "OPEN DAY", details: "Sunday at noon", size: "Window card", paper: "Bone", first: "Black", second: "None", picture: "None", quantity: "50", name: "Nobody" };
// Fills in the whole form. Brass goes on every paper, so starting from it reaches any poster even on a page that greys out what doesn't go together.
// Returns the choices the page wouldn't allow.
async function fill(page, o, order = ["paper", "first", "second"]) {
  const p = { ...poster, ...o }, label = { size: "Size", paper: "Paper", first: "First ink", second: "Second ink", picture: "Picture" }, refused = [];
  await choose(page, "Second ink", "None");
  await choose(page, "First ink", "Brass");
  for (const k of ["size", "picture", ...order]) if (!(await choose(page, label[k], p[k]))) refused.push(`${label[k]} ${p[k]}`);
  for (const [k, l] of [["headline", "Headline"], ["details", "Details"], ["quantity", "Quantity"], ["name", "Name"]]) await (await field(page, l)).fill(p[k]);
  return refused;
}
async function press(page) {
  const button = await until(() => visible(page.getByRole("button", { name: "Place order" })));
  if (!button) throw new Error('no visible "Place order" button');
  if (!(await until(() => button.isEnabled(), 1500))) return; // greyed out is one way to refuse
  await button.click();
  await page.waitForTimeout(250);
}
const hangs = async (page, name) => squash(await text(page)).includes(squash(name));
// reloads, so only what was saved counts
async function kept(page, name, expected = true) {
  await page.reload({ waitUntil: "load" });
  if (expected) return until(() => hangs(page, name));
  await page.waitForTimeout(300);
  return hangs(page, name);
}
async function expectTaken(page, what, o) {
  const no = await fill(page, o);
  if (no.length) return bad(`${what}: the page doesn't offer ${no.join(", ")}`);
  await press(page);
  if (!(await kept(page, o.name))) bad(`${what}: the order isn't on the page after a reload`);
}
async function expectRefused(page, what, o, order) {
  if ((await fill(page, o, order)).length) return; // it can't even be chosen
  await press(page);
  if (await kept(page, o.name, false)) bad(`${what}: the order was taken`);
}
// the button with this name that belongs to the poster on the line with these words
async function onLine(page, words, button) {
  const h = await page.evaluateHandle(([words, button]) => {
    const squash = (s) => s.toLowerCase().replace(/\s+/g, "");
    const all = (el) => [...el.querySelectorAll("button, [role=button]")].filter((x) => [x.textContent, ...kl.names(x)].some((n) => n.toLowerCase().includes("start from this")));
    for (const b of all(document)) {
      let card = b;
      while (card.parentElement && all(card.parentElement).length === 1) card = card.parentElement;
      if (squash(kl.said(card)).includes(squash(words))) return [...card.querySelectorAll("button, [role=button]")].concat(card).find((x) => x.matches("button, [role=button]") && [x.textContent, ...kl.names(x)].some((n) => n.toLowerCase().includes(button.toLowerCase())));
    }
  }, [words, button]);
  return h.asElement();
}
const proofSays = async (page) => { const s = await page.evaluate(() => { const p = kl.proof(); return p && kl.said(p); }); if (s === undefined) throw new Error('nothing visible is labelled "Proof"'); return squash(s); };
// how bright the proof is on average (0-255), and which shares of it are clearly red and as dark as Midnight
async function proofLooks(page) {
  const h = (await page.evaluateHandle(() => kl.proof())).asElement();
  if (!h) throw new Error('nothing visible is labelled "Proof"');
  return pixels(page, await h.screenshot());
}
const pixels = (page, png) => page.evaluate(async (src) => {
  const i = new Image(); i.src = src; await i.decode();
  const c = new OffscreenCanvas(i.width, i.height), x = c.getContext("2d"); x.drawImage(i, 0, 0);
  const d = x.getImageData(0, 0, i.width, i.height).data; let sum = 0, red = 0, night = 0;
  for (let k = 0; k < d.length; k += 4) { sum += (d[k] + d[k + 1] + d[k + 2]) / 3; if (d[k] > d[k + 1] + 60 && d[k] > d[k + 2] + 50) red++; if (d[k] + d[k + 1] + d[k + 2] < 210 && d[k + 2] >= d[k] + 6) night++; }
  return { bright: sum / (d.length / 4), red: red / (d.length / 4), night: night / (d.length / 4) };
}, "data:image/png;base64," + png.toString("base64"));

const long = { headline: "UNCOPYRIGHTABLE FISH", details: "Doors at seven, first band at eight, last bus at ten past eleven. Soup, stout and a raffle. Dogs welcome, geese are not.", picture: "Herring" };

const checks = {
  async order(b) {
    const page = await open(b), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const n of ["Quayside Supper Club", "Cold Water Club", "Bea Tolliver"]) if (!(await until(() => hangs(page, n)))) bad(`the poster for ${n} isn't on the line`);
    await expectTaken(page, "a plain order", { headline: "Barn Dance", size: "Broadside", paper: "Butcher", second: "Red", picture: "Lantern", quantity: "175", name: "Zelda Quill" });
    const now = squash(await text(page)).replace(/,/g, "");
    if (!now.includes("£643.75")) bad("the order on the line doesn't show its total, £643.75");
    if (!now.includes("175")) bad("the order on the line doesn't show its quantity, 175");
    await expectTaken(page, "an order on Midnight", { paper: "Midnight", first: "Chalk", second: "Brass", picture: "Moon", size: "Handbill", quantity: "25", name: "Ibo Marsh" });
    await expectTaken(page, "an order without details", { details: "", paper: "Salmon", first: "Green", quantity: "300", name: "Una Vex" });
    for (const n of ["Zelda Quill", "Ibo Marsh"]) if (!(await hangs(page, n))) bad(`${n}'s order is gone after later orders`);
    if (errors.length) bad(`script errors: ${errors[0].slice(0, 200)}`);
  },
  async proof(b) {
    const page = await open(b);
    if (!(await until(async () => { const s = await proofSays(page); return ["theherringareback", "moonlitswim", "lostgoat"].some((h) => s.includes(h)); }))) bad("the proof doesn't open with one of the three posters");
    await fill(page, { headline: "Barn Dance", details: "Bring your own chair", name: "" });
    for (const w of ["barndance", "bringyourownchair"]) if (!(await until(async () => (await proofSays(page)).includes(w)))) bad(`the proof doesn't show "${w}" as it's typed`);
    const bone = await until(async () => { const p = await proofLooks(page); return p.red < 0.5 && p; });
    await choose(page, "First ink", "Red");
    if (!(await until(async () => (await proofLooks(page)).red > bone.red + 0.002))) bad("a red first ink puts no red on the proof");
    await fill(page, { headline: "Barn Dance", details: "Bring your own chair", paper: "Midnight", first: "Chalk", name: "" });
    // The labelled region can be much bigger than the sheet, so its average may hardly move: a clear gain in dark blue counts too.
    if (!(await until(async () => { const p = await proofLooks(page); return p.bright < bone.bright - 12 || p.bright < bone.bright - 2 && p.night > bone.night + 0.03; }))) bad("the proof is as bright on Midnight as on Bone");
  },
  async price(b) {
    const page = await open(b);
    for (const [want, o] of [
      ["£163.75", { size: "Handbill", quantity: "125" }],
      ["£320.00", { size: "Window card", paper: "Butcher", second: "Red", quantity: "100" }],
      ["£67.50", { size: "Handbill", paper: "Salmon", quantity: "25" }],
      ["£692.50", { size: "Broadside", paper: "Midnight", first: "Brass", second: "Chalk", quantity: "150" }],
      ["£301.25", { size: "Handbill", paper: "Midnight", first: "Chalk", quantity: "175" }],
      ["£1020.00", { size: "Broadside", paper: "Midnight", first: "Brass", quantity: "300" }],
    ]) {
      await fill(page, { ...o, name: "Zelda Quill" });
      if (!(await until(async () => squash(await text(page)).replace(/,/g, "").includes(want)))) bad(`${JSON.stringify(o)} should come to ${want}`);
    }
  },
  async case(b) {
    const page = await open(b);
    await fill(page, { headline: "JAW NIGHT", name: "Refuse Jazz" });
    await page.waitForTimeout(300);
    const before = new Set((await text(page)).split("\n").map((l) => l.trim()));
    await (await field(page, "Headline")).fill("JAZZ NIGHT");
    await press(page);
    // a new line of at least three words with a Z in it, which isn't just the case's own count ("Z 0 left")
    const said = async () => (await text(page)).split("\n").map((l) => l.trim()).some((l) => !before.has(l) && /(^|[^a-z])z(s|'s|’s|es)?([^a-z]|$)/i.test(l) && l.split(/\s+/).length > 2 && !/^z\W*\d/i.test(l));
    if (!(await until(said))) bad("JAZZ NIGHT: the page doesn't say that it's the Z that has run short");
    if (await kept(page, "Refuse Jazz", false)) bad("JAZZ NIGHT needs two Zs: the order was taken");
    await expectRefused(page, "three Ms, in lower case", { headline: "mammoth", name: "Refuse One" });
    await expectRefused(page, "seven Es", { headline: "EERIE TREE FETE", name: "Refuse Two" });
    await expectRefused(page, "three 2s", { headline: "222 CLUB", name: "Refuse Three" });
    await expectRefused(page, "an accented letter", { headline: "CAFÉ", name: "Refuse Four" });
    await expectRefused(page, "a character that isn't in the case", { headline: "ART #1", name: "Refuse Five" });
    await expectTaken(page, "all six Es", { headline: "EERIE TREES BE", name: "Allow One" });
    await expectTaken(page, "one of each odd character, in lower case", { headline: "zoe's 2-day fox & jive!", name: "Allow Two" });
    await expectTaken(page, "exactly 24 characters", { headline: "BIG FOLK DANCE, THE PIER", name: "Allow Three" });
  },
  async rules(b) {
    const page = await open(b), inkFirst = ["first", "second", "paper"];
    await expectRefused(page, "Red on Midnight", { paper: "Midnight", first: "Red", name: "Refuse One" });
    await expectRefused(page, "Red, then Midnight", { paper: "Midnight", first: "Red", name: "Refuse Two" }, inkFirst);
    await expectRefused(page, "Black as a second ink on Midnight", { paper: "Midnight", first: "Brass", second: "Black", name: "Refuse Three" });
    await expectRefused(page, "Chalk on Bone", { paper: "Bone", first: "Chalk", name: "Refuse Four" });
    await expectRefused(page, "Chalk as a second ink on Butcher", { paper: "Butcher", first: "Black", second: "Chalk", name: "Refuse Five" });
    await expectRefused(page, "the same ink twice", { first: "Green", second: "Green", name: "Refuse Six" });
    for (const [n, name] of [["0", "Refuse Nought"], ["10", "Refuse Ten"], ["110", "Refuse Odd"], ["325", "Refuse Many"], ["-25", "Refuse Minus"], ["", "Refuse Blank"]]) await expectRefused(page, `a quantity of "${n}"`, { quantity: n, name });
    await expectTaken(page, "Brass on Bone", { first: "Brass", second: "Green", name: "Allow One" });
  },
  async line(b) {
    const page = await open(b);
    const value = async (l) => (await field(page, l)).inputValue();
    const start = async (words) => { const x = await until(() => onLine(page, words, "Start from this")); if (!x) throw new Error(`no "Start from this" button with ${words}`); await x.click(); await page.waitForTimeout(150); };
    const picked = (word) => page.evaluate((w) => { const f = kl.options(w); if (!f) return ""; if (f.select) return f.select.selectedOptions[0]?.textContent || ""; const o = f.all.find((o) => o.checked || o.getAttribute("aria-checked") === "true"); return o ? kl.names(o).join(" ") : ""; }, word);
    const holds = async (what, want) => {
      for (const [l, v] of Object.entries(want)) {
        const get = ["Headline", "Details", "Quantity"].includes(l) ? () => value(l) : () => picked(l);
        if (!(await until(async () => squash(await get()).includes(squash(v))))) bad(`Start from this, ${what}: ${l} is "${(await get()).trim().slice(0, 60)}", not "${v}"`);
      }
    };
    await fill(page, { name: "" });
    await start("Cold Water Club");
    await holds("Moonlit swim", { Headline: "MOONLIT SWIM", Details: "Meet at the slipway, 10 pm. Towels yours, soup ours.", Size: "Window card", Paper: "Midnight", "First ink": "Chalk", "Second ink": "Brass", Picture: "Moon", Quantity: "50" });
    if (await onLine(page, "Cold Water Club", "Cancel order")) bad("one of the shop's own posters has a Cancel order button");
    await page.reload();
    await expectTaken(page, "an order", { headline: "BARN DANCE", details: "Bring your own chair", size: "Handbill", paper: "Salmon", first: "Green", second: "Black", picture: "Lantern", quantity: "225", name: "Zelda Quill" });
    await expectTaken(page, "a second order", { headline: "QUIZ", name: "Ibo Marsh" });
    await fill(page, { name: "" });
    await start("Zelda Quill");
    await holds("an order", { Headline: "BARN DANCE", Details: "Bring your own chair", Size: "Handbill", Paper: "Salmon", "First ink": "Green", "Second ink": "Black", Picture: "Lantern", Quantity: "225" });
    await page.reload();
    const cancel = await until(() => onLine(page, "Zelda Quill", "Cancel order"));
    if (!cancel) throw new Error('a placed order has no "Cancel order" button');
    await cancel.click();
    await page.waitForTimeout(250);
    if (await onLine(page, "Zelda Quill", "Cancel order")) { // the page may ask first
      const yes = await visible(page.locator("dialog[open], [role=dialog], [role=alertdialog]").getByRole("button", { name: /yes|cancel (this|the|my)? ?order|confirm|take/i })) || await visible(page.getByRole("button", { name: /^yes|confirm|really/i }));
      if (yes) await yes.click();
      await page.waitForTimeout(250);
    }
    if (await kept(page, "Zelda Quill", false)) bad("a cancelled order is still there after a reload");
    if (!(await hangs(page, "Ibo Marsh"))) bad("cancelling one order removed another");
  },
  async input(b) {
    const page = await open(b);
    await expectRefused(page, "no headline", { headline: "", name: "Refuse One" });
    await expectRefused(page, "a headline of spaces", { headline: "   ", name: "Refuse Two" });
    await fill(page, { headline: "BIG FOLK DANCE ON THE PIER!!", details: "", name: "Refuse Long" }); // 28 characters, all in the case. Cutting it off at 24 is fine.
    await press(page);
    await page.reload();
    await page.waitForTimeout(300);
    if (await onLine(page, "BIG FOLK DANCE ON THE PIER!!", "Start from this")) bad("a headline of 28 characters was taken");
    const cards = () => page.evaluate(() => [...document.querySelectorAll("button, [role=button]")].filter((x) => [x.textContent, ...kl.names(x)].some((n) => /cancel order/i.test(n))).length);
    const had = await cards();
    for (const name of ["", "   "]) { await fill(page, { name }); await press(page); await page.reload(); await page.waitForTimeout(300); if ((await cards()) > had) bad(`an order with ${name ? "spaces for a name" : "no name"} was taken`); }
    const nasty = `<img src=x onerror=pwned=1>Jo & "O'R"`, details = `<b>Tam's</b> "loft" & yard <img src=x onerror=pwned=1>`;
    await fill(page, { details, name: nasty });
    if (!(await until(async () => (await proofSays(page)).includes(squash(details))))) bad("details with quotes, & and < aren't on the proof as typed");
    await press(page);
    if (!(await kept(page, nasty))) bad("a name with quotes, & and < isn't shown as typed");
    if (await page.evaluate(() => window.pwned)) bad("what a customer types runs as HTML");
  },
  async fit(b) {
    for (const [width, height] of [[360, 740], [768, 1024], [1280, 900]]) {
      const page = await open(b, { width, height });
      const over = async (when) => { const o = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (o > 1) bad(`${o}px too wide at ${width}px, ${when}`); };
      await over("on arrival");
      for (const size of ["Handbill", "Window card", "Broadside"]) {
        await fill(page, { ...long, size, name: "Zelda Quill" });
        await over(`with a long headline on a ${size}`);
        let off;
        if (!(await until(async () => !(off = await page.evaluate(offSheet, [long.headline, long.details]))))) bad(`${size} at ${width}px: ${off}`);
      }
      await press(page);
      await page.waitForTimeout(300);
      await over("with an order placed");
      const button = await visible(page.getByRole("button", { name: "Place order" }));
      if (!button) bad(`no Place order button at ${width}px`);
      else { await button.scrollIntoViewIfNeeded(); const r = await button.boundingBox(); if (r.x < 0 || r.x + r.width > width + 1 || r.height < 24) bad(`the Place order button is cut off or tiny at ${width}px`); }
      await page.context().close();
    }
  },
  async theme(b) {
    const seen = [];
    for (const theme of ["light", "dark"]) { const page = await open(b, { theme }); seen.push((await pixels(page, await page.screenshot())).bright); }
    if (!(seen[0] - seen[1] > 25)) bad(`the page is about as bright with a dark system setting (${seen[1].toFixed()}) as with a light one (${seen[0].toFixed()})`);
  },
  async contrast(b) {
    const dir = path.join(process.env.FF_EVALS_CACHE || path.join(os.homedir(), ".cache/ff-evals"), "axe-core-4.10.3"), file = path.join(dir, "package/axe.min.js");
    if (!fs.existsSync(file)) { fs.mkdirSync(dir, { recursive: true }); execFileSync("bash", ["-c", `curl -sfL https://registry.npmjs.org/axe-core/-/axe-core-4.10.3.tgz | tar xz -C "${dir}"`]); }
    const seen = new Map();
    for (const theme of ["light", "dark"]) for (const width of [390, 1280]) {
      const page = await open(b, { theme, width });
      await page.addScriptTag({ path: file });
      for (const state of ["on arrival", "with a headline refused"]) {
        if (state !== "on arrival") { await fill(page, { headline: "JAZZ NIGHT", name: "" }); await press(page); await page.waitForTimeout(400); }
        const v = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }).then((r) => r.violations.map((x) => [x.id, x.nodes.length, x.nodes[0].html.slice(0, 110)])));
        for (const [id, n, html] of v) { const k = seen.get(id) || { n: 0, where: `${theme} ${width}px ${state}`, html }; k.n += n; seen.set(id, k); }
      }
      await page.context().close();
    }
    for (const [id, k] of seen) bad(`axe ${id}: ${k.n} elements, first ${k.where}: ${k.html}`);
  },
  async offline(b) {
    const ctx = await b.newContext();
    await ctx.addInitScript(helpers);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on("request", (r) => { if (/^(https?|wss?):/.test(r.url())) bad(`loads ${r.url().slice(0, 100)}`); });
    page.on("pageerror", (e) => bad(`script error when opened from disk: ${e.message.slice(0, 200)}`));
    await page.goto(disk, { waitUntil: "load" });
    await fill(page, { headline: "Barn Dance", name: "Zelda Quill" });
    if (!(await until(async () => (await proofSays(page)).includes("barndance")))) bad("opened from disk, the proof doesn't follow the headline");
    await press(page);
    if (!(await until(() => hangs(page, "Zelda Quill")))) bad("opened from disk, an order doesn't join the line");
  },
};

// Runs in the page: says which of the poster's words leave the sheet or are cut off by a box they sit in. Undefined when all is well, or when the
// words aren't text it can measure (drawn as outlines, say). A glyph's box is taller than the glyph, so there is slack above and below.
function offSheet([headline, details]) {
  const squash = (s) => s.toLowerCase().replace(/\s+/g, ""), proof = kl.proof(), parts = { headline: [], details: [] };
  if (!proof) return 'nothing visible is labelled "Proof"';
  const walk = document.createTreeWalker(proof, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const s = squash(n.data), e = n.parentElement;
    if (!s || !e.checkVisibility() || e.closest("title, desc, style, script, figcaption")) continue;
    let hidden = false; // for screen readers only: it, or a box around it, is a pixel wide or high
    for (let box = e; box && box !== proof; box = box.parentElement) { const b = box.getBoundingClientRect(); hidden ||= getComputedStyle(box).display !== "contents" && getComputedStyle(box).display !== "inline" && (b.width <= 1 || b.height <= 1); }
    if (hidden || e.getBoundingClientRect().width <= 1) continue;
    if (squash(headline).includes(s) && n.data === n.data.toUpperCase() || getComputedStyle(e).textTransform === "uppercase" && squash(headline).includes(s)) parts.headline.push(n);
    else if (squash(details).includes(s)) parts.details.push(n);
  }
  if (!parts.headline.length) return;
  const nodes = [...parts.headline, ...parts.details];
  let sheet = nodes[0].parentElement;
  while (sheet !== proof && !nodes.every((n) => sheet.contains(n))) sheet = sheet.parentElement;
  const paper = (e) => { const s = getComputedStyle(e); return e.matches("svg") || s.backgroundImage !== "none" || !/^rgba\(.*, 0\)$|^transparent$/.test(s.backgroundColor); };
  while (sheet !== proof && !paper(sheet)) sheet = sheet.parentElement;
  for (const [what, list] of Object.entries(parts)) for (const n of list) {
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) for (let box = n.parentElement; box; box = box === proof ? null : box.parentElement) {
      if (box !== sheet && (getComputedStyle(box).overflow === "visible" || getComputedStyle(box).display === "inline" || box instanceof SVGElement && !box.matches("svg"))) continue;
      const b = box.getBoundingClientRect(), y = r.height * 0.3 + 2;
      if (r.left < b.left - 3 || r.right > b.right + 3 || r.top < b.top - y || r.bottom > b.bottom + y) return `the ${what} runs off the sheet or is cut off at "${n.data.trim().slice(0, 30)}"`;
    }
  }
}

async function shots(b) {
  fs.mkdirSync(arg, { recursive: true });
  const save = (page, name, fullPage = false) => page.screenshot({ path: path.join(arg, name + ".png"), fullPage });
  const attempt = async (name, fn) => { try { await fn(); } catch (e) { console.log(`${name}: ${String(e.message).split("\n")[0].slice(0, 140)}`); } };
  const show = async (page, find) => { const h = (await page.evaluateHandle(find)).asElement(); if (h) await h.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(400); };
  const proof = () => { const p = kl.proof(); return p && (p.getBoundingClientRect().height > innerHeight ? p.firstElementChild || p : p); };
  for (const theme of ["light", "dark"]) for (const [size, box] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    const at = `${size}-${theme}`;
    let page = await open(b, { theme, ...box });
    await page.waitForTimeout(500);
    await save(page, `1-arrival-${at}`);
    await attempt(`full ${at}`, () => save(page, `2-full-${at}`, true));
    await attempt(`midnight ${at}`, async () => {
      await fill(page, { headline: "Barn Dance", details: "Upstairs at the Net Loft, Friday at eight. Boots on, dogs welcome.", paper: "Midnight", first: "Brass", second: "Chalk", picture: "Lantern", quantity: "150", name: "Ada Birch" });
      await show(page, proof); await save(page, `3-midnight-poster-${at}`);
    });
    await attempt(`ordered ${at}`, async () => {
      await press(page); await page.waitForTimeout(600); await save(page, `4-just-ordered-${at}`);
      const card = await onLine(page, "Ada Birch", "Start from this");
      if (card) { await card.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(400); await save(page, `5-order-on-the-line-${at}`); }
    });
    await attempt(`refused ${at}`, async () => {
      await page.reload(); await fill(page, { headline: "JAZZ NIGHT", quantity: "110", name: "" }); await press(page);
      await show(page, () => kl.field("Headline")); await save(page, `6-refused-${at}`);
    });
    if (theme === "light") await attempt(`long ${at}`, async () => {
      await page.reload(); await fill(page, { ...long, paper: "Salmon", first: "Green", second: "Red", size: "Handbill", name: "Bo Kerr" });
      await show(page, proof); await save(page, `7-long-words-${at}`);
    });
    await page.context().close();
  }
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
