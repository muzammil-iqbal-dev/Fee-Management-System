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
export function installmentStatus(part, today = day()) {
  if (!part.left) return "Paid";
  if (part.date < today) return "Overdue";
  if (part.paid) return "Partial";
  return part.date === today ? "Due Today" : "Unpaid";
}
export function feeStatus(bill, today = day()) {
  const next = bill.schedule.find((part) => part.left);
  if (!next) return "Fully Paid";
  if (next.date > today && bill.schedule.length > 1) return "Up to Date";
  return installmentStatus(next, today);
}
// Preview the same oldest-first allocation used by the ledger.
export function paymentPreview(schedule, amount) {
  const applied = [];
  for (const part of schedule) {
    if (amount <= 0) break;
    if (!part.left) continue;
    const paid = Math.min(amount, part.left);
    applied.push({ date: part.date, paid, left: part.left - paid });
    amount -= paid;
  }
  return applied;
}
export function chargeSchedule(b, payments) {
  // Old receipts were pooled. Freeze the month allocation on new receipts only.
  let pooled = (b.opening || 0) + sum(payments.filter((p) => !p.parts));
  const fixed = new Map();
  for (const p of payments)
    for (const part of p.parts || [])
      fixed.set(part.date, (fixed.get(part.date) || 0) + part.paid);
  return Array.from({ length: b.count }, (_, i) => {
    const date = advance(b.date, i * b.interval);
    const amount =
      Math.floor(b.amount / b.count) + Number(i < b.amount % b.count);
    const applied = Math.min(pooled, amount);
    pooled -= applied;
    const paid = applied + (fixed.get(date) || 0);
    return { date, amount, paid, left: amount - paid };
  });
}

export function categoryRate(category, month) {
  const rates = category.rates || {};
  const key = Object.keys(rates)
    .filter((k) => k <= month)
    .sort()
    .at(-1);
  return key ? rates[key] : category.amount;
}

export function deskTotals(book, date) {
  const pays = book.payments.filter((p) => p.date.startsWith(date));
  const spent = [...book.expenses, ...book.salary.filter((p) => p.paid)].filter(
    (p) => p.date.startsWith(date),
  );
  const cash = sum(pays.filter((p) => p.method === "Cash")),
    out = sum(spent.filter((p) => p.method === "Cash"));
  return {
    pays,
    spent,
    cash,
    bank: sum(pays) - cash,
    out,
    balance: cash - out,
    income: sum(pays),
    expenses: sum(spent),
    net: sum(pays) - sum(spent),
    unknown: spent.filter((p) => !p.method),
  };
}

export function books(rows) {
  const students = active(rows, "student"),
    payments = active(rows, "payment"),
    plans = active(rows, "plan");
  const studentsById = new Map(students.map((s) => [s.id, s]));
  const grouped = new Map();
  for (const p of payments) {
    if (!grouped.has(p.bill)) grouped.set(p.bill, []);
    grouped.get(p.bill).push(p);
  }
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
    const receipts = grouped.get(b.id) || [];
    const paid = (b.opening || 0) + sum(receipts);
    const schedule = chargeSchedule(b, receipts);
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
    closings: active(rows, "closing"),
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

// Student, plan and payment ownership cannot be reassigned after creation.
export function recordStudent(x, lookup) {
  if (!x) return;
  if (x.kind === "student") return x;
  if (x.kind === "payment") return recordStudent(lookup(x.bill), lookup);
  if (x.kind === "plan" || x.kind === "track") return lookup(x.student);
}

// Walk a contiguous, newest-first slice of the journal back from the current
// ledger. Unloaded older entries are already included in each starting total.
export function paymentBalances(book, events, lookup) {
  const totals = new Map(),
    result = new Map();
  for (const bill of book.bills)
    totals.set(bill.student, (totals.get(bill.student) || 0) + bill.left);
  function contribution(x) {
    if (!x || x.void) return 0;
    if (x.kind === "payment") return -x.amount;
    if (x.kind === "student") return x.admission - (x.opening || 0);
    if (x.kind === "plan") return x.amount - (x.opening || 0);
    return 0;
  }
  for (const event of events) {
    const x = event.current;
    const student = recordStudent(x, lookup);
    if (!student) continue;
    const after = totals.get(student.id) || 0;
    const before = after - contribution(x) + contribution(event.prior);
    if (x.kind === "payment") result.set(event.seq, { before, after });
    totals.set(student.id, before);
  }
  return result;
}

export function dailyCollections(book, date, today = day()) {
  const bills = new Map(),
    students = new Map();
  for (const bill of book.bills) {
    bills.set(bill.id, bill);
    if (!students.has(bill.student))
      students.set(bill.student, {
        person: bill.person,
        total: 0,
        paid: 0,
        left: 0,
        due: 0,
        received: 0,
        receipts: [],
      });
    const row = students.get(bill.student);
    row.total += bill.amount;
    row.paid += bill.paid;
    row.left += bill.left;
    row.due += due(bill, today);
  }
  const activity = book.payments
    .filter((p) => p.date === date)
    .sort((a, b) => b.created.localeCompare(a.created));
  for (const p of activity) {
    const charge = bills.get(p.bill);
    const row = students.get(charge.student);
    row.received += p.amount;
    row.receipts.push({ p, head: charge.head });
  }
  return [...students.values()]
    .filter((x) => x.receipts.length)
    .sort((a, b) =>
      b.receipts[0].p.created.localeCompare(a.receipts[0].p.created),
    );
}
