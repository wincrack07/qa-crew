#!/usr/bin/env node
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  INSTALL_HINT,
  UsageError,
  chromePath,
  classify,
  config,
  controlDanger,
  launch,
  looksLikeTest,
  maskSecrets,
  patternOf,
  playwright,
  readJson,
  requestWords,
  runTag,
  sameOrigin,
  tokens,
  workspace,
  writeJson,
} from "./lib.mjs";
import { inPage } from "./page.mjs";

// A browser a tester drives one command at a time, with a guard between the
// page and the server. Every session is a small background process that
// keeps the page open, so a form half filled stays half filled between
// commands. Every action prints what happened (errors, failed requests,
// blocked requests, dialogs, downloads) and the page as text with refs.

const usage = `usage: node browser.mjs <command>

Set up (the lead runs these once):
  init --url <app address> [--mode write|read] [--confirm-host <host>]
       [--allow refund,send,...] [--block <word>,...] [--locale es-PA] [--timezone America/Panama]
  login --role <role> [--path /login] [--user <email> --password-file <file> | --password-env <VAR>]
       [--headed] [--check]
  start --role <role|anon> [--name <session>] [--path /start] [--mobile | --size 1280x800] [--headed]
  list | stop <session> | stop --all | report [--json] | doctor

Drive a session (testers run these):
  node browser.mjs <session> <action> [arguments]

  snap                         the page as text, with a ref for every control
  goto <path>                  open a page of the app
  click <target>               also: dblclick, hover
  fill <target> "<text>"       replace a field's text; type <target> "<text>" types key by key
  select <target> "<option>"   check <target> · uncheck <target>
  press <key> | press <target> <key>     Enter, Tab, Escape, ArrowDown...
  upload <target> <file> ...
  back · forward · reload
  text [ref] · find "<text>" · row "<text in a row>"
  wait <ms> | wait "<text>" | wait gone "<text>"
  dialog dismiss | dialog accept ["<prompt text>"]    for the next native dialog
  shot [name] · shot full      a screenshot
  tab [n] · size <w>x<h>
  log                          what this session saw: errors, blocked requests, records created
  restart                      a fresh browser with the role's saved login

A target is a ref from the last snap (e12), a role and a name (button "Save"),
or the visible text or label ("Save").`;

const here = fileURLToPath(import.meta.url);

// ---------------------------------------------------------------- arguments

function parse(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [key, inline] = a.slice(2).split("=", 2);
      if (inline !== undefined) flags[key] = inline;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) flags[key] = argv[++i];
      else flags[key] = true;
    } else rest.push(a);
  }
  return { flags, rest };
}

const list = (value) => (typeof value === "string" ? value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) : []);

function sessionDir(ws, name) {
  if (!/^[\w.-]{1,40}$/.test(name)) throw new UsageError(`"${name}" is not a session name: use letters, digits, dots and dashes.`);
  return join(ws, "sessions", name);
}

// ---------------------------------------------------------------- init

function describeMode(cfg) {
  const allowed = cfg.allow.length ? ` Allowed by the user: ${cfg.allow.join(", ")}.` : "";
  if (cfg.mode === "write")
    return `write: testers may create and edit. Deleting never runs: the request is blocked and recorded. Refunds, voids, cancellations, resets and sends are blocked too.${allowed}`;
  return "read: only reading. Saving, sending and deleting are blocked and recorded.";
}

function init(flags) {
  const ws = workspace({ create: true });
  if (typeof flags.url !== "string") throw new UsageError("init needs --url <the app's address>, like --url http://localhost:3000");
  let url;
  try {
    url = new URL(flags.url);
  } catch {
    throw new UsageError(`${flags.url} is not an address. Use the full one, like http://localhost:3000`);
  }
  if (!/^https?:$/.test(url.protocol)) throw new UsageError("Use an http or https address.");
  const test = looksLikeTest(url.href);
  const mode = flags.mode || (test ? "write" : "read");
  if (!["write", "read"].includes(mode)) throw new UsageError("--mode is write or read.");
  if (mode === "write" && !test && flags["confirm-host"] !== url.hostname)
    throw new UsageError(
      `${url.hostname} does not look like a test environment, so the crew would only read there. ` +
        `If the user says it is a test environment with test data, run init again with --confirm-host ${url.hostname}.`,
    );
  const previous = readJson(join(ws, "config.json"));
  const cfg = {
    url: url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "")),
    mode,
    allow: list(flags.allow),
    block: list(flags.block),
    tag: previous?.url && new URL(previous.url).origin === url.origin ? previous.tag : runTag(),
    locale: typeof flags.locale === "string" ? flags.locale : previous?.locale || null,
    timezone: typeof flags.timezone === "string" ? flags.timezone : previous?.timezone || null,
  };
  writeJson(join(ws, "config.json"), cfg);
  mkdirSync(join(ws, "auth"), { recursive: true });
  return [
    `App: ${cfg.url}`,
    `Mode ${describeMode(cfg)}`,
    `Tag for test data: ${cfg.tag}. Testers put it in the name of everything they create, so it can be found and cleaned up later.`,
    `Workspace: ${ws} (ignored by git)`,
    "Next: log in once per role with `login --role <role>`.",
  ].join("\n");
}

// ---------------------------------------------------------------- login

async function isLoginPage(page) {
  const password = await page.locator("input[type=password]").filter({ visible: true }).count().catch(() => 0);
  return password > 0;
}

async function login(flags) {
  const ws = workspace();
  const cfg = config(ws);
  const role = typeof flags.role === "string" ? flags.role : null;
  if (!role || !/^[\w.-]{1,40}$/.test(role)) throw new UsageError("login needs --role <role>, like --role admin");
  const file = join(ws, "auth", `${role}.json`);
  const target = new URL(typeof flags.path === "string" ? flags.path : "", cfg.url + "/").href;

  if (flags.check) {
    if (!existsSync(file)) return `${role}: no saved login.`;
    const browser = await launch();
    try {
      const context = await browser.newContext({ storageState: file, serviceWorkers: "block" });
      const page = await context.newPage();
      await page.goto(cfg.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
      return (await isLoginPage(page)) ? `${role}: the saved login expired. Log in again.` : `${role}: logged in (${new URL(page.url()).pathname}).`;
    } finally {
      await browser.close();
    }
  }

  let password = null;
  if (typeof flags["password-file"] === "string") password = readFileSync(flags["password-file"], "utf8").replace(/\r?\n$/, "");
  else if (typeof flags["password-env"] === "string") password = process.env[flags["password-env"]] ?? null;
  const user = typeof flags.user === "string" ? flags.user : null;
  if (user && password === null) throw new UsageError("With --user, pass the password with --password-file <file> or --password-env <VAR>, never on the command line.");
  const manual = !user;

  const browser = await launch({ headed: manual || Boolean(flags.headed) });
  try {
    const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});

    if (manual) {
      process.stdout.write(`A browser window opened. Log in there as the ${role} account; it closes by itself once you are in (5 minutes at most).\n`);
      const until = Date.now() + 5 * 60 * 1000;
      let seenLogin = await isLoginPage(page);
      let outside = 0;
      while (Date.now() < until) {
        await page.waitForTimeout(1000);
        if (page.isClosed()) throw new UsageError("The window was closed before logging in.");
        const onLogin = await isLoginPage(page);
        if (onLogin) {
          seenLogin = true;
          outside = 0;
        } else if (seenLogin && ++outside >= 2) break;
      }
      if (await isLoginPage(page)) throw new UsageError("Still on the login page after 5 minutes. Run login again.");
    } else {
      if (!(await isLoginPage(page))) throw new UsageError(`No password field at ${new URL(target).pathname}. Pass the login page with --path /login.`);
      const pass = page.locator("input[type=password]").filter({ visible: true }).first();
      const form = pass.locator("xpath=ancestor::form[1]");
      const scope = (await form.count()) ? form : page.locator("body");
      const name = scope
        .locator("input[type=email], input[autocomplete=username], input[name*=user i], input[name*=email i], input[name*=login i], input[name*=correo i], input[name*=usuario i], input[type=text]")
        .filter({ visible: true })
        .first();
      if (!(await name.count())) throw new UsageError("No user or email field next to the password field.");
      await name.fill(user);
      await pass.fill(password);
      await pass.press("Enter");
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      for (let i = 0; i < 20 && (await isLoginPage(page)); i++) await page.waitForTimeout(500);
      if (await isLoginPage(page)) {
        const said = await page.locator("[role=alert], .error, .alert, .invalid-feedback").first().innerText().catch(() => "");
        throw new UsageError(`Still on the login page after submitting${said ? `: "${said.trim().slice(0, 160)}"` : ""}. Check the account with the user.`);
      }
    }
    await context.storageState({ path: file });
    const heading = await page.locator("h1").first().innerText({ timeout: 1000 }).catch(() => "");
    return `${role}: logged in and saved. Landed on ${new URL(page.url()).pathname}${heading ? ` ("${heading.trim().slice(0, 60)}")` : ""}.`;
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------- client

function call(dir, body, timeout = 120000) {
  const info = readJson(join(dir, "session.json"));
  if (!info?.port) return Promise.reject(new UsageError(`Session ${basename(dir)} is not running. Start it with \`start --role ${info?.role || "<role>"} --name ${basename(dir)}\`.`));
  return new Promise((done, fail) => {
    const payload = JSON.stringify(body);
    const req = httpRequest(
      { host: "127.0.0.1", port: info.port, method: "POST", path: "/", timeout, headers: { "content-type": "application/json", "x-qa-token": info.token, "content-length": Buffer.byteLength(payload) } },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try {
            done(JSON.parse(data));
          } catch {
            fail(new Error(`Bad answer from session ${basename(dir)}: ${data.slice(0, 200)}`));
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("The session took more than two minutes to answer.")));
    req.on("error", (e) =>
      fail(e.code === "ECONNREFUSED" ? new UsageError(`Session ${basename(dir)} is not running. Start it again with \`start --role ${info.role} --name ${basename(dir)}\`.`) : e),
    );
    req.end(payload);
  });
}

async function alive(dir) {
  try {
    const answer = await call(dir, { cmd: "ping", args: [] }, 3000);
    return answer.ok;
  } catch {
    return false;
  }
}

async function start(flags) {
  const ws = workspace();
  const cfg = config(ws);
  const role = typeof flags.role === "string" ? flags.role : null;
  if (!role) throw new UsageError("start needs --role <role>, or --role anon for someone not logged in.");
  const name = typeof flags.name === "string" ? flags.name : role;
  const dir = sessionDir(ws, name);
  if (existsSync(join(dir, "session.json")) && (await alive(dir))) throw new UsageError(`Session ${name} is already running. Use it, stop it, or start another with --name.`);
  const auth = join(ws, "auth", `${role}.json`);
  if (role !== "anon" && !existsSync(auth)) throw new UsageError(`No saved login for ${role}. Run \`login --role ${role}\` first, or use --role anon.`);
  let size = { width: 1280, height: 800 };
  if (typeof flags.size === "string") {
    const m = flags.size.match(/^(\d{3,4})x(\d{3,4})$/);
    if (!m) throw new UsageError("--size is <width>x<height>, like 390x844.");
    size = { width: Number(m[1]), height: Number(m[2]) };
  }
  const root = join(ws, "sessions");
  const taken = existsSync(root) ? readdirSync(root).map((n) => readJson(join(root, n, "session.json"))?.tag).filter(Boolean) : [];
  let number = 1;
  while (taken.includes(`${cfg.tag}-${number}`) && readJson(join(dir, "session.json"))?.tag !== `${cfg.tag}-${number}`) number++;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "shots"), { recursive: true });
  const info = {
    name,
    role,
    auth: role === "anon" ? null : auth,
    url: cfg.url,
    path: typeof flags.path === "string" ? flags.path : "",
    mode: cfg.mode,
    allow: cfg.allow,
    block: cfg.block,
    tag: `${cfg.tag}-${number}`,
    locale: cfg.locale,
    timezone: cfg.timezone,
    viewport: flags.mobile ? { width: 390, height: 844 } : size,
    mobile: Boolean(flags.mobile),
    headed: Boolean(flags.headed),
    token: randomBytes(16).toString("hex"),
    status: "starting",
    started: new Date().toISOString(),
  };
  writeJson(join(dir, "session.json"), info);
  const out = join(dir, "server.log");
  const child = spawn(process.execPath, [here, "serve", dir], {
    detached: true,
    stdio: ["ignore", "ignore", "ignore"],
    env: { ...process.env, QA_CREW_LOG: out },
    cwd: process.cwd(),
  });
  child.unref();
  const until = Date.now() + 60000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 250));
    const now = readJson(join(dir, "session.json"));
    if (now?.status === "ready") {
      const first = await call(dir, { cmd: "snap", args: [] });
      return [`Session ${name} · ${role} · ${describeMode(cfg).split(":")[0]} mode · tag ${info.tag}`, `Drive it with: node ${here} ${name} <action>`, "", first.text].join("\n");
    }
    if (now?.status === "failed") throw new UsageError(`Session ${name} did not start: ${now.error}`);
  }
  throw new UsageError(`Session ${name} did not start in a minute. See ${out}.`);
}

async function sessions(ws) {
  const root = join(ws, "sessions");
  if (!existsSync(root)) return [];
  const out = [];
  for (const name of readdirSync(root)) {
    const dir = join(root, name);
    const info = readJson(join(dir, "session.json"));
    if (!info) continue;
    out.push({ name, dir, info, running: await alive(dir) });
  }
  return out;
}

async function stop(rest, flags) {
  const ws = workspace();
  const targets = flags.all ? (await sessions(ws)).filter((s) => s.running).map((s) => s.dir) : rest.map((n) => sessionDir(ws, n));
  if (!targets.length) return flags.all ? "No session was running." : "stop needs a session name, or --all.";
  const lines = [];
  for (const dir of targets) {
    try {
      await call(dir, { cmd: "stop", args: [] }, 10000);
      for (let i = 0; i < 50 && (await alive(dir)); i++) await new Promise((r) => setTimeout(r, 100));
      lines.push(`${basename(dir)}: stopped.`);
    } catch (e) {
      lines.push(`${basename(dir)}: ${e.message}`);
    }
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------- report

function readLog(dir) {
  const file = join(dir, "actions.jsonl");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function summarize(entries) {
  const sum = { actions: 0, errors: [], http: [], blocked: [], created: [], updated: [], downloads: [], shots: [], slow: [] };
  for (const e of entries) {
    sum.actions++;
    for (const ev of e.events || []) {
      const at = { n: e.n, ...ev };
      if (ev.kind === "pageerror" || ev.kind === "console") sum.errors.push(at);
      else if (ev.kind === "http") sum.http.push(at);
      else if (ev.kind === "blocked") sum.blocked.push(at);
      else if (ev.kind === "created") sum.created.push(at);
      else if (ev.kind === "updated") sum.updated.push(at);
      else if (ev.kind === "download") sum.downloads.push(at);
      else if (ev.kind === "slow") sum.slow.push(at);
    }
    if (e.shot) sum.shots.push({ n: e.n, path: e.shot });
  }
  return sum;
}

async function report(flags) {
  const ws = workspace();
  const all = await sessions(ws);
  if (!all.length) return "No sessions yet.";
  const data = all.map((s) => ({ name: s.name, role: s.info.role, running: s.running, ...summarize(readLog(s.dir)) }));
  if (flags.json) return JSON.stringify(data, null, 2);
  const lines = ["# What the sessions saw", ""];
  lines.push("| Session | Role | Actions | Server errors | Other failed requests | Page errors | Blocked by the guard | Created | Edited |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const d of data) {
    const s5 = d.http.filter((h) => h.status >= 500).length;
    lines.push(`| ${d.name}${d.running ? "" : " (stopped)"} | ${d.role} | ${d.actions} | ${s5} | ${d.http.length - s5} | ${d.errors.length} | ${d.blocked.length} | ${d.created.length} | ${d.updated.length} |`);
  }
  const section = (title, pick, fmt) => {
    const rows = data.flatMap((d) => pick(d).map((x) => `- ${d.name} #${x.n}: ${fmt(x)}`));
    if (rows.length) lines.push("", `## ${title}`, ...rows);
  };
  section("Server errors and failed requests", (d) => d.http, (x) => `${x.method} ${x.path} → ${x.status}${x.body ? ` · ${x.body}` : ""}`);
  section("Page errors", (d) => d.errors, (x) => `${x.kind === "pageerror" ? "uncaught" : "console"}: ${x.text}`);
  section("Blocked by the guard", (d) => d.blocked, (x) => `${x.method} ${x.path} · ${x.why}`);
  section("Records created (clean these up)", (d) => d.created, (x) => `${x.method} ${x.path} → ${x.status}${x.id !== undefined ? ` · id ${x.id}` : ""}${x.label ? ` · "${x.label}"` : ""}${x.location ? ` · ${x.location}` : ""}`);
  section("Records edited", (d) => d.updated, (x) => `${x.method} ${x.path} → ${x.status}`);
  section("Downloads", (d) => d.downloads, (x) => `${x.name} (${x.bytes} bytes) → ${x.path}`);
  section("Slow requests", (d) => d.slow, (x) => `${x.method} ${x.path} took ${x.ms} ms`);
  return lines.join("\n");
}

async function doctor() {
  const lines = [`Node ${process.versions.node}${Number(process.versions.node.split(".")[0]) < 18 ? " (needs 18 or later)" : ""}`];
  const kit = await playwright();
  lines.push(kit ? "Playwright: found" : `Playwright: missing. ${INSTALL_HINT}`);
  const chrome = chromePath();
  lines.push(chrome ? `Browser: ${chrome}` : "Browser: no Chrome found, using Playwright's own Chromium if it was installed");
  if (kit) {
    try {
      const b = await launch();
      await b.close();
      lines.push("Launch: ok");
    } catch (e) {
      lines.push(`Launch: ${e.message}`);
    }
  }
  const ws = workspace();
  const cfg = readJson(join(ws, "config.json"));
  lines.push(cfg ? `App: ${cfg.url} · ${cfg.mode} mode · tag ${cfg.tag}` : "App: none yet, run init");
  const auth = existsSync(join(ws, "auth")) ? readdirSync(join(ws, "auth")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)) : [];
  lines.push(`Saved logins: ${auth.length ? auth.join(", ") : "none"}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- serve

async function serve(dir) {
  const info = readJson(join(dir, "session.json"));
  const logFile = join(dir, "actions.jsonl");
  const say = (line) => appendFileSync(process.env.QA_CREW_LOG || join(dir, "server.log"), `${new Date().toISOString()} ${line}\n`);
  const fail = (error) => {
    writeJson(join(dir, "session.json"), { ...info, status: "failed", error: String(error?.message || error).split("\n")[0] });
    process.exit(1);
  };
  process.on("uncaughtException", (e) => say(`uncaught: ${e.stack || e}`));
  process.on("unhandledRejection", (e) => say(`unhandled: ${e?.stack || e}`));

  let browser;
  try {
    browser = await launch({ headed: info.headed });
  } catch (e) {
    fail(e);
  }

  const state = {
    context: null,
    page: null,
    armed: null,
    events: [],
    inflight: new Map(),
    dialog: { policy: "accept", text: "" },
    lastRef: 0,
    n: readLog(dir).length,
  };
  const event = (ev) => state.events.push(ev);
  const pathOf = (u) => {
    try {
      const x = new URL(u);
      return sameOrigin(u, info.url) ? x.pathname + x.search : x.origin + x.pathname;
    } catch {
      return u;
    }
  };

  async function guard(route) {
    const req = route.request();
    const verdict = classify(
      { method: req.method(), url: req.url(), body: req.postData() || "", headers: req.headers() },
      { mode: info.mode, armed: state.armed, allow: info.allow, block: info.block },
    );
    if (!verdict) {
      // Saves sent by the page's own code go through here, so the record's id
      // is read before the page moves on and the body is gone.
      if (["POST", "PUT", "PATCH"].includes(req.method()) && ["xhr", "fetch"].includes(req.resourceType()) && sameOrigin(req.url(), info.url)) {
        let response;
        try {
          response = await route.fetch({ maxRedirects: 0 });
        } catch {
          return route.abort("connectionfailed").catch(() => {});
        }
        const buffer = await response.body().catch(() => Buffer.alloc(0));
        saved(req.method(), req.url(), response.status(), buffer.toString("utf8"), response.headers());
        return route.fulfill({ response, body: buffer }).catch(() => {});
      }
      return route.continue().catch(() => {});
    }
    event({ kind: "blocked", method: req.method(), path: pathOf(req.url()), rule: verdict.rule, why: verdict.why, body: req.postData() ? maskSecrets(req.postData()) : undefined });
    return route.abort("blockedbyclient").catch(() => {});
  }

  function saved(method, url, status, text, headers = {}) {
    if (status >= 400) return;
    let id;
    let label;
    try {
      const json = JSON.parse(text);
      const item = json && typeof json === "object" ? (json.data && typeof json.data === "object" && !Array.isArray(json.data) ? json.data : json) : null;
      if (item && !Array.isArray(item)) {
        id = item.id ?? item._id ?? item.uuid;
        label = item.name ?? item.nombre ?? item.title ?? item.titulo ?? item.email;
      }
    } catch {}
    const location = headers.location ? pathOf(new URL(headers.location, url).href) : null;
    const onExisting = patternOf(new URL(url).pathname).includes(":id");
    const kind = method === "POST" && !onExisting && (status === 201 || id !== undefined || location) ? "created" : "updated";
    event({ kind, method, path: pathOf(url), status, ...(id !== undefined ? { id } : {}), ...(label ? { label: String(label).slice(0, 80) } : {}), ...(location ? { location } : {}) });
  }

  function socketGuard(ws) {
    let server;
    try {
      server = ws.connectToServer();
    } catch {
      return;
    }
    ws.onMessage((message) => {
      const text = typeof message === "string" ? message : "";
      const words = [];
      try {
        words.push(...requestWords({ method: "POST", url: ws.url().replace(/^ws/, "http"), body: text }).words);
      } catch {}
      const verdict = classify({ method: "POST", url: ws.url().replace(/^ws/, "http"), body: text }, { mode: "write", armed: state.armed, allow: info.allow, block: info.block });
      if (verdict && verdict.rule !== "read") {
        event({ kind: "blocked", method: "WS", path: pathOf(ws.url()), rule: verdict.rule, why: verdict.why, body: maskSecrets(text) });
        return;
      }
      server.send(message);
    });
    server.onMessage((message) => ws.send(message));
  }

  function attach(page) {
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const text = msg.text();
      if (/^Failed to load resource/.test(text) || /ERR_BLOCKED_BY_CLIENT/.test(text)) return;
      event({ kind: "console", text: text.slice(0, 300) });
    });
    page.on("pageerror", (error) => event({ kind: "pageerror", text: String(error?.message || error).slice(0, 300) }));
    page.on("dialog", async (dialog) => {
      const message = dialog.message();
      const danger = controlDanger({ name: message, hints: "", dialog: message }, info);
      if (danger && !state.armed) state.armed = `a ${dialog.type()} dialog: ${danger}`;
      const policy = state.dialog;
      state.dialog = { policy: "accept", text: "" };
      event({ kind: "dialog", type: dialog.type(), text: message.slice(0, 200), answer: policy.policy });
      try {
        if (policy.policy === "dismiss") await dialog.dismiss();
        else await dialog.accept(dialog.type() === "prompt" ? policy.text : undefined);
      } catch {}
    });
    page.on("download", async (download) => {
      const name = download.suggestedFilename().replace(/[^\w.\-]+/g, "_") || "download";
      const target = join(dir, "downloads", name);
      mkdirSync(join(dir, "downloads"), { recursive: true });
      try {
        await download.saveAs(target);
        event({ kind: "download", name, bytes: statSync(target).size, path: target });
      } catch (e) {
        event({ kind: "download", name, bytes: 0, path: `failed: ${e.message.split("\n")[0]}` });
      }
    });
  }

  async function openContext() {
    const context = await browser.newContext({
      ...(info.auth ? { storageState: info.auth } : {}),
      viewport: info.viewport,
      ...(info.mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
      ...(info.locale ? { locale: info.locale } : {}),
      ...(info.timezone ? { timezoneId: info.timezone } : {}),
      acceptDownloads: true,
      serviceWorkers: "block",
    });
    await context.route("**/*", guard);
    if (typeof context.routeWebSocket === "function") await context.routeWebSocket(/.*/, socketGuard).catch(() => {});
    context.on("request", (req) => state.inflight.set(req, Date.now()));
    const done = (req) => {
      const began = state.inflight.get(req);
      state.inflight.delete(req);
      if (began && Date.now() - began > 3000 && ["xhr", "fetch", "document"].includes(req.resourceType()))
        event({ kind: "slow", method: req.method(), path: pathOf(req.url()), ms: Date.now() - began });
    };
    context.on("requestfinished", done);
    context.on("requestfailed", (req) => {
      done(req);
      const error = req.failure()?.errorText || "";
      if (/ERR_BLOCKED_BY_CLIENT|ERR_ABORTED/.test(error)) return;
      event({ kind: "http", method: req.method(), path: pathOf(req.url()), status: 0, body: error });
    });
    context.on("response", async (res) => {
      const req = res.request();
      const type = req.resourceType();
      const status = res.status();
      const ours = sameOrigin(req.url(), info.url) || ["xhr", "fetch"].includes(type);
      if (!ours) return;
      if (status >= 400 && !(status === 404 && /favicon/.test(req.url()))) {
        const ev = { kind: "http", method: req.method(), path: pathOf(req.url()), status, body: "" };
        event(ev);
        if (["xhr", "fetch"].includes(type) || status >= 500) {
          const text = await res.text().catch(() => "");
          const html = /html/.test(res.headers()["content-type"] || "");
          ev.body = (html ? text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ") : text).replace(/\s+/g, " ").trim().slice(0, 200);
        }
        return;
      }
      // Plain form posts: the page leaves at once, so only the status and
      // the redirect are known.
      if (["POST", "PUT", "PATCH"].includes(req.method()) && type === "document") saved(req.method(), req.url(), status, "", res.headers());
    });
    context.on("page", (page) => {
      attach(page);
      if (state.page && page !== state.page) {
        event({ kind: "popup", text: `a new tab opened (now active; \`tab\` lists them)` });
        state.page = page;
      }
    });
    state.context = context;
    state.page = await context.newPage();
    await state.page.goto(new URL(info.path || "", info.url + "/").href, { waitUntil: "domcontentloaded", timeout: 30000 }).catch((e) => event({ kind: "http", method: "GET", path: info.path || "/", status: 0, body: e.message.split("\n")[0] }));
  }

  try {
    await openContext();
  } catch (e) {
    fail(e);
  }

  // ---------------------------------------------------------- acting

  const page = () => {
    if (!state.page || state.page.isClosed()) {
      const open = state.context.pages().filter((p) => !p.isClosed());
      state.page = open[open.length - 1] || null;
    }
    if (!state.page) throw new UsageError("Every tab is closed. Run `restart`.");
    return state.page;
  };

  async function settle(timeout = 6000) {
    const p = page();
    await p.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => {});
    const until = Date.now() + timeout;
    let quiet = 0;
    while (Date.now() < until) {
      const now = Date.now();
      for (const [req, began] of state.inflight) if (now - began > 10000 || ["eventsource", "websocket"].includes(req.resourceType())) state.inflight.delete(req);
      if (state.inflight.size === 0) {
        if (++quiet >= 4) break;
      } else quiet = 0;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  const ROLES = new Set(["button", "link", "textbox", "checkbox", "radio", "combobox", "listbox", "option", "tab", "menuitem", "switch", "searchbox", "spinbutton", "slider", "row", "cell", "heading", "dialog", "img"]);

  // Turns the arguments into a locator, and says how many were used. Names
  // are matched the way snap prints them, so what a tester reads in a snap
  // is what it can target.
  async function locate(args, purpose) {
    const p = page();
    const [a, b] = args;
    if (!a) throw new UsageError(`${purpose} needs a target: a ref like e12, a role and a name like button "Save", or a visible text.`);
    if (/^e\d+$/.test(a)) {
      const loc = p.locator(`[data-qa-ref="${a}"]`);
      if ((await loc.count()) === 0) throw new UsageError(`${a} is gone: the page changed since the last snap. Run snap and use the new refs.`);
      return { loc: loc.first(), used: 1 };
    }
    const byRole = ROLES.has(a) && b !== undefined;
    const used = byRole ? 2 : 1;
    const wanted = args.slice(0, used).map((x) => JSON.stringify(x)).join(" ");
    const found = await p.evaluate(inPage, { op: "match", arg: { role: byRole ? a : null, name: byRole ? b : a }, start: state.lastRef });
    state.lastRef = Math.max(state.lastRef, found.last || 0);
    if (found.count === 1) return { loc: p.locator(`[data-qa-ref="${found.refs[0]}"]`).first(), used };
    if (found.count > 1) throw new UsageError(`${found.count} controls match ${wanted}: ${found.names.map((x, i) => `${found.refs[i]} ${x}`).join(" · ")}. Use one of these refs.`);
    if (!byRole && !["fill", "type", "select", "upload"].includes(purpose)) {
      let loc = p.getByText(a, { exact: true });
      if ((await loc.count()) === 0) loc = p.getByText(a);
      const count = await loc.count();
      if (count === 1) return { loc: loc.first(), used };
      if (count > 1) throw new UsageError(`${count} texts match ${wanted}. Run snap and use a ref.`);
    }
    throw new UsageError(`Nothing matches ${wanted}. Run snap and use a ref.`);
  }

  async function arm(loc) {
    const ref = await loc.evaluate((el) => {
      if (!el.getAttribute("data-qa-ref")) el.setAttribute("data-qa-ref", "e-target");
      return el.getAttribute("data-qa-ref");
    });
    const seen = await page().evaluate(inPage, { op: "inspect", arg: ref });
    if (ref === "e-target") await loc.evaluate((el) => el.removeAttribute("data-qa-ref")).catch(() => {});
    if (seen.missing) return null;
    const danger = controlDanger(seen, info);
    if (danger) state.armed = danger;
    return seen;
  }

  async function snapshot() {
    const p = page();
    const result = await p.evaluate(inPage, { op: "snap" }).catch((e) => ({ lines: [`(the page could not be read: ${e.message.split("\n")[0]})`], last: 0 }));
    state.lastRef = result.last;
    const title = await p.title().catch(() => "");
    const head = `${pathOf(p.url())} · "${title}" · ${info.role} · ${info.mode} · tag ${info.tag}${state.armed ? " · guard armed" : ""}`;
    return [head, ...result.lines].join("\n");
  }

  async function shot(name, full = false) {
    const file = join(dir, "shots", `${String(name).replace(/[^\w.-]+/g, "_")}.png`);
    await page().screenshot({ path: file, fullPage: full }).catch(() => null);
    return existsSync(file) ? file : null;
  }

  const read = { snap: true, text: true, find: true, row: true, log: true, ping: true, tab: true, shot: true };

  async function run(cmd, args) {
    const p = page();
    const before = p.url();
    let line = "";
    let snapAfter = true;
    let target = null;

    switch (cmd) {
      case "ping":
        return { text: "ok" };
      case "snap":
        return { text: await snapshot() };
      case "goto": {
        if (!args[0]) throw new UsageError("goto needs a path, like goto /orders");
        const url = new URL(args[0], info.url + "/").href;
        if (!sameOrigin(url, info.url)) throw new UsageError(`goto only opens pages of ${new URL(info.url).origin}.`);
        await p.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 }).catch((e) => {
          if (!/ERR_BLOCKED_BY_CLIENT|ERR_ABORTED/.test(e.message)) throw e;
        });
        break;
      }
      case "back":
        await p.goBack({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
        break;
      case "forward":
        await p.goForward({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
        break;
      case "reload":
        await p.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
        break;
      case "click":
      case "dblclick":
      case "hover": {
        const { loc, used } = await locate(args, cmd);
        target = await arm(loc);
        if (cmd === "click") await loc.click({ timeout: 8000 });
        else if (cmd === "dblclick") await loc.dblclick({ timeout: 8000 });
        else await loc.hover({ timeout: 8000 });
        if (args.length > used) line = `(ignored: ${args.slice(used).join(" ")})`;
        break;
      }
      case "fill":
      case "type": {
        const { loc, used } = await locate(args, cmd);
        const text = args[used];
        if (text === undefined) throw new UsageError(`${cmd} needs the text after the target: ${cmd} e4 "hello"`);
        if (cmd === "fill") await loc.fill(text, { timeout: 8000 });
        else await loc.pressSequentially(text, { delay: 30, timeout: 15000 });
        snapAfter = false;
        line = `filled with ${JSON.stringify(text.length > 60 ? text.slice(0, 60) + "…" : text)}`;
        break;
      }
      case "clear": {
        const { loc } = await locate(args, "fill");
        await loc.fill("", { timeout: 8000 });
        snapAfter = false;
        line = "cleared";
        break;
      }
      case "select": {
        const { loc, used } = await locate(args, "select");
        const wanted = args.slice(used);
        if (!wanted.length) throw new UsageError('select needs the option after the target: select e5 "Bebidas"');
        target = await arm(loc);
        try {
          await loc.selectOption(wanted.map((label) => ({ label })), { timeout: 8000 });
        } catch {
          await loc.selectOption(wanted, { timeout: 8000 });
        }
        break;
      }
      case "check":
      case "uncheck": {
        const { loc } = await locate(args, cmd);
        target = await arm(loc);
        if (cmd === "check") await loc.check({ timeout: 8000 });
        else await loc.uncheck({ timeout: 8000 });
        break;
      }
      case "press": {
        let key = args[0];
        if (!key) throw new UsageError("press needs a key: press Enter, or press e4 Enter");
        if (args.length >= 2) {
          const { loc, used } = await locate(args, "press");
          key = args[used];
          target = await arm(loc);
          await loc.press(key, { timeout: 8000 });
        } else {
          const seen = await p.evaluate(inPage, { op: "inspect", arg: ":focus" }).catch(() => ({ missing: true }));
          if (!seen.missing && /^(Enter| |Space)$/.test(key)) {
            const danger = controlDanger(seen, info);
            if (danger) state.armed = danger;
          }
          await p.keyboard.press(key);
        }
        break;
      }
      case "upload": {
        const { loc, used } = await locate(args, "upload");
        const files = args.slice(used).map((f) => resolve(f));
        if (!files.length) throw new UsageError("upload needs at least one file after the target.");
        for (const f of files) if (!existsSync(f)) throw new UsageError(`${f}: file not found`);
        await loc.setInputFiles(files, { timeout: 8000 });
        break;
      }
      case "text": {
        const r = await p.evaluate(inPage, { op: "text", arg: args[0] || null });
        if (r.missing) throw new UsageError(`${args[0]} is gone. Run snap.`);
        return { text: r.text || "(no text)" };
      }
      case "find": {
        if (!args[0]) throw new UsageError('find needs a text: find "Saved"');
        const r = await p.evaluate(inPage, { op: "find", arg: args[0] });
        return { text: r.count ? `${r.count} on the page:\n${r.around.map((a) => `· ${a}`).join("\n")}` : `"${args[0]}" is not on the page.` };
      }
      case "row": {
        if (!args[0]) throw new UsageError('row needs a text from the row: row "Martillo"');
        const r = await p.evaluate(inPage, { op: "row", arg: args[0], start: state.lastRef });
        state.lastRef = r.last;
        return { text: r.lines.length ? r.lines.join("\n") : `No row or item with "${args[0]}".` };
      }
      case "wait": {
        const [a, b] = args;
        if (/^\d+$/.test(a || "")) await p.waitForTimeout(Math.min(Number(a), 15000));
        else if (a === "gone" && b) await p.getByText(b).first().waitFor({ state: "hidden", timeout: 15000 });
        else if (a) await p.getByText(a).first().waitFor({ state: "visible", timeout: 15000 });
        else throw new UsageError('wait needs milliseconds or a text: wait 1000, wait "Saved", wait gone "Loading"');
        break;
      }
      case "dialog": {
        const policy = args[0] === "dismiss" ? "dismiss" : "accept";
        state.dialog = { policy, text: args[1] || "" };
        return { text: `The next native dialog will be ${policy === "dismiss" ? "dismissed" : "accepted"}.` };
      }
      case "shot": {
        const full = args[0] === "full";
        const name = (full ? args[1] : args[0]) || `${state.n + 1}`;
        const file = await shot(name, full);
        return { text: file ? `shot: ${file}` : "The screenshot failed." };
      }
      case "tab": {
        const pages = state.context.pages().filter((x) => !x.isClosed());
        if (args[0] !== undefined) {
          const i = Number(args[0]);
          if (!pages[i]) throw new UsageError(`No tab ${args[0]}.`);
          state.page = pages[i];
          await pages[i].bringToFront();
          return { text: await snapshot() };
        }
        return { text: pages.map((x, i) => `${i}${x === state.page ? " (active)" : ""} ${pathOf(x.url())}`).join("\n") };
      }
      case "size": {
        const m = String(args[0] || "").match(/^(\d{3,4})x(\d{3,4})$/);
        if (!m) throw new UsageError("size needs <width>x<height>, like size 390x844");
        await p.setViewportSize({ width: Number(m[1]), height: Number(m[2]) });
        break;
      }
      case "log": {
        const sum = summarize(readLog(dir));
        const out = [`${sum.actions} actions · ${sum.http.length} failed requests · ${sum.errors.length} page errors · ${sum.blocked.length} blocked · ${sum.created.length} created`];
        for (const x of sum.http) out.push(`#${x.n} ${x.method} ${x.path} → ${x.status}${x.body ? ` · ${x.body}` : ""}`);
        for (const x of sum.errors) out.push(`#${x.n} ${x.kind === "pageerror" ? "uncaught" : "console"}: ${x.text}`);
        for (const x of sum.blocked) out.push(`#${x.n} blocked ${x.method} ${x.path} · ${x.why}`);
        for (const x of sum.created) out.push(`#${x.n} created ${x.method} ${x.path}${x.id !== undefined ? ` id ${x.id}` : ""}${x.label ? ` "${x.label}"` : ""}`);
        return { text: out.join("\n") };
      }
      case "restart": {
        await state.context.close().catch(() => {});
        state.armed = null;
        await openContext();
        break;
      }
      default:
        throw new UsageError(`Unknown action "${cmd}". Run \`node browser.mjs help\` for the list.`);
    }

    await settle();
    if (state.armed) {
      const modal = await page().evaluate(inPage, { op: "modal" }).catch(() => ({ open: false }));
      if (!modal.open) state.armed = null;
    }
    const after = page().url();
    return { line, snapAfter, target, moved: after !== before ? pathOf(after) : null };
  }

  let queue = Promise.resolve();
  let idle;
  const resetIdle = () => {
    clearTimeout(idle);
    idle = setTimeout(() => shutdown("idle for an hour"), 60 * 60 * 1000);
  };
  async function shutdown(reason) {
    say(`stopping: ${reason}`);
    writeJson(join(dir, "session.json"), { ...readJson(join(dir, "session.json")), status: "stopped", port: null });
    await browser.close().catch(() => {});
    process.exit(0);
  }

  async function handle({ cmd, args = [] }) {
    if (cmd === "stop") {
      setTimeout(() => shutdown("asked to stop"), 50);
      return { ok: true, text: "stopped" };
    }
    const quiet = Boolean(read[cmd]);
    state.events = [];
    const began = Date.now();
    const n = quiet ? state.n : ++state.n;
    let result;
    let error = null;
    try {
      result = await run(cmd, args);
    } catch (e) {
      error = e;
      await settle(1500).catch(() => {});
    }
    const events = state.events;
    state.events = [];
    if (quiet && !error) return { ok: true, text: result.text };

    const out = [];
    const label = [cmd, ...args.map((a) => (/^[\w.:/-]+$/.test(a) ? a : JSON.stringify(a)))].join(" ");
    const targetName = result?.target?.name ? ` (${result.target.role} "${result.target.name.slice(0, 50)}")` : "";
    out.push(`#${n} ${label}${targetName} · ${Date.now() - began} ms${result?.line ? ` · ${result.line}` : ""}`);
    if (error) out.push(`FAILED: ${String(error.message || error).split("\n")[0].replace(/^locator\.\w+: /, "")}`);
    if (state.armed) out.push(`guard: armed, ${state.armed}`);
    for (const ev of events) {
      if (ev.kind === "blocked") out.push(`blocked: ${ev.method} ${ev.path} · ${ev.why}`);
      else if (ev.kind === "http") out.push(`${ev.status ? `http ${ev.status}` : "failed"}: ${ev.method} ${ev.path}${ev.body ? ` · ${ev.body}` : ""}`);
      else if (ev.kind === "pageerror") out.push(`uncaught error: ${ev.text}`);
      else if (ev.kind === "console") out.push(`console error: ${ev.text}`);
      else if (ev.kind === "dialog") out.push(`dialog ${ev.type}: "${ev.text}" → ${ev.answer === "dismiss" ? "dismissed" : "accepted"}`);
      else if (ev.kind === "download") out.push(`download: ${ev.name} (${ev.bytes} bytes) → ${ev.path}`);
      else if (ev.kind === "created") out.push(`saved: ${ev.method} ${ev.path} → ${ev.status}${ev.id !== undefined ? ` · id ${ev.id}` : ""}${ev.location ? ` · ${ev.location}` : ""}`);
      else if (ev.kind === "updated") out.push(`saved: ${ev.method} ${ev.path} → ${ev.status}`);
      else if (ev.kind === "slow") out.push(`slow: ${ev.method} ${ev.path} took ${ev.ms} ms`);
      else if (ev.kind === "popup") out.push(ev.text);
    }
    if (events.some((ev) => ev.kind === "blocked") && events.some((ev) => ev.kind === "pageerror" || ev.kind === "console" || ev.kind === "http"))
      out.push("note: the guard stopped a request, so the errors after it show how the app handles a failed request.");
    let shotFile = null;
    if (events.some((ev) => ev.kind === "pageerror" || (ev.kind === "http" && ev.status >= 500))) {
      shotFile = await shot(String(n));
      if (shotFile) out.push(`shot: ${shotFile}`);
    }
    if (result?.moved) out.push(`now on ${result.moved}`);
    if (!error && result?.snapAfter) out.push("", await snapshot());
    appendFileSync(logFile, JSON.stringify({ n, time: new Date().toISOString(), cmd, args: cmd === "fill" || cmd === "type" ? args.map((a, i) => (i === args.length - 1 ? maskSecrets(a) : a)) : args, target: result?.target || null, url: pathOf(page().url()), error: error ? String(error.message).split("\n")[0] : null, events, shot: shotFile, ms: Date.now() - began }) + "\n");
    return { ok: !error, text: out.join("\n") };
  }

  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (req.headers["x-qa-token"] !== info.token) {
        res.writeHead(403).end(JSON.stringify({ ok: false, text: "wrong token" }));
        return;
      }
      resetIdle();
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        res.writeHead(400).end(JSON.stringify({ ok: false, text: "bad request" }));
        return;
      }
      queue = queue.then(async () => {
        let answer;
        try {
          answer = await handle(parsed);
        } catch (e) {
          answer = { ok: false, text: String(e.message || e) };
        }
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer));
      });
    });
  });
  server.listen(0, "127.0.0.1", () => {
    writeJson(join(dir, "session.json"), { ...info, status: "ready", port: server.address().port, pid: process.pid });
    say(`ready on ${server.address().port}`);
    resetIdle();
  });
}

// ---------------------------------------------------------------- main

async function main() {
  const argv = process.argv.slice(2);
  const [first, ...rest] = argv;
  if (!first || first === "help" || first === "--help" || first === "-h") return usage;
  if (first === "serve") return serve(rest[0]);
  const { flags, rest: positional } = parse(rest);
  switch (first) {
    case "init":
      return init(flags);
    case "login":
      return login(flags);
    case "start":
      return start(flags);
    case "stop":
      return stop(positional, flags);
    case "list": {
      const all = await sessions(workspace());
      return all.length ? all.map((s) => `${s.name} · ${s.info.role} · ${s.running ? "running" : "stopped"} · ${readLog(s.dir).length} actions`).join("\n") : "No sessions.";
    }
    case "report":
      return report(flags);
    case "doctor":
      return doctor();
    default: {
      const ws = workspace();
      const dir = sessionDir(ws, first);
      if (!existsSync(join(dir, "session.json"))) throw new UsageError(`No session called ${first}. Sessions: ${(await sessions(ws)).map((s) => s.name).join(", ") || "none"}.`);
      const [cmd, ...args] = rest;
      if (!cmd) throw new UsageError(`What should ${first} do? For example: node browser.mjs ${first} snap`);
      if (["init", "login", "start", "stop", "list", "report", "doctor"].includes(cmd)) throw new UsageError(`${cmd} is not an action of a session. Run it on its own: node browser.mjs ${cmd}`);
      const answer = await call(dir, { cmd, args });
      if (!answer.ok) process.exitCode = 1;
      return answer.text;
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  main()
    .then((text) => {
      if (typeof text === "string") process.stdout.write(text + "\n");
    })
    .catch((error) => {
      process.stderr.write((error instanceof UsageError ? error.message : error.stack || String(error)) + "\n");
      process.exit(error instanceof UsageError ? 2 : 1);
    });
}
