import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const skill = readFileSync(join(here, "..", "skills", "qa-crew", "SKILL.md"), "utf8");

// Strict YAML parsers, like the one in `npx skills`, reject a plain value that holds ": " or " #",
// and then the skill does not install or load. Claude Code is lenient, so this does not show there.
test("every plain value in the SKILL.md header is valid YAML", () => {
  const header = skill.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(header, "SKILL.md starts with a --- header");
  for (const line of header[1].split("\n")) {
    const pair = line.match(/^\s*([\w-]+):\s+(.+)$/);
    if (!pair || /^["'|>]/.test(pair[2])) continue;
    assert.doesNotMatch(pair[2], /: /, `"${pair[1]}" holds ": ", which ends a plain YAML value`);
    assert.doesNotMatch(pair[2], / #/, `"${pair[1]}" holds " #", which starts a YAML comment`);
  }
});

// The Agent Skills spec caps the description at 1024 characters, and Codex skips a skill that goes over.
test("the description fits in 1024 characters", () => {
  const description = skill.match(/^description: (.*)$/m)?.[1] ?? "";
  assert.ok(description.length > 0, "SKILL.md has a description");
  assert.ok([...description].length <= 1024, `the description is ${[...description].length} characters`);
});
