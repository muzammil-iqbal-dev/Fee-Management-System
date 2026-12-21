import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";
import { change } from "../rules.js";
import { books, day } from "../public/model.js";
test("Worker denies absent Access identity even if a role is supplied", async () => {
  const request = new Request("https://portal.example/api/login", {
    method: "POST",
    body: '{"role":"admin"}',
  });
  const env = {
    ACCESS_ISSUER: "https://test.cloudflareaccess.com",
    ACCESS_AUD: "test",
    ADMIN_EMAIL: "admin@example.com",
    ACCOUNTANT_EMAIL: "staff@example.com",
  };
  assert.equal((await worker.fetch(request, env)).status, 403);
});
test("Admission split and year promotion preserve original fee year", () => {
  const data = {
    kind: "student",
    name: "A",
    father: "B",
    roll: "X1",
    course: "LHV",
    batch: "26",
    year: "1",
    admission: 10001,
    admissionCount: 2,
    admissionInterval: 2,
    date: day(),
    status: "Active",
  };
  const s = change([], "accountant", { action: "add", data }).x;
  const next = change([s], "admin", {
    action: "edit",
    id: s.id,
    data: { ...data, year: "2" },
    reason: "Promoted",
  }).x;
  const bill = books([next]).bills[0];
  assert.equal(bill.year, "1");
  assert.deepEqual(
    bill.schedule.map((x) => x.amount),
    [5001, 5000],
  );
  assert.throws(() =>
    change([s], "accountant", {
      action: "edit",
      id: s.id,
      data: { ...data, roll: "X2" },
      reason: "Attempted reassignment",
    }),
  );
  assert.throws(() =>
    change([], "accountant", {
      action: "configure",
      id: "settings",
      data: { lock: false, reason: false, allowVoid: true, payrollLock: false },
    }),
  );
});
