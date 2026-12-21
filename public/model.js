export const courses = ["LHV", "CMW", "Pharmacy"];
export const heads = [
  "Tuition",
  "Internal exam",
  "PNC registration",
  "NBB registration",
  "Board exam",
  "PNC card",
  "Matric verification",
  "Supplementary",
  "Supply exam",
  "Diploma",
  "Other",
];
export const steps = [
  "Pending",
  "Fee paid",
  "Applied",
  "Received",
  "Handed over",
];
export const defaults = {
  lock: true,
  reason: true,
  allowVoid: true,
  payrollLock: false,
};
export const money = (n) => "Rs. " + Number(n).toLocaleString("en-US");
export const day = (now = Date.now()) =>
  new Date(now + 18000000).toISOString().slice(0, 10);
export function advance(d, n) {
  const x = new Date(d + "T00:00:00Z"),
    v = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + n);
  x.setUTCDate(
    Math.min(
      v,
      new Date(
        Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    ),
  );
  return x.toISOString().slice(0, 10);
}
export const sum = (list, key = "amount") =>
  list.reduce((a, x) => a + x[key], 0);
export const active = (rows, kind) =>
  rows.filter((x) => x.kind === kind && !x.void);
export const due = (b, today = day()) =>
  b.schedule.filter((x) => x.date <= today).reduce((a, x) => a + x.left, 0);
export function books(rows) {
  const students = active(rows, "student"),
    payments = active(rows, "payment"),
    plans = active(rows, "plan");
  const studentsById = new Map(students.map((s) => [s.id, s]));
  const totals = new Map();
  for (const p of payments)
    totals.set(p.bill, (totals.get(p.bill) || 0) + p.amount);
  const bills = [
    ...students.map((s) => ({
      ...s,
      student: s.id,
      head: "Admission",
      amount: s.admission,
      year: s.admissionYear || s.year,
      count: s.admissionCount || 1,
      interval: s.admissionInterval || 1,
      note: "",
    })),
    ...plans,
  ].map((b) => {
    const paid = totals.get(b.id) || 0;
    let used = paid;
    const schedule = Array.from({ length: b.count }, (_, i) => {
      const amount =
          Math.floor(b.amount / b.count) + (i < b.amount % b.count ? 1 : 0),
        part = Math.min(used, amount);
      used -= part;
      return {
        date: advance(b.date, i * b.interval),
        amount,
        paid: part,
        left: amount - part,
      };
    });
    return {
      ...b,
      person: studentsById.get(b.student),
      paid,
      left: b.amount - paid,
      schedule,
    };
  });
  return {
    students,
    payments,
    bills,
    plans,
    expenses: active(rows, "expense"),
    salary: active(rows, "salary"),
    tracks: active(rows, "track"),
  };
}
export function summary(book, period = "", end = day()) {
  const inPeriod = (x) => x.date.startsWith(period);
  const received = sum(book.payments.filter(inPeriod)),
    salary = sum(book.salary.filter((x) => x.paid && inPeriod)),
    expenses = sum(book.expenses.filter(inPeriod));
  const pending = book.bills.filter((x) => due(x, end) > 0);
  return {
    received,
    salary,
    expenses,
    net: received - salary - expenses,
    dues: pending.reduce((n, b) => n + due(b, end), 0),
    owing: new Set(pending.map((b) => b.student)).size,
    students: book.students.filter((s) => s.status === "Active").length,
  };
}
export function snapshot(rows, end) {
  return rows.filter((x) => !x.date || x.date <= end);
}
