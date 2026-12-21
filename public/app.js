import {
  books,
  summary,
  active,
  sum,
  day,
  due,
  money,
  advance,
  courses,
  heads,
  steps,
  defaults,
} from "./model.js";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dlg = $("dialog"),
  today = day();
const e = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  cross: "M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z",
  home: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  history: "M3 11a9 9 0 1 1 3 8M3 4v7h6M12 7v6l3 2",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  book: "M4 4h16v17H4z M4 9h16M9 9v12",
  cap: "M2 9l10-5 10 5-10 5zM6 12v5q6 5 12 0v-5M22 9v8",
  bill: "M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 13h6",
  pay: "M3 5h18v14H3zM3 10h18M7 15h3",
  out: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",
  plus: "M12 4v16M4 12h16",
};
const icon = (k, size = 17) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`;
const brand = `<div class="brand"><span class="logo">${icon("cross", 23)}</span><div><strong>Jinnah Institute</strong><small>Medical Sciences · Sheikhupura</small></div></div>`;
const btn = (a, s, c = "", id = "") =>
  `<button type="button" class="${c}" data-a="${a}" data-id="${e(id)}">${s}</button>`;
const badge = (s, c = "") => `<span class="badge ${c}">${e(s)}</span>`;
const status = (b) =>
  b.left === 0
    ? badge("Paid", "good")
    : b.paid
      ? badge("Partial", "warn")
      : badge("Unpaid", "bad");
const card = (label, value, sub = "", c = "") =>
  `<div class="card"><p>${label}</p><b class="${c}">${value}</b><small>${sub}</small></div>`;
const panel = (title, html, actions = "") =>
  `<section class="panel"><div class="row between wrap"><h2>${title}</h2>${actions}</div>${html}</section>`;
const table = (cols, data, msg = "No entries yet") =>
  data.length
    ? `<div class="scroll"><table><thead><tr>${cols.map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${data.map((row) => "<tr>" + row.map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`
    : `<div class="blank">${msg}</div>`;
const opt = (list, val) =>
  list
    .map((it) => {
      let [v, s] = Array.isArray(it) ? it : [it, it];
      return `<option value="${e(v)}" ${v == val ? "selected" : ""}>${e(s)}</option>`;
    })
    .join("");
const filter = (k, list, v) =>
  `<select aria-label="${k}" data-filter="${k}">${opt(list, v)}</select>`;
const stamp = (x) =>
  `<strong>${e(x.actor)}</strong><small>${time(x.updated)}</small>`;
const time = (s) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
const pages = [
  "Overview",
  "Audit trail",
  "Access & rules",
  "Admissions",
  "LHV",
  "CMW",
  "Pharmacy",
  "Supply & alumni",
  "Challans",
  "Payroll & expenses",
];
let role,
  admin,
  page,
  tab = 0,
  search = "",
  course = "",
  batch = "",
  yr = "",
  month = today.slice(0, 7),
  range = "Month",
  id = "",
  version = 0,
  rows = [],
  b,
  session = false,
  records = new Map(),
  audit = [],
  logs = [],
  report,
  timer,
  toastTimer,
  busy = false,
  rev = 0,
  submitter,
  epoch = 0;
const by = (k) => records.get(k),
  bill = (k) => b.bills.find((a) => a.id === k);
const flash = (s) => {
  clearTimeout(toastTimer);
  $("#toast").textContent = s;
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 4600);
};
const tabs = (arr) =>
  '<div class="tabs">' +
  arr.map((x, i) => btn("tab", x, tab === i ? "selected" : "", i)).join("") +
  "</div>";
const name = (s) =>
  `<strong>${e(s.name)}</strong><small>${e(s.roll)} · ${e(s.course)} · ${e(s.batch)} · Y${s.year}</small>`;
const history = (x) =>
  admin ? btn("history", icon("history") + " History", "", x.id) : "";
const controls = (x) =>
  btn("edit", "Edit", "", x.id) +
  btn("void", "Void", "danger", x.id) +
  history(x);
const heading = (title, desc, action = "") =>
  `<header><div><h1>${title}</h1><p>${desc}</p></div>${action}</header>`;
let expiryTimer;
function exit() {
  clearTimeout(expiryTimer);
  clearTimeout(toastTimer);
  $("#toast").textContent = "";
  epoch++;
  clearInterval(timer);
  dlg.close();
  dlg.innerHTML = "";
  $("#paper").innerHTML = "";
  records.clear();
  b = null;
  rows = [];
  audit = [];
  logs = [];
  report = null;
  version = 0;
  session = false;
  role = "admin";
  id = "";
  submitter = null;
  sign();
}
function sign() {
  app.innerHTML = `<div class="sign"><div class="login"><section class="intro">${brand}<div><h1>Fees &amp; Accounts<br>Portal</h1><p>Manage student dues, collect fees and review institute accounts in one place.</p></div><small>${icon("lock")} Every financial change is recorded.</small></section><form id="login"><h1>Sign in</h1><p>Choose your account and enter your PIN.</p><div class="tabs">${["admin", "accountant"].map((x) => btn("role", x === "admin" ? "Admin" : "Accountant", role === x ? "selected" : "", x)).join("")}</div><label>Username<input value="${role}" readonly autocomplete="username"></label><label>6-digit PIN<input type="password" name="pin" required inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="current-password"></label><div class="error" role="alert"></div><button class="primary">${icon("lock")} Sign in securely</button><small>${location.hostname === "127.0.0.1" ? "Local preview · Use the PIN in your terminal. Sample data only." : "Use your verified institute email to access this portal."}</small></form></div></div>`;
}
async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  if (r.status === 401 && session) exit();
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw Error("Reload to verify your account.");
  const out = await r.json();
  if (!r.ok) throw Error(out.error);
  return out;
}
async function sync(force = false) {
  const start = epoch;
  const state = await api("state?since=" + version);
  if (start !== epoch || state.version < version) return;
  if (session && state.role !== role) {
    exit();
    return;
  }
  if (!force && state.version === version && session) return;
  if (!session) {
    role = state.role;
    admin = role === "admin";
    session = true;
    expiryTimer = setTimeout(() => {
      exit();
      flash("Session expired. Sign in again.");
    }, state.remaining);
    page = admin ? 0 : 3;
    tab = 0;
    course = batch = yr = search = "";
    month = day().slice(0, 7);
    range = "Month";
    timer = setInterval(() => {
      if (!document.hidden && !busy && !dlg.open)
        sync().catch((err) => flash(err.message));
    }, 30000);
  }
  version = state.version;
  for (const x of state.rows) records.set(x.id, x);
  for (const k of state.removed) records.delete(k);
  rows = [...records.values()].filter((x) => !x.void);
  b = books(rows);
  if (!b.students.some((x) => x.id === id)) id = b.students[0]?.id || "";
  if (page === 1) await loadAudit();
  if (session) render();
}
async function loadAudit(before = "") {
  const out = await api("audit?before=" + (before || Number.MAX_SAFE_INTEGER));
  audit = before ? audit.concat(out.events) : out.events;
  logs = out.security;
  report = out.report;
}
function modal(title, html, fn = null, label = "Save") {
  rev = version;
  submitter = fn;
  dlg.innerHTML = `<header><h2>${e(title)}</h2>${btn("close", "×", "sm")}</header>${fn ? '<form id="editor">' : ""}${html}<div role="alert" class="error"></div>${fn ? '<div class="actions">' + btn("close", "Cancel") + '<button class="primary">' + label + "</button></div></form>" : ""}`;
  if (!dlg.open) dlg.showModal();
}
async function save(action, id, data, reason) {
  const nonce = crypto.randomUUID();
  const { item } = await api("change", {
    action,
    id,
    data,
    reason,
    nonce,
    version: rev,
  });
  dlg.close();
  if (item.kind === "student") {
    if (!item.void) windowSelect(item.id);
    search = "";
  }
  await sync(true);
  flash("Saved to the ledger");
  if (item.kind === "payment" && !item.void) receipt(item);
  else if (item.kind === "student" && !item.void) ledger(item.id);
}
function windowSelect(k) {
  id = k;
}
function render() {
  const icons = [
    "home",
    "history",
    "lock",
    "person",
    "cross",
    "cross",
    "cross",
    "cap",
    "bill",
    "pay",
  ];
  const nav = pages
    .map((p, i) =>
      !admin && i < 3
        ? ""
        : (i === 0
            ? '<div class="cap">Admin controls</div>'
            : i === 3
              ? '<div class="cap">College ledgers</div>'
              : "") +
          btn(
            "page",
            icon(icons[i]) +
              p +
              (i >= 4 && i <= 6 ? '<i class="dot d' + (i - 4) + '"></i>' : ""),
            i === page ? "current" : "",
            i,
          ),
    )
    .join("");
  const content =
    page === 0
      ? overview()
      : page === 1
        ? trail()
        : page === 2
          ? settings()
          : page === 3
            ? admissions()
            : page <= 6
              ? program()
              : page === 7
                ? supply()
                : page === 8
                  ? challans()
                  : accounts();
  app.innerHTML = `<nav>${brand}${nav}<div class="identity"><div><strong>${role}</strong><small>${admin ? "Institute owner" : "Accounts office"}</small></div>${btn("logout", icon("out") + " Exit", "sm")}</div><small><i class="dot"></i> Audit trail active</small></nav><main>${content}<footer><span>Jinnah Institute of Medical Sciences · PKR · Pakistan time</span>${btn("refresh", "Refresh", "sm")}</footer></main>`;
}
const delta = (m, n) => advance(m + "-01", n).slice(0, 7);
function overview() {
  const months = Array.from({ length: 6 }, (_, i) => delta(month, i - 5));
  const include = (x) =>
    range === "All dates" ||
    (range === "Month"
      ? x.date.startsWith(month)
      : months.includes(x.date.slice(0, 7)));
  const ss = b.students.filter((s) => !batch || s.batch === batch);
  const ids = new Set(ss.map((s) => s.id)),
    bills = b.bills.filter((x) => ids.has(x.student)),
    bids = new Set(bills.map((x) => x.id));
  const subset = {
    students: ss,
    bills,
    payments: b.payments.filter((x) => bids.has(x.bill)),
    salary: b.salary,
    expenses: b.expenses,
  };
  const m = summary({
    ...subset,
    payments: subset.payments.filter(include),
    salary: b.salary.filter(include),
    expenses: b.expenses.filter(include),
  });
  const bars = months.map((d) => summary(subset, d)),
    max = Math.max(
      1,
      ...bars.flatMap((x) => [x.received, x.salary + x.expenses]),
    );
  const columns = bars
    .map((x, i) => {
      const a = (x.received * 132) / max,
        o = ((x.salary + x.expenses) * 132) / max;
      return btn(
        "month",
        `<svg viewBox="0 0 64 150"><title>In ${money(x.received)} · Out ${money(x.salary + x.expenses)}</title><rect x="11" y="${145 - a}" width="18" height="${a}" rx="5" fill="#0bbd90"/><rect x="35" y="${145 - o}" width="18" height="${o}" rx="5" fill="#f46580"/></svg>${new Date(months[i] + "-01").toLocaleString("en", { month: "short", timeZone: "UTC" })}`,
        i === 5 ? "selected" : "",
        months[i],
      );
    })
    .join("");
  const stats = courses
    .map((c, i) => {
      const bs = bills.filter((x) => x.person.course === c),
        total = sum(bs),
        paid = sum(bs, "paid"),
        pct = total ? Math.round((100 * paid) / total) : 0;
      return `<div class="course"><div class="row between"><strong><i class="dot d${i}"></i> ${c}</strong>${pct}%</div><progress max="100" value="${pct}"></progress><small>${money(paid)} collected · ${money(total - paid)} left</small></div>`;
    })
    .join("");
  const latest = [...rows]
    .filter((x) => ["payment", "expense", "salary"].includes(x.kind))
    .sort((x, y) => y.updated.localeCompare(x.updated))
    .slice(0, 6);
  return (
    heading(
      "Cash flow & overview",
      "Collections, dues and institute spending",
      btn("audit", "Review audit trail", "lite"),
    ) +
    `<div class="tools">${filter("range", ["Month", "Last 6 months", "All dates"], range)}<input aria-label="Month" type="month" data-filter="month" value="${month}">${batchFilter()}</div>` +
    '<div class="grid">' +
    card(
      "Net cash flow",
      money(m.net),
      "After payroll & expenses",
      m.net < 0 ? "negative" : "positive",
    ) +
    card(
      "Fees received",
      money(m.received),
      "Today · " + money(sum(subset.payments.filter((p) => p.date === day()))),
    ) +
    card("Active students", m.students, "Current enrolment") +
    card(
      "Outstanding dues",
      money(m.dues),
      m.owing + (m.owing === 1 ? " student" : " students") + " due now",
      "negative",
    ) +
    card("Expenses", money(m.expenses), "Institute-wide") +
    card("Payroll paid", money(m.salary), "Institute-wide") +
    "</div>" +
    '<div class="split">' +
    panel(
      "Six-month cash flow",
      '<div class="pad"><small>Green · Receipts &nbsp; / &nbsp; Pink · Payroll and expenses</small><div class="chart">' +
        columns +
        "</div><small>Previous net " +
        money(bars[4].net) +
        " · Six-month mean " +
        money(Math.round(sum(bars, "net") / 6)) +
        " " +
        (batch ? "Costs include all batches." : "") +
        "</small></div>",
    ) +
    panel(
      "Course collections",
      '<div class="pad">' + stats + "</div>",
      badge("All dates"),
    ) +
    "</div>" +
    panel(
      "Recent activity",
      table(
        ["Entry", "Reference", "Amount", "Updated by", ""],
        latest.map((x) => [
          badge(x.kind),
          e(x.receipt || x.name),
          money(x.amount),
          stamp(x),
          history(x),
        ]),
      ),
      btn("addStudent", "New admission", "primary sm"),
    )
  );
}
const batchFilter = () =>
  filter(
    "batch",
    [["", "All batches"], ...new Set(b.students.map((x) => x.batch))],
    batch,
  );
const find = (s, c) =>
  (!c || s.course === c) &&
  (!batch || s.batch === batch) &&
  [s.roll, s.name, s.father]
    .join(" ")
    .toLowerCase()
    .includes(search.toLowerCase());
const searchBox = () =>
  `<input type="search" id="find" placeholder="Roll no., student or father" value="${e(search)}">`;
const filters = (all = true) =>
  '<div class="tools">' +
  (all ? filter("course", [["", "All programs"], ...courses], course) : "") +
  batchFilter() +
  filter(
    "yr",
    [
      ["", "Both years"],
      ["1", "First year"],
      ["2", "Second year"],
    ],
    yr,
  ) +
  searchBox() +
  "</div>";
const studentBtn = (s) => btn("ledger", "Open ledger", "lite", s.id);
const chargeBtn = (x) =>
  (x.left ? btn("pay", "Collect", "primary", x.id) : "") +
  btn("challan", "Challan", "", x.id);
function admissions() {
  const list = b.bills.filter(
    (x) =>
      x.kind === "student" && find(x, course) && (!yr || yr === x.person.year),
  );
  return (
    heading(
      "Admissions ledger",
      "Registration, admission fees and student balances",
      btn("addStudent", icon("plus") + " New admission", "primary"),
    ) +
    filters() +
    '<div class="grid">' +
    card("Admissions", list.length) +
    card("Admission fees collected", money(sum(list, "paid")), "", "positive") +
    card("Admission balance", money(sum(list, "left"))) +
    card(
      "Pharmacy",
      list.filter((x) => x.person.course === "Pharmacy").length,
    ) +
    "</div>" +
    panel(
      "Student register",
      table(
        [
          "Student",
          "Father",
          "Admission fee",
          "Status",
          "Received by / updated",
          "Actions",
        ],
        list.map((x) => [
          name(x.person),
          e(x.person.father),
          money(x.amount),
          status(x),
          stamp(b.payments.filter((p) => p.bill === x.id).at(-1) || x),
          studentBtn(x.person) + chargeBtn(x),
        ]),
        "Use New admission to register a student, or check your filters.",
      ),
    )
  );
}
function billTable(list) {
  return table(
    [
      "Student",
      "Fee / reference",
      "Total",
      "Paid",
      "Left",
      "Status",
      "Actions",
    ],
    list.map((x) => [
      name(x.person),
      e(x.head) + " · Y" + x.year + "<small>" + e(x.note) + "</small>",
      money(x.amount),
      money(x.paid),
      money(x.left),
      status(x),
      chargeBtn(x) + studentBtn(x.person),
    ]),
  );
}
function program() {
  const c = courses[page - 4],
    ph = c === "Pharmacy",
    list = b.students.filter((x) => find(x, c)),
    ids = new Set(list.map((x) => x.id));
  const bs = b.bills.filter(
    (x) => ids.has(x.student) && (!yr || yr === x.year),
  );
  const tuition = bs.filter((x) => x.head === "Tuition");
  let body;
  if (tab === 0 && ph) {
    const months = Array.from({ length: 12 }, (_, i) =>
      new Date(2020, i, 1).toLocaleString("en", { month: "short" }),
    );
    body = table(
      ["Student", ...months, ""],
      list.map((s) => [
        name(s),
        ...months.map((_, i) => {
          const parts = tuition
            .filter((x) => x.student === s.id)
            .flatMap((x) => x.schedule)
            .filter(
              (p) =>
                p.date.slice(0, 4) === month.slice(0, 4) &&
                Number(p.date.slice(5, 7)) === i + 1,
            );
          return parts.length
            ? status({ left: sum(parts, "left"), paid: sum(parts, "paid") })
            : "–";
        }),
        studentBtn(s),
      ]),
    );
  } else if (tab === 0) {
    body = table(
      [
        "Student",
        "Annual tuition",
        "Received",
        "Balance",
        "Installments cleared",
        "",
      ],
      list.map((s) => {
        const ts = tuition.filter((x) => x.student === s.id),
          parts = ts.flatMap((x) => x.schedule);
        return [
          name(s),
          money(sum(ts)),
          money(sum(ts, "paid")),
          money(sum(ts, "left")),
          parts.length
            ? parts.filter((x) => !x.left).length + " / " + parts.length
            : "No plan",
          studentBtn(s),
        ];
      }),
    );
  } else
    body = billTable(
      bs.filter((x) =>
        (tab === 1
          ? ph
            ? ["Admission", "Internal exam", "Board exam"]
            : ["Internal exam"]
          : ph
            ? ["Matric verification"]
            : ["PNC registration", "NBB registration", "Board exam", "PNC card"]
        ).includes(x.head),
      ),
    );
  return (
    heading(
      ["LHV · Nursing", "CMW · Midwifery", "Pharmacy technician"][page - 4],
      "Fees by academic year and batch",
      btn("addStudent", "New admission", "primary"),
    ) +
    filters(false) +
    '<div class="grid">' +
    card(
      "Active in year",
      list.filter((x) => x.status === "Active" && (!yr || x.year === yr))
        .length,
    ) +
    card("Fees received", money(sum(bs, "paid")), "", "positive") +
    card(
      "Unpaid balance",
      money(sum(bs, "left")),
      "Including future installments",
    ) +
    "</div>" +
    tabs(
      ph
        ? ["Monthly register", "Admissions & exams", "Matric verification"]
        : ["Fees & installments", "Internal exams", "PNC & NBB records"],
    ) +
    panel(
      c + " register",
      body,
      ph && tab === 0
        ? `<input type="month" aria-label="Register year" data-filter="month" value="${month}">`
        : "",
    ) +
    (tab === 2
      ? tracking(
          list,
          ph
            ? ["Matric verification"]
            : ["PNC registration", "NBB registration", "PNC card"],
        )
      : "")
  );
}
function tracking(list, types) {
  return panel(
    "Verification & handover",
    table(
      ["Student", "Record", "Stage", "Reference", "Date", ""],
      list.flatMap((s) =>
        types.map((type) => {
          const x = b.tracks.find((a) => a.student === s.id && a.type === type);
          return [
            name(s),
            type,
            badge(x?.state || "Pending"),
            e(x?.note),
            e(x?.date),
            x ? controls(x) : btn("track", "Update", "lite", s.id + "|" + type),
          ];
        }),
      ),
    ),
  );
}
function supply() {
  const list = b.students.filter(
      (s) => find(s, course) && (!yr || yr === s.year),
    ),
    passed = list.filter((s) => s.status === "Passed");
  return (
    heading(
      "Supplementary & alumni",
      "Record each subject and attempt separately. Only cleared students can receive diplomas.",
    ) +
    filters() +
    tabs(["Supplementary fees", "Passed students & diplomas"]) +
    (tab
      ? panel(
          "Financial clearance",
          table(
            ["Student", "Outstanding", "Diploma fee", ""],
            passed.map((s) => {
              const bs = b.bills.filter((x) => x.student === s.id);
              return [
                name(s),
                money(sum(bs, "left")),
                money(sum(bs.filter((x) => x.head === "Diploma"))),
                studentBtn(s),
              ];
            }),
          ),
        ) + tracking(passed, ["Diploma"])
      : panel(
          "Exam attempts",
          billTable(
            b.bills.filter(
              (x) =>
                ["Supplementary", "Supply exam"].includes(x.head) &&
                list.includes(x.person),
            ),
          ),
          btn("supply", "Add supply fee", "primary sm"),
        ))
  );
}
function chooseStudent() {
  const list = b.students.filter(
    (s) => find(s, course) && (!yr || yr === s.year),
  );
  if (!list.some((x) => x.id === id)) id = list[0]?.id || "";
  return (
    filters() +
    filter(
      "id",
      list.map((s) => [s.id, s.roll + " · " + s.name]),
      id,
    )
  );
}
function schedule(x) {
  return table(
    ["#", "Due date", "Amount", "Paid", "Balance", ""],
    x.schedule.map((a, i) => [
      i + 1,
      a.date,
      money(a.amount),
      money(a.paid),
      money(a.left),
      a.left
        ? btn("print", "Print challan", "lite", x.id + "|" + i)
        : status(a),
    ]),
  );
}
function challans() {
  const chooser = chooseStudent();
  return (
    heading(
      "Challans & installments",
      "Choose a student, then issue bank, college and student copies.",
    ) +
    panel(
      "Find student",
      '<div class="pad">' + chooser + "</div>",
      id ? btn("addPlan", "Create fee plan", "primary", id) : "",
    ) +
    b.bills
      .filter((x) => x.student === id)
      .map((x) =>
        panel(
          e(x.head) + " · Year " + x.year + " · " + money(x.amount),
          schedule(x),
          (x.left ? btn("pay", "Collect", "primary sm", x.id) : "") +
            studentBtn(x.person),
        ),
      )
      .join("")
  );
}
function accounts() {
  const salaries = b.salary.filter((x) => x.month === month),
    expenses = b.expenses.filter((x) => x.date.startsWith(month));
  return (
    heading(
      "Payroll & expenses",
      "Staff payments and operating costs",
      `<input type="month" data-filter="month" value="${month}">`,
    ) +
    tabs(["Salary sheet", "Expenses"]) +
    (tab === 0
      ? panel(
          "Staff salaries",
          table(
            [
              "Staff",
              "Base",
              "Deduction",
              "Net payable",
              "Status",
              "Updated by",
              "",
            ],
            salaries.map((x) => [
              e(x.name) + "<small>" + e(x.position) + "</small>",
              money(x.base),
              money(x.cut),
              money(x.amount),
              x.paid ? badge("Paid", "good") : badge("Pending", "warn"),
              stamp(x),
              controls(x),
            ]),
          ),
          btn("salary", "Add salary", "primary"),
        )
      : panel(
          "Recurring monthly expenses",
          table(
            ["Category", "Monthly cost", "Actions"],
            active(rows, "category").map((x) => [
              e(x.name),
              money(x.amount),
              (expenses.some((a) => a.category === x.id)
                ? badge("Recorded", "good")
                : btn("expense", "Record paid", "lite", x.id)) + controls(x),
            ]),
          ),
          btn("category", "Add category", "lite"),
        ) +
        panel(
          "Expense ledger · " + money(sum(expenses)),
          table(
            ["Expense", "Amount", "Date", "Account", ""],
            expenses.map((x) => [
              e(x.name) + "<small>" + e(x.note) + "</small>",
              money(x.amount),
              x.date,
              stamp(x),
              controls(x),
            ]),
          ),
          btn("expense", "One-time expense", "primary"),
        ))
  );
}
function ledger(k) {
  id = k;
  const s = by(k),
    bs = b.bills.filter((x) => x.student === k),
    p = b.payments.filter((x) => bs.some((a) => a.id === x.bill));
  modal(
    s.name + " · " + s.roll,
    `<p>${e(s.father)} · ${s.course} · ${e(s.batch)} · Year ${s.year} · ${s.status}</p><div class="tools">${controls(s)}</div><div class="grid">${card("Received", money(sum(p)))}${card("Total left", money(sum(bs, "left")))}${card("Due now", money(bs.reduce((n, a) => n + due(a), 0)))}</div>` +
      panel(
        "Fees",
        table(
          ["Fee", "Remaining", "Actions"],
          bs.map((x) => [
            e(x.head) + " · Y" + x.year + "<small>" + e(x.note) + "</small>",
            money(x.left),
            chargeBtn(x) + (x.kind === "plan" ? controls(x) : ""),
          ]),
        ),
        btn("addPlan", "Add fee / installments", "primary sm", id),
      ) +
      panel(
        "Payment history",
        table(
          ["Receipt", "Amount", "Details", "Actions"],
          p
            .reverse()
            .map((x) => [
              btn("receipt", x.receipt, "lite", x.id) +
                "<small>" +
                x.date +
                "</small>",
              money(x.amount),
              e(bill(x.bill).head) +
                "<small>" +
                e(x.method) +
                " · " +
                e(x.note) +
                "</small>",
              controls(x),
            ]),
        ),
      ),
  );
}
function paper(s, title, lines, copies) {
  $("#paper").innerHTML =
    '<div class="copies">' +
    copies
      .map(
        (c) =>
          `<section><h2>Jinnah Institute of Medical Sciences</h2><small>Sheikhupura · ${c}</small><hr><h2>${e(title)}</h2><p>${name(s)}</p>${lines.map((l) => "<p>" + e(l) + "</p>").join("")}<hr>Authorized signature</section>`,
      )
      .join("") +
    "</div>";
  window.print();
}
function receipt(x) {
  const a = bill(x.bill),
    lines = [
      x.date + " · " + a.head + " · Year " + a.year,
      "Received " + money(x.amount) + " by " + x.method,
      "Current balance " + money(a.left),
      "Recorded by " + x.actor,
      x.note,
    ];
  modal(
    "Receipt " + x.receipt,
    name(a.person) +
      '<div class="hint">' +
      lines.map(e).join("<br>") +
      "</div>" +
      btn("printReceipt", "Print receipt", "primary", x.id) +
      btn("ledger", "Back to ledger", "", a.student),
  );
}
function diff(event) {
  const before = event.prior || {},
    after = event.current;
  return Object.keys(after)
    .filter(
      (k) =>
        !["id", "generation", "created", "updated", "actor", "kind"].includes(
          k,
        ) && before[k] !== after[k],
    )
    .map((k) => [e(k), e(before[k] ?? "—"), e(after[k])]);
}
function labelOf(x) {
  const s = by(x.student || by(x.bill)?.student || x.bill);
  return [x.kind, x.receipt || x.name || x.head || x.type, s?.name, s?.roll]
    .filter(Boolean)
    .join(" · ");
}
function auditTable(list) {
  return table(
    ["Time / actor", "Change", "Record", "Previous → New", "Reason", ""],
    list.map((a) => [
      time(a.at) + "<small>" + a.actor + " · #" + a.seq + "</small>",
      badge(
        a.action,
        a.action === "void" ? "bad" : a.action === "edit" ? "warn" : "good",
      ),
      '<div class="viewer">' + e(labelOf(a.current)) + "</div>",
      '<div class="viewer">' +
        diff(a)
          .slice(0, 3)
          .map(([k, p, n]) => k + ": " + p + " → " + n)
          .join("<br>") +
        "</div>",
      '<div class="viewer">' + e(a.reason) + "</div>",
      history(a.current) +
        (by(a.item)?.void && by(a.item).updated === a.current.updated
          ? btn("restore", "Restore", "lite", a.item)
          : ""),
    ]),
  );
}
function trail() {
  return (
    heading(
      "Audit trail",
      "Pakistan time · Newest first · All corrections retain the original values",
      btn("export", "Download loaded history", "lite"),
    ) +
    tabs(["Financial & record activity", "Logins & printing"]) +
    (tab
      ? ""
      : '<div class="tools"><input type="search" id="find" placeholder="Receipt, student, actor or action" value="' +
        e(search) +
        '">' +
        badge(
          audit.filter((x) => x.action === "edit").length + " edits",
          "warn",
        ) +
        badge(
          audit.filter((x) => x.action === "void").length + " voids",
          "bad",
        ) +
        "<small>Within loaded history</small></div>") +
    (tab
      ? panel(
          "Latest 100 account events",
          table(
            ["When", "Account", "Event"],
            logs.map((l) => [time(l.at), l.role, l.event]),
          ),
        )
      : panel(
          "Record history",
          auditTable(
            audit.filter((z) =>
              (
                labelOf(z.current) +
                " " +
                z.actor +
                " " +
                z.action +
                " " +
                z.reason +
                " " +
                z.at
              )
                .toLowerCase()
                .includes(search.toLowerCase()),
            ),
          ),
          audit.length && audit.length % 100 === 0
            ? btn("older", "Load older", "sm")
            : "",
        )) +
    "<p>Last monthly email accepted by Brevo: " +
    e(
      report
        ? report.month + " · " + time(report.sent)
        : "No delivery recorded",
    ) +
    "</p>"
  );
}
const rules = {
  lock: "Lock accountant edits and voids after 24 hours",
  reason: "Require a reason for edits",
  allowVoid: "Allow accountant to void records (history retained)",
  payrollLock: "Only Admin may change existing salary records",
};
function settings() {
  const cfg = by("settings") || defaults,
    user = by("access-accountant") || { enabled: true };
  return (
    heading("Access & audit controls", "Only Admin can update these rules.") +
    panel(
      "Accountant access",
      table(
        ["Username", "Role", "Access", ""],
        [
          [
            "accountant",
            "College ledgers",
            badge(
              user.enabled ? "Active" : "Paused",
              user.enabled ? "good" : "bad",
            ),
            btn("access", "Reset PIN or change access", "lite"),
          ],
        ],
      ),
    ) +
    panel(
      "Protection rules",
      '<form id="settings" class="pad">' +
        Object.entries(rules)
          .map(([k, v]) => checkBox(k, v, cfg[k]))
          .join("") +
        '<div class="error"></div><button class="primary">Save rules</button></form>',
    )
  );
}
const checkBox = (k, title, yes) =>
  `<label class="check"><input type="checkbox" name="${k}" ${yes ? "checked" : ""}>${title}</label>`;
function editor(kind, x = {}, opts = {}) {
  const old = !!x.id,
    s = by(x.student || opts.student || id);
  const field = (
    key,
    label,
    type = "text",
    val = "",
    optional = false,
    attrs = "",
  ) =>
    `<label>${label}<input name="${key}" type="${type}" value="${e(x[key] ?? val)}" ${optional ? "" : "required"} ${attrs} ${type === "number" ? 'min="0" step="1"' : ""}></label>`;
  const select = (key, label, items, val) =>
    `<label>${label}<select required name="${key}">${opt(items, x[key] ?? val)}</select></label>`;
  const date = (label = "Date") => field("date", label, "date", day());
  const amount = (value = "") =>
    field("amount", "Amount (PKR)", "number", value);
  const note = (label = "Note / reference") =>
    field("note", label, "text", "", true);
  const year = () =>
    select(
      "year",
      "Academic year",
      [
        ["1", "First year"],
        ["2", "Second year"],
      ],
      s?.year || "1",
    );
  const student = () =>
    select(
      "student",
      "Student",
      b.students.map((a) => [a.id, a.roll + " · " + a.name]),
      s?.id,
    );
  let html = "",
    title = "",
    extra = {};
  if (kind === "student") {
    title = old ? "Edit admission" : "New admission";
    html =
      field("name", "Student name") +
      field("father", "Father name") +
      field("roll", "Roll number") +
      select("course", "Program", courses, courses[page - 4] || course) +
      field(
        "batch",
        "Batch",
        "text",
        batch || day().slice(0, 4) + "–" + (Number(day().slice(0, 4)) + 2),
      ) +
      year() +
      date("Admission date") +
      field("admission", "Admission fee (PKR)", "number", 0) +
      select("admissionCount", "Admission payment plan", Array.from({length:36}, (_,i) => [String(i+1), i ? (i+1)+" installments" : "One-time (full fee)"]), "1") +
      select("admissionInterval", "Payment interval", Array.from({length:12}, (_,i) => [String(i+1), i ? "Every "+(i+1)+" months" : "Monthly"]), "1") +
      select("status", "Enrolment", ["Active", "Passed", "Withdrawn"]);
  } else if (kind === "plan") {
    title = old ? "Edit fee schedule" : "Add fee / installments";
    html =
      student() +
      year() +
      select("head", "Fee type", heads, opts.head) +
      note("Reference or subject & attempt") +
      amount() +
      date("First due date") +
      select(
        "mode",
        "Split mode",
        [
          ["single", "One-time"],
          ["monthly", "Monthly"],
          ["custom", "Custom interval"],
        ],
        x.count > 1 ? (x.interval > 1 ? "custom" : "monthly") : "single",
      ) +
      field("count", "Number of installments", "number", 1) +
      field("interval", "Months between payments", "number", 1) +
      '<div class="full" id="preview"></div>';
  } else if (kind === "payment") {
    title = old ? "Correct receipt " + x.receipt : "Collect fee";
    const a = bill(x.bill || opts.bill);
    extra.bill = a.id;
    html =
      `<div class="full">${name(a.person)}<div class="hint">${e(a.head)} · Balance available ${money(a.left + (x.amount || 0))}</div></div>` +
      amount(a.schedule.find((p) => p.left)?.left) +
      date("Payment date") +
      select("method", "Received by", ["Cash", "Bank"]) +
      note();
  } else if (kind === "salary") {
    title = "Staff salary";
    html =
      field("name", "Staff name") +
      field("position", "Position") +
      field("month", "Salary month", "month", month) +
      date("Payment / entry date") +
      field("base", "Base salary", "number") +
      field("cut", "Deduction", "number", 0) +
      checkBox("paid", "Salary paid", x.paid);
  } else if (kind === "category" || kind === "expense") {
    title = kind === "expense" ? "Record expense" : "Monthly expense category";
    const c = by(x.category || opts.category);
    extra.category = c?.id || "";
    html =
      field("name", "Name", "text", c?.name) +
      amount(c?.amount) +
      (kind === "expense" ? date() + note("Description") : "");
  } else if (kind === "track") {
    title = opts.type || x.type;
    extra.type = title;
    extra.student = s.id;
    html =
      `<div class="full">${name(s)}</div>` +
      select(
        "state",
        "Status",
        title === "PNC card"
          ? steps
          : title === "Diploma"
            ? ["Pending", "Ready for sign-off", "Handed over"]
            : ["Pending", "Verified"],
      ) +
      date() +
      note("Registration # / reference");
  } else if (kind === "access") {
    title = "Accountant access";
    html =
      checkBox("enabled", "Enabled", x.enabled ?? true) +
      field(
        "pin",
        "New PIN (blank to keep)",
        "password",
        "",
        true,
        'pattern="[0-9]{6}" autocomplete="new-password"',
      ) +
      '<small class="full">Saving ends existing accountant sessions.</small>';
  }
  const reason =
    old || kind === "access"
      ? field(
          "reason",
          "Reason for change",
          "text",
          "",
          kind !== "access" && by("settings")?.reason === false,
          'minlength="3"',
        )
      : "";
  modal(
    title,
    '<div class="fields">' + html + reason + "</div>",
    async (data) => {
      const why = data.reason;
      delete data.reason;
      if (kind === "plan") {
        if (data.mode === "single") data.count = 1;
        if (data.mode !== "custom") data.interval = 1;
      }
      await save(
        kind === "access" ? "access" : old ? "edit" : "add",
        kind === "access" ? "access-accountant" : x.id,
        { ...data, ...extra, kind },
        why,
      );
    },
    kind === "payment" && !old ? "Confirm payment" : "Save",
  );
  if (kind === "plan") preview();
  if (kind === "student") updateAdmissionInterval();
}
function updateAdmissionInterval() {
  const { admissionCount, admissionInterval } = $("#editor").elements;
  const single = admissionCount.value === "1";
  admissionInterval.disabled = single;
  admissionInterval.closest("label").style.display = single ? "none" : "";
}
function preview() {
  const form = $("#editor"),
    d = Object.fromEntries(new FormData(form));
  form.elements.count.disabled = d.mode === "single";
  form.elements.interval.disabled = d.mode !== "custom";
  const n = d.mode === "single" ? 1 : +d.count,
    j = d.mode === "custom" ? +d.interval : 1;
  $("#preview").innerHTML =
    n > 0 && n <= 36 && j >= 1 && j <= 12 && d.date && Number(d.amount) >= n
      ? table(
          ["Installment", "Due", "Amount"],
          Array.from({ length: n }, (_, i) => [
            i + 1,
            advance(d.date, j * i),
            money(Math.floor(+d.amount / n) + (i < d.amount % n ? 1 : 0)),
          ]),
        )
      : "Enter amount and dates for a schedule preview.";
}
function error(err) {
  const el = dlg.open
    ? dlg.querySelector(".error")
    : $("#login .error") || $("#settings .error");
  if (el) el.textContent = err.message;
  else flash(err.message);
}
document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (busy) return;
  const form = ev.target,
    values = Object.fromEntries(new FormData(form));
  for (const box of form.querySelectorAll("[type=checkbox]"))
    values[box.name] = box.checked;
  busy = true;
  ev.submitter?.setAttribute("disabled", "");
  try {
    if (form.id === "login") {
      await api("login", { role, pin: values.pin });
      await sync(true);
    } else if (form.id === "settings") {
      rev = version;
      await save("configure", "settings", values, "Admin updated rules");
    } else await submitter(values);
  } catch (err) {
    error(err);
  } finally {
    busy = false;
    ev.submitter?.removeAttribute("disabled");
  }
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "find") {
    search = ev.target.value;
    render();
    $("#find").focus();
    $("#find").setSelectionRange(search.length, search.length);
  }
  if (ev.target.closest("dialog") && $("#preview")) preview();
});
document.addEventListener("change", (ev) => {
  if (ev.target.name === "admissionCount") updateAdmissionInterval();
  const k = ev.target.dataset.filter,
    v = ev.target.value;
  if (!k) return;
  if (k === "month" && v) month = v;
  if (k === "course") course = v;
  if (k === "batch") batch = v;
  if (k === "yr") yr = v;
  if (k === "range") range = v;
  if (k === "id") id = v;
  render();
});
async function click(a, k) {
  const x = by(k);
  if (a === "role") {
    role = k;
    sign();
    return;
  }
  if (!session) return;
  if (a === "close") {
    dlg.close();
    return;
  }
  if (a === "logout") {
    try {
      await api("logout", {});
    } finally {
      exit();
    }
    return;
  }
  if (a === "refresh") {
    await sync(true);
    flash("Records refreshed");
    return;
  }
  if (a === "page" || a === "audit") {
    page = a === "audit" ? 1 : Number(k);
    search = batch = yr = course = "";
    tab = 0;
    if (page === 1) await loadAudit();
  } else if (a === "month") {
    month = k;
    range = "Month";
  } else if (a === "tab") tab = +k;
  else if (a === "older") await loadAudit(audit.at(-1).seq);
  else if (a === "ledger") return ledger(k);
  else if (a === "receipt") return receipt(x);
  else if (a === "printReceipt") {
    const z = bill(x.bill);
    await api("print", { id: x.id, version });
    paper(
      z.person,
      "Receipt " + x.receipt,
      [
        x.date + " · " + z.head + " · Year " + z.year,
        "Received " + money(x.amount) + " by " + x.method,
        "Recorded by " + x.actor,
        x.note,
      ],
      ["Payment receipt"],
    );
    return;
  } else if (a === "print") {
    const [key, i] = k.split("|"),
      z = bill(key),
      p = z.schedule[i];
    await api("print", { id: key, installment: Number(i) + 1, version });
    paper(
      z.person,
      "Fee challan",
      [
        z.head + " · Year " + z.year,
        "Installment " + (+i + 1) + " of " + z.count,
        "Due " + p.date,
        "Amount due " + money(p.left),
        "Issued " + day() + " · " + role,
        "Not a receipt",
      ],
      ["Bank copy", "College copy", "Student copy"],
    );
    return;
  } else if (a === "challan") {
    const z = bill(k);
    return modal(
      "Installment schedule",
      name(z.person) +
        schedule(z) +
        (z.kind === "plan" ? btn("edit", "Edit fee schedule", "", k) : ""),
    );
  } else if (a === "addStudent") return editor("student");
  else if (a === "addPlan" || a === "supply") {
    if (!b.students.length) return flash("Register a student first");
    return editor(
      "plan",
      {},
      { student: k, head: a === "supply" ? "Supplementary" : "Tuition" },
    );
  } else if (a === "pay") return editor("payment", {}, { bill: k });
  else if (a === "track") {
    const [student, type] = k.split("|");
    return editor("track", {}, { student, type });
  } else if (a === "access")
    return editor("access", by("access-accountant") || {});
  else if (["expense", "category", "salary"].includes(a))
    return editor(a, {}, { category: k });
  else if (a === "edit") return editor(x.kind, x);
  else if (a === "void" || a === "restore") {
    return modal(
      a === "void" ? "Void entry" : "Restore entry",
      `<p>${e(labelOf(x))} ${x.amount ? money(x.amount) : ""}</p><div class="hint">Balances will be recalculated. The original entry stays in the audit trail.</div><label>Reason<input required minlength="3" maxlength="300" name="reason"></label>`,
      (d) => save(a, k, {}, d.reason),
      "Confirm " + a,
    );
  } else if (a === "history") {
    const result = await api("audit?item=" + encodeURIComponent(k));
    if (!session) return;
    return modal(
      "Change history",
      result.events
        .map((z) =>
          panel(
            "#" + z.seq + " · " + z.action + " · " + z.actor,
            `<div class="pad">${time(z.at)}<p>${e(z.reason)}</p></div>` +
              table(["Field", "Previous", "New"], diff(z)),
          ),
        )
        .join(""),
    );
  } else if (a === "export") {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(audit, null, 2)], { type: "application/json" }),
    );
    link.download = "jinnah-audit-" + today + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    return;
  }
  if (session) render();
}
document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-a]");
  if (el && !busy) click(el.dataset.a, el.dataset.id).catch(error);
});
sync(true).catch(() => exit());
