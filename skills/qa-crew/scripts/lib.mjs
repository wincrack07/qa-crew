import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

// Shared by browser.mjs and map.mjs: where the run lives, how a host is
// classified, and the guard that decides which requests never leave the
// browser.

export class UsageError extends Error {}

// ---------------------------------------------------------------- workspace

// Everything the crew writes goes in .qa-crew/ at the project root. The
// folder ignores itself, so auth states and screenshots never reach git and
// the project's own .gitignore is not touched.
// It is found from any folder inside the project: the nearest .qa-crew up
// the tree, or the repository root (or here, outside a repo). Only init
// creates it, so checking or listing never leaves a folder behind.
export function workspace({ create = false } = {}) {
  const root = process.env.QA_CREW_DIR;
  let base = root ? resolve(root) : null;
  if (!base) {
    for (let d = process.cwd(); ; d = dirname(d)) {
      if (existsSync(join(d, ".qa-crew"))) {
        base = d;
        break;
      }
      if (existsSync(join(d, ".git"))) {
        base = d;
        break;
      }
      if (dirname(d) === d) {
        base = process.cwd();
        break;
      }
    }
  }
  const dir = join(base, ".qa-crew");
  if (!create) return dir;
  mkdirSync(dir, { recursive: true });
  const ignore = join(dir, ".gitignore");
  if (!existsSync(ignore)) writeFileSync(ignore, "*\n");
  return dir;
}

export function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
}

export function config(dir) {
  const value = readJson(join(dir, "config.json"));
  if (!value?.url) throw new UsageError("No app yet. Run `node browser.mjs init --url <the app's address>` first.");
  return value;
}

export function runTag() {
  const alphabet = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  return "QA-" + [...randomBytes(4)].map((b) => alphabet[b % alphabet.length]).join("");
}

// ---------------------------------------------------------------- browser

export async function playwright() {
  const places = [process.env.PLAYWRIGHT_DIR, process.cwd(), join(homedir(), ".cache", "qa-crew")].filter(Boolean);
  for (const kit of ["playwright", "playwright-core"]) {
    try {
      return await import(kit);
    } catch {}
    for (const place of places) {
      try {
        return createRequire(join(place, "package.json"))(kit);
      } catch {}
    }
  }
  return null;
}

export const INSTALL_HINT =
  "Playwright is not installed. Run `npm install --prefix ~/.cache/qa-crew playwright-core` once, " +
  "and if there is no Chrome on this machine, `npx --prefix ~/.cache/qa-crew playwright-core install chromium`.";

export function chromePath() {
  return [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].find((p) => p && existsSync(p));
}

export async function launch({ headed = false } = {}) {
  const kit = await playwright();
  if (!kit) throw new UsageError(INSTALL_HINT);
  const executablePath = chromePath();
  try {
    return await kit.chromium.launch({ headless: !headed, ...(executablePath ? { executablePath } : {}) });
  } catch (error) {
    throw new UsageError(`The browser did not start: ${error.message.split("\n")[0]}\n${INSTALL_HINT}`);
  }
}

// ---------------------------------------------------------------- hosts

// Local, private and test-looking hosts get the write mode. Anything else is
// treated as production: the crew only reads there unless the user names
// the host as a test environment.
export function looksLikeTest(url) {
  const host = new URL(url).hostname.toLowerCase();
  if (["localhost", "0.0.0.0", "::1", "[::1]"].includes(host)) return true;
  if (/^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/\.(local|test|localhost|internal|lan)$/.test(host)) return true;
  return tokens(host).some((t) => TEST_HOST_WORDS.has(t));
}
const TEST_HOST_WORDS = new Set(["staging", "stage", "stg", "dev", "develop", "development", "test", "testing", "qa", "uat", "preview", "sandbox", "demo"]);

// ---------------------------------------------------------------- words

// Splits camelCase, kebab, snake and paths into lowercase words without
// accents: "/api/bulk-deleteProducts?x" -> api, bulk, delete, products, x
export function tokens(text) {
  return String(text ?? "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// Deleting never runs, whatever the mode or the flags.
const NEVER_PREFIXES = ["delet", "remov", "destroy", "purg", "truncat", "elimin", "suprim"];
const NEVER_WORDS = new Set(["erase", "erased", "wipe", "wiped", "drop", "trash", "borrar", "borra", "borre", "borrado", "borrada", "borrados", "borradas", "quitar", "quita", "unlink"]);

// Irreversible or outward actions are blocked unless the user allows their
// group with --allow.
export const ASK_GROUPS = {
  refund: { prefixes: ["refund", "reembols"], words: ["devolver", "devolucion"] },
  void: { prefixes: [], words: ["void", "voided", "anular", "anula", "anulado", "anulada", "anulacion"] },
  cancel: { prefixes: ["cancel"], words: [] },
  revoke: { prefixes: ["revok", "revoc"], words: [] },
  reset: { prefixes: ["restablec", "reinici"], words: ["reset", "resets"] },
  send: { prefixes: ["notific", "broadcast", "campaign", "campan"], words: ["send", "sends", "enviar", "envia", "enviado", "notify", "sms", "whatsapp", "mailer", "newsletter"] },
  charge: { prefixes: [], words: ["charge", "charges", "payout", "payouts"] },
};

const LOGOUT = ["logout", "signout", "logoff", "cerrarsesion"];

export function neverWord(list) {
  return list.find((t) => NEVER_WORDS.has(t) || NEVER_PREFIXES.some((p) => t.startsWith(p))) ?? null;
}

export function askWord(list, allow = [], block = []) {
  for (const t of list) {
    if (block.includes(t)) return { word: t, group: t };
    for (const [group, rule] of Object.entries(ASK_GROUPS)) {
      if (allow.includes(group) || allow.includes(t)) continue;
      if (rule.words.includes(t) || rule.prefixes.some((p) => t.startsWith(p))) return { word: t, group };
    }
  }
  return null;
}

export function isLogout(pathname) {
  const joined = tokens(pathname).join("");
  return LOGOUT.some((w) => joined.includes(w)) || tokens(pathname).includes("salir");
}

// ---------------------------------------------------------------- guard

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const ACTION_KEYS = new Set(["_method", "method", "action", "op", "operation", "operationname", "intent", "command", "cmd", "mutation", "type", "event", "verb"]);

const DELETE_KEYS = new Set(["delete", "_delete", "deletes", "destroy", "_destroy", "remove", "deletemany", "deleteone"]);

function actionValues(value, depth = 0, out = []) {
  if (!value || typeof value !== "object" || depth > 3) return out;
  for (const [key, v] of Object.entries(value)) {
    // A write batch like Firestore's says {"delete": "path/of/the/document"}.
    if (DELETE_KEYS.has(key.toLowerCase()) && v) out.push(key);
    if (typeof v === "string" && ACTION_KEYS.has(key.toLowerCase()) && v.length < 80) out.push(v);
    else if (typeof v === "object") actionValues(v, depth + 1, out);
  }
  return out;
}

function graphqlMutations(body) {
  const list = Array.isArray(body) ? body : [body];
  return list
    .map((b) => (b && typeof b.query === "string" ? b.query : ""))
    .filter((q) => /^\s*mutation\b/.test(q))
    .map((q) => q.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
}

// What the request asks the server to do, as words: the path, the action
// fields of the body (`_method`, `action`, `intent`...), and the names in a
// GraphQL mutation. Values people typed, like a product called "Remove
// stains", are left out so they do not block a normal save.
export function requestWords({ method, url, body = "", headers = {} }) {
  const u = new URL(url);
  const words = [...tokens(u.pathname)];
  for (const [key, value] of u.searchParams) if (ACTION_KEYS.has(key.toLowerCase())) words.push(...tokens(value));
  const override = headers["x-http-method-override"] || headers["x-method-override"];
  if (override) words.push(...tokens(override));
  let parsed = null;
  let mutation = false;
  const text = typeof body === "string" ? body.slice(0, 200000) : "";
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {}
    if (parsed) {
      for (const v of actionValues(parsed)) words.push(...tokens(v));
      for (const q of graphqlMutations(parsed)) {
        mutation = true;
        words.push(...tokens(q));
      }
    } else if (/^[\w%.\-[\]]+=/.test(text)) {
      for (const [key, value] of new URLSearchParams(text)) {
        if (ACTION_KEYS.has(key.toLowerCase())) words.push(...tokens(value));
        else if (/^\s*[[{]/.test(value)) {
          try {
            for (const v of actionValues(JSON.parse(value))) words.push(...tokens(v));
          } catch {}
        }
      }
    } else {
      for (const m of text.matchAll(/name="([^"]+)"\r?\n\r?\n([^\r\n]{0,80})/g)) if (ACTION_KEYS.has(m[1].toLowerCase())) words.push(...tokens(m[2]));
    }
  }
  const graphqlRead = Boolean(parsed && !mutation && (Array.isArray(parsed) ? parsed : [parsed]).some((b) => b && typeof b.query === "string"));
  return { words, method: String(method).toUpperCase(), override: override ? String(override).toUpperCase() : null, graphqlRead };
}

// Decides whether a request may leave the browser.
//   mode: "write" (test environment) or "read"
//   armed: the action that caused it looked destructive (a Delete button, a
//          confirm dialog that says delete, a control with no name)
// Returns null to let it through, or { rule, word, group, why } to block it.
export function classify(request, { mode = "read", armed = false, allow = [], block = [] } = {}) {
  const { words, method, override, graphqlRead } = requestWords(request);
  const path = new URL(request.url).pathname;
  if (isLogout(path)) return { rule: "logout", why: "it would log this session out" };
  if (method === "DELETE" || override === "DELETE") return { rule: "never", word: "DELETE", why: "a DELETE request: the crew never deletes" };
  const never = neverWord(words);
  if (never) return { rule: "never", word: never, why: `"${never}": the crew never deletes` };
  if (SAFE_METHODS.has(method)) return null;
  if (mode !== "write" && !graphqlRead) return { rule: "read", why: "read-only mode: this host is not a test environment" };
  const ask = askWord(words, allow, block);
  if (ask) return { rule: "ask", word: ask.word, group: ask.group, why: `"${ask.word}" is irreversible or reaches people; allow it with --allow ${ask.group}` };
  if (armed) return { rule: "armed", why: armed };
  return null;
}

// WebSocket messages that only keep a socket open: pings, handshakes, joins
// and subscriptions of Socket.IO, Phoenix, ActionCable, Pusher, SignalR,
// STOMP and graphql-ws. In read mode they are the only ones that go out, so
// live pages keep loading while nothing that could change data does.
const SOCKET_CONTROL = new Set(["ping", "pong", "heartbeat", "keepalive", "keep-alive", "subscribe", "unsubscribe", "connection_init", "connection_terminate", "phx_join", "phx_leave", "pusher:subscribe", "pusher:unsubscribe", "pusher:ping", "pusher:pong"]);

function graphqlMutation(query) {
  const bare = query.replace(/#[^\n]*/g, "").replace(/"(?:[^"\\]|\\.)*"/g, '""');
  return /^\s*mutation\b|\}\s*mutation\b/.test(bare);
}

function controlFrame(frame) {
  if (/^(?:ping|pong|heartbeat|keep-?alive|[0-6]|[23]probe|41|40(?:\/[\w\-/.]*,?)?(?:\{.*\})?)$/is.test(frame)) return true;
  if (/^(?:CONNECT|STOMP|SUBSCRIBE|UNSUBSCRIBE|DISCONNECT)\r?\n/.test(frame)) return true;
  let msg;
  try {
    msg = JSON.parse(frame);
  } catch {
    return false;
  }
  // Phoenix v2: [join_ref, ref, topic, event, payload]
  if (Array.isArray(msg)) return msg.length === 5 && typeof msg[3] === "string" && SOCKET_CONTROL.has(msg[3]);
  if (!msg || typeof msg !== "object") return false;
  // SignalR: the handshake, then ping (6) and close (7)
  if (typeof msg.protocol === "string" && Object.keys(msg).every((k) => k === "protocol" || k === "version")) return true;
  if (msg.type === 6 || msg.type === 7) return true;
  // graphql-ws sends queries and mutations alike as "subscribe"
  const query = typeof msg.payload?.query === "string" ? msg.payload.query : typeof msg.query === "string" ? msg.query : null;
  if (query !== null) return !graphqlMutation(query);
  if ((msg.type === "complete" || msg.type === "stop") && Object.keys(msg).every((k) => k === "id" || k === "type")) return true;
  for (const key of ["type", "event", "op", "action", "command", "method"]) {
    if (typeof msg[key] === "string") return SOCKET_CONTROL.has(msg[key].toLowerCase());
  }
  return false;
}

export function socketControl(message) {
  if (typeof message !== "string") return false;
  // SignalR separates frames with 0x1e; a lone newline is a STOMP heartbeat.
  return message
    .split("\x1e")
    .map((frame) => frame.replace(/\0$/, "").trim())
    .filter(Boolean)
    .every(controlFrame);
}

// Decides whether a WebSocket message from the page may reach the server.
// The same rules as classify, except that in read mode, and right after a
// destructive click, the messages that keep the socket open still pass.
// Binary messages cannot be read, so read mode blocks them.
export function classifySocket(url, message, options) {
  const text = typeof message === "string" ? message : "";
  const verdict = classify({ method: "POST", url: url.replace(/^ws/, "http"), body: text }, options);
  if (!verdict) return null;
  if ((verdict.rule === "read" || verdict.rule === "armed") && socketControl(message)) return null;
  return typeof message === "string" ? verdict : { ...verdict, why: `${verdict.why} (a binary message)` };
}

// Why a control is dangerous to click, from its name, attributes, icon and
// the dialog around it. Null when it looks safe.
export function controlDanger({ name = "", hints = "", dialog = "" }, { allow = [], block = [] } = {}) {
  const own = tokens(`${name} ${hints}`);
  if (!name.trim() && !hints.trim()) return "a control with no name: its requests are blocked";
  const never = neverWord(own) || (own.includes("bin") ? "bin" : null);
  if (never) return `"${never}" on the control: the crew never deletes`;
  const ask = askWord(own, allow, block);
  if (ask) return `"${ask.word}" on the control; allow it with --allow ${ask.group}`;
  const around = tokens(dialog);
  const neverAround = neverWord(around);
  if (neverAround) return `inside a dialog that says "${neverAround}": the crew never deletes`;
  const askAround = askWord(around, allow, block);
  if (askAround) return `inside a dialog that says "${askAround.word}"; allow it with --allow ${askAround.group}`;
  return null;
}

// ---------------------------------------------------------------- urls

// /productos/123/editar -> /productos/:id/editar
export function patternOf(pathname) {
  return (
    pathname
      .split("/")
      .map((seg) => {
        if (!seg) return seg;
        if (/^\d+$/.test(seg)) return ":id";
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ":id";
        if (/^[0-9a-f]{12,}$/i.test(seg)) return ":id";
        if (/^[0-9A-HJKMNP-TV-Z]{26}$/.test(seg)) return ":id";
        if (seg.length >= 8 && /\d/.test(seg) && /[a-z]/i.test(seg) && !/-/.test(seg)) return ":id";
        return seg;
      })
      .join("/") || "/"
  );
}

export function sameOrigin(a, b) {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

// Masks values whose key looks secret before anything is written to a log.
export function maskSecrets(text) {
  return String(text ?? "")
    .replace(/("?(?:pass(?:word)?|pwd|secret|token|api[_-]?key|card|cvv|cvc|pin|contrase\w*)"?\s*[:=]\s*)("[^"]*"|[^&\s,}]+)/gi, '$1"•••"')
    .slice(0, 400);
}
