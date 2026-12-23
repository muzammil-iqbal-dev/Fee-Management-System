import { day, deskTotals, installmentStatus, sum } from "./model.js";
const $ = (q) => document.querySelector(q);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = {
  exit: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  people:
    "M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7.5M18 15a4 4 0 0 1 3 4v2",
  user: "M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 10h6M19 7v6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
  receipt:
    "M5 3l2 1.5L10 3l2 1.5L14 3l3 1.5L19 3v18l-2-1.5L14 21l-2-1.5L10 21l-3-1.5L5 21zM9 9h6M9 13h5",
  wallet:
    "M19 8V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6M21 12h-5a2 2 0 1 0 0 4h5M16.5 14h.1",
  bank: "M2 9l10-6 10 6H2zM5 12v6m4-6v6m6-6v6m4-6v6M3 21h18",
  chart: "M4 3v17h17M9 15v-4M14 15V5M19 15V9",
  log: "M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2",
  settings:
    "M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  find: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",
  print: "M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1",
  calendar:
    "M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M7 3v4M17 3v4M3 10h18M7 14h1m4 0h1m3 0h1M7 17h1m4 0h1",
  down: "M6 9l6 6 6-6",
  right: "M4 12h16m-6-6 6 6-6 6",
  left: "M20 12H4m6-6-6 6 6 6",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M6 6l12 12M6 18 18 6",
  plus: "M12 5v14M5 12h14",
  in: "M18 6 6 18M6 8v10h10",
  out: "M6 18 18 6M18 16V6H8",
  play: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z",
  check: "M5 12l4 4L20 5",
  upload: "M4 15v5h16v-5M12 3v12M7 8l5-5 5 5",
  download: "M4 15v5h16v-5M12 3v12M7 10l5 5 5-5",
  cash: "M3 5h18v14H3zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M6 12h.1M18 12h.1",
  msg: "M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11.5M8 10h8M8 14h5",
  cap: "M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7",
  edit: "M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z",
};
export const ic = (key, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
export const logo = `<svg width="39" height="39" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#7459ee"/><path fill="white" d="M18 6h4v4h4v4h-4v4h-4v-4h-4v-4h4zM6 16q8 0 13 6v11q-5-5-13-5zM34 16q-8 0-13 6v11q5-5 13-5z"/><path stroke="#b9acff" stroke-width="1.5" fill="none" d="M7 31q5 0 10 3M33 31q-5 0-10 3"/></svg>`;
const style = (n) => `data-tone="${n}"`;
const medal = (k, n, size = 22) =>
  `<span class="medal" ${style(n)}>${ic(k, size)}</span>`;
const btn = (a, text, v = "", c = "line") =>
  `<button type="button" data-a="${a}" data-id="${esc(v)}" class="${c}">${text}</button>`;
export const seg = (a, items, selected) =>
  `<div class="seg">${items
    .map((it) => {
      const [v, t] = Array.isArray(it) ? it : [it, it];
      return btn(a, esc(t), v, v == selected ? "on" : "");
    })
    .join("")}</div>`;
const num = (n) => Number(n).toLocaleString("en-US"),
  rs = (n) => "Rs. " + num(n),
  big = (n) => `<span>Rs.</span> ${num(n)}`;
const timeOf = (d) => Date.parse(d + "T00:00:00Z");
const ago = (n) =>
    new Date(timeOf(day()) - n * 86400000).toISOString().slice(0, 10),
  age = (d) => Math.floor((timeOf(day()) - timeOf(d)) / 86400000);
export const fmt = (
  d,
  ops = { day: "numeric", month: "short", year: "numeric" },
) =>
  new Date(timeOf(d)).toLocaleDateString("en-GB", { ...ops, timeZone: "UTC" });
const mon = (d) => fmt(d, { month: "short", year: "numeric" }),
  shortDate = (d) => fmt(d, { day: "numeric", month: "short" });
const pill = (label, c = "") =>
  `<span class="pill ${c}"><i></i>${esc(label)}</span>`;
const panel = (t, inner, tools = "") =>
  `<section class="panel"><div class="panelHead"><h2>${t}</h2>${tools}</div>${inner}</section>`;
const empty = (t) => `<div class="empty">${t}</div>`;
const table = (cols, rows, msg = "No matching entries") =>
  rows.length
    ? `<div class="scroll"><table><thead><tr>${cols.map((c) => "<th>" + c + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((c, i) => '<td data-label="' + esc(cols[i]) + '">' + c + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`
    : empty(msg);
const header = (title, sub = "", tools = "") =>
  `<div class="header"><div><h1>${title}</h1>${sub ? "<p>" + sub + "</p>" : ""}</div>${tools}</div>`;
export const metric = (title, n, sub = "", icon = "", tone = 0) =>
  `<div class="metric" ${style(tone)}><div class="row caption">${icon ? ic(icon, 17) : ""}${title}</div><div class="value">${typeof n === "number" ? big(n) : n}</div>${sub ? "<small>" + sub + "</small>" : ""}</div>`;
const input = (k, t, v = "", type = "text", extra = "") =>
  `<label>${t}<input name="${k}" type="${type}" value="${esc(v)}" ${extra} ${type === "number" ? 'min="0" step="1" max="100000000" required' : ""}></label>`;
export const line = (k, v) =>
  `<div class="rowline"><span>${k}</span><strong>${v}</strong></div>`;
export function drawChart(book, period) {
  const plot = $("#plot");
  if (!plot) return;
  const records = Array.from({ length: period }, (_, i) => {
    const date = ago(period - 1 - i);
    return { date, amount: deskTotals(book, date).income };
  });
  const w = Math.max(255, plot.clientWidth - 32),
    h = 198,
    max = Math.max(
      4000,
      Math.ceil(Math.max(...records.map((x) => x.amount)) / 4000) * 4000,
    ),
    step = (w - 62) / (period - 1);
  const pts = records.map((d, i) => [
    44 + step * i,
    164 - (150 * d.amount) / max,
  ]);
  const path = pts.reduce(
    (d, [x, y], i) =>
      !i
        ? "M" + x + "," + y
        : d +
          " C" +
          (x - step * 0.5) +
          "," +
          pts[i - 1][1] +
          " " +
          (x - step * 0.5) +
          "," +
          y +
          " " +
          x +
          "," +
          y,
    "",
  );
  plot.innerHTML = `<div class="between chartHead"><div class="total">${big(sum(records))}</div><small>${shortDate(records[0].date)} – ${shortDate(day())}</small></div><div class="trend"><svg viewBox="0 0 ${w} ${h}" aria-label="Daily fee collections" role="img"><defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#7451ec" stop-opacity=".23"/><stop offset="1" stop-color="#7451ec" stop-opacity=".015"/></linearGradient></defs>
 ${[0, 1, 2, 3, 4].map((i) => `<text x="34" text-anchor="end" y="${168 - i * 37.5}">${i ? (max * i) / 4000 + "k" : 0}</text><path d="M44 ${164 - i * 37.5}H${w - 12}" stroke="#e2e5f0" stroke-dasharray="4 4"/>`).join("")}
 <path d="${path} V164H44Z" fill="url(#fade)"/><path d="${path}" fill="none" stroke="#7150e5" stroke-width="3.1" stroke-linecap="round"/>
 ${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${period === 7 ? 4 : 2}" stroke="#7150e5" stroke-width="2.4" fill="white"/>${i === period - 1 || i % (period === 7 ? (w < 380 ? 2 : 1) : w < 380 ? 8 : 5) === 0 ? `<text text-anchor="middle" x="${x}" y="188">${shortDate(records[i].date)}</text>` : ""}`).join("")}</svg><div class="chartTip" hidden></div></div>`;
  const host = plot.querySelector(".trend"),
    tip = host.lastElementChild;
  host.onpointermove = (ev) => {
    const i = Math.max(
      0,
      Math.min(
        period - 1,
        Math.round(
          (ev.clientX - host.getBoundingClientRect().left - 44) / step,
        ),
      ),
    );
    tip.textContent =
      shortDate(records[i].date) + " · " + rs(records[i].amount);
    tip.hidden = false;
    tip.style.top = pts[i][1] - 10 + "px";
    tip.style.left = Math.max(70, Math.min(w - 70, pts[i][0])) + "px";
  };
  host.onpointerleave = () => (tip.hidden = true);
}

const csvCell = (v) => {
  let s = String(v);
  if (/^\s*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
};
export function download(filename, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

const lock = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>`;
function campus() {
  const row = (count, dx, item) =>
    Array.from(
      { length: count },
      (_, i) => `<g transform="translate(${i * dx} 0)">${item(i)}</g>`,
    ).join("");
  const wing = `<path fill="#9183e3" d="M0 0h195v135H0z"/><path fill="#4d41a2" d="M0 0h12v135H0zM-6-10h207V0H-6z"/><path fill="#dfccff" d="M-8-12h211v4H-8zM0 55h195v5H0zM0 118h195v5H0z"/>
 ${row(6, 29, (i) => `<path fill="#3c337d" d="M19 46V22a8 8 0 0 1 16 0v24zM19 111V85a8 8 0 0 1 16 0v26z"/><path fill="${i % 3 === 1 ? "#ffd7ab" : "#777ad3"}" d="M22 44V23q5-11 10 0v21zM22 109V86q5-11 10 0v23z"/><path stroke="#413579" stroke-width="2" d="M27 17v30m0 33v33M20 30h14m-14 64h14"/>`)}`;
  const tree = (x, y, k) =>
    `<g transform="translate(${x} ${y}) scale(${k})"><path fill="#252662" d="M0 0Q-38 2 0-131Q38 2 0 0"/><path fill="#434497" d="M0-131Q-34-13-7-7Z"/><path stroke="#181e50" stroke-width="4" d="M0 18v-90"/></g>`;
  return `<svg class="campus" viewBox="0 0 720 420" role="img" aria-label="Illustration of a medical college at dusk">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#c2b7ff"/><stop offset="1" stop-color="#fba7bb"/></linearGradient>
 <linearGradient id="arch" x2="0" y2="1"><stop stop-color="#654bac"/><stop offset="1" stop-color="#2a265c"/></linearGradient>
 <radialGradient id="glow"><stop stop-color="#ffc5b4" stop-opacity=".95"/><stop offset="1" stop-color="#ea9eea" stop-opacity="0"/></radialGradient>
 </defs>
 <circle cx="505" cy="167" r="185" fill="url(#glow)"/><circle class="sun" cx="505" cy="167" r="86" fill="#ffe1be"/>
 <g stroke="#fce6ff" stroke-width="1.7" stroke-linecap="round" opacity=".9" class="spark"><path d="M93 93h10m-5-5v10M326 39h14m-7-7v14M627 62h10m-5-5v10M179 178h8m-4-4v8M416 62h6m-3-3v6"/></g>
 <g class="birds" fill="none" stroke="#393477" stroke-width="3.5" stroke-linecap="round"><path d="M182 86q13 0 20 9q4-12 18-14M236 60q9 0 13 7q3-8 12-10M138 115q9 0 13 7q3-8 12-10"/></g>
 <path fill="#9d84e3" d="M0 148Q85 161 188 223T520 202Q649 128 720 145V420H0Z"/>
 <path fill="#7362c5" d="M0 208Q92 184 248 266T560 230Q665 177 720 193V420H0Z"/>
 <path fill="#4d469e" d="M0 235Q132 233 323 295T720 235V420H0Z"/>
 ${tree(110, 304, 1.14)}${tree(611, 294, 1.3)}
 <g transform="translate(88 215)">${wing}</g><g transform="translate(437 215)">${wing}</g>
 <path fill="#554498" d="M254 181h212v171H254z"/><path fill="url(#sky)" d="M271 173h177v178H271z"/>
 <path fill="url(#arch)" d="M310 351v-79a50 50 0 0 1 100 0v79z"/>
 <path fill="#f5a989" d="M327 351v-77a33 33 0 1 1 66 0v77z"/>
 <path fill="#50468c" d="M330 283h60v65h-60z"/><path fill="#ffdbab" d="M335 288h21v56h-21zM363 288h21v56h-21z"/>
 <path stroke="#49397b" stroke-width="4" d="M360 241v41m-29-23 29 23 29-23m-63 23h68"/>
 ${row(2, 139, () => '<path fill="#ede1ff" d="M282 198h16v148h-16zM277 199h26v8h-26zM277 338h26v8h-26z"/>')}
 <path fill="#433884" d="M241 196v-17l119-72 119 72v17z"/>
 <path fill="#e7deff" d="M240 179l120-76 120 76v7l-120-73-120 73zM237 187h246v7H237z"/>
 <path fill="#8875de" d="M267 177l93-56 93 56z"/>
 <path fill="white" d="M355 136h10v11h11v10h-11v11h-10v-11h-11v-10h11z"/>
 <path stroke="#2e3279" stroke-width="3" d="M360 102V53"/><path fill="#18755f" d="M360 54q13-7 25-2t24-1v25q-14 5-25 1t-24 2"/><path fill="#fff" d="M360 54l9-3v25l-9 3zM389 59a7 7 0 1 0 7 9 8 8 0 1 1-7-9"/>
 <path fill="#645baa" d="M0 348h720v72H0z"/><path fill="#e4d6ff" d="M269 348h182l75 72H194z"/>
 ${row(5, 0, (i) => `<path fill="#9180d6" d="M${264 - i * 9} ${352 + i * 8}h${192 + i * 18}v4H${264 - i * 9}z"/>`)}
 ${tree(53, 354, 1.48)}${tree(91, 353, 0.82)}${tree(662, 354, 1.46)}${tree(621, 354, 0.85)}${tree(237, 354, 0.75)}${tree(484, 354, 0.75)}
 <path fill="#282659" d="M0 324q46-6 78 22q52-29 99 3 69-20 112 38L0 419zm720 0q-46-6-78 22-52-29-99 3-69-20-112 38l289 32z"/>
 <path fill="#171d42" d="M0 361q183-19 320 59H0zm720 0q-183-19-320 59h320z"/>
 </svg>`;
}
export function signScreen(role, local) {
  const staff = role === "accountant";
  return `<div class="sign"><section class="login"><div class="intro">
 <div class="brand">${logo}<div><strong>Jinnah Institute</strong><small>Medical Sciences · Sheikhupura</small></div></div>
 <div class="welcome"><div class="eyebrow">Accounts office</div><h1>Fees &amp; accounts</h1><p>Student records, collections and daily closing in one place.</p></div>
 ${campus()}</div>
 <form id="login" class="${staff ? "staff" : ""}">
 <div class="loginMark">${logo}</div><h2>Welcome back</h2><p>Choose your account to sign in.</p>
 <div class="rolePick" role="group" aria-label="Account">${["admin", "accountant"].map((k) => `<button type="button" data-a="role" data-id="${k}" aria-pressed="${k === role}">${ic(k === "admin" ? "settings" : "wallet", 17)} ${k === "admin" ? "Admin" : "Accountant"}</button>`).join("")}</div>
 <input type="hidden" name="username" autocomplete="username" value="${role}">
 <label for="code">6-digit PIN</label>
 <div class="pinbox">${lock}<input required id="code" type="password" autocomplete="current-password" name="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="••••••" aria-describedby="loginError"><button type="button" class="square" id="reveal" aria-label="Show PIN" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3l18 18"/></svg></button></div>
 <div class="pinSteps" aria-hidden="true">${"<i></i>".repeat(6)}</div>
 <div class="error" id="loginError" role="alert"></div>
 <button class="primary signButton" type="submit"><span>Sign in</span> ${ic("right", 19)}</button>
 <div class="loginFoot">${local ? "Local preview · Sample data only" : "Use your verified institute email and PIN."}</div></form></section></div>`;
}
export function bindPin() {
  const f = document.querySelector("#login"),
    pin = f.elements.pin,
    eye = f.querySelector("#reveal");
  function toggle(show) {
    pin.type = show ? "text" : "password";
    eye.setAttribute("aria-pressed", show);
    eye.setAttribute("aria-label", show ? "Hide PIN" : "Show PIN");
  }
  eye.onclick = () => {
    toggle(pin.type === "password");
    pin.focus();
  };
  pin.oninput = () => {
    pin.value = pin.value.replace(/[^0-9]/g, "").slice(0, 6);
    f.querySelectorAll(".pinSteps i").forEach((el, i) =>
      el.classList.toggle("filled", i < pin.value.length),
    );
    f.querySelector(".error").textContent = "";
  };
  f.addEventListener("focusout", (ev) => {
    if (!f.querySelector(".pinbox").contains(ev.relatedTarget)) toggle(false);
  });
  pin.oninput();
}

export function layout(page, admin, book, body) {
  const navList = [
    [0, "Dashboard", "grid"],
    [10, "Students", "people"],
    [3, "Admissions", "user"],
    [11, "Pending fees", "clock"],
    [8, "Challans", "print"],
    [9, "Expenses & payroll", "receipt"],
    [12, "Daily closing", "bank"],
    [13, "Reports", "chart"],
    [4, "LHV", "cap"],
    [5, "CMW", "cap"],
    [6, "Pharmacy", "cap"],
    [7, "Exams & alumni", "receipt"],
    [1, "Activity log", "log"],
    [2, "Settings", "settings"],
  ];
  const counts = pending(book).length;
  const nav = navList
    .map(([i, label, k]) =>
      !admin && [1, 2, 13].includes(i)
        ? ""
        : ({
            0: '<div class="navlabel">Workspace</div>',
            9: '<div class="navlabel">Finance</div>',
            4: '<div class="navlabel">Programs</div>',
            1: '<div class="navlabel">Admin</div>',
          }[i] || "") +
          btn(
            "page",
            ic(k, 18) +
              label +
              (i === 11 && counts ? "<em>" + counts + "</em>" : ""),
            i,
            i === page ? "active" : "",
          ),
    )
    .join("");
  return `<div id="shade"></div><nav class="side" id="side"><div class="brand">${logo}<div><strong>Jinnah Institute</strong><small>Fees Management</small></div><button id="mobileClose" data-a="menu" aria-label="Close menu">${ic("close")}</button></div>${nav}<div class="bottom">${btn("refresh", ic("log") + "Refresh", "", "")}<div class="demoInfo"><i class="dot"></i>${location.hostname === "127.0.0.1" ? "Local preview" : "Signed in"} · PKR</div></div></nav>
 <div class="topbar"><button id="menu" class="square" data-a="menu" aria-label="Open menu">${ic("menu")}</button>
 <div id="global" class="search">${ic("find", 19)}<input id="q" type="search" autocomplete="off" aria-label="Search students" placeholder="Search by name or roll number"><kbd>/</kbd><div id="matches"></div></div>
 <div class="user"><span class="avatar">${admin ? "AD" : "AC"}</span><strong>${admin ? "Admin" : "Accountant"}</strong></div>
 ${btn("logout", ic("exit", 17) + "Sign out", "", "line")}</div><main>${body}</main>`;
}
export const matched = (s, q) =>
  [s.name, s.roll, s.father, s.phone, s.course]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
const summaryFor = (s, list) => {
  const open = list
    .flatMap((x) =>
      x.schedule.filter((p) => p.left).map((p) => ({ ...p, bill: x.id })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const next = open[0],
    due = sum(
      open.filter((o) => o.date <= day()),
      "left",
    );
  return {
    s,
    next,
    due,
    left: sum(open, "left"),
    paid: sum(list, "paid"),
    status: !next
      ? "Fully Paid"
      : next.date > day()
        ? "Up to Date"
        : installmentStatus(next),
  };
};
export function studentStats(book) {
  const grouped = new Map();
  for (const bill of book.bills) {
    if (!grouped.has(bill.student)) grouped.set(bill.student, []);
    grouped.get(bill.student).push(bill);
  }
  return book.students.map((s) => summaryFor(s, grouped.get(s.id) || []));
}
const pending = (book) =>
  studentStats(book)
    .filter((x) => x.due)
    .sort((a, b) => a.next.date.localeCompare(b.next.date));
const person = (s) =>
  `<div class="person"><span class="avatar" ${style(s.name.charCodeAt(0) % 6)}>${esc(
    s.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((z) => z[0])
      .join("")
      .toUpperCase(),
  )}</span><span><b>${esc(s.name)}</b><small>${esc(s.roll)} · ${esc(s.course)}</small></span></div>`;
export const personLink = (s) => btn("ledger", person(s), s.id, "personButton");
export function pickList(book, mode, q) {
  return (
    studentStats(book)
      .filter((x) => matched(x.s, q))
      .map((x) => {
        const collect = mode === "collect" && x.left;
        return btn(
          collect
            ? "pickFee"
            : mode === "printPick"
              ? "studentChallans"
              : "ledger",
          person(x.s) +
            `<div class="amt">${x.left ? rs(x.due || x.next.left) : "Fully paid"}<small>${x.due ? "Due now" : x.left ? "Next installment" : ""}</small></div>`,
          x.s.id,
          "listPick",
        );
      })
      .join("") || empty("No students found.")
  );
}
export function studentRows(book, test, filter, onlyDue) {
  const list = (onlyDue ? pending(book) : studentStats(book)).filter((x) =>
    test(x.s),
  );
  if (!onlyDue)
    return table(
      ["Student", "Batch", "Total paid", "Due now", "Status", ""],
      list.map((x) => [
        personLink(x.s),
        esc(x.s.batch),
        rs(x.paid),
        rs(x.due),
        pill(x.status, x.status === "Overdue" ? "bad" : x.due ? "warn" : "ok"),
        btn("ledger", "Profile", x.s.id, "mini line") +
          (x.left ? btn("pickFee", "Collect", x.s.id, "mini soft") : ""),
      ]),
    );
  const visible = list.filter((x) => {
    const n = age(x.next.date);
    return (
      filter === "All" ||
      (filter === "Due today"
        ? n === 0
        : filter === "Overdue"
          ? n > 0
          : n >= parseInt(filter))
    );
  });
  return panel(
    rs(sum(visible, "due")) + " due",
    table(
      ["Student", "Oldest due", "Due now", "Age", ""],
      visible.map((x) => [
        personLink(x.s),
        fmt(x.next.date),
        rs(x.due),
        age(x.next.date)
          ? pill(age(x.next.date) + " days overdue", "bad")
          : pill("Due today", "warn"),
        btn("remind", ic("msg", 15) + "Reminder", x.s.id, "line mini") +
          btn("pickFee", "Collect fee", x.s.id, "soft mini"),
      ]),
      "No dues for this selection.",
    ),
    pill(visible.length + " students", "purple"),
  );
}
export function recent(book, all = false, admin = false) {
  const left = admin
    ? new Map(studentStats(book).map((x) => [x.s.id, x.left]))
    : null;
  const bills = new Map(book.bills.map((x) => [x.id, x]));
  const payments = book.payments
    .slice()
    .sort((a, b) => b.created.localeCompare(a.created));
  return table(
    [
      "Student",
      "Fee",
      "Payment date",
      admin ? "Method / collector" : "Method",
      "Amount",
      ...(admin ? ["Total left now"] : []),
      "",
    ],
    (all ? payments : payments.slice(0, 5)).map((p) => {
      const x = bills.get(p.bill);
      return [
        personLink(x.person),
        esc(x.head),
        fmt(p.date),
        esc(p.method) +
          (admin
            ? "<small>" +
              esc(
                p.collector === "admin"
                  ? "Admin"
                  : p.collector === "accountant"
                    ? "Accountant"
                    : "Unknown",
              ) +
              "</small>"
            : ""),
        rs(p.amount),
        ...(admin ? [rs(left.get(x.student))] : []),
        btn("receipt", "Receipt", p.id, "link mini"),
      ];
    }),
    "Your first payment will appear here.",
  );
}
export function home(book, admin, period) {
  const t = deskTotals(book, day()),
    list = pending(book);
  const quick = [
    ["collect", "Collect fee", "wallet"],
    ["addStudent", "New admission", "user"],
    ["findStudent", "Find student", "find"],
    ["printPick", "Print challan", "print"],
    ["expense", "Add expense", "receipt"],
    ["page", admin ? "Reports" : "Daily closing", "chart"],
  ];
  const closing = book.closings?.find((x) => x.date === day());
  return (
    header(
      "Dashboard",
      "",
      `<div class="meta">${ic("calendar", 17)} ${fmt(day(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>`,
    ) +
    `<div class="home">
 <div class="quick">${quick.map(([a, t, k], i) => btn(a, medal(k, i, 23) + t, a === "page" ? (admin ? 13 : 12) : "", "")).join("")}</div>
 <div class="kpis">${metric("Collected today", t.income, t.pays.length + (t.pays.length === 1 ? " payment" : " payments"), "in", 1)}${metric("Expenses today", t.expenses, "Includes paid payroll", "out", 6)}${metric("Cash in hand", t.unknown.length ? "Check method" : t.balance + (closing?.opening || 0), t.unknown.length ? "Set Cash or Bank in Expenses" : closing ? "Including opening cash" : "Today · before opening cash", "wallet", 0)}${metric("Pending fees", sum(list, "due"), list.length + (list.length === 1 ? " student due" : " students due"), "clock", 4)}</div>
 <div class="middle">
 ${panel(
   "Fee collections",
   '<div id="plot"></div>',
   seg(
     "period",
     [
       [7, "7 days"],
       [30, "30 days"],
     ],
     period,
   ),
 )}
 ${panel(
   "Pending fees",
   `<div class="dueList">${
     list.length
       ? list
           .slice(0, 4)
           .map(
             (x) =>
               `<div class="dueRow">${personLink(x.s)}<div class="amt">${rs(x.due)}<small class="${age(x.next.date) ? "red" : ""}">${age(x.next.date) ? age(x.next.date) + " days overdue" : "Due today"}</small></div>${btn("pickFee", "Collect", x.s.id, "mini soft")}</div>`,
           )
           .join("")
       : empty("All due fees are paid.")
   }</div>`,
   btn("page", "View all " + ic("right", 15), 11, "link"),
 )}
 </div>
 ${panel("Recent payments", recent(book, false, admin), (admin ? btn("dailyActivity", "Daily collections", "", "soft mini") : "") + btn("allpayments", "View all " + ic("right", 15), "", "link"))}
 </div>`
  );
}
export function cashPage(book, today, admin) {
  const t = deskTotals(book, today),
    saved = book.closings.find((x) => x.date === today);
  const prior = book.closings.find(
    (x) =>
      x.date ===
      new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10),
  );
  return (
    header(
      "Daily closing",
      "Reconcile cash on the selected date.",
      `<input type="date" data-filter="closingDate" value="${today}" max="${day()}" aria-label="Closing date">`,
    ) +
    `<div class="stack"><div class="three">${metric("Cash received", t.cash, "Fees paid in cash", "in", 1)}${metric("Bank received", t.bank, "Excluded from drawer", "bank", 2)}${metric("Cash spent", t.out, "Cash expenses and payroll", "out", 4)}</div>
 ${t.unknown.length ? `<div class="notice">Set Cash or Bank for ${t.unknown.length} payments in Expenses &amp; payroll before closing. ${t.unknown.map((x) => esc(x.name)).join(", ")}</div>` : ""}
 <div class="two">${panel("Cash reconciliation", `<div class="pad stack"><div class="hint">${line("Cash received", rs(t.cash))}${line("Cash spent", rs(t.out))}${line("Cash movement", rs(t.balance))}</div>${input("openingCash", "Opening cash (PKR)", saved?.opening ?? prior?.counted ?? 0, "number")}${input("counted", "Actual cash counted (PKR)", saved?.counted ?? "", "number")}<div id="difference" class="note"></div>${btn("closeDay", "Review closing", "", "primary")}</div>`)}
 ${panel("Daily summary", `<div class="pad stack"><div>${line("All collections", rs(t.income))}${line("All expenses", rs(t.expenses))}${line("Net movement", rs(t.net))}</div>${saved ? `<div class="hint">${line("Last counted", rs(saved.counted))}${line("Difference at closing", rs(saved.counted - saved.expected))}${line("Recorded by", esc(saved.actor))}<small>${esc(saved.note)}</small></div>${saved.expected !== t.balance + saved.opening ? '<div class="notice">Cash has changed. Reconcile again.</div>' : ""}${admin ? btn("history", "Closing history", saved.id) : ""}` : '<div class="note">No closing saved yet. Check the opening amount before counting cash.</div>'}</div>`)}</div></div>`
  );
}
export function exportReport(book, include, students) {
  const bills = new Map(book.bills.map((b) => [b.id, b]));
  const rows = [
    ["Date", "Entry", "Reference", "Name", "Method", "PKR"],
    ...book.payments
      .filter((p) => include(p) && students.has(bills.get(p.bill).student))
      .map((p) => [
        p.date,
        "Payment",
        p.receipt,
        bills.get(p.bill).person.name,
        p.method,
        p.amount,
      ]),
    ...[...book.expenses, ...book.salary.filter((s) => s.paid)]
      .filter(include)
      .map((x) => [
        x.date,
        x.kind,
        x.id,
        x.name,
        x.method || "Unspecified",
        -x.amount,
      ]),
  ];
  download(
    "Jinnah-transactions-" + day() + ".csv",
    "\uFEFF" +
      rows
        .map((r) =>
          r.map((v) => (typeof v === "number" ? v : csvCell(v))).join(","),
        )
        .join("\r\n"),
  );
}
