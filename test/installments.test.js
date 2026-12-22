import test from "node:test";
import assert from "node:assert/strict";
import {
  books,
  feeStatus,
  installmentStatus,
  paymentPreview,
  due,
} from "../public/model.js";

const student = {
  kind: "student",
  id: "student",
  admission: 20000,
  admissionCount: 24,
  admissionInterval: 1,
  date: "2026-12-22",
};
const receipt = (amount, actor = "admin") => ({
  kind: "payment",
  bill: student.id,
  actor,
  amount,
});
const bill = (...payments) => books([student, ...payments]).bills[0];

test("Both roles count, advance payments clear months across calendar years", () => {
  const b = bill(receipt(834, "accountant"), receipt(834), receipt(834));
  assert.equal(b.left, 17498);
  assert.equal(due(b, student.date), 0);
  assert.equal(feeStatus(b, student.date), "Up to Date");
  assert.deepEqual(
    b.schedule.filter((p) => !p.left).map((p) => p.date),
    ["2026-12-22", "2027-01-22", "2027-02-22"],
  );
  assert.equal(installmentStatus(b.schedule[3], student.date), "Unpaid");
  assert.equal(feeStatus(b, "2027-03-22"), "Due Today");
  assert.equal(feeStatus(b, "2027-03-23"), "Overdue");
  assert.equal(feeStatus(bill(receipt(20000)), student.date), "Fully Paid");
});

test("Partial, overdue and cancelled payments follow the same open balance", () => {
  const b = bill(receipt(500), { ...receipt(334), void: true });
  assert.equal(feeStatus(b, student.date), "Partial");
  assert.equal(feeStatus(b, "2026-12-23"), "Overdue");
  assert.equal(installmentStatus(b.schedule[0], "2026-12-23"), "Overdue");
  assert.equal(due(b, student.date), 334);
  const preview = paymentPreview(b.schedule, 500);
  assert.deepEqual(preview, [
    { date: "2026-12-22", paid: 334, left: 0 },
    { date: "2027-01-22", paid: 166, left: 668 },
  ]);
  const after = bill(receipt(500), receipt(500));
  assert.equal(feeStatus(after, student.date), "Up to Date");
  assert.equal(installmentStatus(after.schedule[1], student.date), "Partial");
  assert.equal(after.schedule[1].left, preview[1].left);
});

test("A non-monthly plan shows only scheduled months and correct rounding", () => {
  const plan = {
    id: "plan",
    kind: "plan",
    student: student.id,
    date: "2026-11-30",
    amount: 1000,
    count: 3,
    interval: 3,
  };
  const b = books([student, plan, { ...receipt(334), bill: "plan" }]).bills[1];
  assert.equal(feeStatus(b, "2027-01-01"), "Up to Date");
  assert.deepEqual(paymentPreview(b.schedule, 666), [
    { date: "2027-02-28", paid: 333, left: 0 },
    { date: "2027-05-30", paid: 333, left: 0 },
  ]);
});
