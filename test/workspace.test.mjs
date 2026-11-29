import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const browser = join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "qa-crew", "scripts", "browser.mjs");
const env = { ...process.env };
delete env.QA_CREW_DIR;
const run = (cwd, ...args) => {
  try {
    return execFileSync(process.execPath, [browser, ...args], { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    return String(error.stdout) + String(error.stderr);
  }
};

// Checking or listing in a folder must leave nothing behind: only init
// creates .qa-crew, and it ignores itself in git.
test("doctor, list and report leave no folder; init creates one that ignores itself", () => {
  const dir = mkdtempSync(join(tmpdir(), "qa-crew-ws-"));
  try {
    assert.match(run(dir, "doctor"), /App: none yet/);
    assert.match(run(dir, "list"), /No sessions/);
    assert.match(run(dir, "report"), /No sessions/);
    assert.match(run(dir, "login", "--role", "admin"), /No app yet/);
    assert.equal(existsSync(join(dir, ".qa-crew")), false);
    assert.match(run(dir, "init", "--url", "http://localhost:3000"), /Mode write/);
    assert.equal(readFileSync(join(dir, ".qa-crew", ".gitignore"), "utf8"), "*\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
