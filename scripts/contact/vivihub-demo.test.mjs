// Run: npm run test:contact
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { POST } from "../../app/api/vivihub-demo/route.ts";
import { deliveries, outcomes, resetSender } from "./mock-resend.mjs";

const demo = {
  name: "Test Lead", facility: "Example Care Center", email: "lead@example.com", phone: "801-555-0100",
  role: "Other", count: "2–5", note: "Private note.\nSecond line.", hp: ""
};
const keys = ["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_NOTIFY", "VERCEL_ENV", "VIVIHUB_DEMO_NOTIFY"];
let saved, logged, ip = 0;

beforeEach(() => {
  saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];
  process.env.RESEND_API_KEY = "re_test_stub_only";
  process.env.EMAIL_FROM = '"Rapid Studios <noreply@mail.example.com>"';
  process.env.VERCEL_ENV = "production";
  resetSender();
  logged = [];
  mock.method(console, "error", (...args) => logged.push(args));
});
afterEach(() => {
  const text = JSON.stringify(logged);
  for (const v of [demo.name, demo.facility, demo.email, demo.phone, "Private note"]) assert.equal(text.includes(v), false);
  for (const k of keys) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  mock.restoreAll();
});

const submit = (payload = demo, from = `198.51.100.${++ip}`) => POST(new Request("http://localhost/api/vivihub-demo", {
  method: "POST", headers: { "x-forwarded-for": from }, body: typeof payload === "string" ? payload : JSON.stringify(payload)
}));
const accepted = () => outcomes.push({ data: { id: "ok" }, error: null });

test("the live site emails ViviHub, with replies going to the person who asked", async () => {
  accepted();
  const response = await submit();
  assert.equal(response.status, 200);
  assert.equal(deliveries.length, 1);
  const [mail] = deliveries;
  assert.equal(mail.to, "info@myvivihub.com");
  assert.equal(mail.replyTo, demo.email);
  assert.equal(mail.from, "ViviHub website <noreply@mail.example.com>");
  for (const v of [demo.name, demo.facility, demo.phone, demo.count, "Second line."]) assert.ok(mail.text.includes(v), v);
});

test("previews and local runs never email ViviHub", async () => {
  for (const env of ["preview", "development", undefined]) {
    if (env) process.env.VERCEL_ENV = env; else delete process.env.VERCEL_ENV;
    accepted();
    assert.equal((await submit()).status, 200);
    assert.equal(deliveries.at(-1).to, "hello@rapidstudios.dev");
  }
});

test("a request that was not accepted is never reported as sent", async () => {
  for (const outcome of [{ data: null, error: { message: demo.email } }, { data: null, error: null }, new Error(demo.name)]) {
    outcomes.push(outcome);
    const response = await submit();
    assert.equal(response.status, 503);
    assert.equal((await response.json()).success, undefined);
  }
  delete process.env.RESEND_API_KEY;
  assert.equal((await submit()).status, 503);
});

test("missing or malformed details are refused before any email", async () => {
  for (const bad of [{ ...demo, name: " " }, { ...demo, facility: "" }, { ...demo, email: "nope" }, { ...demo, email: "a@b.co,c@d.co" }, { ...demo, name: { a: 1 } }]) {
    assert.equal((await submit(bad)).status, 400);
  }
  for (const raw of ["not json", "null", "[]", JSON.stringify({ ...demo, note: "x".repeat(11000) })]) assert.equal((await submit(raw)).status, 400);
  assert.equal(deliveries.length, 0);
});

test("a filled hidden field is dropped quietly", async () => {
  assert.equal((await submit({ ...demo, hp: "spam" })).status, 200);
  assert.equal(deliveries.length, 0);
});

test("line breaks in a one-line field cannot add lines or headers", async () => {
  accepted();
  await submit({ ...demo, facility: "Example\r\nBcc: x@example.com" });
  assert.equal(deliveries[0].subject, "Demo request: Example Bcc: x@example.com");
});

test("a fourth request within a minute from one address is refused", async () => {
  for (let i = 0; i < 3; i++) { accepted(); assert.equal((await submit(demo, "203.0.113.9")).status, 200); }
  assert.equal((await submit(demo, "203.0.113.9")).status, 429);
});
