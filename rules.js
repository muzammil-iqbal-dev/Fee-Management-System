import {
  active,
  advance,
  categoryRate,
  sum,
  deskTotals,
  paymentPreview,
  books,
  heads,
  courses,
  day,
  steps,
  defaults,
} from "./public/model.js";
export function check(ok, message = "Invalid entry", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export const roleInfo = (rows, role) =>
  rows.find((x) => x.id === "access-" + role) || {
    enabled: true,
    generation: "initial",
  };
export function change(rows, actor, cmd, now = new Date().toISOString()) {
  const { action, data: v = {}, id } = cmd,
    admin = actor === "admin";
  const reason = String(cmd.reason || "").trim();
  check(reason.length <= 300);
  const cfg = active(rows, "settings")[0] || defaults;
  const prior = rows.find((x) => x.id === id);
  check(
    ["add", "edit", "void", "restore", "configure", "access"].includes(action),
  );
  const privileged = ["configure", "access", "restore"].includes(action);
  check(admin || !privileged, "Admin access required", 403);
  let kind = v.kind;
  if (action === "configure") kind = "settings";
  if (action === "access") kind = "access";
  if (["edit", "void", "restore"].includes(action)) {
    check(
      prior && !!prior.void === (action === "restore"),
      "Record changed. Refresh and check again.",
      409,
    );
    kind = prior.kind;
    check(!["settings", "access"].includes(kind));
    check(
      admin ||
        kind === "track" ||
        !cfg.lock ||
        Date.parse(now) - Date.parse(prior.created) < 86400000,
      "Locked after 24 hours. Contact Admin.",
      403,
    );
    check(
      admin || !cfg.payrollLock || kind !== "salary",
      "Payroll locked by Admin",
      403,
    );
    check(
      action !== "void" || admin || cfg.allowVoid,
      "Only Admin can void entries",
      403,
    );
    check(
      !(cfg.reason || action !== "edit") || reason.length >= 3,
      "Give a reason for this change",
    );
  } else if (action === "add")
    check(!id && !["access", "settings"].includes(kind));
  const t = (k, max = 100, optional = false) => {
    const s = String(v[k] ?? "").trim();
    check((optional || s) && s.length <= max, "Check " + k);
    return s;
  };
  const num = (k, min = 0, max = 100000000) => {
    const n = Number(v[k]);
    check(
      v[k] !== "" && Number.isSafeInteger(n) && n >= min && n <= max,
      k === "admissionCount"
        ? "Choose one-time payment or 2 to 36 installments."
        : k === "admissionInterval"
          ? "Choose a payment interval of 1 to 12 months."
          : "Check " + k,
    );
    return n;
  };
  const numOptional = (key, fallback) =>
    v[key] === undefined ? fallback : num(key);
  const pick = (k, values) => {
    check(values.includes(v[k]), "Check " + k);
    return v[k];
  };
  const date = (k = "date") => {
    const d = t(k, 10);
    check(
      /^20\d\d-\d\d-\d\d$/.test(d) &&
        !isNaN(Date.parse(d)) &&
        new Date(d).toISOString().startsWith(d),
      "Invalid date",
    );
    return d;
  };
  const unique = (test) =>
    check(
      !active(rows, kind).some((x) => x.id !== id && test(x)),
      "This record already exists",
      409,
    );
  let x = {
    id: prior?.id || crypto.randomUUID(),
    kind,
    actor,
    created: prior?.created || now,
    updated: now,
    void: false,
  };
  if (action === "restore" || action === "void") {
    check(
      [
        "payment",
        "expense",
        "salary",
        "plan",
        "track",
        "category",
        "student",
      ].includes(kind),
    );
    x = { ...prior, actor, updated: now, void: action === "void" };
  } else
    switch (kind) {
      case "settings":
        check(action === "configure" && id === "settings");
        x.id = id;
        for (const k of Object.keys(defaults)) {
          check(typeof v[k] === "boolean");
          x[k] = v[k];
        }
        break;
      case "access":
        check(
          action === "access" &&
            id === "access-accountant" &&
            typeof v.enabled === "boolean",
        );
        check(reason.length >= 3, "Give a reason");
        Object.assign(x, {
          id,
          enabled: v.enabled,
          generation: crypto.randomUUID(),
          reset: !!v.pin,
        });
        break;
      case "tariff":
        check(admin, "Admin access required", 403);
        x.course = pick("course", courses);
        check(!prior || x.course === prior.course);
        for (const key of ["admission", "tuition", "board", "exam"])
          x[key] = num(key);
        unique((item) => item.course === x.course);
        break;
      case "closing": {
        x.date = date();
        check(x.date <= day() && (!prior || x.date === prior.date));
        unique((item) => item.date === x.date);
        const totals = deskTotals(books(rows), x.date);
        check(
          !totals.unknown.length,
          "Set cash or bank on every paid expense and salary for this day first.",
        );
        x.opening = num("opening");
        x.counted = num("counted");
        x.expected = x.opening + totals.balance;
        x.note = t("note", 200, true);
        check(
          x.counted === x.expected || x.note.length >= 3,
          "Explain the difference.",
        );
        break;
      }
      case "student":
        Object.assign(x, {
          name: t("name"),
          father: t("father"),
          phone: t("phone", 32, true),
          discount: numOptional("discount", prior?.discount ?? 0),
          opening: numOptional("opening", prior?.opening ?? 0),
          roll: t("roll", 32).toUpperCase(),
          course: pick("course", courses),
          batch: t("batch", 20),
          year: pick("year", ["1", "2"]),
          admission: num("admission"),
          admissionCount:
            v.admissionCount === undefined ? 1 : num("admissionCount", 1, 36),
          admissionInterval:
            v.admissionInterval === undefined
              ? 1
              : num("admissionInterval", 1, 12),
          admissionYear: prior?.admissionYear || v.year,
          date: date(),
          status: pick("status", ["Active", "Passed", "Withdrawn"]),
        });
        check(
          x.admissionCount <= Math.max(1, x.admission),
          "Each installment must be at least one rupee",
        );
        check(x.date <= day(), "Admission date is in the future");
        check(
          !rows.some(
            (a) => a.kind === "student" && a.id !== id && a.roll === x.roll,
          ),
          "Roll number already used",
        );
        if (prior)
          check(
            prior.course === x.course &&
              prior.batch === x.batch &&
              prior.roll === x.roll,
            "Course, batch and roll number are fixed",
          );
        break;
      case "plan":
        Object.assign(x, {
          student: t("student"),
          head: pick("head", heads),
          opening: numOptional("opening", prior?.opening ?? 0),
          year: pick("year", ["1", "2"]),
          note: t("note", 160, true),
          amount: num("amount", 1),
          date: date(),
          count: num("count", 1, 36),
          interval: num("interval", 1, 12),
        });
        check(x.count <= x.amount);
        if (prior)
          check(
            x.student === prior.student &&
              x.head === prior.head &&
              x.year === prior.year,
            "Cannot reassign a fee",
          );
        if (["Supplementary", "Supply exam"].includes(x.head))
          check(x.note, "Enter subject and attempt");
        break;
      case "payment":
        Object.assign(x, {
          bill: t("bill"),
          date: date(),
          amount: num("amount", 1),
          method: pick("method", ["Cash", "Bank"]),
          note: t("note", 160, true),
          receipt:
            prior?.receipt || "JI-" + String(cmd.version + 1).padStart(6, "0"),
        });
        // Pin only new receipts. Existing pooled payments retain their original treatment.
        if (!prior || prior.parts) {
          const base = books(rows.filter((r) => r.id !== prior?.id)).bills.find(
            (b) => b.id === x.bill,
          );
          check(base, "Missing fee");
          if (prior && v.target === undefined && x.amount === prior.amount)
            x.parts = prior.parts;
          else {
            const target =
              v.target ??
              (prior?.parts.length === 1 ? prior.parts[0].date : "auto");
            const selected = base.schedule.filter(
              (p) => target === "auto" || p.date === target,
            );
            x.parts = paymentPreview(selected, x.amount).map(
              ({ date, paid }) => ({ date, paid }),
            );
            check(
              sum(x.parts, "paid") === x.amount,
              "Amount exceeds the selected installment or balance",
            );
          }
        } else
          check(
            v.target === undefined || v.target === "auto",
            "Earlier receipts are allocated oldest first.",
          );
        check(!prior || x.bill === prior.bill, "Cannot reassign a receipt");
        check(x.date <= day(), "Payment date is in the future");
        break;
      case "track":
        Object.assign(x, {
          student: t("student"),
          type: pick("type", [
            "PNC card",
            "PNC registration",
            "NBB registration",
            "Matric verification",
            "Diploma",
          ]),
          state: t("state"),
          date: date(),
          note: t("note", 160, true),
        });
        check(
          (x.type === "PNC card"
            ? steps
            : x.type === "Diploma"
              ? ["Pending", "Ready for sign-off", "Handed over"]
              : ["Pending", "Verified"]
          ).includes(x.state),
          "Invalid stage",
        );
        check(!prior || (prior.student === x.student && prior.type === x.type));
        check(x.date <= day());
        break;
      case "salary":
        x.method =
          v.method === undefined
            ? prior?.method
            : pick("method", ["Cash", "Bank"]);
        Object.assign(x, {
          name: t("name"),
          position: t("position"),
          month: t("month"),
          base: num("base", 1),
          cut: num("cut"),
          paid: v.paid === true,
          date: date(),
        });
        check(
          /^20\d\d-(0[1-9]|1[012])$/.test(x.month) &&
            x.cut <= x.base &&
            (!x.paid || x.date <= day()),
        );
        x.amount = x.base - x.cut;
        break;
      case "expense":
        x.method =
          v.method === undefined
            ? prior?.method
            : pick("method", ["Cash", "Bank"]);
        Object.assign(x, {
          name: t("name"),
          note: t("note", 250, true),
          date: date(),
          amount: num("amount", 1),
          category: t("category", 80, true),
        });
        check(x.date <= day(), "Record only paid expenses");
        if (x.category)
          check(
            active(rows, "category").some((c) => c.id === x.category) ||
              prior?.category === x.category,
          );
        break;
      case "category":
        Object.assign(x, { name: t("name", 80), amount: num("amount", 1) });
        if (prior?.rates) x.rates = prior.rates;
        unique((y) => y.name.toLowerCase() === x.name.toLowerCase());
        break;
      default:
        check(false);
    }
  const next = rows.filter((r) => r.id !== x.id).concat(x),
    book = books(next);
  const students = new Map(book.students.map((s) => [s.id, s])),
    bills = new Map(book.bills.map((b) => [b.id, b]));
  for (const b of book.bills)
    check(
      b.person &&
        b.left >= 0 &&
        b.schedule.every((p) => p.left >= 0) &&
        sum(b.schedule, "paid") === b.paid,
      "Missing student or payment conflicts with installment balance or dates",
    );
  for (const p of book.payments)
    check(
      bills.has(p.bill) && p.date >= bills.get(p.bill).person.date,
      "Payment must have a valid fee and admission date",
    );
  const seen = new Set();
  for (const a of next.filter((a) => !a.void)) {
    let key;
    if (a.kind === "salary")
      key = [a.kind, a.month, a.name.toLowerCase(), a.position.toLowerCase()];
    if (a.kind === "expense" && a.category)
      key = [a.kind, a.category, a.date.slice(0, 7)];
    if (a.kind === "plan")
      key = [
        a.kind,
        a.student,
        a.year,
        a.head,
        ...(a.head === "Tuition" ? [] : [a.note.toLowerCase(), a.date]),
      ];
    if (a.kind === "track") {
      const person = students.get(a.student);
      check(person, "Student has dependent records");
      key = [a.kind, a.student, a.type];
      if (
        a.type === "Diploma" &&
        a.state === "Handed over" &&
        (a.id === x.id || (x.id === a.student && x.status !== "Passed"))
      ) {
        check(
          person.status === "Passed" &&
            !book.bills.some((b) => b.student === a.student && b.left > 0),
          "Pass student and clear all dues before handover",
        );
      }
    }
    if (key) {
      const k = JSON.stringify(key);
      check(!seen.has(k), "Duplicate record for this period or student", 409);
      seen.add(k);
    }
  }
  return { prior: prior || null, x, reason };
}

// Expand a single submission into individually auditable journal entries.
// Validate admissions against the existing rolls and just their own new bills.
export function changes(rows, actor, cmd, now) {
  if (cmd.action === "enroll") {
    const list = cmd.data?.students;
    check(
      Array.isArray(list) && list.length > 0 && list.length <= 100,
      "Submit 1 to 100 students.",
    );
    const rolls = new Set(
      rows.filter((r) => r.kind === "student").map((r) => r.roll),
    );
    const entries = [];
    for (const [index, s] of list.entries()) {
      try {
        const group = [];
        const add = (data) => {
          const event = change(group, actor, { action: "add", data }, now);
          group.push(event.x);
          entries.push({ ...event, action: "add" });
          return event.x;
        };
        const person = add({ ...s, kind: "student" });
        check(
          !rolls.has(person.roll),
          "Roll number already used: " + person.roll,
          409,
        );
        rolls.add(person.roll);
        const fee = (key, limit = 100000000) => {
          const n = Number(s[key] ?? 0);
          check(
            Number.isSafeInteger(n) && n >= 0 && n <= limit,
            "Check " + key,
          );
          return n;
        };
        for (const [key, head] of [
          ["tuition", "Tuition"],
          ["board", "Board exam"],
          ["exam", "Internal exam"],
        ]) {
          const gross = fee(key),
            discount = key === "tuition" ? fee("discount", gross) : 0;
          const amount = gross - discount,
            opening = fee(key + "Paid", amount);
          if (amount)
            add({
              kind: "plan",
              head,
              student: person.id,
              year: person.year,
              date: s.date,
              amount,
              opening,
              count: key === "tuition" ? (s.count ?? 1) : 1,
              interval: 1,
              note: discount ? "Tuition discount · Rs. " + discount : "",
            });
        }
      } catch (err) {
        if (err.status)
          err.message = "Student " + (index + 1) + " · " + err.message;
        throw err;
      }
    }
    return entries;
  }
  if (cmd.action === "bill") {
    const { scope, month, amount } = cmd.data || {},
      reason = cmd.reason;
    const cat = active(rows, "category").find((x) => x.id === cmd.id);
    check(
      cat &&
        ["month", "future", "both"].includes(scope) &&
        /^20\d\d-(0[1-9]|1[012])$/.test(month),
      "Check bill and month",
    );
    const value = Number(amount);
    check(
      Number.isSafeInteger(value) && value > 0 && value <= 100000000,
      "Check amount",
    );
    const paid = active(rows, "expense").find(
      (x) => x.category === cat.id && x.date.startsWith(month),
    );
    const entries = [];
    const edit = (item, data) => {
      entries.push({
        ...change(
          rows,
          actor,
          { action: "edit", id: item.id, data, reason },
          now,
        ),
        action: "edit",
      });
    };
    if (paid && scope !== "future") edit(paid, { ...paid, amount: value });
    if (!paid || scope !== "month") {
      const rates = { ...cat.rates },
        next = advance(month + "-01", 1).slice(0, 7);
      if (scope === "month") rates[next] = categoryRate(cat, next);
      else
        for (const key of Object.keys(rates))
          if (key >= next) delete rates[key];
      if (scope !== "future") rates[month] = value;
      if (scope !== "month") rates[next] = value;
      edit(cat, cat);
      entries.at(-1).x.rates = rates;
    }
    return entries;
  }
  return [{ ...change(rows, actor, cmd, now), action: cmd.action }];
}
