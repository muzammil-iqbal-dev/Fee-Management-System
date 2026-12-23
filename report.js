import {
  books,
  day,
  due,
  sum,
  summary,
  advance,
  money,
} from "./public/model.js";

export function monthData(rows, month, changes = []) {
  const end = day(
    Date.parse(advance(month + "-01", 1) + "T00:00:00+05:00") - 1,
  );
  const book = books(rows.filter((x) => !x.void));
  const m = summary(book, month, end);
  const previous = summary(book, advance(month + "-01", -1).slice(0, 7), end);
  const inMonth = (x) => x.date.startsWith(month),
    order = (a, b) => a.date.localeCompare(b.date);
  const pays = book.payments.filter(inMonth).sort(order);
  const bills = new Map(book.bills.map((x) => [x.id, x]));
  const students = book.students
    .slice()
    .sort(
      (a, b) => a.batch.localeCompare(b.batch) || a.roll.localeCompare(b.roll),
    );
  const receipts = new Map();
  for (const p of pays)
    receipts.set(p.bill, (receipts.get(p.bill) || 0) + p.amount);
  const groups = new Map(),
    groupByStudent = new Map();
  for (const s of students) {
    const key = JSON.stringify([s.batch, s.course]);
    if (!groups.has(key))
      groups.set(key, {
        batch: s.batch,
        course: s.course,
        students: [],
        active: 0,
        new: 0,
        billed: 0,
        paid: 0,
        due: 0,
        left: 0,
        received: 0,
      });
    const g = groups.get(key);
    g.students.push(s);
    g.active += Number(s.status === "Active");
    g.new += Number(inMonth(s));
    groupByStudent.set(s.id, g);
  }
  const studentIndex = new Map(
    students.map((s) => [
      s.id,
      {
        student: s,
        classes: [],
        billed: 0,
        paid: 0,
        due: 0,
        left: 0,
        received: 0,
      },
    ]),
  );
  for (const b of book.bills) {
    const st = studentIndex.get(b.student);
    st.classes.push(b);
    for (const target of [st, groupByStudent.get(b.student)]) {
      target.billed += b.amount;
      target.paid += b.paid;
      target.left += b.left;
      target.due += due(b, end);
      target.received += receipts.get(b.id) || 0;
    }
  }
  const activeBatches = new Set(
    students.filter((s) => s.status === "Active").map((s) => s.batch),
  ).size;
  const cash = sum(pays.filter((p) => p.method === "Cash"));
  return {
    month,
    end,
    book,
    m,
    previous,
    pays,
    bills,
    students: [...studentIndex.values()],
    groups: [...groups.values()],
    activeBatches,
    cash,
    bank: m.received - cash,
    enrolled: students.filter(inMonth).length,
    passed: students.filter((s) => s.status === "Passed").length,
    withdrawn: students.filter((s) => s.status === "Withdrawn").length,
    expenses: book.expenses.filter(inMonth).sort(order),
    salary: book.salary
      .filter((x) => (x.paid ? inMonth(x) : x.month === month))
      .sort(order),
    closings: book.closings.filter(inMonth).sort(order),
    changes,
  };
}

export async function reportData(db, month) {
  if (!/^20\d\d-(0[1-9]|1[012])$/.test(month))
    throw Error("Invalid report month");
  const cutoff = new Date(
    advance(month + "-01", 1) + "T00:00:00+05:00",
  ).toISOString();
  const start = new Date(month + "-01T00:00:00+05:00").toISOString();
  const rows = (
    await db
      .prepare(
        "SELECT j.current AS data, orig.actor AS original_actor FROM journal j JOIN (SELECT max(seq) AS seq,min(seq) AS first_seq FROM journal WHERE at<? GROUP BY item) m ON j.seq=m.seq JOIN journal orig ON orig.seq=m.first_seq",
      )
      .bind(cutoff)
      .all()
  ).results.map((r) => ({
    ...JSON.parse(r.data),
    collector: r.original_actor,
  }));
  const changes = (
    await db
      .prepare(
        "SELECT actor, action, count(*) AS n FROM journal WHERE at>=? AND at<? GROUP BY actor, action",
      )
      .bind(start, cutoff)
      .all()
  ).results;
  return monthData(rows, month, changes);
}
export async function renderReport(data, env = {}, sample = false) {
  const { drawReport } = await import("./report-pdf.js");
  return drawReport(data, env, sample);
}
export function toBase64(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 16384)
    raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(raw);
}
export async function sendReport(env, data, send = fetch, sample = false) {
  if (!env.BREVO_KEY || !env.REPORT_FROM || !env.REPORT_TO)
    throw Error("Configure BREVO_KEY, REPORT_FROM and REPORT_TO");
  const { month, m } = data;
  const pdf = await renderReport(data, env, sample);
  const title =
    (sample ? "[SAMPLE] " : "") +
    "Jinnah Institute | Monthly accounts | " +
    month;
  const lines = [
    title,
    sample
      ? "Fictional figures for a delivery test."
      : "Confidential monthly statement. Keep this report private.",
    "Active students: " + m.students,
    "New admissions: " + data.enrolled,
    "Collected: " + money(m.received),
    "Dues at close: " + money(m.dues),
    "Expenses: " + money(m.expenses),
    "Payroll: " + money(m.salary),
    "Net cash flow: " + money(m.net),
  ];
  const payload = {
    sender: {
      name: "Jinnah Institute of Medical Sciences",
      email: env.REPORT_FROM,
    },
    to: [{ email: env.REPORT_TO }],
    subject: title,
    textContent: lines.join("\n"),
    attachment: [
      {
        name: (sample ? "Sample-" : "") + "Jinnah-Accounts-" + month + ".pdf",
        content: toBase64(pdf),
      },
    ],
  };

  const body = JSON.stringify(payload);
  if (new TextEncoder().encode(body).length > 18_000_000)
    throw Error("Monthly report exceeds safe email size");
  const res = await send("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_KEY, "content-type": "application/json" },
    body,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    let code = "";
    try {
      code = (await res.json()).code || "";
    } catch {}
    throw Error(
      "Brevo declined monthly report " +
        res.status +
        " " +
        String(code)
          .replace(/[^a-z_]/gi, "")
          .slice(0, 45),
    );
  }
  if (res.json) return (await res.json().catch(() => ({}))).messageId;
}
export async function monthly(env, now = Date.now(), send = fetch, period) {
  const month = period ?? advance(day(now).slice(0, 7) + "-01", -1).slice(0, 7);
  const db = env.DB;
  if (
    await db.prepare("SELECT month FROM mail WHERE month=?").bind(month).first()
  )
    return false;
  const data = await reportData(db, month);
  await sendReport(env, data, send);
  await db
    .prepare("INSERT OR IGNORE INTO mail VALUES(?,?)")
    .bind(month, new Date(now).toISOString())
    .run();
  return true;
}
