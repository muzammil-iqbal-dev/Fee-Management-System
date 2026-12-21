// Run after npm ci. This checks the actual local D1 binding, including SQL triggers.
import { Miniflare,convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";
import { api } from "../api.js";
import assert from "node:assert/strict";
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: 'export default { fetch(){return new Response("local")} }',
  d1Databases: ["DB"],
  compatibilityDate: "2026-01-01",
}));
try {
  const DB = await mf.getD1Database("DB");
  const sql = readFileSync("migrations/0001.sql", "utf8");
  for (const s of sql.split(/;\s*(?=CREATE |$)/))
    if (s.trim()) await DB.prepare(s.trim()).run();
  const env = {
    DB,
    ADMIN_PIN: "943280",
    ACCOUNTANT_PIN: "916456",
    PEPPER: crypto.randomUUID(),
  };
  let cookie = "";
  async function send(path, data) {
    const origin = "https://localhost";
    const res = await api(
      new Request(origin + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers: { cookie, origin, "content-type": "application/json" },
        body: data ? JSON.stringify(data) : undefined,
      }),
      env,
      "admin",
    );
    const out = await res.json();
    assert.equal(res.status, 200, JSON.stringify(out));
    if (res.headers.has("Set-Cookie"))
      cookie = res.headers.get("Set-Cookie").split(";")[0];
    return out;
  }
  await send("login", { role: "admin", pin: env.ADMIN_PIN });
  const { item } = await send("change", {
    version: 0,
    nonce: crypto.randomUUID(),
    action: "add",
    data: {
      kind: "student",
      roll: "Demo",
      name: "Example",
      father: "Test",
      year: "1",
      batch: "2026",
      course: "CMW",
      admission: 11000,
      date: "2026-01-01",
      status: "Active",
    },
  });
  await send("change", {
    version: 1,
    nonce: crypto.randomUUID(),
    action: "add",
    data: {
      kind: "payment",
      bill: item.id,
      date: "2026-01-01",
      amount: 999,
      method: "Cash",
    },
  });
  assert.equal((await send("state")).rows.length, 2);
  assert.equal((await send("audit")).events.length, 2);
  console.log("D1 payment and audit passed");
} finally {
  await mf.dispose();
}
