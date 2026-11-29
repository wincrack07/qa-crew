import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { playwright } from "../skills/qa-crew/scripts/lib.mjs";

// Drives the example app through browser.mjs and map.mjs, the way the crew
// does. Needs Playwright: set PLAYWRIGHT_DIR to a folder where it is
// installed, or install it in ~/.cache/qa-crew.

const here = dirname(fileURLToPath(import.meta.url));
const scripts = join(here, "..", "skills", "qa-crew", "scripts");
const kit = await playwright();
const skip = kit ? false : "Playwright is not installed";

let app;
let work;
let url;

const free = () =>
  new Promise((done) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });

const run = (script, args) =>
  new Promise((done) => {
    execFile(process.execPath, [join(scripts, script), ...args], { cwd: work, env: { ...process.env, QA_CREW_DIR: work }, timeout: 120000 }, (error, stdout, stderr) =>
      done({ code: error ? error.code ?? 1 : 0, out: stdout + stderr }),
    );
  });
const qa = (...args) => run("browser.mjs", args);

before(async () => {
  if (skip) return;
  work = mkdtempSync(join(tmpdir(), "qa-crew-"));
  const port = await free();
  url = `http://127.0.0.1:${port}`;
  app = spawn(process.execPath, [join(here, "..", "examples", "ferreteria", "app", "server.mjs"), "--port", String(port)], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(url + "/login");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  writeFileSync(join(work, "pass.txt"), "tornillo\n");
  assert.match((await qa("init", "--url", url)).out, /Mode write/);
  for (const [role, user] of [["admin", "ana"], ["cajero", "caro"]]) {
    const r = await qa("login", "--role", role, "--path", "/login", "--user", `${user}@tornillo.test`, "--password-file", join(work, "pass.txt"));
    assert.match(r.out, /logged in and saved/);
  }
});

after(async () => {
  if (skip) return;
  await qa("stop", "--all");
  app?.kill();
  rmSync(work, { recursive: true, force: true });
});

test("init refuses write mode on a host that is not a test environment", { skip }, async () => {
  const r = await run("browser.mjs", ["init", "--url", "https://shop.example.com", "--mode", "write"]);
  assert.equal(r.code, 2);
  assert.match(r.out, /does not look like a test environment/);
  await qa("init", "--url", url);
});

test("a session shows the page with refs, saves, and never deletes or refunds", { skip }, async () => {
  const start = await qa("start", "--role", "admin", "--name", "t-admin");
  assert.match(start.out, /tag QA-\w{4}-1/);
  assert.match(start.out, /e\d+ link "Productos"/);

  const list = await qa("t-admin", "goto", "/productos");
  assert.match(list.out, /\[table · 10 rows · Nombre \| SKU/);
  const del = list.out.match(/(e\d+) button "Eliminar"/)[1];
  const blocked = await qa("t-admin", "click", del);
  assert.match(blocked.out, /blocked: DELETE \/api\/productos\/1 · a DELETE request/);

  await qa("t-admin", "goto", "/productos/nuevo");
  await qa("t-admin", "fill", "Nombre", "QA test sierra");
  await qa("t-admin", "fill", "SKU", "QA-T1");
  await qa("t-admin", "fill", "Precio", "3.5");
  await qa("t-admin", "fill", "Stock", "4");
  const saved = await qa("t-admin", "click", "button", "Guardar");
  assert.match(saved.out, /saved: POST \/api\/productos → 201 · id 24/);

  await qa("t-admin", "goto", "/pedidos/1001");
  const refund = await qa("t-admin", "click", "Reembolsar");
  assert.match(refund.out, /dialog confirm: "¿Reembolsar el pedido 1001/);
  assert.match(refund.out, /blocked: POST \/api\/pedidos\/1001\/reembolsar · "reembolsar"/);

  await qa("t-admin", "goto", "/productos");
  const ambiguous = await qa("t-admin", "click", "Editar");
  assert.equal(ambiguous.code, 1);
  assert.match(ambiguous.out, /FAILED: \d+ controls match "Editar"/);

  const report = await qa("report");
  assert.match(report.out, /Records created/);
  assert.match(report.out, /id 24 · "QA test sierra"/);
});

test("the map finds what each role reaches and should not", { skip }, async () => {
  const expected = join(work, "expected.json");
  writeFileSync(expected, JSON.stringify({ pages: { "/usuarios": ["admin"], "/ajustes": ["admin"], "/reportes": ["admin"], "*": ["admin", "cajero"] }, api: { "/api/reportes/*": ["admin"], "*": ["admin", "cajero"] } }));
  const r = await run("map.mjs", ["--expect", expected]);
  assert.equal(r.code, 0, r.out);
  const md = (await import("node:fs")).readFileSync(join(work, ".qa-crew", "map", "map.md"), "utf8");
  assert.match(md, /\| cajero \| `\/usuarios` \| admin \| the page opens \|/);
  assert.match(md, /\| cajero \| `\/api\/reportes\/ventas` \| admin \| 200, with data \|/);
  assert.match(md, /\| `\/ajustes` \| Ajustes \| menu \| denied \| login \|/);
});
