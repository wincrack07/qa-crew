import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedRoles, build, outcome } from "../skills/qa-crew/scripts/map.mjs";

const rules = { "/users": ["admin"], "/reports*": ["admin", "manager"], "/products/:id/edit": ["admin", "manager"], "*": ["admin", "manager", "cashier"] };

test("the most specific pattern decides who may open a page", () => {
  assert.deepEqual(allowedRoles(rules, "/users"), ["admin"]);
  assert.deepEqual(allowedRoles(rules, "/reports/sales"), ["admin", "manager"]);
  assert.deepEqual(allowedRoles(rules, "/products/:id/edit"), ["admin", "manager"]);
  assert.deepEqual(allowedRoles(rules, "/products/17/edit"), ["admin", "manager"]);
  assert.deepEqual(allowedRoles(rules, "/orders"), ["admin", "manager", "cashier"]);
  assert.deepEqual(allowedRoles({ "/a": ["admin"] }, "/b"), []);
});

const visit = (over) => ({ url: "http://app.test/x", final: "http://app.test/x", status: 200, h1: "X", title: "X", text: "", password: false, ...over });

test("a visit is read as opens, login, denied, 404, error or sent away", () => {
  assert.equal(outcome(visit({})), "ok");
  assert.equal(outcome(visit({ password: true, final: "http://app.test/login" })), "login");
  assert.equal(outcome(visit({ status: 403 })), "denied");
  assert.equal(outcome(visit({ h1: "Sin permiso" })), "denied");
  assert.equal(outcome(visit({ status: 404 })), "missing");
  assert.equal(outcome(visit({ status: 500 })), "error");
  assert.equal(outcome(visit({ final: "http://app.test/" })), "redirect");
});

test("the report marks holes and blocks against the expected access", () => {
  const role = (outcomeName, inMenu = false) => ({ outcome: outcomeName, status: outcomeName === "ok" ? 200 : 403, inMenu, errors: [], http: [], controls: [], ms: 100 });
  const matrix = {
    "/users": { title: "Users", roles: { admin: role("ok", true), cashier: role("ok") } },
    "/reports": { title: "Reports", roles: { admin: role("ok", true), cashier: role("denied") } },
  };
  const api = { "/api/reports/sales": { path: "/api/reports/sales", kind: "api", roles: { admin: { status: 200, size: "7 items" }, cashier: { status: 200, size: "7 items" } } } };
  const crawls = [{ role: "admin", navTexts: new Set(), nav: new Set(), skipped: new Map(), truncated: false }, { role: "cashier", navTexts: new Set(), nav: new Set(), skipped: new Map(), truncated: false }];
  const expected = { pages: { "/users": ["admin"], "/reports*": ["admin"], "*": ["admin", "cashier"] }, api: { "/api/reports/*": ["admin"], "*": ["admin", "cashier"] } };
  const { md, json } = build({ cfg: { url: "http://app.test" }, roles: ["admin", "cashier"], crawls, matrix, api, expected });
  assert.deepEqual(json.holes.map((h) => `${h.role} ${h.pattern}`).sort(), ["cashier /api/reports/sales", "cashier /users"]);
  assert.equal(json.blocked.length, 0);
  assert.match(md, /by address · should not/);
  assert.match(md, /200 · 7 items · should not/);
});
