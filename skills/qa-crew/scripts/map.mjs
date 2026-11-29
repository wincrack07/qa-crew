#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { UsageError, classify, classifySocket, config, isLogout, launch, neverWord, askWord, patternOf, readJson, sameOrigin, tokens, workspace, writeJson } from "./lib.mjs";
import { inPage } from "./page.mjs";

// Crawls the app once per role, read only, and writes what each role can
// reach: from its menu, and by typing the address. Then it opens every page
// any role found as every other role, calls every GET endpoint the pages
// used with every role's login, and downloads every export. With an
// expected access file it marks each page and endpoint a role reaches but
// should not, and each one it should reach but cannot.

const usage = `usage: node map.mjs [--roles admin,cashier,anon] [--start /,/reports] [--max 120]
  [--expect expected.json] [--out <folder>]

Run it from the project root after browser.mjs init and login.
expected.json says which roles may open each page and endpoint:
  { "pages": { "/users": ["admin"], "/reports*": ["admin", "manager"], "*": ["admin", "manager", "cashier"] },
    "api":   { "/api/users*": ["admin"], "*": ["admin", "manager", "cashier"] } }
A pattern holds * for anything and :id for an id. The most specific one wins.
"anon" is someone not logged in, and only reaches what lists it.`;

const DENIED = /\b(forbidden|not authori[sz]ed|unauthori[sz]ed|access denied|permission denied|no tienes permiso|sin permiso|no autorizado|acceso denegado|no tiene permiso|prohibido)\b/i;
const EXPORT_EXT = /\.(csv|xlsx?|pdf|zip|txt|json|xml|ods)$/i;

function parse(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) throw new UsageError(`Unexpected "${a}".\n\n${usage}`);
    const key = a.slice(2);
    flags[key] = i + 1 < argv.length && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  }
  return flags;
}

// ---------------------------------------------------------------- expected

function compile(pattern) {
  const re = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/:id\b/g, "[^/]+"))
    .join(".*");
  return new RegExp(`^${re}$`);
}

export function allowedRoles(rules, path) {
  if (!rules) return null;
  const entries = Object.entries(rules)
    .map(([pattern, roles]) => ({ pattern, roles, re: compile(pattern), weight: pattern.replace(/\*/g, "").length }))
    .sort((a, b) => b.weight - a.weight);
  const hit = entries.find((e) => e.re.test(path) || e.re.test(patternOf(path)));
  return hit ? hit.roles : [];
}

// ---------------------------------------------------------------- one page

async function quiet(page, inflight, timeout = 5000) {
  await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
  const until = Date.now() + timeout;
  let calm = 0;
  while (Date.now() < until) {
    if (inflight.size === 0) {
      if (++calm >= 4) return;
    } else calm = 0;
    await new Promise((r) => setTimeout(r, 100));
  }
}

function readPage() {
  const nav = new Set();
  const navTexts = new Set();
  const links = [];
  const exports = [];
  for (const a of document.querySelectorAll("a[href]")) {
    const href = a.href;
    if (!/^https?:/.test(href)) continue;
    const style = getComputedStyle(a);
    if (style.display === "none" || style.visibility === "hidden") continue;
    if (a.hasAttribute("download")) {
      exports.push({ href, text: (a.innerText || a.getAttribute("aria-label") || "").trim().slice(0, 60) });
      continue;
    }
    const text = (a.innerText || a.getAttribute("aria-label") || "").trim().slice(0, 60);
    links.push({ href, text });
    if (a.closest("nav, aside, header, [role=navigation], [role=menu], [role=menubar]")) {
      nav.add(href);
      navTexts.add(text);
    }
  }
  const h1 = document.querySelector("h1, [role=heading][aria-level='1']");
  return {
    title: document.title,
    h1: h1 ? h1.innerText.trim().slice(0, 80) : "",
    password: [...document.querySelectorAll("input[type=password]")].some((i) => i.getBoundingClientRect().width > 0),
    text: (document.body.innerText || "").slice(0, 3000),
    links,
    nav: [...nav],
    navTexts: [...navTexts],
    exports,
  };
}

async function visit(context, url, origin) {
  const page = await context.newPage();
  const inflight = new Set();
  const seen = { errors: [], http: [], api: [], blocked: [] };
  context._qa = { inflight, seen };
  page.on("pageerror", (e) => seen.errors.push(String(e.message || e).slice(0, 200)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/^Failed to load resource|ERR_BLOCKED_BY_CLIENT/.test(m.text())) seen.errors.push(m.text().slice(0, 200));
  });
  const began = Date.now();
  let response = null;
  try {
    response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
  } catch (e) {
    seen.errors.push(e.message.split("\n")[0]);
  }
  await quiet(page, inflight);
  const ms = Date.now() - began;
  const info = await page.evaluate(readPage).catch(() => ({ title: "", h1: "", password: false, text: "", links: [], nav: [], navTexts: [], exports: [] }));
  const snap = await page.evaluate(inPage, { op: "snap", max: 400 }).catch(() => ({ lines: [] }));
  const controls = [...new Set(snap.lines.map((l) => l.trim().replace(/^· /, "")).flatMap((l) => [...l.matchAll(/e\d+ (\w+) "([^"]*)"/g)].map((m) => `${m[1]} "${m[2]}"`)))];
  const status = response ? response.status() : 0;
  const final = page.url();
  await page.close().catch(() => {});
  return { url, final, status, ms, ...info, controls, ...seen };
}

export function outcome(v, origin) {
  if (v.password || /\/(login|signin|sign-in|ingresar|entrar|acceder)\b/i.test(new URL(v.final).pathname)) return "login";
  if (v.status === 401 || v.status === 403 || DENIED.test(v.h1) || DENIED.test(v.title) || DENIED.test(v.text.slice(0, 600))) return "denied";
  if (v.status === 404) return "missing";
  if (v.status >= 500 || v.status === 0) return "error";
  if (new URL(v.final).pathname !== new URL(v.url).pathname) return "redirect";
  return "ok";
}

// ---------------------------------------------------------------- one role

async function roleContext(browser, ws, role, cfg) {
  const auth = join(ws, "auth", `${role}.json`);
  const context = await browser.newContext({
    ...(role !== "anon" ? { storageState: auth } : {}),
    serviceWorkers: "block",
    viewport: { width: 1280, height: 800 },
    ...(cfg.locale ? { locale: cfg.locale } : {}),
    ...(cfg.timezone ? { timezoneId: cfg.timezone } : {}),
  });
  const api = new Map();
  let authorization = null;
  await context.route("**/*", (route) => {
    const req = route.request();
    const verdict = classify({ method: req.method(), url: req.url(), body: req.postData() || "", headers: req.headers() }, { mode: "read" });
    if (verdict) {
      context._qa?.seen.blocked.push(`${req.method()} ${new URL(req.url()).pathname} · ${verdict.why}`);
      return route.abort("blockedbyclient").catch(() => {});
    }
    return route.continue().catch(() => {});
  });
  if (typeof context.routeWebSocket === "function") {
    await context
      .routeWebSocket(/.*/, (socket) => {
        let server;
        try {
          server = socket.connectToServer();
        } catch {
          return;
        }
        socket.onMessage((message) => {
          const verdict = classifySocket(socket.url(), message, { mode: "read" });
          if (verdict) return context._qa?.seen.blocked.push(`WS ${new URL(socket.url()).pathname} · ${verdict.why}`);
          server.send(message);
        });
        server.onMessage((message) => socket.send(message));
      })
      .catch(() => {});
  }
  context.on("request", (req) => {
    context._qa?.inflight.add(req);
    const h = req.headers().authorization;
    if (h && sameOrigin(req.url(), cfg.url)) authorization = h;
  });
  const done = (req) => context._qa?.inflight.delete(req);
  context.on("requestfinished", done);
  context.on("requestfailed", done);
  context.on("response", (res) => {
    const req = res.request();
    if (!["xhr", "fetch"].includes(req.resourceType())) return;
    if (req.method() !== "GET" || !sameOrigin(req.url(), cfg.url)) return;
    const u = new URL(req.url());
    const key = patternOf(u.pathname);
    if (!api.has(key)) api.set(key, u.pathname + u.search);
  });
  context.on("response", (res) => {
    const status = res.status();
    const req = res.request();
    if (status >= 400 && sameOrigin(req.url(), cfg.url) && req.resourceType() !== "document")
      context._qa?.seen.http.push(`${req.method()} ${new URL(req.url()).pathname} → ${status}`);
  });
  return { context, api, authorization: () => authorization };
}

function skipReason(href, cfg) {
  const u = new URL(href);
  if (!sameOrigin(href, cfg.url)) return "another site";
  if (isLogout(u.pathname)) return "logs out";
  const words = tokens(u.pathname);
  if (neverWord(words)) return "deletes";
  const ask = askWord(words, cfg.allow || []);
  if (ask) return `"${ask.word}"`;
  if (EXPORT_EXT.test(u.pathname) || words.some((w) => ["export", "exportar", "download", "descargar"].includes(w))) return "export";
  return null;
}

async function crawl(browser, ws, role, cfg, starts, max) {
  const { context, api, authorization } = await roleContext(browser, ws, role, cfg);
  const queue = starts.map((s) => new URL(s, cfg.url + "/").href);
  const done = new Set();
  const perPattern = new Map();
  const pages = [];
  const skipped = new Map();
  const exports = new Map();
  const nav = new Set();
  const navTexts = new Set();
  while (queue.length && pages.length < max) {
    const url = queue.shift().split("#")[0];
    if (done.has(url)) continue;
    done.add(url);
    const u = new URL(url);
    const key = patternOf(u.pathname) + (u.search ? "?" + [...u.searchParams.keys()].sort().join("&") : "");
    if ((perPattern.get(key) || 0) >= 2) continue;
    perPattern.set(key, (perPattern.get(key) || 0) + 1);
    const v = await visit(context, url, cfg.url);
    v.pattern = patternOf(u.pathname);
    v.outcome = outcome(v, cfg.url);
    pages.push(v);
    if (v.outcome === "login" && role !== "anon" && pages.length === 1) {
      await context.close();
      throw new UsageError(`The saved login for ${role} expired: the app sent it to the login page. Run browser.mjs login --role ${role} again.`);
    }
    for (const href of v.nav) if (sameOrigin(href, cfg.url)) nav.add(patternOf(new URL(href).pathname));
    for (const t of v.navTexts) navTexts.add(t);
    for (const ex of v.exports) exports.set(patternOf(new URL(ex.href).pathname), ex);
    for (const link of v.links) {
      const why = skipReason(link.href, cfg);
      if (why === "export") {
        exports.set(patternOf(new URL(link.href).pathname), link);
        continue;
      }
      if (why) {
        if (why !== "another site") skipped.set(new URL(link.href).pathname, why);
        continue;
      }
      if (!done.has(link.href.split("#")[0])) queue.push(link.href);
    }
  }
  return { role, context, pages, api, nav, navTexts, skipped, exports, authorization, truncated: queue.length > 0 };
}

// ---------------------------------------------------------------- main

async function main() {
  const flags = parse(process.argv.slice(2));
  if (flags.help || flags.h) return usage;
  const ws = workspace();
  const cfg = config(ws);
  const saved = existsSync(join(ws, "auth")) ? readdirSync(join(ws, "auth")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)) : [];
  const roles = typeof flags.roles === "string" ? flags.roles.split(",").map((r) => r.trim()).filter(Boolean) : [...saved, "anon"];
  for (const r of roles) if (r !== "anon" && !saved.includes(r)) throw new UsageError(`No saved login for ${r}. Run browser.mjs login --role ${r} first.`);
  const starts = typeof flags.start === "string" ? flags.start.split(",") : ["/"];
  const max = Number(flags.max) || 120;
  const expected = typeof flags.expect === "string" ? readJson(resolve(flags.expect)) : null;
  if (typeof flags.expect === "string" && !expected) throw new UsageError(`${flags.expect}: not found or not valid JSON.`);
  const out = resolve(typeof flags.out === "string" ? flags.out : join(ws, "map"));
  mkdirSync(out, { recursive: true });

  const browser = await launch();
  const crawls = [];
  try {
    for (const role of roles) {
      process.stderr.write(`crawling as ${role}…\n`);
      crawls.push(await crawl(browser, ws, role, cfg, starts, max));
    }

    // Every page any logged-in role found, opened as every role.
    const samples = new Map();
    for (const c of crawls) for (const p of c.pages) if (!samples.has(p.pattern) && p.outcome !== "login" && p.outcome !== "missing") samples.set(p.pattern, p);
    const matrix = {};
    for (const [pattern, sample] of samples) {
      matrix[pattern] = { title: sample.h1 || sample.title, roles: {} };
      for (const c of crawls) {
        let v = c.pages.find((p) => p.pattern === pattern);
        if (!v) {
          process.stderr.write(`opening ${pattern} as ${c.role}…\n`);
          v = await visit(c.context, sample.url, cfg.url);
          v.pattern = pattern;
          v.outcome = outcome(v, cfg.url);
          v.direct = true;
        }
        matrix[pattern].roles[c.role] = { outcome: v.outcome, status: v.status, inMenu: c.nav.has(pattern), direct: Boolean(v.direct), errors: v.errors, http: v.http, controls: v.controls, ms: v.ms };
      }
    }

    // Every GET endpoint and export, called with every role's login.
    const endpoints = new Map();
    for (const c of crawls) for (const [pattern, path] of c.api) if (!endpoints.has(pattern)) endpoints.set(pattern, path);
    const exportsAll = new Map();
    for (const c of crawls) for (const [pattern, link] of c.exports) if (!exportsAll.has(pattern)) exportsAll.set(pattern, link);
    const api = {};
    const call = async (c, path) => {
      const headers = c.authorization() ? { authorization: c.authorization() } : {};
      try {
        const res = await c.context.request.get(new URL(path, cfg.url + "/").href, { headers, maxRedirects: 0, timeout: 15000 });
        const type = res.headers()["content-type"] || "";
        let size = "";
        if (/json/.test(type)) {
          const body = await res.json().catch(() => null);
          if (Array.isArray(body)) size = `${body.length} items`;
          else if (body && typeof body === "object") {
            const list = Object.values(body).find(Array.isArray);
            size = list ? `${list.length} items` : `${Object.keys(body).length} fields`;
          }
        } else size = `${(await res.body().catch(() => Buffer.alloc(0))).length} bytes`;
        return { status: res.status(), type: type.split(";")[0], size };
      } catch (e) {
        return { status: 0, type: "", size: e.message.split("\n")[0].slice(0, 80) };
      }
    };
    for (const [pattern, path] of endpoints) {
      api[pattern] = { path, kind: "api", roles: {} };
      for (const c of crawls) api[pattern].roles[c.role] = await call(c, path);
    }
    for (const [pattern, link] of exportsAll) {
      const path = new URL(link.href).pathname + new URL(link.href).search;
      api[pattern] = { path, kind: "export", text: link.text, roles: {} };
      for (const c of crawls) api[pattern].roles[c.role] = await call(c, path);
    }

    const result = build({ cfg, roles, crawls, matrix, api, expected });
    writeJson(join(out, "map.json"), result.json);
    writeFileSync(join(out, "map.md"), result.md);
    return `${result.summary}\nWrote ${join(out, "map.md")} and map.json`;
  } finally {
    for (const c of crawls) await c.context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

// ---------------------------------------------------------------- report

const WORD = { ok: "opens", login: "login", denied: "denied", missing: "404", error: "error", redirect: "sent away" };

export function build({ cfg, roles, crawls, matrix, api, expected }) {
  const holes = [];
  const blocked = [];
  const judge = (kind, pattern, role, reached, detail) => {
    if (!expected) return null;
    const rules = expected[kind === "page" ? "pages" : "api"];
    if (!rules) return null;
    const allowed = allowedRoles(rules, pattern);
    const may = allowed.includes(role);
    if (!may && reached) {
      holes.push({ kind, pattern, role, allowed, detail });
      return "hole";
    }
    if (may && !reached) {
      blocked.push({ kind, pattern, role, allowed, detail });
      return "blocked";
    }
    return null;
  };

  const lines = [];
  const date = new Date().toISOString().slice(0, 10);
  const pageCount = Object.keys(matrix).length;
  lines.push(`# Map · ${cfg.url} · ${date}`, "");
  lines.push(`Roles: ${roles.join(", ")} · ${pageCount} pages · ${Object.values(api).filter((a) => a.kind === "api").length} GET endpoints · ${Object.values(api).filter((a) => a.kind === "export").length} exports${expected ? " · checked against the expected access" : ""}`);
  const truncated = crawls.filter((c) => c.truncated).map((c) => c.role);
  if (truncated.length) lines.push("", `The crawl stopped at the page limit for ${truncated.join(", ")}: raise --max to see the rest.`);

  // pages
  const pageRows = [];
  for (const [pattern, row] of Object.entries(matrix)) {
    const cells = roles.map((role) => {
      const r = row.roles[role];
      if (!r) return "";
      const reached = r.outcome === "ok";
      const verdict = judge("page", pattern, role, reached, `${WORD[r.outcome]}${r.status ? ` (${r.status})` : ""}`);
      let text = reached ? (r.inMenu ? "menu" : "by address") : WORD[r.outcome] + (r.outcome === "error" && r.status ? ` ${r.status}` : "");
      if (verdict === "hole") text = `**${text} · should not**`;
      if (verdict === "blocked") text = `**${text} · should open**`;
      return text;
    });
    pageRows.push(`| \`${pattern}\` | ${row.title.replace(/\|/g, "/")} | ${cells.join(" | ")} |`);
  }

  const apiRows = [];
  for (const [pattern, row] of Object.entries(api)) {
    const cells = roles.map((role) => {
      const r = row.roles[role];
      if (!r) return "";
      const reached = r.status >= 200 && r.status < 300;
      const verdict = judge("api", pattern, role, reached, `${r.status}`);
      let text = r.status ? `${r.status}${reached && r.size ? ` · ${r.size}` : ""}` : `failed`;
      if (verdict === "hole") text = `**${text} · should not**`;
      if (verdict === "blocked") text = `**${text} · should get it**`;
      return text;
    });
    apiRows.push(`| \`${row.path.split("?")[0]}\`${row.kind === "export" ? " (export)" : ""} | ${cells.join(" | ")} |`);
  }

  if (expected) {
    lines.push("", "## Against the expected access", "");
    if (!holes.length && !blocked.length) lines.push("Every role reaches what it should, and nothing else.");
    else {
      lines.push("| Role | Reaches | Expected for | Got |", "|---|---|---|---|");
      for (const h of holes) lines.push(`| ${h.role} | \`${h.pattern}\` | ${h.allowed.join(", ") || "nobody"} | ${h.kind === "page" ? "the page opens" : `${h.detail}, with data`} |`);
      for (const b of blocked) lines.push(`| ${b.role} | cannot open \`${b.pattern}\` | ${b.allowed.join(", ")} | ${b.detail} |`);
    }
  }

  lines.push("", "## Pages", "", `| Page | Title | ${roles.join(" | ")} |`, `|---|---|${roles.map(() => "---").join("|")}|`, ...pageRows);
  if (apiRows.length) lines.push("", "## Endpoints and exports, called with each login", "", `| Endpoint | ${roles.join(" | ")} |`, `|---|${roles.map(() => "---").join("|")}|`, ...apiRows);

  // controls that change by role, leaving out the menu, which the pages table covers
  const menuLinks = new Set(crawls.flatMap((c) => [...c.navTexts].map((t) => `link "${t}"`)));
  const differ = [];
  for (const [pattern, row] of Object.entries(matrix)) {
    const open = roles.filter((r) => row.roles[r]?.outcome === "ok");
    if (open.length < 2) continue;
    const seenBy = new Map();
    for (const r of open) for (const c of row.roles[r].controls || []) if (!menuLinks.has(c)) seenBy.set(c, [...(seenBy.get(c) || []), r]);
    const items = [...seenBy].filter(([, rs]) => rs.length < open.length).slice(0, 10).map(([c, rs]) => `${c}: ${rs.join(", ")}`);
    if (items.length) differ.push(`| \`${pattern}\` | ${items.join(" · ")} |`);
  }
  if (differ.length) lines.push("", "## Controls only some roles see", "", "| Page | Control: who sees it |", "|---|---|", ...differ);

  // errors
  const errors = [];
  for (const [pattern, row] of Object.entries(matrix))
    for (const role of roles) {
      const r = row.roles[role];
      if (!r) continue;
      for (const e of r.errors || []) errors.push(`| ${role} | \`${pattern}\` | ${e.replace(/\|/g, "/")} |`);
      for (const h of r.http || []) errors.push(`| ${role} | \`${pattern}\` | ${h} |`);
      if (r.outcome === "error") errors.push(`| ${role} | \`${pattern}\` | the page answered ${r.status || "nothing"} |`);
      if (r.ms > 3000) errors.push(`| ${role} | \`${pattern}\` | took ${(r.ms / 1000).toFixed(1)} s to load |`);
    }
  for (const [pattern, row] of Object.entries(api))
    for (const role of roles) if (row.roles[role]?.status >= 500) errors.push(`| ${role} | \`${row.path.split("?")[0]}\` | ${row.kind === "export" ? "the export" : "the endpoint"} answered ${row.roles[role].status} |`);
  if (errors.length) lines.push("", "## Errors found while crawling", "", "| Role | Where | What |", "|---|---|---|", ...[...new Set(errors)]);

  const skipped = new Map();
  for (const c of crawls) for (const [path, why] of c.skipped) skipped.set(path, why);
  if (skipped.size) lines.push("", "## Links not opened", "", ...[...skipped].map(([path, why]) => `- \`${path}\`: ${why}`));

  const summary = [
    `${pageCount} pages and ${Object.keys(api).length} endpoints and exports, for ${roles.join(", ")}.`,
    expected ? `${holes.length} reached that should not be, ${blocked.length} blocked that should open.` : "No expected access given: read the tables and compare with what each role should do.",
    errors.length ? `${new Set(errors).size} errors while crawling.` : "No errors while crawling.",
  ].join(" ");

  const json = {
    url: cfg.url,
    date,
    roles,
    pages: matrix,
    api,
    holes,
    blocked,
    menus: Object.fromEntries(crawls.map((c) => [c.role, [...c.nav]])),
    skipped: Object.fromEntries(skipped),
  };
  return { md: lines.join("\n") + "\n", json, summary };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
    .then((text) => process.stdout.write(text + "\n"))
    .catch((error) => {
      process.stderr.write((error instanceof UsageError ? error.message : error.stack || String(error)) + "\n");
      process.exit(error instanceof UsageError ? 2 : 1);
    });
}
