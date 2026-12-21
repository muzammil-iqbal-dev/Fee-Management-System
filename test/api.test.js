import test from "node:test";
import assert from "node:assert/strict";
import { api, monthly } from "../api.js";
import { database } from "../sqlite.js";
import { books, day, advance, summary } from "../public/model.js";
function fixture() {
  const env = {
    DB: database(),
    ADMIN_PIN: "134590",
    ACCOUNTANT_PIN: "298752",
    PEPPER: crypto.randomUUID(),
  };
  const origin = "https://example.test";
  async function request(
    path,
    body,
    token = "",
    identity = null,
    site = origin,
  ) {
    const reply = await api(
      new Request(origin + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          cookie: token,
          origin: site,
          "content-type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
      env,
      identity,
    );
    return {
      code: reply.status,
      token: reply.headers.get("Set-Cookie")?.split(";")[0],
      ...(await reply.json()),
    };
  }
  const login = async (role = "admin") =>
    (await request("login", { role, pin: env[role.toUpperCase() + "_PIN"] }))
      .token;
  const send = (
    token,
    version,
    data,
    action = "add",
    id,
    reason = "Test correction",
  ) =>
    request(
      "change",
      { action, id, reason, data, version, nonce: crypto.randomUUID() },
      token,
    );
  return { env, request, login, send };
}
const student = {
  kind: "student",
  name: "Test",
  father: "Example",
  roll: "TEST-01",
  course: "CMW",
  batch: "2025-27",
  year: "1",
  date: "2025-01-01",
  admission: 5000,
  status: "Active",
};
test("Access identity, CSRF, rate limit, logout and revocation", async () => {
  const { request, login, send } = fixture();
  const d = { role: "admin", pin: "134590" };
  assert.equal((await request("login", d, "", "accountant")).code, 403);
  assert.equal(
    (await request("login", d, "", null, "https://wrong.site")).code,
    403,
  );
  const a = await login(),
    c = await login("accountant");
  assert.ok(a && c);
  assert.equal((await request("audit", null, c)).code, 403);
  assert.equal(
    (await send(c, 0, { enabled: false }, "access", "access-accountant")).code,
    403,
  );
  assert.equal(
    (await send(a, 0, { enabled: false }, "access", "access-accountant")).code,
    200,
  );
  assert.equal((await request("state", null, c)).code, 401);
  assert.equal(
    (
      await send(
        a,
        1,
        { enabled: true, pin: "439283" },
        "access",
        "access-accountant",
      )
    ).code,
    200,
  );
  assert.equal(
    (await request("login", { role: "accountant", pin: "439283" })).code,
    200,
  );
  await request("logout", {}, a);
  assert.equal((await request("state", null, a)).code, 401);
  for (let i = 0; i < 5; i++)
    assert.equal(
      (await request("login", { role: "admin", pin: "000000" })).code,
      401,
    );
  assert.equal((await request("login", d)).code, 429);
});
test("Concurrent payments, overpayment, reason, audit, void, restore and lock", async () => {
  const { request, env, login, send } = fixture(),
    c = await login("accountant"),
    a = await login();
  const s = (await send(c, 0, student)).item;
  const pay = {
    kind: "payment",
    bill: s.id,
    amount: 4000,
    method: "Cash",
    date: day(),
  };
  const result = await Promise.all([send(c, 1, pay), send(a, 1, pay)]);
  assert.deepEqual(result.map((x) => x.code).sort(), [200, 409]);
  const p = result.find((x) => x.item).item;
  assert.equal((await send(c, 2, pay)).code, 400);
  assert.equal((await send(c, 2, pay, "edit", p.id, "")).code, 400);
  assert.equal(
    (await send(c, 2, { ...pay, amount: 3000 }, "edit", p.id)).code,
    200,
  );
  assert.equal((await send(c, 3, {}, "void", p.id)).code, 200);
  assert.equal((await request("state", null, c)).rows.length, 1);
  assert.equal((await send(c, 4, {}, "restore", p.id)).code, 403);
  assert.equal((await send(a, 4, {}, "restore", p.id)).code, 200);
  const log = (await request("audit", null, a)).events;
  assert.equal(log[2].prior.amount, 4000);
  assert.equal(log[2].current.amount, 3000);
  assert.throws(() => env.DB.raw.exec("DELETE FROM journal"));
  assert.throws(() => env.DB.raw.exec("UPDATE journal SET reason=NULL"));
  const now = Date.now;
  try {
    Date.now = () => now() + 90000000;
    const next = await login("accountant");
    assert.equal((await send(next, 5, {}, "void", p.id)).code, 403);
  } finally {
    Date.now = now;
  }
});
test("Installments preserve rupees, no duplicate tuition, diploma clearance, payroll, monthly Brevo", async () => {
  const { request, env, login, send } = fixture(),
    a = await login();
  const s = (await send(a, 0, { ...student, admission: 0, status: "Passed" }))
    .item;
  const plan = {
    kind: "plan",
    student: s.id,
    amount: 90001,
    head: "Tuition",
    year: "1",
    date: "2025-01-31",
    count: 3,
    interval: 3,
  };
  const bill = (await send(a, 1, plan)).item;
  assert.equal((await send(a, 2, plan)).code, 409);
  const track = {
    kind: "track",
    type: "Diploma",
    student: s.id,
    date: day(),
    state: "Handed over",
  };
  assert.equal((await send(a, 2, track)).code, 400);
  await send(a, 2, {
    kind: "payment",
    amount: 90001,
    bill: bill.id,
    date: day(),
    method: "Bank",
  });
  assert.equal((await send(a, 3, track)).code, 200);
  await send(a, 4, {
    kind: "expense",
    amount: 900,
    date: day(),
    name: "Power",
  });
  await send(a, 5, {
    kind: "salary",
    name: "Teacher",
    position: "Instructor",
    month: day().slice(0, 7),
    base: 60000,
    cut: 5000,
    paid: true,
    date: day(),
  });
  const b = books((await request("state", null, a)).rows);
  assert.equal(summary(b).net, 34101);
  assert.deepEqual(
    b.bills[1].schedule.map((p) => p.amount),
    [30001, 30000, 30000],
  );
  assert.equal(b.bills[1].schedule[1].date, "2025-04-30");
  const future = Date.parse(advance(day(), 1));
  Object.assign(env, {
    ADMIN_EMAIL: "admin@example.com",
    BREVO_KEY: "example",
    REPORT_FROM: "sender@example.com",
  });
  let count = 0;
  const mail = async (url, init) => {
    assert.match(JSON.parse(init.body).textContent, /34,101/);
    count++;
    return { ok: true };
  };
  await monthly(env, future, mail);
  await monthly(env, future, mail);
  assert.equal(count, 1);
});
