import test from "node:test";
import assert from "node:assert/strict";
import {
  books,
  dailyCollections,
  paymentBalances,
  recordStudent,
} from "../public/model.js";

const date = "2026-09-01";
const s = { kind: "student", id: "s", admission: 20000, opening: 1000, date };
const f = {
  kind: "plan",
  id: "f",
  student: s.id,
  head: "Tuition",
  amount: 12000,
  opening: 2000,
  count: 3,
  interval: 1,
  date,
};
const p = {
  kind: "payment",
  id: "p",
  bill: s.id,
  date,
  amount: 5000,
  method: "Cash",
  collector: "accountant",
  created: date + "T05:00Z",
};
const q = {
  ...p,
  id: "q",
  bill: f.id,
  amount: 4000,
  method: "Bank",
  collector: "admin",
  created: date + "T06:00Z",
};

test("Daily collections groups admission and tuition, excluding opening balances and cancelled payments", () => {
  const book = books([s, f, p, q, { ...q, id: "r", void: true }]);
  const daily = dailyCollections(book, date, date);
  assert.equal(daily.length, 1);
  assert.deepEqual(daily[0], {
    person: s,
    total: 32000,
    paid: 12000,
    received: 9000,
    left: 20000,
    due: 14000,
    receipts: [
      { p: q, head: "Tuition" },
      { p, head: "Admission" },
    ],
  });
  assert.deepEqual(dailyCollections(book, "2026-09-02"), []);
  assert.equal(dailyCollections(book, date, "2026-11-30")[0].due, 20000);
});
test("Payment history uses each student's balances at each journal entry, including changes and reversals", () => {
  const records = new Map(),
    events = [];
  const lookup = (id) => records.get(id);
  const edit = { ...p, actor: "admin", amount: 3000 };
  for (const current of [
    s,
    f,
    p,
    q,
    edit,
    { ...q, void: true },
    q,
    { ...f, id: "other", amount: 7000, opening: 0 },
    { ...s, id: "second" },
    { ...p, id: "another", bill: "second" },
  ]) {
    events.unshift({
      seq: events.length + 1,
      current,
      prior: lookup(current.id),
    });
    records.set(current.id, current);
  }
  const book = books([...records.values()]);
  assert.equal(recordStudent(q, lookup), s);
  assert.equal(recordStudent(p, lookup), s);
  assert.equal(recordStudent({ kind: "track", student: s.id }, lookup), s);
  assert.equal(recordStudent({ kind: "expense" }, lookup), undefined);
  assert.deepEqual(
    paymentBalances(book, events, lookup),
    new Map([
      [3, { before: 29000, after: 24000 }],
      [4, { before: 24000, after: 20000 }],
      [5, { before: 20000, after: 22000 }],
      [6, { before: 22000, after: 26000 }],
      [7, { before: 26000, after: 22000 }],
      [10, { before: 19000, after: 14000 }],
    ]),
  );
  assert.deepEqual(paymentBalances(book, events.slice(0, 6), lookup).get(5), {
    before: 20000,
    after: 22000,
  });
  const [first, second] = dailyCollections(book, date, date);
  assert.equal(first.received, 7000);
  assert.equal(first.left, 29000);
  assert.equal(second.received, 5000);
});
