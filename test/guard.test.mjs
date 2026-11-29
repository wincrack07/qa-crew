import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, classifySocket, controlDanger, looksLikeTest, maskSecrets, patternOf, socketControl, tokens } from "../skills/qa-crew/scripts/lib.mjs";

const write = { mode: "write" };
const rule = (request, options = write) => classify(request, options)?.rule ?? null;

test("tokens split paths, camelCase and accents into words", () => {
  assert.deepEqual(tokens("/api/bulk-deleteProducts?x"), ["api", "bulk", "delete", "products", "x"]);
  assert.deepEqual(tokens("Eliminación_rápida"), ["eliminacion", "rapida"]);
});

test("every way of deleting is blocked, in any mode and with any flag", () => {
  const all = { mode: "write", allow: ["refund", "send", "void", "cancel", "reset", "revoke", "charge", "delete"] };
  assert.equal(rule({ method: "DELETE", url: "http://app.test/api/products/1" }, all), "never");
  assert.equal(rule({ method: "POST", url: "http://app.test/api/products/1/remove-image" }, all), "never");
  assert.equal(rule({ method: "POST", url: "http://app.test/api/deleteProduct" }, all), "never");
  assert.equal(rule({ method: "POST", url: "http://app.test/productos/1/eliminar" }, all), "never");
  assert.equal(rule({ method: "GET", url: "http://app.test/productos/1/borrar" }, all), "never");
  assert.equal(rule({ method: "POST", url: "http://app.test/products/1", body: "_method=delete&a=1" }, all), "never");
  assert.equal(rule({ method: "POST", url: "http://app.test/products/1", headers: { "x-http-method-override": "DELETE" } }, all), "never");
  assert.equal(rule({ method: "PATCH", url: "http://app.test/api/doc", body: JSON.stringify([{ op: "remove", path: "/a" }]) }, all), "never");
  assert.equal(rule({ method: "POST", url: "http://app.test/graphql", body: JSON.stringify({ query: "mutation Del($id: ID!) { deleteProduct(id: $id) { id } }" }) }, all), "never");
  assert.equal(rule({ method: "POST", url: "http://app.test/action", body: JSON.stringify({ intent: "delete", id: 4 }) }, all), "never");
  const firestore = "count=1&req0___data__=" + encodeURIComponent(JSON.stringify({ writes: [{ delete: "projects/p/databases/d/documents/a/1" }] }));
  assert.equal(rule({ method: "POST", url: "https://firestore.googleapis.com/google.firestore.v1.Firestore/Write/channel", body: firestore }, all), "never");
});

test("what people typed does not block a save", () => {
  assert.equal(rule({ method: "POST", url: "http://app.test/api/products", body: JSON.stringify({ name: "Remove stains spray", note: "delete later" }) }), null);
  assert.equal(rule({ method: "POST", url: "http://app.test/api/items", body: JSON.stringify({ items: [{ _destroy: false, name: "a" }] }) }), null);
  assert.equal(rule({ method: "GET", url: "http://app.test/dropdown-options" }), null);
  assert.equal(rule({ method: "POST", url: "http://app.test/api/drafts", body: JSON.stringify({ title: "Guardar borrador" }) }), null);
});

test("irreversible and outward actions are blocked unless their group is allowed", () => {
  const refund = { method: "POST", url: "http://app.test/api/pedidos/1/reembolsar" };
  assert.equal(classify(refund, write).group, "refund");
  assert.equal(rule(refund, { mode: "write", allow: ["refund"] }), null);
  assert.equal(rule({ method: "POST", url: "http://app.test/api/campaigns/3/send" }), "ask");
  assert.equal(rule({ method: "POST", url: "http://app.test/api/invoices/3/void" }), "ask");
  assert.equal(rule({ method: "POST", url: "http://app.test/api/orders/3/cancel" }), "ask");
  assert.equal(rule({ method: "POST", url: "http://app.test/api/sales", body: "{}" }, { mode: "write", block: ["sales"] }), "ask");
});

test("read mode lets only reading through", () => {
  const read = { mode: "read" };
  assert.equal(rule({ method: "GET", url: "https://app.example.com/orders" }, read), null);
  assert.equal(rule({ method: "POST", url: "https://app.example.com/api/orders", body: "{}" }, read), "read");
  assert.equal(rule({ method: "POST", url: "https://app.example.com/graphql", body: JSON.stringify({ query: "query { orders { id } }" }) }, read), null);
  assert.equal(rule({ method: "POST", url: "https://app.example.com/graphql", body: JSON.stringify({ query: "mutation { createOrder { id } }" }) }, read), "read");
});

test("logging out is blocked, so a session stays logged in", () => {
  assert.equal(rule({ method: "GET", url: "http://app.test/logout" }), "logout");
  assert.equal(rule({ method: "POST", url: "http://app.test/auth/sign-out" }), "logout");
  assert.equal(rule({ method: "GET", url: "http://app.test/salir" }), "logout");
});

test("an armed action blocks every save it causes", () => {
  assert.equal(rule({ method: "POST", url: "http://app.test/api/x", body: "{}" }, { mode: "write", armed: "a control with no name" }), "armed");
  assert.equal(rule({ method: "GET", url: "http://app.test/api/x" }, { mode: "write", armed: "a control with no name" }), null);
});

test("dangerous controls are recognized by name, icon and the dialog around them", () => {
  assert.match(controlDanger({ name: "Eliminar" }), /never deletes/);
  assert.match(controlDanger({ name: "", hints: "btn lucide lucide-trash-2" }), /trash/);
  assert.match(controlDanger({ name: "" }), /no name/);
  assert.match(controlDanger({ name: "Sí", dialog: "¿Borrar el producto Martillo?" }), /borrar/);
  assert.match(controlDanger({ name: "Reembolsar" }), /--allow refund/);
  assert.equal(controlDanger({ name: "Reembolsar" }, { allow: ["refund"] }), null);
  assert.equal(controlDanger({ name: "Guardar borrador", hints: "btn" }), null);
});

test("hosts that look like test environments get the write mode", () => {
  for (const url of ["http://localhost:3000", "http://127.0.0.1:8080", "http://192.168.1.20", "https://staging.shop.com", "https://app-preview.vercel.app", "http://tienda.test"]) assert.equal(looksLikeTest(url), true, url);
  for (const url of ["https://shop.com", "https://app.shop.com", "https://admin.example.org"]) assert.equal(looksLikeTest(url), false, url);
});

test("addresses become patterns", () => {
  assert.equal(patternOf("/productos/123/editar"), "/productos/:id/editar");
  assert.equal(patternOf("/u/550e8400-e29b-41d4-a716-446655440000"), "/u/:id");
  assert.equal(patternOf("/orders/ord8f3k2x9"), "/orders/:id");
  assert.equal(patternOf("/blog/my-first-post"), "/blog/my-first-post");
});

test("secrets are masked before they reach a log", () => {
  const out = maskSecrets('{"email":"a@example.com","password":"hunter2","card":"4242"}');
  assert.doesNotMatch(out, /hunter2|4242/);
  assert.match(out, /a@example.com/);
});

test("read mode lets out only the WebSocket messages that keep the socket open", () => {
  const read = { mode: "read" };
  const ws = "wss://shop.com/live/websocket?vsn=2.0.0";
  for (const message of [
    '[null,"12","phoenix","heartbeat",{}]',
    '["4","4","lv:phx-F1","phx_join",{"url":"https://shop.com/orders"}]',
    "2",
    "40",
    '{"command":"subscribe","identifier":"{\\"channel\\":\\"OrdersChannel\\"}"}',
    '{"event":"pusher:subscribe","data":{"channel":"orders"}}',
    '{"protocol":"json","version":1}\x1e',
    '{"type":6}\x1e',
    '{"type":"connection_init","payload":{}}',
    '{"id":"1","type":"subscribe","payload":{"query":"subscription { orderAdded { id } }"}}',
    '{"id":"1","type":"complete"}',
    "SUBSCRIBE\nid:sub-0\ndestination:/topic/orders\n\n\0",
    "\n",
  ]) assert.equal(classifySocket(ws, message, read), null, message);
  for (const message of [
    '["4","9","lv:phx-F1","event",{"type":"form","event":"save","value":"name=Martillo"}]',
    '42["order:update",{"id":7,"status":"paid"}]',
    '{"command":"message","identifier":"{}","data":"{\\"action\\":\\"approve\\"}"}',
    '{"id":"2","type":"subscribe","payload":{"query":"mutation { updateOrder(id: 7) { id } }"}}',
    '{"type":1,"target":"SaveOrder","arguments":[7]}\x1e',
    '{"action":"complete","order":7}',
    "SEND\ndestination:/app/orders\n\n{}\0",
  ]) assert.equal(classifySocket(ws, message, read)?.rule, "read", message);
  assert.match(classifySocket(ws, Buffer.from([1, 2, 3]), read).why, /binary/);
});

test("WebSocket messages follow the same rules as requests", () => {
  const ws = "ws://localhost:4000/socket";
  assert.equal(classifySocket(ws, '["4","9","lv:1","event",{"type":"click","event":"save"}]', write), null);
  assert.equal(classifySocket(ws, '["4","9","lv:1","event",{"type":"click","event":"delete"}]', write).rule, "never");
  assert.equal(classifySocket(ws, '["4","9","lv:1","event",{"type":"click","event":"delete"}]', { mode: "read" }).rule, "never");
  assert.equal(classifySocket(ws, '{"action":"refund","order":7}', write).rule, "ask");
  assert.equal(classifySocket(ws, '[null,"12","phoenix","heartbeat",{}]', { ...write, armed: "a Delete button" }), null);
  assert.equal(classifySocket(ws, '42["save",{}]', { ...write, armed: "a Delete button" }).rule, "armed");
  assert.equal(socketControl(Buffer.from("2")), false);
});
