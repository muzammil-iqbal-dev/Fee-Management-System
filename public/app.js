import * as desk from "./desk.js";
const { ic, fmt, line } = desk;
import {
  books,
  recordStudent,
  paymentBalances,
  dailyCollections,
  deskTotals,
  categoryRate,
  summary,
  active,
  sum,
  day,
  due,
  feeStatus,
  installmentStatus,
  paymentPreview,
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

const btn = (a, s, c = "", id = "") =>
  `<button type="button" class="${c}" data-a="${a}" data-id="${e(id)}">${s}</button>`;
const badge = (s, c = "") => `<span class="badge ${c}">${e(s)}</span>`;
const monthFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthName = (date) => monthFormat.format(new Date(date));
const statusBadge = (label) =>
  badge(
    label,
    {
      "Up to Date": "good",
      "Fully Paid": "good",
      Paid: "good",
      Partial: "warn",
      "Due Today": "warn",
      Overdue: "bad",
      Unpaid: "pending",
    }[label],
  );
function progressText(x) {
  const count = x.schedule.filter((p) => !p.left).length;
  return count + "/" + x.schedule.length + " installments paid";
}
function status(x) {
  const label = statusBadge(feeStatus(x));
  if (x.schedule.length === 1) return label;
  const next = x.schedule.find((p) => p.left);
  return (
    label +
    btn("challan", progressText(x) + " ›", "month-link", x.id) +
    (next ? "<small>Next unpaid · " + monthName(next.date) + "</small>" : "")
  );
}
const card = (label, value, sub = "", c = "") =>
  `<div class="card"><p>${label}</p><b class="${c}">${value}</b><small>${sub}</small></div>`;
const panel = (title, html, actions = "") =>
  `<section class="panel"><div class="row between wrap"><h2>${title}</h2>${actions}</div>${html}</section>`;
const table = (cols, data, msg = "No entries yet") =>
  data.length
    ? `<div class="scroll"><table><thead><tr>${cols.map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${data.map((row) => "<tr>" + row.map((x, i) => '<td data-label="' + e(cols[i]) + '">' + x + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`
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
  lastSyncDay,
  me = null,
  staffList = [],
  pageNum = 1,
  pagedStudents = null,
  searchTimer = null,
  rows = [],
  b,
  session = false,
  records = new Map(),
  audit = [],
  auditDate = "",
  auditBalances = new Map(),
  logs = [],
  report,
  backupInfo,
  archiveBatch,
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
  btn("void", "Cancel", "danger", x.id) +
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
  auditDate = "";
  auditBalances.clear();
  logs = [];
  report = null;
  backupInfo = null;
  archiveBatch = null;
  version = 0;
  session = false;
  role = "admin";
  me = null;
  staffList = [];
  pageNum = 1;
  pagedStudents = null;
  document.body.classList.remove("drawer");
  pendingFilter = "All";
  closingDate = day();
  id = "";
  submitter = null;
  sign();
}
function sign() {
  app.innerHTML = desk.signScreen(role, location.hostname === "127.0.0.1");
  desk.bindPin();
}
async function api(path, data) {
  const init = data
    ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }
    : { cache: "no-store" };
  let r;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      r = await fetch("/api/" + path, init);
      break;
    } catch (err) {
      if (attempt === 2)
        throw Error("Connection failed. Check internet and try again.");
      await new Promise((res) => setTimeout(res, 350));
    }
  }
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
  const currentDay = day();
  if (
    !force &&
    state.version === version &&
    state.backup?.at === backupInfo?.at &&
    state.backup?.failed === backupInfo?.failed &&
    state.backup?.sessionFailed === backupInfo?.sessionFailed &&
    session &&
    currentDay === lastSyncDay
  )
    return;
  lastSyncDay = currentDay;
  if (!session) {
    role = state.role;
    me = state.user || null;
    admin = role === "admin";
    session = true;
    expiryTimer = setTimeout(() => {
      exit();
      flash("Session expired. Sign in again.");
    }, state.remaining);
    page = 0;
    tab = 0;
    course = batch = yr = search = "";
    month = day().slice(0, 7);
    range = "Month";
    timer = setInterval(() => {
      if (!document.hidden && !busy && !dlg.open)
        sync().catch((err) => flash(err.message));
    }, 30000);
    if (me?.must_change) setTimeout(() => openPasswordModal(true), 100);
  } else if (state.user) {
    me = state.user;
  }
  if (admin && page === 2) {
    staffList = (await api("users")).users;
  }
  if (page === 3 || page === 10) {
    await loadStudentsPage();
  }
  version = state.version;
  backupInfo = state.backup;
  archiveBatch = state.archiveBatch;
  for (const x of state.rows) records.set(x.id, x);
  for (const k of state.removed) records.delete(k);
  rows = [...records.values()].filter((x) => !x.void);
  b = books(rows);
  if (admin) {
    await receiptOwners(state.rows.filter((x) => x.kind === "payment"));
    if (start !== epoch || version !== state.version) return;
  }
  if (!b.students.some((x) => x.id === id)) id = b.students[0]?.id || "";
  if (page === 1) await loadAudit();
  if (session) render();
}
async function loadStudentsPage() {
  const qs = new URLSearchParams({
    page: String(pageNum),
    limit: "50",
    course,
    batch,
    yr,
    q: search,
  });
  pagedStudents = await api("students?" + qs.toString());
  if (pageNum > pagedStudents.pages) {
    pageNum = pagedStudents.pages;
  }
}
function pagerHtml() {
  if (!pagedStudents || pagedStudents.total <= pagedStudents.limit) return "";
  const start = (pagedStudents.page - 1) * pagedStudents.limit + 1;
  const end = Math.min(pagedStudents.total, pagedStudents.page * pagedStudents.limit);
  return `<div class="tools between" style="padding:12px 16px;border-top:1px solid var(--line)"><small>Showing ${start}–${end} of ${pagedStudents.total} students (Page ${pagedStudents.page} of ${pagedStudents.pages})</small><div>${pagedStudents.page > 1 ? btn("prevPage", "Previous", "sm") : ""}${pagedStudents.page < pagedStudents.pages ? btn("nextPage", "Next", "sm primary") : ""}</div></div>`;
}
// The last editor is not necessarily the person who took the payment.
// Resolve legacy corrected receipts from their original immutable journal row.
async function receiptOwners(payments) {
  const changed = payments.filter((p) => !p.collector);
  for (const p of changed) if (p.created === p.updated) p.collector = p.actor;
  const queue = changed.filter((p) => !p.collector);
  async function resolve() {
    while (queue.length) {
      const p = queue.pop();
      let before = version + 1;
      while (before > 1) {
        const { events } = await api(
          "audit?item=" + encodeURIComponent(p.id) + "&before=" + before,
        );
        if (!events.length) break;
        const original = events.find((z) => z.action === "add");
        if (original) {
          p.collector = original.actor;
          break;
        }
        before = events.at(-1).seq;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(queue.length, 4) }, resolve));
}
async function loadAudit(before) {
  const start = epoch,
    ver = version;
  const out = await api("audit?before=" + (before || ver + 1));
  if (start !== epoch || !admin || ver !== version) return;
  audit = before
    ? audit.concat(
        out.events.filter((z) => z.seq < (audit.at(-1)?.seq ?? Infinity)),
      )
    : out.events;
  auditBalances = paymentBalances(b, audit, by);
  logs = out.security;
  report = out.report;
}
async function showHistory(k) {
  const start = epoch,
    ver = version;
  const events = [];
  let cursor = ver + 1;
  while (cursor > 1) {
    const result = await api(
      "audit?item=" + encodeURIComponent(k) + "&before=" + cursor,
    );
    if (!session || start !== epoch || ver !== version) return;
    events.push(...result.events);
    if (result.events.length < 100) break;
    cursor = events.at(-1).seq;
  }
  const x = by(k),
    s = who(x);
  // History opened directly from the ledger may predate the visible audit page.
  // Read older pages only until we reach this payment.
  if (x.kind === "payment" && events.length) {
    if (!audit.length || audit[0].seq !== version) await loadAudit();
    while (audit.at(-1)?.seq > events.at(-1).seq) {
      const before = audit.at(-1).seq;
      await loadAudit(before);
      if (!session || start !== epoch || ver !== version) return;
      if (audit.at(-1).seq >= before) break;
    }
  }
  if (!session || start !== epoch || ver !== version) return;
  const fees = s ? b.bills.filter((z) => z.student === s.id) : [];
  const heading = s
    ? '<div class="trace-person">' +
      studentTag(s) +
      "<div><b>" +
      e(s.batch) +
      "</b><small>Year " +
      e(s.year) +
      "</small></div></div>"
    : "";
  const snapshot = fees.length
    ? '<div class="trace-totals">' +
      line("Total fees", money(sum(fees, "amount"))) +
      line("Paid to date", money(sum(fees, "paid"))) +
      line("Due now", money(fees.reduce((n, f) => n + due(f), 0))) +
      line("Total left now", money(sum(fees, "left"))) +
      "</div>"
    : "";
  const payment = x.kind === "payment";
  const title = payment
    ? feeName(x) + " · " + x.receipt
    : x.head || x.type || x.name || readableKind[x.kind];
  const summary = payment
    ? '<div class="trace-summary"><div><small>' +
      e(title) +
      "</small><strong>" +
      money(x.amount) +
      (x.void ? " · Cancelled" : "") +
      "</strong><small>" +
      fmt(x.date) +
      " · " +
      e(x.method) +
      "</small></div><div><small>Received by</small>" +
      auditRole(x.collector) +
      "<small>" +
      time(x.created) +
      "</small></div></div>"
    : "<h3>" + e(title) + "</h3>";
  const timeline = events
    .map((z) => {
      const balance = auditBalances.get(z.seq);
      const changes = diff(z);
      return (
        '<article class="trace-event"><div class="trace-heading">' +
        traceBadge(z) +
        auditRole(z.actor) +
        "<small>" +
        time(z.at) +
        " · #" +
        z.seq +
        "</small></div>" +
        (z.reason
          ? '<div class="trace-reason"><b>Reason</b> ' + e(z.reason) + "</div>"
          : "") +
        (balance
          ? '<div class="trace-balances"><span>Before <b>' +
            money(balance.before) +
            "</b></span>" +
            ic("right", 16) +
            "<span>" +
            (z.action === "add" ? "After payment" : "After change") +
            " <b>" +
            money(balance.after) +
            "</b></span></div>"
          : "") +
        "<dl>" +
        changes
          .map(
            ([key, prev, next]) =>
              "<div><dt>" +
              e(key) +
              "</dt><dd>" +
              (z.prior
                ? "<del>" + e(prev) + "</del> " + ic("right", 14) + " "
                : "") +
              "<b>" +
              e(next) +
              "</b></dd></div>",
          )
          .join("") +
        "</dl></article>"
      );
    })
    .join("");
  modal(
    "Change history",
    '<div class="trace">' +
      heading +
      summary +
      snapshot +
      '<div class="trace-list">' +
      timeline +
      "</div></div>",
  );
}
function modal(title, html, fn = null, label = "Save") {
  rev = version;
  submitter = fn;
  dlg.innerHTML = `<header><h2>${e(title)}</h2>${btn("close", "×", "sm")}</header>${fn ? '<form id="editor">' : ""}${html}<div role="alert" class="error"></div>${fn ? '<div class="actions">' + btn("close", "Cancel") + '<button class="primary">' + label + "</button></div></form>" : ""}`;
  dlg.classList.toggle(
    "wide",
    !!dlg.querySelector(
      ".month-grid, .fees-list, .importList, #admissionTotal, .receipt-preview",
    ),
  );
  archiveControls(dlg);
  dlg.scrollTop = 0;
  if (!dlg.open) dlg.showModal();
}
async function save(action, id, data, reason) {
  const nonce = crypto.randomUUID();
  const { item, backupFailed } = await api("change", {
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
  flash(
    backupFailed
      ? "Saved. Backup failed. Tell Admin and do not enter this again."
      : "Saved to the ledger",
  );
  if (item.kind === "payment" && !item.void) receipt(item);
  else if (
    item.kind === "student" &&
    !item.void &&
    !(action === "enroll" && data.students.length > 1)
  )
    ledger(item.id);
}
function windowSelect(k) {
  id = k;
}

let period = 7,
  pendingFilter = "All",
  closingDate = day();
function archiveControls(root) {
  if (!archiveBatch) return;
  const actions = [
    "reportPdf",
    "addStudent",
    "addPlan",
    "pay",
    "collect",
    "pickFee",
    "edit",
    "existing",
    "import",
    "void",
    "restore",
    "track",
    "supply",
    "closeDay",
    "editBill",
    "tariff",
    "access",
    "expense",
    "category",
    "salary",
  ];
  for (const button of root.querySelectorAll("[data-a]")) {
    if (
      actions.includes(button.dataset.a) ||
      (button.dataset.a === "page" &&
        ["2", "9", "12"].includes(button.dataset.id))
    )
      button.remove();
  }
}
function render() {
  if (!session) return;
  const statsPage = () =>
    heading(
      page === 10 ? "Students" : "Pending fees",
      page === 10
        ? "Find a student, check balances or collect a fee."
        : "Outstanding installments due today or earlier.",
      page === 10
        ? btn("addStudent", ic("user") + " New admission", "primary")
        : "",
    ) +
    filters() +
    (page === 11
      ? '<div class="toolbar">' +
        desk.seg(
          "pendingFilter",
          ["All", "Due today", "Overdue", "7+ days", "30+ days"],
          pendingFilter,
        ) +
        "</div>"
      : "") +
    '<div class="panel">' +
    desk.studentRows(
      b,
      page === 10 && pagedStudents
        ? (s) => pagedStudents.students.some((ps) => ps.id === s.id)
        : (s) => find(s, course) && (!yr || s.year === yr),
      pendingFilter,
      page === 11,
    ) +
    (page === 10 ? pagerHtml() : "") +
    "</div>";
  const views = [
    () => desk.home(b, admin, period),
    trail,
    () => settings() + tariffPanel(),
    admissions,
    program,
    program,
    program,
    supply,
    challans,
    accounts,
    statsPage,
    statsPage,
    () => desk.cashPage(b, closingDate, admin),
    overview,
  ];
  if (!admin && [1, 2, 13].includes(page)) page = 0;
  const warning = backupInfo?.sessionFailed
    ? '<div class="note" role="alert">Academic session backup failed. Check storage and retry in Settings.</div>'
    : backupInfo?.failed
      ? '<div class="note" role="alert">Local backup failed. Your saved entries are still in the ledger. Check storage and the recovery key, then retry in Settings.</div>'
      : "";
  const recovered = archiveBatch
    ? '<div class="note" role="status"><strong>Read-only session · ' +
      e(archiveBatch) +
      "</strong> · Student records only. The original ledger is unchanged.</div>"
    : location.hostname === "127.0.0.1" && location.port === "8792"
      ? '<div class="note" role="status"><strong>Recovered copy</strong> · Changes here stay separate from the original ledger.</div>'
      : "";
  app.innerHTML = desk.layout(
    page,
    admin,
    b,
    recovered + warning + views[page](),
    me,
  );
  archiveControls(app);
  if (page === 0) desk.drawChart(b, period);
  if (page === 12) closingAmounts();
}
window.addEventListener("resize", () => {
  if (session && page === 0) desk.drawChart(b, period);
});
document.addEventListener("keydown", (ev) => {
  if (!session || dlg.open) return;
  if (ev.key === "Escape") {
    $("#matches").innerHTML = "";
    document.body.classList.remove("drawer");
  }
  if (ev.key === "/" && !ev.target.matches("input,textarea,select")) {
    ev.preventDefault();
    $("#q").focus();
  }
  if (ev.key === "Enter" && ev.target.id === "q") {
    ev.preventDefault();
    $("#matches button")?.click();
  }
});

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
      "Reports",
      "Collections, dues and institute spending",
      '<div class="row wrap">' +
        btn("reportPdf", ic("download", 16) + " Monthly PDF", "primary") +
        btn("csv", ic("download", 16) + " Export transactions", "lite") +
        "</div>",
    ) +
    `<div class="quickbar"><span>Quick actions:</span>${btn("addStudent", icon("plus") + " New admission", "primary sm")}${btn("page", "Admissions", "lite sm", 3)}${btn("page", "Challans", "lite sm", 8)}${btn("page", "Payroll & Expenses", "lite sm", 9)}</div>` +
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
const studentBtn = (s) => btn("ledger", "Fees & Ledger", "lite", s.id);
const chargeBtn = (x) =>
  (x.left ? btn("pay", "Collect Fee", "primary", x.id) : "") +
  btn("challan", "Challan", "", x.id);
function paymentAttribution(x) {
  const collector =
    by(x.id)?.collector || (x.created === x.updated ? x.actor : null);
  return collector
    ? ["Received by", userName(collector)]
    : ["Last updated by", userName(x.actor)];
}
function admissions() {
  const latest = new Map();
  for (const p of b.payments) {
    const previous = latest.get(p.bill);
    if (!previous || p.created > previous.created) latest.set(p.bill, p);
  }
  function lastReceipt(bill) {
    const p = latest.get(bill.id);
    if (!p) return bill.opening ? "Opening credit" : "—";
    const [label, account] = paymentAttribution(p);
    return (
      "<strong>" +
      label +
      " " +
      account +
      "</strong><small>" +
      e(p.receipt) +
      " · " +
      fmt(p.date) +
      "</small>"
    );
  }
  const list = b.bills.filter(
    (x) =>
      x.kind === "student" &&
      (pagedStudents
        ? pagedStudents.students.some((ps) => ps.id === x.student)
        : find(x, course) && (!yr || yr === x.person.year)),
  );
  return (
    heading(
      "Admissions ledger",
      "Registration, admission fees and student balances",
      btn("addStudent", icon("plus") + " New admission", "primary"),
    ) +
    `<div class="quickbar"><span>Quick shortcuts:</span>${btn("page", "Challans", "lite sm", 8)}${btn("page", "Exams & Alumni", "lite sm", 7)}${btn("page", "Payroll & Expenses", "lite sm", 9)}</div>` +
    '<div class="tools">' +
    btn("existing", ic("log") + " Existing student", "line") +
    btn("import", ic("upload") + " Import a batch", "line") +
    "</div>" +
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
      '<div class="admission-list">' +
        table(
          [
            "Student",
            "Admission fee",
            "Status / Months",
            "Latest receipt",
            "Actions",
          ],
          list.map((x) => [
            desk.personLink(x.person) +
              "<small>Father · " +
              e(x.person.father) +
              "</small>",
            money(x.amount) + "<small>" + money(x.paid) + " paid</small>",
            status(x),
            lastReceipt(x),
            '<div class="fee-actions">' +
              studentBtn(x.person) +
              chargeBtn(x) +
              "</div>",
          ]),
          "Use New admission to register a student, or check your filters.",
        ) +
        pagerHtml() +
        "</div>",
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
            ? statusBadge(
                installmentStatus({
                  left: sum(parts, "left"),
                  paid: sum(parts, "paid"),
                  date: parts
                    .filter((p) => p.left)
                    .map((p) => p.date)
                    .sort()[0],
                }),
              )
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
        "Status / Months",
        "",
      ],
      list.map((s) => {
        const ts = tuition.filter((x) => x.student === s.id);
        return [
          name(s),
          money(sum(ts)),
          money(sum(ts, "paid")),
          money(sum(ts, "left")),
          ts.length
            ? ts
                .map(
                  (x) => "<div>Year " + x.year + " · " + status(x) + "</div>",
                )
                .join("")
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
  const today = day();
  return `<div class="month-summary row wrap">
      ${statusBadge(feeStatus(x, today))}
      <strong>${progressText(x)}</strong>
      <span>${money(x.paid)} paid · ${money(x.left)} left</span>
    </div>
    <div class="month-grid">${x.schedule
      .map((part, i) => {
        const label = installmentStatus(part, today);
        return `<article class="month-item" data-state="${label}">
        <div class="row between"><strong>${monthName(part.date)}</strong>${statusBadge(label)}</div>
        <small>#${i + 1} · Due ${part.date}</small>
        <div>${money(part.paid)} paid${part.left ? " · " + money(part.left) + " left" : ""}</div>
        ${part.left ? btn("pay", "Pay this month", "primary mini", x.id + "|" + part.date) + btn("print", "Print challan", "sm", x.id + "|" + i) : ""}
      </article>`;
      })
      .join("")}</div>`;
}
function challans() {
  const chooser = chooseStudent();
  return (
    heading(
      "Challans & installments",
      "Check payments by due month and print challans for outstanding installments.",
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
    tabs(["Expenses", "Salary sheet"]) +
    (tab === 0
      ? '<div class="grid">' +
        card(
          "Expected bills",
          money(
            active(rows, "category").reduce(
              (n, c) => n + categoryRate(c, month),
              0,
            ),
          ),
        ) +
        card("Bills paid", money(sum(expenses.filter((x) => x.category)))) +
        card(
          "Total expenses",
          money(sum(expenses) + sum(salaries.filter((x) => x.paid))),
          "Includes paid salaries for the month",
        ) +
        "</div>"
      : "") +
    (tab === 1
      ? panel(
          "Staff salaries",
          table(
            [
              "Staff",
              "Base",
              "Deduction",
              "Net payable",
              "Status",
              "Method",
              "Updated by",
              "",
            ],
            salaries.map((x) => [
              e(x.name) + "<small>" + e(x.position) + "</small>",
              money(x.base),
              money(x.cut),
              money(x.amount),
              x.paid ? badge("Paid", "good") : badge("Pending", "warn"),
              x.paid ? e(x.method || "Set method") : "—",
              stamp(x),
              controls(x),
            ]),
          ),
          btn("salary", "Add salary", "primary"),
        )
      : panel(
          "Recurring monthly expenses",
          table(
            ["Expense", "Expected", "Actually paid", "Status", "Actions"],
            active(rows, "category").map((c) => {
              const paid = expenses.find((x) => x.category === c.id);
              return [
                e(c.name),
                money(categoryRate(c, month)),
                paid ? money(paid.amount) : "—",
                paid
                  ? badge("Paid", "good")
                  : badge(
                      month > day().slice(0, 7) ? "Upcoming" : "Pending",
                      "warn",
                    ),
                (!paid && month <= day().slice(0, 7)
                  ? btn("expense", "Record paid", "lite", c.id)
                  : "") +
                  btn("editBill", "Edit", "line", c.id) +
                  btn("void", "Cancel", "danger", c.id) +
                  history(c),
              ];
            }),
          ),

          btn("category", "Add category", "lite"),
        ) +
        panel(
          "Expense ledger · " + money(sum(expenses)),
          table(
            ["Expense", "Amount", "Date", "Method", "Account", ""],
            expenses.map((x) => [
              e(x.name) + "<small>" + e(x.note) + "</small>",
              money(x.amount),
              x.date,
              e(x.method || "Set method"),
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
    `<p>${e(s.father)} · ${e(s.phone)} · ${s.course} · ${e(s.batch)} · Year ${s.year} · ${s.status}</p><div class="tools">${controls(s)}${btn("studentChallans", "Challans", "lite", s.id)}${admin && !archiveBatch ? btn("deleteStudent", "Delete permanently", "danger", s.id) : ""}</div><div class="grid">${card("Paid to date", money(sum(bs, "paid")), bs.some((a) => a.opening) ? "Includes opening amounts" : "")}${card("Total left", money(sum(bs, "left")))}${card("Due now", money(bs.reduce((n, a) => n + due(a), 0)))}</div>` +
      panel(
        "Fees",
        table(
          ["Fee", "Remaining", "Status / Months", "Actions"],
          bs.map((x) => [
            '<div class="fees-list">' +
              e(x.head) +
              " · Y" +
              x.year +
              "<small>" +
              e(x.note) +
              "</small></div>",
            money(x.left),
            status(x),
            '<div class="fee-actions">' +
              chargeBtn(x) +
              (x.kind === "plan" ? controls(x) : "") +
              "</div>",
          ]),
        ),
        btn("addPlan", "Add fee / installments", "primary sm", id),
      ) +
      bs
        .filter((a) => a.opening)
        .map(
          (a) =>
            '<div class="note">' +
            e(a.head) +
            " · Opening credit " +
            money(a.opening) +
            "</div>",
        )
        .join("") +
      bs
        .filter((a) => a.count > 1)
        .map(
          (a) =>
            '<details class="inlineSchedule"><summary>' +
            e(a.head) +
            " · Year " +
            a.year +
            " · " +
            progressText(a) +
            "</summary>" +
            schedule(a) +
            "</details>",
        )
        .join("") +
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
                e(paymentAttribution(x).join(" ")) +
                " · " +
                e(receiptMonths(x).join(", ")) +
                "</small>" +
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
function receiptMonths(p) {
  return p.parts?.map((a) => monthName(a.date) + " · " + money(a.paid)) || [];
}
// Spell the integer PKR amount using the numbering convention used on local receipts.
function rupeesInWords(amount) {
  const ones = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
  ];
  const tens = [
    "",
    "",
    "twenty",
    "thirty",
    "forty",
    "fifty",
    "sixty",
    "seventy",
    "eighty",
    "ninety",
  ];
  function words(n) {
    if (n < 20) return ones[n];
    if (n < 100)
      return tens[Math.floor(n / 10)] + (n % 10 ? "-" + ones[n % 10] : "");
    for (const [size, label] of [
      [10000000, "crore"],
      [100000, "lakh"],
      [1000, "thousand"],
      [100, "hundred"],
    ]) {
      if (n >= size)
        return (
          words(Math.floor(n / size)) +
          " " +
          label +
          (n % size ? " " + words(n % size) : "")
        );
    }
  }
  const value = words(amount);
  return (
    value[0].toUpperCase() +
    value.slice(1) +
    (amount === 1 ? " rupee" : " rupees") +
    " only"
  );
}
const paymentDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
function receiptSlip(x, fee, copy) {
  const student = fee.person;
  const field = (label, value) =>
    `<div><div class="slip-label">${label}</div><div class="slip-value" dir="auto">${e(value)}</div></div>`;
  const parts = x.parts || [];
  const allocation =
    parts.length === 1
      ? monthName(parts[0].date)
      : parts.length
        ? parts.length + " installments"
        : "Not itemized";
  const many =
    parts.length > 1
      ? `<div class="slip-parts">${parts.map((part) => `<div>${monthName(part.date)} <b>${e(money(part.paid))}</b></div>`).join("")}</div>`
      : "";
  return `<div class="fee-slip${parts.length > 6 ? " compact-slip" : ""}">
   <div class="slip-top">
     <div class="slip-identity">${desk.logo}<div>
      <div class="slip-school">Jinnah Institute of Medical Sciences</div>
      <div class="slip-campus">Sheikhupura <span>•</span> Accounts Office</div>
     </div></div>
     <div class="slip-reference"><div class="slip-label">Payment receipt</div><b>${e(x.receipt)}</b></div>
   </div>
   <div class="slip-meta">
     <span class="slip-copy">${copy}</span>
     <span>Payment date <b>${paymentDate.format(new Date(x.date))}</b></span>
   </div>
   <div class="slip-student">
    ${field("Student name", student.name)}
    ${field("Father’s name", student.father || "—")}
    ${field("Roll no.", student.roll)}
    ${field("Program", student.course)}
    ${field("Academic session", student.batch)}
    ${field("Fee year", "Year " + fee.year)}
   </div>
   <div class="slip-charge">
     ${field("Fee description", fee.head)}
     ${field("Installment", allocation)}
     ${field("Method", x.method)}
     ${field("Amount received", money(x.amount))}
   </div>
   ${many}
   <div class="slip-words"><b>In words</b> ${e(rupeesInWords(x.amount))}</div>
   ${x.note ? `<div class="slip-note"><b>Reference</b> ${e(x.note)}</div>` : ""}
   <div class="slip-bottom">
     ${field(...paymentAttribution(x))}
     ${field("Current " + fee.head.toLowerCase() + " balance", money(fee.left))}
     <div class="slip-sign">Authorized signature</div>
   </div>
 </div>`;
}
const receiptCopies = {
  both: ["Student copy", "Office copy"],
  student: ["Student copy"],
  office: ["Office copy"],
};
function printPayment(x, fee, mode) {
  const copies = receiptCopies[mode] || receiptCopies.both;
  const root = $("#paper");
  root.innerHTML =
    '<div class="receipt-sheet">' +
    copies
      .map(
        (copy) =>
          '<div class="slip-block">' + receiptSlip(x, fee, copy) + "</div>",
      )
      .join("") +
    "</div>";
  window.print();
}
function receipt(x) {
  const fee = bill(x.bill);
  modal(
    "Receipt " + x.receipt,
    '<div class="receipt-preview">' +
      receiptSlip(x, fee, "Student copy") +
      "</div>" +
      '<div class="slip-actions"><label>Print copies<select id="receiptCopies"><option value="both">Student + office</option><option value="student">Student only</option><option value="office">Office only</option></select></label>' +
      btn("ledger", "Back to ledger", "line", fee.student) +
      btn("printReceipt", ic("print", 16) + " Print receipt", "primary", x.id) +
      "</div>",
  );
  $("#receiptCopies").onchange = (ev) => {
    $(".receipt-preview .slip-copy").textContent =
      receiptCopies[ev.target.value][0];
  };
}
const actionNames = {
  add: "Added",
  edit: "Edited",
  void: "Cancelled",
  restore: "Restored",
  configure: "Rules updated",
  access: "Access updated",
};
const actionLabel = (a) => actionNames[a] || a;
const userName = (value) =>
  value === "admin"
    ? "Admin"
    : value === "accountant"
      ? "Accountant"
      : "Unknown";
const who = (x) => recordStudent(x, by);
function feeName(x) {
  const fee = x.kind === "payment" ? by(x.bill) : x;
  return fee?.kind === "student" ? "Admission" : fee?.head || "Fee";
}
const readableKind = {
  student: "Student",
  plan: "Fee plan",
  payment: "Fee payment",
  expense: "Expense",
  category: "Monthly bill",
  salary: "Payroll",
  track: "Student documents",
  settings: "Protection rules",
  access: "Accountant access",
  closing: "Daily closing",
  tariff: "Course fees",
};
const fields = {
  student: "Student",
  bill: "Fee account",
  head: "Fee type",
  parts: "Installments",
  admissionCount: "Installments",
  admissionInterval: "Months between installments",
  admissionYear: "Admission year",
  opening: "Opening credit",
  roll: "Roll number",
  course: "Program",
  batch: "Session",
  date: "Date",
  base: "Base salary",
  cut: "Deduction",
  paid: "Paid",
  amount: "Amount",
  method: "Payment method",
  father: "Father’s name",
  receipt: "Receipt number",
  phone: "Phone",
  name: "Name",
  year: "Year",
  note: "Reference",
  void: "Record status",
  admission: "Admission fee",
  count: "Installments",
  interval: "Months between installments",
  category: "Expense category",
  rates: "Monthly estimates",
  allowVoid: "Allow cancellations",
  reason: "Require a reason",
  lock: "Lock after 24 hours",
  payrollLock: "Restrict payroll edits",
  enabled: "Account enabled",
  reset: "PIN reset",
  board: "Board exam",
  exam: "Internal exam",
};
const currencyFields = new Set([
  "admission",
  "amount",
  "base",
  "cut",
  "discount",
  "opening",
  "expected",
  "counted",
  "tuition",
  "exam",
  "board",
]);
function displayField(key, v) {
  if (v == null || v === "") return "—";
  if (key === "void") return v ? "Cancelled" : "Active";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (key === "student" || key === "bill") {
    const target = by(v),
      s = who(target);
    if (!s) return "Unavailable";
    return [s.name, s.roll, key === "bill" ? feeName(target) : ""]
      .filter(Boolean)
      .join(" · ");
  }
  if (key === "category") return by(v)?.name || "Unassigned";
  if (key === "parts") return receiptMonths({ parts: v }).join(" / ") || "—";
  if (key === "rates")
    return (
      Object.entries(v)
        .sort()
        .map(([m, n]) => monthName(m + "-01") + " · " + money(n))
        .join(" / ") || "—"
    );
  if (currencyFields.has(key)) return money(v);
  if (key === "date") return fmt(v);
  if (key === "month") return monthName(v + "-01");
  return String(v);
}
function diff(event) {
  const before = event.prior || {},
    after = event.current;
  return [...new Set([...Object.keys(after), ...Object.keys(before)])]
    .filter(
      (k) =>
        ![
          "id",
          "generation",
          "created",
          "updated",
          "actor",
          "kind",
          "collector",
        ].includes(k) &&
        JSON.stringify(before[k]) !== JSON.stringify(after[k]) &&
        !(k === "void" && !event.prior) &&
        !(!event.prior && after[k] === ""),
    )
    .map((k) => [
      k === "opening" && after.kind === "closing"
        ? "Opening cash"
        : fields[k] || k.charAt(0).toUpperCase() + k.slice(1),
      displayField(k, before[k]),
      displayField(k, after[k]),
    ]);
}
function labelOf(x) {
  const s = who(x);
  return [
    readableKind[x.kind],
    x.receipt,
    x.kind === "student" ? "" : x.name,
    x.kind === "payment" ? feeName(x) : x.head,
    x.type,
    x.kind === "tariff" ? x.course : "",
    s?.name,
    s?.roll,
    s?.course,
    s?.batch,
  ]
    .filter(Boolean)
    .join(" · ");
}
const studentTag = (s) =>
  by(s.id)?.void
    ? "<strong>" +
      e(s.name) +
      "<small>" +
      e(s.roll) +
      " · Cancelled</small></strong>"
    : desk.personLink(s);
const auditRole = (role) =>
  '<span class="audit-user">' + ic("user", 14) + userName(role) + "</span>";
const traceBadge = (z) =>
  badge(
    actionLabel(z.action),
    z.action === "void" ? "bad" : z.action === "edit" ? "warn" : "good",
  );
function auditShort(z) {
  const x = z.current;
  if (x.kind === "payment") {
    const balances = auditBalances.get(z.seq);
    const amount =
      z.action === "edit" && z.prior.amount !== x.amount
        ? money(z.prior.amount) + " → " + money(x.amount)
        : money(x.amount);
    return (
      '<strong class="audit-amount">' +
      amount +
      "</strong>" +
      (balances
        ? "<small>Balance after · " + money(balances.after) + "</small>"
        : "")
    );
  }
  if (z.prior && z.action !== "void" && z.action !== "restore") {
    const changes = diff(z);
    return (
      changes
        .slice(0, 2)
        .map(
          ([f, a, b]) =>
            "<strong>" +
            e(f) +
            "</strong><small>" +
            e(a) +
            " → " +
            e(b) +
            "</small>",
        )
        .join("") +
      (changes.length > 2
        ? "<small>+" + (changes.length - 2) + " more changes</small>"
        : "")
    );
  }
  if (x.kind === "student" || x.kind === "plan") {
    const charge = x.kind === "student" ? x.admission : x.amount;
    return (
      "<strong>" +
      money(charge) +
      "</strong><small>" +
      (x.opening ? "Opening credit · " + money(x.opening) : "Fee charged") +
      "</small>"
    );
  }
  if (x.kind === "closing")
    return (
      "<strong>" + money(x.counted) + "</strong><small>Counted cash</small>"
    );
  if (x.amount != null)
    return (
      "<strong>" +
      money(x.amount) +
      "</strong><small>" +
      e(x.method || readableKind[x.kind]) +
      "</small>"
    );
  return e(x.state || x.course || readableKind[x.kind]);
}
function auditTable(list) {
  return table(
    ["Student / record", "Activity", "Amount / change", "Recorded by", ""],
    list.map((z) => {
      const x = z.current,
        s = who(x),
        payment = x.kind === "payment";
      const title = payment
        ? feeName(x) + " · " + x.receipt
        : x.head || x.type || readableKind[x.kind];
      const item = s
        ? studentTag(s)
        : "<strong>" +
          e(x.name || x.course || readableKind[x.kind]) +
          "</strong>";
      const collector = by(x.id)?.collector || (!z.prior ? z.actor : null);
      return [
        item,
        '<div class="audit-line">' +
          traceBadge(z) +
          "<b>" +
          e(title) +
          "</b></div>" +
          (payment
            ? "<small>" +
              fmt(x.date) +
              " · " +
              e(x.method) +
              (x.parts?.length
                ? " · " + e(x.parts.map((t) => monthName(t.date)).join(", "))
                : "") +
              "</small>"
            : "") +
          (z.reason
            ? '<small class="audit-reason">' + e(z.reason) + "</small>"
            : ""),
        auditShort(z),
        auditRole(z.actor) +
          "<small>" +
          time(z.at) +
          "</small>" +
          (payment && z.prior && collector
            ? "<small>Received by " + userName(collector) + "</small>"
            : ""),
        btn("history", "Details " + ic("right", 14), "soft mini", x.id) +
          (by(z.item)?.void && by(z.item).updated === x.updated
            ? btn("restore", "Restore", "lite", z.item)
            : ""),
      ];
    }),
    "No matching activity in the loaded history.",
  );
}
function accountTotals(list) {
  const payments = list.flatMap((x) => x.receipts.map((t) => t.p));
  const total = sum(payments),
    cash = sum(payments.filter((p) => p.method === "Cash"));
  const collector = (role) => sum(payments.filter((p) => p.collector === role));
  return (
    '<div class="kpis audit-metrics">' +
    desk.metric(
      "Fees collected",
      total,
      payments.length +
        (payments.length === 1 ? " receipt" : " receipts") +
        " · " +
        list.length +
        (list.length === 1 ? " student" : " students"),
      "wallet",
      1,
    ) +
    desk.metric(
      "Received by Admin",
      collector("admin"),
      "Cash and bank",
      "user",
      0,
    ) +
    desk.metric(
      "Received by Accountant",
      collector("accountant"),
      "Cash and bank",
      "people",
      2,
    ) +
    desk.metric(
      "Cash received",
      cash,
      "Bank · " + money(total - cash),
      "bank",
      4,
    ) +
    "</div>"
  );
}
function collectionRows(list) {
  return (
    list
      .map(
        ({ person: s, received, total, paid, due, left, receipts }) => `
 <article class="collection-entry">
 <div class="collection-line">${studentTag(s)}<div class="collection-amount"><small>Paid on this date</small><strong>${money(received)}</strong></div>
 <div><small>Total fees</small><b>${money(total)}</b></div><div><small>Paid to date</small><b>${money(paid)}</b></div>
 <div><small>Due now</small><b class="${due ? "audit-due" : ""}">${money(due)}</b></div>
 <div><small>Total left</small><b>${money(left)}</b></div></div>
 <div class="collection-slips">${receipts
   .map(
     ({ p, head }) => `<div class="collection-slip">
 <div><b>${e(head)}</b><small>${e(p.receipt)} · ${e(p.method)}</small></div>
 <div><small>Installments</small>${e(receiptMonths(p).join(" / ") || "Oldest first")}</div>
 <div><small>Received by</small>${auditRole(p.collector)}<small>${time(p.created)}</small></div>
 <b class="audit-amount">${money(p.amount)}</b>
 <div class="collection-buttons">${btn("receipt", "Receipt", "line mini", p.id)}${btn("history", "History", "soft mini", p.id)}</div></div>`,
   )
   .join("")}</div>
 </article>`,
      )
      .join("") || '<div class="blank">No matching payments on this date.</div>'
  );
}
function trail() {
  const date = auditDate || day();
  const matches = (s) => s.toLowerCase().includes(search.trim().toLowerCase());
  const daily = dailyCollections(b, date).filter((row) =>
    matches(
      [
        row.person.name,
        row.person.roll,
        row.person.course,
        row.person.batch,
        ...row.receipts.map(({ p, head }) =>
          [head, p.receipt, p.method].join(" "),
        ),
      ].join(" "),
    ),
  );
  const activity = audit.filter((z) =>
    matches(
      [
        labelOf(z.current),
        z.actor,
        z.action,
        actionLabel(z.action),
        z.reason,
        time(z.at),
        z.current.date,
        z.current.method,
      ].join(" "),
    ),
  );
  const input =
    '<input type="search" id="find" aria-label="Search history" placeholder="' +
    (tab === 0
      ? "Student, roll number, course or receipt"
      : "Student, receipt, user or action") +
    '" value="' +
    e(search) +
    '">';
  return (
    '<div class="audit-page">' +
    heading(
      "Activity log",
      "Collections, account changes and sign-ins · Pakistan time",
      tab === 1
        ? btn("export", ic("download", 16) + " Download loaded history", "line")
        : "",
    ) +
    '<div class="audit-nav">' +
    tabs(["Daily collections", "Record history", "Sign-ins & printing"]) +
    "</div>" +
    (tab === 0
      ? '<div class="audit-filters">' +
        input +
        '<div class="audit-date">' +
        btn("todayAudit", "Today", date === day() ? "soft" : "line") +
        '<input type="date" aria-label="Collection date" data-filter="auditDate" value="' +
        date +
        '" max="' +
        day() +
        '"></div></div>' +
        accountTotals(daily) +
        '<div class="panel"><div class="collection-title"><h2>' +
        (date === day() ? "Today’s collections" : fmt(date)) +
        "</h2><small>Balances are current across all fees. Paid to date includes opening credits.</small></div>" +
        collectionRows(daily) +
        "</div>"
      : tab === 1
        ? '<div class="audit-filters">' +
          input +
          badge(
            audit.filter((x) => x.action === "edit").length + " edited",
            "warn",
          ) +
          badge(
            audit.filter((x) => x.action === "void").length + " cancelled",
            "bad",
          ) +
          "</div>" +
          '<div class="audit-table">' +
          panel(
            "Record history",
            auditTable(activity),
            "<small>Newest first · " +
              audit.length +
              " loaded</small>" +
              (audit.at(-1)?.seq > 1 ? btn("older", "Load older", "sm") : ""),
          ) +
          "</div>"
        : panel(
            "Latest 100 account events",
            table(
              ["When", "Account", "Event"],
              logs.map((l) => [
                time(l.at),
                auditRole(l.role),
                e(
                  l.event.replace(/[a-f0-9-]{36}/gi, (id) =>
                    by(id) ? labelOf(by(id)) : "Record",
                  ),
                ),
              ]),
            ),
          )) +
    "<small>Last monthly email accepted by Brevo · " +
    e(
      report
        ? report.month + " · " + time(report.sent)
        : "No delivery recorded",
    ) +
    "</small></div>"
  );
}
const rules = {
  lock: "Lock accountant edits and cancellations after 24 hours",
  reason: "Require a reason for edits",
  allowVoid: "Allow accountant to cancel entries (history is always kept)",
  payrollLock: "Only Admin may change existing salary records",
};
function sessionBackupPanel() {
  const list = backupInfo.sessions || [];
  return panel(
    "Academic session backups",
    '<div class="pad backup-details"><p>One encrypted file per batch, updated automatically when its records change. Includes students, fees, receipts and installment history across all programs. Shared expenses and payroll stay in the full backup.</p>' +
      "<p>Open <strong>Recover Backup.cmd</strong> and choose the session’s S-number to review a read-only copy.</p>" +
      "<details><summary>Session folder</summary><code>" +
      e(backupInfo.sessionFolder) +
      "</code></details></div>" +
      table(
        ["Academic session", "Students", "Last verified (PKT)", ""],
        list.map((item) => [
          "<strong>" +
            e(item.batch) +
            "</strong><small>" +
            e(item.name) +
            "</small>",
          item.students,
          time(item.at),
          btn(
            "sessionBackup",
            ic("download", 16) + " Download session",
            "lite",
            item.batch,
          ),
        ]),
        "Add a student with a batch to create the first session backup.",
      ),
    badge(
      backupInfo.failed || backupInfo.sessionFailed
        ? "Check backups"
        : "Automatic",
      backupInfo.failed || backupInfo.sessionFailed ? "bad" : "good",
    ),
  );
}
function backupPanel() {
  if (!backupInfo) return "";
  const { at, version: saved, folder, keyPath, failed } = backupInfo;
  const state = failed
    ? badge("Backup failed", "bad")
    : saved === version
      ? badge("Verified", "good")
      : badge("Behind", "warn");
  return panel(
    "Backup & recovery",
    '<div class="pad backup-details"><div class="row wrap">' +
      state +
      "<strong>" +
      (at
        ? "Last verified " + time(at) + " PKT · Ledger " + saved
        : "No verified copy yet") +
      "</strong></div>" +
      "<p>Each ledger save creates an encrypted backup on this computer. Keep a recent .bak file on a separate device and keep the key somewhere else. Both are needed for recovery.</p>" +
      "<details><summary>Where are my files? How do I recover?</summary>" +
      "<p>Backup folder<br><code>" +
      e(folder) +
      "</code></p><p>Recovery key<br><code>" +
      e(keyPath) +
      "</code></p>" +
      "<p>Open Recover Backup.cmd in the project folder. Choose a backup by date or paste the path to a downloaded file. Check the last receipt and outstanding balances in the separate copy before using it.</p></details></div>",
    btn("backup", "Download encrypted backup", "primary"),
  );
}
function openPasswordModal(forced = false) {
  modal(
    forced ? "Set your new password" : "Change password",
    `<p class="muted">${forced ? "Please set a personal password before continuing." : "Update your login password."}</p>` +
      `<label>Current password<input required type="password" name="current" minlength="6" autocomplete="current-password"></label>` +
      `<label>New password<input required type="password" name="next" minlength="6" maxlength="128" autocomplete="new-password"></label>` +
      `<label>Confirm new password<input required type="password" name="confirm" minlength="6" maxlength="128" autocomplete="new-password"></label>`,
    async (d) => {
      if (d.next !== d.confirm) throw Error("New passwords do not match");
      await api("password", { current: d.current, next: d.next });
      if (me) me.must_change = false;
      dlg.close();
      flash("Password updated");
    },
    "Save password",
  );
}
function settings() {
  const cfg = by("settings") || defaults,
    user = by("access-accountant") || { enabled: true };
  return (
    heading("Access & audit controls", "Only Admin can manage staff accounts and rules.") +
    backupPanel() +
    (backupInfo?.sessionFolder ? sessionBackupPanel() : "") +
    panel(
      "Staff & accounts",
      table(
        ["Name", "Email", "Role", "Status", "Actions"],
        staffList.map((u) => [
          e(u.name) + (u.must_change ? "<small>Must change password</small>" : ""),
          e(u.email),
          badge(u.role === "admin" ? "Admin" : "Accountant", u.role === "admin" ? "good" : ""),
          badge(u.enabled ? "Active" : "Disabled", u.enabled ? "good" : "bad"),
          (me && u.id === me.id
            ? badge("You")
            : btn("toggleStaff", u.enabled ? "Disable" : "Enable", u.enabled ? "danger sm" : "lite sm", u.id + "|" + (u.enabled ? 0 : 1))) +
            btn("resetStaff", "Reset password", "sm", u.id),
        ]),
        "No staff accounts yet.",
      ),
      btn("addStaff", "+ Add Staff", "primary sm"),
    ) +
    panel(
      "Global accountant switch",
      table(
        ["Role", "Access", ""],
        [
          [
            "All Accountants",
            badge(
              user.enabled ? "Active" : "Paused",
              user.enabled ? "good" : "bad",
            ),
            btn("access", "Pause / resume accountant access", "lite"),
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
    title = old
      ? "Edit admission"
      : opts.existing
        ? "Add existing student"
        : "New admission";
    html =
      field("name", "Student name") +
      field("father", "Father name", "text", "", true) +
      field("phone", "Contact number", "tel", "", true, 'maxlength="32"') +
      field("roll", "Roll number") +
      select("course", "Program", courses, courses[page - 4] || course) +
      field(
        "batch",
        "Batch (academic session)",
        "text",
        batch || day().slice(0, 4) + "–" + (Number(day().slice(0, 4)) + 2),
        false,
        old
          ? "readonly"
          : 'list="batchNames" maxlength="20" placeholder="Sep 2026–28"',
      ) +
      '<datalist id="batchNames">' +
      opt([...new Set(b.students.map((s) => s.batch))]) +
      "</datalist>" +
      year() +
      date("Admission date") +
      field("admission", "Admission fee (PKR)", "number", 0) +
      select(
        "admissionCount",
        "Admission payment plan",
        Array.from({ length: 36 }, (_, i) => [
          String(i + 1),
          i ? i + 1 + " installments" : "One-time (full fee)",
        ]),
        "1",
      ) +
      select(
        "admissionInterval",
        "Payment interval",
        Array.from({ length: 12 }, (_, i) => [
          String(i + 1),
          i ? "Every " + (i + 1) + " months" : "Monthly",
        ]),
        "1",
      ) +
      select("status", "Enrolment", ["Active", "Passed", "Withdrawn"]) +
      (old
        ? x.opening
          ? fieldNumber("opening", "Admission opening credit", x.opening)
          : ""
        : admissionFields(opts.existing));
  } else if (kind === "plan") {
    title = old ? "Edit fee schedule" : "Add fee / installments";
    html =
      student() +
      (x.opening ? fieldNumber("opening", "Opening credit", x.opening) : "") +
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
    const choices = a.schedule
      .filter((p) => p.left)
      .map((p) => [
        p.date,
        monthName(p.date) + " · " + money(p.left) + " left",
      ]);
    const next = a.schedule.find(
      (p) =>
        p.left &&
        (!opts.target || opts.target === "auto" || p.date === opts.target),
    );
    html =
      `<div class="full">${name(a.person)}<div class="hint">${e(a.head)} · Balance available ${money(a.left + (x.amount || 0))}</div></div>` +
      (!old && a.count > 1
        ? '<label class="full">Payment for<select name="target">' +
          opt(
            [
              ["auto", "Next / custom amount · oldest first"],
              ["full", "Full balance"],
              ...choices,
            ],
            opts.target || "auto",
          ) +
          "</select></label>"
        : "") +
      amount(next?.left) +
      date("Payment date") +
      (!old
        ? '<div id="allocation" class="full" aria-live="polite"></div>'
        : "") +
      select("method", "Payment method", ["Cash", "Bank"]) +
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
      select(
        "method",
        "Paid by",
        ["Cash", "Bank"],
        old && !x.method ? "" : "Cash",
      ) +
      checkBox("paid", "Salary paid", x.paid);
  } else if (kind === "category" || kind === "expense") {
    title = kind === "expense" ? "Record expense" : "Monthly expense category";
    const c = by(x.category || opts.category);
    extra.category = c?.id || "";
    html =
      field("name", "Name", "text", c?.name) +
      amount(c ? categoryRate(c, month) : undefined) +
      (kind === "expense"
        ? field(
            "date",
            "Payment date",
            "date",
            page === 9 && month !== day().slice(0, 7) ? month + "-01" : day(),
          ) +
          select("method", "Paid by", ["Cash", "Bank"], "Cash") +
          note("Description")
        : "");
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
      if (kind === "student" && !old) {
        data.father = data.father.trim() || "—";
        return save("enroll", undefined, { students: [data] });
      }
      if (kind === "payment" && !old)
        return reviewPayment({ ...data, ...extra, kind }, data);
      if (kind === "student" && !data.father.trim()) data.father = "—";
      await save(
        kind === "access" ? "access" : old ? "edit" : "add",
        kind === "access" ? "access-accountant" : x.id,
        { ...data, ...extra, kind },
        why,
      );
    },
    kind === "payment" && !old ? "Review payment" : "Save",
  );
  if (kind === "plan") preview();
  if (kind === "student") updateAdmissionInterval();
  if (kind === "payment" && !old) bindPayment(bill(extra.bill));
  if (kind === "student" && !old) bindAdmission();
  if (kind === "salary" || kind === "expense") {
    const f = $("#editor").elements.method;
    if (old && !x.method) {
      f.prepend(new Option("Choose method", "", "", true));
      f.value = "";
    }
  }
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
  if (el) {
    el.textContent = err.message;
    el.scrollIntoView({ block: "nearest" });
  } else flash(err.message);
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
      try {
        await api("login", {
          email: values.email,
          password: values.password,
        });
      } catch (err) {
        form.elements.password.value = "";
        form.elements.password.focus();
        throw err;
      }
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
  if (ev.target.id === "q") {
    const q = ev.target.value;
    $("#matches").innerHTML = q.trim()
      ? b.students
          .filter((s) => desk.matched(s, q))
          .slice(0, 7)
          .map(desk.personLink)
          .join("") || '<div class="empty">No students found</div>'
      : "";
  }
  if (ev.target.name === "counted" || ev.target.name === "openingCash")
    closingAmounts();
  if (ev.target.id === "find") {
    search = ev.target.value;
    pageNum = 1;
    if (page === 3 || page === 10) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        await loadStudentsPage();
        render();
        const el = $("#find");
        if (el) {
          el.focus();
          el.setSelectionRange(search.length, search.length);
        }
      }, 220);
      return;
    }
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
  if (k === "closingDate" && v && v <= day()) closingDate = v;
  if (k === "auditDate") auditDate = v && v < day() ? v : "";
  if (k === "course") {
    course = v;
    pageNum = 1;
  }
  if (k === "batch") {
    batch = v;
    pageNum = 1;
  }
  if (k === "yr") {
    yr = v;
    pageNum = 1;
  }
  if (k === "range") range = v;
  if (k === "id") id = v;
  if ((page === 3 || page === 10) && ["course", "batch", "yr"].includes(k)) {
    loadStudentsPage().then(() => render());
    return;
  }
  render();
});
async function click(a, k) {
  const x = by(k);
  if (a === "role") {
    if (session) return;
    role = k;
    const form = $("#login");
    form.classList.toggle("staff", role === "accountant");
    form.elements.username.value = role;
    form
      .querySelectorAll("[data-a=role]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.id === role)),
      );
    const pin = form.elements.pin;
    pin.type = "password";
    $("#reveal").setAttribute("aria-pressed", "false");
    $("#reveal").setAttribute("aria-label", "Show PIN");
    pin.value = "";
    pin.oninput();
    pin.focus();
    return;
  }
  if (!session) return;

  if (a === "dailyActivity" && admin) {
    return click("page", "1");
  }
  if (a === "menu") {
    document.body.classList.toggle("drawer");
    return;
  }
  if ((a === "backup" || a === "sessionBackup") && admin && backupInfo) {
    const r = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(a === "sessionBackup" ? { batch: k } : {}),
    });
    if (r.status === 401) {
      exit();
      return;
    }
    if (!r.ok || r.headers.get("content-type") !== "application/octet-stream") {
      await sync(true);
      throw Error("Backup failed. Check storage and the recovery key.");
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await r.blob());
    link.download =
      r.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ||
      "jinnah-" + today + ".bak";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    await sync(true);
    flash("Backup verified. Keep the recovery key separate.");
    return;
  }
  if (a === "collect" || a === "findStudent" || a === "printPick")
    return pick(a);
  if (a === "pickFee") return pickFee(k);
  if (a === "remind") return reminder(k);
  if (a === "copy") {
    const box = $("#message");
    box.focus();
    box.select();
    try {
      await navigator.clipboard.writeText(box.value);
      dlg.querySelector("[data-a=copy]").textContent = "Message copied";
    } catch {
      dlg.querySelector("[data-a=copy]").textContent = "Press Ctrl+C to copy";
    }
    return;
  }
  if (a === "studentChallans") {
    id = k;
    search = batch = course = yr = "";
    page = 8;
    dlg.close();
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (a === "period") {
    period = +k;
    render();
    return;
  }
  if (a === "pendingFilter") {
    pendingFilter = k;
    render();
    return;
  }
  if (a === "closeDay") return confirmClosing();
  if (a === "editBill") return billEditor(x);
  if (a === "tariff") return tariffEditor(k);
  if (a === "existing") return editor("student", {}, { existing: true });
  if (a === "import") return importBatch();
  if (a === "template")
    return desk.download("Jinnah-import-template.csv", csvHeader + "\\r\\n");
  if (a === "allpayments")
    return modal(
      "Payment history",
      '<div class="importList">' + desk.recent(b, true, admin) + "</div>",
    );
  if (a === "reportPdf" && admin && !archiveBatch) {
    const res = await fetch("/api/report?month=" + encodeURIComponent(month), {
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status === 401) exit();
      throw Error("Could not build statement. Check the month and sign-in.");
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await res.blob());
    link.download = "Jinnah-Accounts-" + month + ".pdf";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    flash("Monthly PDF includes all batches for " + month);
    return;
  }
  if (a === "csv" && admin) {
    const months = Array.from({ length: 6 }, (_, i) => delta(month, i - 5));
    desk.exportReport(
      b,
      (x) =>
        range === "All dates" ||
        (range === "Month"
          ? x.date.startsWith(month)
          : months.includes(x.date.slice(0, 7))),
      new Set(
        b.students.filter((s) => !batch || s.batch === batch).map((s) => s.id),
      ),
    );
    return;
  }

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
    document.body.classList.remove("drawer");
    dlg.close();
    window.scrollTo(0, 0);
    if (page === 9) month = day().slice(0, 7);
    search = batch = yr = course = "";
    tab = 0;
    pageNum = 1;
    if ((page === 1 || page === 2 || page === 3 || page === 10) && admin) {
      if (page === 1) auditDate = "";
      return sync(true);
    }
    if (page === 3 || page === 10) {
      await loadStudentsPage();
    }
  } else if (a === "prevPage") {
    if (pageNum > 1) {
      pageNum--;
      await loadStudentsPage();
    }
  } else if (a === "nextPage") {
    if (pagedStudents && pageNum < pagedStudents.pages) {
      pageNum++;
      await loadStudentsPage();
    }
  } else if (a === "month") {
    month = k;
    range = "Month";
  } else if (a === "todayAudit") {
    auditDate = "";
    search = "";
  } else if (a === "tab") {
    tab = +k;
    if (page === 1) search = "";
  } else if (a === "older") await loadAudit(audit.at(-1).seq);
  else if (a === "ledger") return ledger(k);
  else if (a === "receipt") return receipt(x);
  else if (a === "printReceipt") {
    const z = bill(x.bill);
    const copies = $("#receiptCopies").value;
    await api("print", { id: x.id, version });
    printPayment(x, z, copies);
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
      z.head + " · Installment schedule",
      '<div class="row between wrap"><div>' +
        name(z.person) +
        '</div><div class="row wrap">' +
        (z.left ? btn("pay", "Collect Fee", "primary sm", k) : "") +
        studentBtn(z.person) +
        (z.kind === "plan" ? btn("edit", "Edit fee schedule", "sm", k) : "") +
        "</div></div>" +
        schedule(z),
    );
  } else if (a === "addStudent") return editor("student");
  else if (a === "addPlan" || a === "supply") {
    if (!b.students.length) return flash("Register a student first");
    return editor(
      "plan",
      {},
      { student: k, head: a === "supply" ? "Supplementary" : "Tuition" },
    );
  } else if (a === "pay") {
    const [key, target] = k.split("|");
    return editor("payment", {}, { bill: key, target });
  } else if (a === "track") {
    const [student, type] = k.split("|");
    return editor("track", {}, { student, type });
  } else if (a === "changePass") {
    return openPasswordModal(false);
  } else if (a === "addStaff") {
    return modal(
      "Add staff account",
      `<label>Full name<input required name="name" minlength="2" maxlength="60" placeholder="e.g. Ali Raza"></label>` +
        `<label>Email<input required type="email" name="email" placeholder="ali@example.com"></label>` +
        `<label>Role<select name="role"><option value="accountant">Accountant</option><option value="admin">Admin</option></select></label>` +
        `<label>Temporary password<input required type="password" name="password" minlength="6" maxlength="128" placeholder="At least 6 characters"></label>` +
        `<div class="hint">They will be asked to set their own password on first sign-in.</div>`,
      async (d) => {
        await api("users", { action: "create", ...d });
        dlg.close();
        staffList = (await api("users")).users;
        flash("Staff account created");
        render();
      },
      "Create account",
    );
  } else if (a === "toggleStaff") {
    const [uid, enabled] = k.split("|");
    await api("users", { action: "toggle", id: uid, enabled: enabled === "1" });
    staffList = (await api("users")).users;
    flash(enabled === "1" ? "Account enabled" : "Account disabled");
  } else if (a === "resetStaff") {
    const u = staffList.find((z) => z.id === k);
    return modal(
      "Reset staff password",
      `<p><strong>${e(u?.name)}</strong> (${e(u?.email)})</p><label>New temporary password<input required type="password" name="password" minlength="6" maxlength="128"></label>`,
      async (d) => {
        await api("users", { action: "reset", id: k, password: d.password });
        dlg.close();
        staffList = (await api("users")).users;
        flash("Temporary password set");
        render();
      },
      "Reset password",
    );
  } else if (a === "access")
    return editor("access", by("access-accountant") || {});
  else if (["expense", "category", "salary"].includes(a))
    return editor(a, {}, { category: k });
  else if (a === "edit") return editor(x.kind, x);
  else if (a === "deleteStudent") {
    return modal(
      "Permanently delete student",
      `<p><strong>${e(x.name)}</strong> (${e(x.roll)})</p><div class="hint">This will permanently remove the student, all their fee plans, receipts, and tracking records from the database and UI. This cannot be undone.</div>`,
      async () => {
        const res = await api("delete-student", { id: k });
        for (const delId of res.deleted || []) records.delete(delId);
        rows = [...records.values()].filter((z) => !z.void);
        b = books(rows);
        if (!b.students.some((z) => z.id === id)) id = b.students[0]?.id || "";
        if (page === 3 || page === 10) await loadStudentsPage();
        dlg.close();
        flash("Student permanently deleted");
        render();
      },
      "Delete permanently",
    );
  }
  else if (a === "void" || a === "restore") {
    return modal(
      a === "void" ? "Cancel entry" : "Restore cancelled entry",
      `<p>${e(labelOf(x))} ${x.amount ? money(x.amount) : ""}</p><div class="hint">${
        a === "void"
          ? "This removes the entry from active totals and recalculates balances. A full record is kept in Activity & Audit."
          : "This restores the entry back into active totals and recalculates balances."
      }</div><label>Reason<input required minlength="3" maxlength="300" name="reason" placeholder="${
        a === "void" ? "e.g. Wrong amount entered" : "e.g. Cancelled by mistake"
      }"></label>`,
      (d) => save(a, k, {}, d.reason),
      a === "void" ? "Confirm cancel" : "Confirm restore",
    );
  } else if (a === "history" && admin) {
    return showHistory(k);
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
  if ($("#matches") && !ev.target.closest("#global"))
    $("#matches").innerHTML = "";
  if (ev.target.id === "shade") document.body.classList.remove("drawer");
  if (el?.closest("#matches")) {
    $("#q").value = "";
    $("#matches").innerHTML = "";
  }
  if (el && !busy) click(el.dataset.a, el.dataset.id).catch(error);
});
dlg.addEventListener("close", () => {
  if (!dlg.open) {
    dlg.replaceChildren();
    submitter = null;
  }
});
sync(true).catch(() => exit());

function tariff(course) {
  return (
    active(rows, "tariff").find((x) => x.course === course) || {
      admission: 0,
      tuition: 0,
      board: 0,
      exam: 0,
    }
  );
}
const feeKeys = ["admission", "tuition", "board", "exam"];
function tariffEditor(course) {
  const t = tariff(course);
  modal(
    course + " · Fee defaults",
    '<div class="fields">' +
      feeKeys
        .map((k, i) =>
          fieldNumber(
            k,
            ["Admission", "Tuition", "Board exam", "Internal exam"][i],
            t[k],
          ),
        )
        .join("") +
      (t.id
        ? '<label class="full">Reason<input name="reason" minlength="3" required></label>'
        : "") +
      '<small class="full">These amounts apply to new admissions only.</small></div>',
    (d) =>
      save(
        t.id ? "edit" : "add",
        t.id,
        { kind: "tariff", course, ...d },
        d.reason,
      ),
  );
}
function tariffPanel() {
  return panel(
    "Course fee defaults",
    table(
      ["Program", "Admission", "Tuition", "Board exam", "Internal exam", ""],
      courses.map((c) => [
        c,
        ...feeKeys.map((k) => money(tariff(c)[k])),
        btn("tariff", "Edit", "lite", c),
      ]),
    ),
  );
}
const fieldNumber = (k, label, value = 0) =>
  `<label>${label}<input type="number" name="${k}" min="0" max="100000000" step="1" required value="${e(value)}"></label>`;
function admissionFields(existing) {
  return `<div class="full separator"></div><div class="full"><h3>Fee plan</h3><small>Use zero for fees you will add later. Tuition starts on the admission date. Exam fees are one-time charges.</small></div>
 ${fieldNumber("tuition", "Total tuition (PKR)")}${fieldNumber("count", "Monthly tuition installments", 12)}
 ${fieldNumber("board", "Board exam")}${fieldNumber("exam", "Internal exam")}${fieldNumber("discount", "Tuition discount")}
 ${existing ? '<div class="full note">Opening amounts reduce the oldest installments first. They do not count as income received today.</div>' + ["opening", "tuitionPaid", "boardPaid", "examPaid"].map((k, i) => fieldNumber(k, ["Admission", "Tuition", "Board exam", "Internal exam"][i] + " already paid")).join("") : ""}
 <div class="full note" id="admissionTotal"></div>`;
}
function bindAdmission() {
  const form = $("#editor"),
    f = form.elements;
  const update = () => {
    const d = Object.fromEntries(new FormData(form));
    const charged =
      feeKeys.reduce((a, k) => a + Number(d[k]), 0) - Number(d.discount);
    const paid = ["opening", "tuitionPaid", "boardPaid", "examPaid"].reduce(
      (a, k) => a + Number(d[k] || 0),
      0,
    );
    $("#admissionTotal").innerHTML =
      line("Total charges", money(charged)) +
      line("Previously paid", money(paid)) +
      line("Remaining", money(charged - paid));
  };
  form.addEventListener("input", update);
  f.course.onchange = () => {
    const t = tariff(f.course.value);
    for (const key of feeKeys) f[key].value = t[key];
    update();
  };
  f.course.onchange();
}
const csvHeader =
  "Roll,Name,Course,Admission date,Admission fee,Admission paid,Tuition,Tuition paid,Installments,Father,Batch";
function importBatch() {
  modal(
    "Import existing students",
    `<div class="stack"><p>Paste Excel rows or choose a CSV file. Use whole PKR without commas, dates in YYYY-MM-DD format and up to 100 rows. The last two columns are optional.</p>
 <div class="hint">${csvHeader.split(",").join(" · ")}</div>${btn("template", ic("download", 15) + "Download CSV template", "lite")}
 <label>CSV or tab-separated file<input type="file" id="csv" accept=".csv,.tsv,.txt"></label><label>Rows from Excel<textarea name="rows" rows="6" required></textarea></label>
 <small>Courses · LHV, CMW or Pharmacy. Admission is one-time. Tuition installments start on admission. Earlier payments reduce balances without creating new receipts.</small></div>`,
    (d) => {
      const lines = d.rows
        .trim()
        .split(/\r?\n/)
        .filter((x) => x.trim());
      if (/^"?roll"?(?:,|\t)/i.test(lines[0])) lines.shift();
      if (!lines.length || lines.length > 100)
        throw Error("Use 1 to 100 rows.");
      const rolls = new Set(b.students.map((s) => s.roll));
      const students = lines.map((text, i) => {
        const fail = (msg) => {
          throw Error("Row " + (i + 1) + " · " + msg);
        };
        const cells = text
          .split(text.includes("\t") ? "\t" : ",")
          .map((v) => v.trim().replace(/^"|"$/g, "").trim());
        if (
          cells.length < 9 ||
          cells.length > 11 ||
          !cells.slice(0, 9).every(Boolean)
        )
          fail("Check the columns and fill in all nine required values.");
        const [
          r,
          name,
          c,
          date,
          admission,
          opening,
          tuition,
          tuitionPaid,
          count,
          father,
          batch,
        ] = cells;
        const roll = r.toUpperCase(),
          course = courses.find((k) => k.toLowerCase() === c.toLowerCase());
        if (rolls.has(roll)) fail("Duplicate roll number · " + roll);
        rolls.add(roll);
        if (
          !course ||
          !/^20\d\d-\d\d-\d\d$/.test(date) ||
          isNaN(Date.parse(date)) ||
          !new Date(date).toISOString().startsWith(date) ||
          date > day()
        )
          fail("Check program and admission date.");
        if (
          !cells
            .slice(4, 9)
            .every((x) => /^\d+$/.test(x) && Number(x) <= 100000000) ||
          +opening > +admission ||
          +tuitionPaid > +tuition ||
          +count < 1 ||
          +count > 36 ||
          (+tuition > 0 && +tuition < +count)
        )
          fail("Check fees and installments.");
        return {
          roll,
          name,
          course,
          date,
          admission,
          opening,
          tuition,
          tuitionPaid,
          count,
          father: father || "—",
          batch: batch || monthName(date),
          year: "1",
          status: "Active",
        };
      });
      modal(
        "Review " + students.length + " students",
        '<div class="importList">' +
          table(
            ["Name", "Roll", "Batch", "Fee", "Already paid", "Left"],
            students.map((s) => {
              const amount = +s.admission + +s.tuition,
                paid = +s.opening + +s.tuitionPaid;
              return [
                e(s.name),
                e(s.roll),
                e(s.batch),
                money(amount),
                money(paid),
                money(amount - paid),
              ];
            }),
          ) +
          '</div><p class="note">All rows will be added as first year students. Check the totals before importing.</p>',
        () => save("enroll", undefined, { students }),
        "Import students",
      );
    },
    "Review batch",
  );
  $("#csv").onchange = async (ev) => {
    const file = ev.target.files[0],
      box = $("#editor").elements.rows;
    if (!file) return;
    try {
      if (file.size > 131072) throw Error("Please choose a smaller batch.");
      box.value = await file.text();
    } catch (err) {
      error(err);
    }
  };
}
function billEditor(x) {
  const paid = b.expenses.find(
      (p) => p.category === x.id && p.date.startsWith(month),
    ),
    rate = categoryRate(x, month),
    future = categoryRate(x, advance(month + "-01", 1).slice(0, 7));
  const choices = [
    [
      "month",
      paid
        ? "This month only · correct the paid bill"
        : "This month only · change estimate",
    ],
    ["future", "Future months only · change default"],
    [
      "both",
      paid
        ? "Both · paid bill and future default"
        : "Both · estimate and future default",
    ],
  ];
  modal(
    x.name + " · " + monthName(month + "-01"),
    `<div class="stack"><div class="hint">${line("This month’s estimate", money(rate))}${line("Expense ledger", paid ? money(paid.amount) : "No payment yet")}${line("Next month", money(future))}</div>
 ${fieldNumber("amount", "New amount (PKR)", paid?.amount ?? rate)}
 <div><strong>What should change?</strong>${choices.map(([v, t], i) => `<label class="option"><input type="radio" name="scope" value="${v}" ${i === 0 ? "checked" : ""}>${t}</label>`).join("")}</div>
 <div class="note" id="billEffect"></div><label>Reason for change<input name="reason" minlength="3" required placeholder="e.g. Corrected extra zero"></label></div>`,
    (d) =>
      save("bill", x.id, { scope: d.scope, amount: d.amount, month }, d.reason),
    "Save changes",
  );
  const f = $("#editor");
  (f.oninput = () => {
    const form = new FormData(f),
      v = +form.get("amount"),
      scope = form.get("scope");
    $("#billEffect").innerHTML =
      line(
        "Ledger after saving",
        paid ? money(scope === "future" ? paid.amount : v) : "No payment",
      ) + line("Future default", money(scope === "month" ? future : v));
  })();
}
function closingAmounts() {
  const t = deskTotals(b, closingDate),
    opening = +$("[name=openingCash]").value,
    counted = +$("[name=counted]").value,
    expected = opening + t.balance,
    diff = counted - expected;
  const text =
    $("[name=counted]").value === ""
      ? "Enter counted cash to see the difference."
      : diff === 0
        ? "Balanced · Cash matches exactly."
        : (diff < 0 ? "Short by " : "Extra cash ") + money(Math.abs(diff));
  $("#difference").innerHTML = line("Expected cash", money(expected)) + e(text);
  return { expected, counted, opening, diff };
}
function confirmClosing() {
  for (const key of ["openingCash", "counted"])
    if (!$("[name=" + key + "]").reportValidity()) return;
  const { counted, opening, expected, diff } = closingAmounts(),
    prior = b.closings.find((x) => x.date === closingDate);
  modal(
    "Review cash count",
    '<div class="hint">' +
      line("Date", fmt(closingDate)) +
      line("Expected", money(expected)) +
      line("Counted", money(counted)) +
      line("Difference", money(diff)) +
      "</div><label>" +
      (diff
        ? "Explain the difference"
        : prior
          ? "Reason for change"
          : "Notes (optional)") +
      '<input name="note" maxlength="200" ' +
      (diff || prior ? 'required minlength="3"' : "") +
      "></label>",
    (d) =>
      save(
        prior ? "edit" : "add",
        prior?.id,
        { kind: "closing", date: closingDate, opening, counted, note: d.note },
        d.note,
      ),
    "Save closing",
  );
}
function pick(mode) {
  modal(
    {
      collect: "Collect fee",
      findStudent: "Find student",
      printPick: "Print challan",
    }[mode],
    '<div class="stack"><input type="search" aria-label="Find student" id="pick" placeholder="Student name, father or roll number"><div id="pickResults"></div></div>',
  );
  const q = $("#pick");
  q.oninput = () =>
    ($("#pickResults").innerHTML = desk.pickList(b, mode, q.value));
  q.oninput();
  q.focus();
}
function pickFee(k) {
  const list = b.bills
    .filter((x) => x.student === k && x.left)
    .sort((a, b) =>
      a.schedule
        .find((p) => p.left)
        .date.localeCompare(b.schedule.find((p) => p.left).date),
    );
  if (list.length === 1) return editor("payment", {}, { bill: list[0].id });
  if (!list.length) return ledger(k);
  modal(
    "Choose a fee",
    name(by(k)) +
      table(
        ["Fee", "Due now", "Balance", ""],
        list.map((x) => [
          e(x.head) + " · Y" + x.year + "<small>" + e(x.note) + "</small>",
          money(due(x)),
          money(x.left),
          btn("pay", "Collect", "lite", x.id),
        ]),
      ),
  );
}
function reminder(k) {
  const x = desk.studentStats(b).find((x) => x.s.id === k);
  modal(
    "WhatsApp reminder",
    name(x.s) +
      `<div class="stack"><label>Message preview<textarea id="message" rows="5">Assalam-o-Alaikum. ${e(x.s.name)} (${e(x.s.roll)}) ki ${money(x.due)} fees baqi hai. Meherbani karke accounts office se rabta karein. Shukriya, Jinnah Institute.</textarea></label><small>Check the recipient before sharing. No message is sent automatically.</small>${btn("copy", "Copy message", "primary")}</div>`,
  );
}

function bindPayment(a) {
  const input = $("#editor").elements.amount,
    target = $("#editor").elements.target;
  const update = () => {
    const value = Number(input.value),
      parts = a.schedule.filter(
        (p) =>
          !target ||
          target.value === "auto" ||
          target.value === "full" ||
          target.value === p.date,
      );
    const max = sum(parts, "left");
    const preview = paymentPreview(parts, value);
    $("#allocation").innerHTML =
      (target?.value === "auto"
        ? "<small>Oldest unpaid installment first</small>"
        : "") +
      (!Number.isSafeInteger(value) || value <= 0
        ? ""
        : value > max
          ? '<div class="error">Amount exceeds the selected balance.</div>'
          : preview
              .map(
                (part) =>
                  `<div class="row between"><span>${monthName(part.date)}</span><strong>${money(part.paid)}</strong>${part.left ? badge(money(part.left) + " left", "warn") : badge("Clears month", "good")}</div>`,
              )
              .join("") +
            line("Fee balance after payment", money(a.left - value)));
  };
  if (target)
    target.onchange = () => {
      input.readOnly = target.value === "full";
      input.value =
        target.value === "full"
          ? a.left
          : a.schedule.find(
              (p) =>
                p.left && (target.value === "auto" || p.date === target.value),
            )?.left || 0;
      update();
    };
  input.oninput = update;
  update();
}
function reviewPayment(data, original) {
  const a = bill(data.bill);
  if (data.target === "full") data.target = "auto";
  const parts = paymentPreview(
    a.schedule.filter(
      (p) => !data.target || data.target === "auto" || p.date === data.target,
    ),
    +data.amount,
  );
  if (!parts.length || sum(parts, "paid") !== +data.amount)
    throw Error("Check payment amount and installment.");
  if (data.date > day() || data.date < a.person.date)
    throw Error("Check payment date.");
  const duplicate = b.payments.some(
    (p) =>
      p.bill === a.id &&
      p.amount === +data.amount &&
      p.date === data.date &&
      (!p.parts || p.parts.some((z) => parts.some((y) => y.date === z.date))),
  );
  const initialRev = rev;
  modal(
    "Review payment",
    name(a.person) +
      '<div class="hint">' +
      line("Fee", e(a.head)) +
      line("Payment date", data.date) +
      line("Method", e(data.method)) +
      parts.map((p) => line(monthName(p.date), money(p.paid))).join("") +
      line("Received", money(data.amount)) +
      line("Remaining", money(a.left - Number(data.amount))) +
      "</div>" +
      (duplicate
        ? '<label class="notice option"><input type="checkbox" required> A matching payment exists. Confirm this is a separate payment.</label>'
        : "") +
      btn("changePayment", "Edit payment", "line"),
    () => save("add", undefined, data),
    "Confirm payment",
  );
  rev = initialRev;
  dlg.querySelector("[data-a=changePayment]").onclick = (ev) => {
    ev.stopPropagation();
    editor("payment", {}, { bill: a.id, target: data.target });
    const form = $("#editor");
    for (const [k, v] of Object.entries(original))
      if (form.elements[k]) form.elements[k].value = v;
    form.elements.amount.oninput?.();
    rev = initialRev;
  };
}
