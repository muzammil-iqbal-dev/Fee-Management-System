import test from "node:test";
import assert from "node:assert/strict";
import { api, monthly } from "../api.js";
import { database } from "../sqlite.js";
import { categoryRate, books, day, advance, summary } from "../public/model.js";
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
    REPORT_TO: "owner@example.com",
    REPORT_FROM: "sender@example.com",
  });
  let count = 0;
  const mail = async (url, init) => {
    assert.match(JSON.parse(init.body).textContent, /34,101/);
    const message = JSON.parse(init.body);
    assert.deepEqual(message.to, [{ email: "owner@example.com" }]);
    assert.equal(
      Buffer.from(message.attachment[0].content, "base64").toString(
        "ascii",
        0,
        5,
      ),
      "%PDF-",
    );
    count++;
    return { ok: true };
  };
  await monthly(env, future, mail);
  await monthly(env, future, mail);
  assert.equal(count, 1);
});

test("Batch admissions are atomic and opening credit stays outside cash flow", async () => {
  const { send, login, request, env } = fixture(),
    token = await login("accountant");
  const s = {
    ...student,
    opening: 2000,
    tuition: 14000,
    discount: 2000,
    count: 3,
    tuitionPaid: 5000,
    board: 500,
    exam: 100,
  };
  const enroll = (...students) => send(token, 0, { students }, "enroll");
  assert.equal((await enroll(s, s)).code, 409);
  assert.equal(
    (await enroll(s, { ...s, roll: "X", tuitionPaid: 15000 })).code,
    400,
  );
  assert.equal(env.DB.raw.prepare("SELECT count(*) n FROM journal").get().n, 0);
  assert.equal((await enroll(s, { ...s, roll: "other" })).code, 200);
  const state = await request("state", null, token),
    book = books(state.rows);
  assert.equal(state.version, 8);
  assert.equal(book.students.length, 2);
  assert.equal(
    book.bills.find((b) => b.head === "Tuition").schedule[1].left,
    3000,
  );
  assert.equal(summary(book).received, 0);
  assert.equal(book.bills[0].left, 3000);
  assert.equal((await enroll({ ...s, roll: "third" })).code, 409);
  assert.equal(
    (
      await send(token, 8, {
        kind: "tariff",
        course: "LHV",
        admission: 1,
        tuition: 0,
        board: 0,
        exam: 0,
      })
    ).code,
    403,
  );
});
test("Selected months stay paid across reload, cancellation and restoration", async () => {
  const { send, login, request } = fixture(),
    t = await login();
  const s = (
    await send(t, 0, { ...student, admission: 12000, admissionCount: 3 })
  ).item;
  const pay = {
    kind: "payment",
    date: day(),
    method: "Cash",
    amount: 4000,
    bill: s.id,
    target: "2025-03-01",
  };
  const payment = (await send(t, 1, pay)).item;
  const paid = async () =>
    books((await request("state", null, t)).rows).bills[0].schedule.map(
      (x) => x.paid,
    );
  assert.deepEqual(await paid(), [0, 0, 4000]);
  assert.equal((await send(t, 2, pay)).code, 400);
  assert.equal(
    (await send(t, 2, { ...pay, target: "auto", amount: 5000 })).code,
    200,
  );
  assert.deepEqual(await paid(), [4000, 1000, 4000]);
  assert.equal((await send(t, 3, {}, "void", payment.id)).code, 200);
  assert.deepEqual(await paid(), [4000, 1000, 0]);
  assert.equal((await send(t, 4, {}, "restore", payment.id)).code, 200);
  assert.deepEqual(await paid(), [4000, 1000, 4000]);
  assert.equal(
    (await send(t, 5, { ...s, date: "2025-02-01" }, "edit", s.id)).code,
    400,
  );
});
test("Bill edit scopes, audit and cash closing use actual payments", async () => {
  const { send, login, request } = fixture(),
    t = await login();
  const cat = (
    await send(t, 0, { kind: "category", name: "Electricity", amount: 50000 })
  ).item;
  const expense = (
    await send(t, 1, {
      kind: "expense",
      category: cat.id,
      name: cat.name,
      date: "2025-01-02",
      method: "Cash",
      amount: 50000,
    })
  ).item;
  const edit = (version, amount, scope) =>
    send(t, version, { scope, amount, month: "2025-01" }, "bill", cat.id);
  assert.equal((await edit(2, 5000, "month")).code, 200);
  const state = async () => (await request("state", null, t)).rows;
  const get = async (id) => (await state()).find((x) => x.id === id);
  assert.equal((await get(expense.id)).amount, 5000);
  assert.equal(categoryRate(await get(cat.id), "2025-02"), 50000);
  assert.equal((await edit(3, 6000, "future")).code, 200);
  assert.equal(categoryRate(await get(cat.id), "2025-02"), 6000);
  assert.equal((await get(expense.id)).amount, 5000);
  assert.equal((await edit(4, 4000, "both")).code, 200);
  assert.equal(categoryRate(await get(cat.id), "2025-01"), 4000);
  assert.equal(categoryRate(await get(cat.id), "2025-02"), 4000);
  assert.equal(categoryRate(await get(cat.id), "2024-12"), 50000);
  assert.equal((await get(expense.id)).amount, 4000);
  const log = (await request("audit", null, t)).events;
  assert.equal(log[0].seq, 6);
  assert.equal(log[1].prior.amount, 5000);
  const close = {
    kind: "closing",
    date: "2025-01-02",
    opening: 10000,
    counted: 6000,
  };
  assert.equal((await send(t, 6, { ...close, counted: 4500 })).code, 400);
  assert.equal((await send(t, 6, close)).item.expected, 6000);
  assert.equal((await send(t, 7, close)).code, 409);
});

test("Backup requests are admin only, backup failure never rolls back a paid receipt", async () => {
  const { env, request, login, send } = fixture();
  const t = await login(),
    accountant = await login("accountant");
  const s = (await send(t, 0, student)).item;
  assert.equal((await request("backup", {}, t)).code, 404);
  env.localBackups = { status: () => ({ failed: true }), save: () => null };
  assert.equal((await request("backup", {}, accountant)).code, 403);
  assert.equal((await request("state", null, accountant)).backup, undefined);
  assert.equal((await request("backup", {}, t)).code, 503);
  const paid = await send(accountant, 1, {
    kind: "payment",
    bill: s.id,
    amount: 1000,
    date: day(),
    method: "Cash",
  });
  assert.equal(paid.code, 200);
  assert.equal(paid.backupFailed, true);
  const state = await request("state", null, t);
  assert.equal(state.backup.failed, true);
  assert.equal(books(state.rows).bills[0].left, 4000);
});

test("A restored academic session is Admin-only and cannot issue new receipts or change entries", async () => {
  const { env, request, login, send } = fixture();
  env.archiveBatch = "Sep 2026–28";
  const t = await login();
  assert.equal(
    (await request("login", { role: "accountant", pin: env.ACCOUNTANT_PIN }))
      .code,
    403,
  );
  assert.equal(
    (await request("state", null, t)).archiveBatch,
    env.archiveBatch,
  );
  assert.equal((await send(t, 0, student)).code, 403);
  assert.equal((await request("state", null, t)).version, 0);
});

test("Report privacy, month boundary and retry after a rejected delivery", async () => {
  const { env, login, send, request } = fixture();
  const t = await login(),
    clerk = await login("accountant");
  const { reportData } = await import("../report.js");
  const date = day(),
    month = date.slice(0, 7),
    now = Date.parse(advance(month + "-01", 1) + "T04:00:00Z");
  const s = (await send(t, 0, { ...student, opening: 1000 })).item;
  const pay = {
    kind: "payment",
    bill: s.id,
    date,
    method: "Cash",
    amount: 2000,
  };
  const p = (await send(clerk, 1, pay)).item;
  await send(t, 2, { ...pay, amount: 1500 }, "edit", p.id);
  const data = await reportData(env.DB, month);
  assert.equal(data.pays[0].collector, "accountant");
  assert.equal(data.m.received, 1500);
  assert.equal(data.groups[0].paid, 2500);
  assert.equal(
    (await reportData(env.DB, advance(month + "-01", -1).slice(0, 7))).students
      .length,
    0,
  );
  assert.equal((await request("report?month=" + month, null, clerk)).code, 403);
  Object.assign(env, {
    BREVO_KEY: "test",
    REPORT_TO: "office@example.org",
    REPORT_FROM: "from@example.org",
  });
  await assert.rejects(
    monthly(env, now, async () => new Response("{}", { status: 503 })),
    /Brevo declined/,
  );
  assert.equal(env.DB.raw.prepare("SELECT count(*) AS n FROM mail").get().n, 0);
  assert.equal(
    await monthly(env, now, async () => Response.json({ messageId: "test" })),
    true,
  );
  assert.equal(
    await monthly(env, now, async () => assert.fail("repeat")),
    false,
  );
});
