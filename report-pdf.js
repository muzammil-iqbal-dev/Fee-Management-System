import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { sum } from "./public/model.js";
const N = (n) => n.toLocaleString("en-US");
const color = (hex) =>
  rgb(...hex.match(/../g).map((x) => parseInt(x, 16) / 255));
const navy = color("182646"),
  ink = color("233352"),
  muted = color("516582"),
  white = color("ffffff"),
  teal = color("087568"),
  lilac = color("edeaff"),
  blue = color("5443ba"),
  pale = color("f3f6fb"),
  orange = color("a34c19");
export async function drawReport(d, env, sample) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const { month, m, book } = d;
  const period = new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  doc.setTitle("Jinnah Institute | " + period + " | Monthly accounts");
  doc.setAuthor("Jinnah Institute of Medical Sciences");
  let urdu;
  const arabic = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/;
  if (arabic.test(JSON.stringify(book))) {
    const fontkit = (await import("@pdf-lib/fontkit")).default;
    doc.registerFontkit(fontkit);
    const data = env.reportFont
      ? await env.reportFont()
      : new Uint8Array(
          await (
            await env.ASSETS.fetch("https://assets.local/report-urdu.woff")
          ).arrayBuffer(),
        );
    urdu = await doc.embedFont(data, { subset: true });
  }
  const W = 842,
    H = 595,
    L = 34,
    R = W - L,
    C = R - L;
  let page, y;
  const box = (x, top, w, h, c) =>
    page.drawRectangle({ x, y: H - top - h, width: w, height: h, color: c });
  const clean = (s) =>
    String(s ?? "")
      .replace(/[\x00-\x1f]+/g, " ")
      .replace(
        /[^\x20-\x7e\u00a0-\u00ff\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g,
        "?",
      );
  const font = (s, strong) =>
    urdu && arabic.test(s) ? urdu : strong ? bold : regular;
  function text(
    value,
    x,
    top,
    size = 10,
    c = ink,
    strong = false,
    width = 0,
    right = false,
  ) {
    const s = clean(value),
      f = font(s, strong);
    const w = f.widthOfTextAtSize(s, size);
    if (width && w > width) size *= width / w;
    page.drawText(s, {
      x: right ? x - f.widthOfTextAtSize(s, size) : x,
      y: H - top - size,
      size,
      font: f,
      color: c,
    });
  }
  function start(title, subtitle) {
    page = doc.addPage([W, H]);
    box(0, 0, W, 52, navy);
    box(0, 0, 7, 52, teal);
    box(L + 7, 14, 8, 23, white);
    box(L, 21, 22, 8, white);
    text("Jinnah Institute of Medical Sciences", L + 34, 12, 13, white, true);
    text(
      "SHEIKHUPURA   /   FINANCE OFFICE",
      L + 34,
      31,
      7.5,
      color("c4cfea"),
      true,
    );
    text(
      (sample ? "SAMPLE  /  " : "") + period.toUpperCase(),
      R,
      18,
      13,
      white,
      true,
      310,
      true,
    );
    text(title, L, 68, 22, navy, true);
    text(subtitle, L, 99, 10, muted, false, C);
    y = 126;
  }
  function wrap(value, width, size) {
    if (Array.isArray(value))
      return value.flatMap((line) => wrap(line, width, size));
    let s = clean(value),
      lines = [];
    while (s) {
      let k = s.length;
      while (
        k > 1 &&
        font(s, false).widthOfTextAtSize(s.slice(0, k), size) > width
      )
        k--;
      if (k < s.length && s.lastIndexOf(" ", k) > k / 2)
        k = s.lastIndexOf(" ", k);
      lines.push(s.slice(0, k));
      s = s.slice(k).trimStart();
    }
    return lines;
  }
  function table(title, subtitle, cols, rows, first = false) {
    const size = 9.3;
    function head() {
      if (!first) start(title, subtitle);
      first = false;
      box(L, y, C, 24, navy);
      let x = L;
      for (const [label, w, num] of cols) {
        text(
          label,
          num ? x + w - 8 : x + 8,
          y + 7,
          8.6,
          white,
          true,
          w - 15,
          num,
        );
        x += w;
      }
      y += 24;
    }
    head();
    if (!rows.length)
      text("No entries for this period.", L + 8, y + 12, 11, muted);
    rows.forEach((row, i) => {
      const cells = cols.map(([, w, num], j) =>
        num
          ? [typeof row[j] === "number" ? N(row[j]) : row[j]]
          : wrap(row[j], w - 17, size),
      );
      const height = Math.max(1, ...cells.map((a) => a.length)) * 14 + 10;
      if (y + height > 550) head();
      if (i % 2 === 0) box(L, y, C, height, pale);
      let x = L;
      cells.forEach((lines, j) => {
        const [, w, num] = cols[j];
        lines.forEach((s, k) =>
          text(
            s,
            num ? x + w - 8 : x + 8,
            y + 5 + 14 * k,
            size,
            num ? navy : ink,
            j === 0,
            w - 16,
            num,
          ),
        );
        x += w;
      });
      y += height;
    });
  }
  start(
    "Monthly accounts",
    "Pakistan time   /   Amounts in PKR   /   Enrolment and outstanding fees at close on " +
      d.end,
  );
  const stats = [
    ["FEES RECEIVED", m.received, teal],
    ["EXPENSES", m.expenses, navy],
    ["PAYROLL PAID", m.salary, navy],
    ["NET CASH FLOW", m.net, m.net < 0 ? orange : blue],
  ];
  stats.forEach(([label, n, c], i) => {
    const x = L + i * 196;
    box(x, y, 186, 70, i === 3 ? lilac : pale);
    box(x, y, 186, 3, c);
    text(label, x + 12, y + 14, 9, c, true);
    text(N(n), x + 12, y + 30, 23, c, true, 162);
  });
  y += 90;
  text("Cash movement", L, y, 14, navy, true);
  const max = Math.max(1, m.received, m.expenses + m.salary);
  [
    ["Fees received", m.received, teal],
    ["Total paid out", m.expenses + m.salary, blue],
  ].forEach(([s, n, c], i) => {
    const top = y + 29 + i * 28;
    text(s, L, top, 10, muted);
    box(L + 88, top + 2, 185, 9, pale);
    if (n) box(L + 88, top + 2, (185 * n) / max, 9, c);
    text(N(n), L + 372, top - 1, 11, c, true, 90, true);
  });
  text(
    "Cash " +
      N(d.cash) +
      "     /     Bank " +
      N(d.bank) +
      "     /     Receipts " +
      d.pays.length,
    L,
    y + 89,
    9,
    muted,
    false,
    370,
  );
  const right = L + 400;
  text("Student register", right, y, 14, navy, true);
  [
    ["Students on file", d.students.length],
    ["Active students", m.students],
    ["New admissions", d.enrolled],
    ["Active sessions", d.activeBatches],
    ["Passed", d.passed],
    ["Withdrawn", d.withdrawn],
  ].forEach(([label, n], i) => {
    const x = right + (i % 2) * 194,
      top = y + 26 + Math.floor(i / 2) * 27;
    text(label, x, top, 10, muted);
    text(N(n), x + 170, top - 1, 12, navy, true, 55, true);
  });
  y += 123;
  box(L, y, C, 67, navy);
  [
    ["DUE BY MONTH END", m.dues],
    ["STUDENTS WITH DUES", m.owing],
    ["TOTAL FEE BALANCE", sum(book.bills, "left")],
    [
      "OPENING CREDITS",
      book.bills.reduce((sum, x) => sum + (x.opening || 0), 0),
    ],
  ].forEach(([s, n], i) => {
    const x = L + 15 + i * 192;
    text(s, x, y + 13, 8.4, color("cad5f5"), true);
    text(N(n), x, y + 28, 19, white, true, 160);
  });
  y += 87;
  text("Collections by staff", L, y, 14, navy, true);
  y += 25;
  table(
    "Staff collections",
    "Monthly receipts only.",
    [
      ["Received by", 220],
      ["Receipts", 110, true],
      ["Cash", 140, true],
      ["Bank", 140, true],
      ["Collected", 164, true],
    ],
    ["admin", "accountant"].map((role) => {
      const rows = d.pays.filter((p) => (p.collector || p.actor) === role);
      const cash = sum(rows.filter((p) => p.method === "Cash"));
      return [
        role === "admin" ? "Admin" : "Accountant",
        rows.length,
        cash,
        sum(rows) - cash,
        sum(rows),
      ];
    }),
    true,
  );
  text(
    "Opening credits reduce the balance. Monthly collections include only dated receipts. Total fee balance includes future installments.",
    L,
    534,
    9,
    muted,
    false,
    C,
  );
  table(
    "Monthly comparison",
    "Comparison uses receipt and payment dates as recorded by the report cutoff. Change is this month less last month.",
    [
      ["Category", 305],
      ["Previous month", 155, true],
      ["This month", 158, true],
      ["Change", 156, true],
    ],
    ["received", "expenses", "salary", "net"].map((key, i) => [
      ["Fees received", "Operating expenses", "Payroll paid", "Net cash flow"][
        i
      ],
      d.previous[key],
      m[key],
      m[key] - d.previous[key],
    ]),
  );
  table(
    "Sessions and programs",
    "All students in each batch, with this month's admissions and receipts. Fee totals cover all recorded plans.",
    [
      ["Academic session", 140],
      ["Course", 79],
      ["Total", 50, true],
      ["Active", 50, true],
      ["New", 45, true],
      ["Fees", 86, true],
      ["Received", 80, true],
      ["Paid to date", 86, true],
      ["Due now", 78, true],
      ["Balance", 80, true],
    ],
    d.groups.map((g) => [
      g.batch,
      g.course,
      g.students.length,
      g.active,
      g.new,
      g.billed,
      g.received,
      g.paid,
      g.due,
      g.left,
    ]),
  );
  table(
    "Student balances",
    "Received is for this month. Paid to date includes opening credits. Due now excludes future installments.",
    [
      ["Roll / name", 155],
      ["Batch / course", 127],
      ["Status", 77],
      ["Fees", 82, true],
      ["Received", 78, true],
      ["Paid to date", 87, true],
      ["Due now", 81, true],
      ["Balance", 87, true],
    ],
    d.students.map(({ student: s, ...r }) => [
      s.roll + " / " + s.name,
      s.batch + " / " + s.course,
      s.status,
      r.billed,
      r.received,
      r.paid,
      r.due,
      r.left,
    ]),
  );
  table(
    "Fee plans and installments",
    "Each installment shows the due month, payment status and amount paid against the scheduled fee.",
    [
      ["Roll / name", 146],
      ["Fee / year", 111],
      ["Fee", 74, true],
      ["Credit", 72, true],
      ["Paid", 74, true],
      ["Left", 74, true],
      ["Installment history", 223],
    ],
    book.bills.flatMap((b) => {
      const rows = [];
      for (let j = 0; j < b.schedule.length; j += 6)
        rows.push([
          b.person.roll + " / " + b.person.name,
          b.head + " / Y" + b.year,
          b.amount,
          b.opening || 0,
          b.paid,
          b.left,
          b.schedule
            .slice(j, j + 6)
            .map(
              (p) =>
                p.date.slice(0, 7) +
                " " +
                (!p.left
                  ? "Paid"
                  : p.paid
                    ? "Partial"
                    : p.date <= d.end
                      ? "Due"
                      : "Upcoming") +
                " " +
                N(p.paid) +
                "/" +
                N(p.amount),
            ),
        ]);
      return rows;
    }),
  );
  table(
    "Receipts",
    "Payments recorded for " + period + ". Opening credits are excluded.",
    [
      ["Receipt", 95],
      ["Date", 77],
      ["Roll / student", 167],
      ["Fee", 115],
      ["Method", 65],
      ["Collected by", 90],
      ["Applied month", 85],
      ["Amount", 80, true],
    ],
    d.pays.map((p) => {
      const b = d.bills.get(p.bill);
      return [
        p.receipt,
        p.date,
        b.person.roll + " / " + b.person.name,
        b.head,
        p.method,
        p.collector || p.actor,
        p.parts?.map((t) => t.date.slice(0, 7)).join(", ") || "Oldest first",
        p.amount,
      ];
    }),
  );
  table(
    "Operating expenses",
    "Actual payments during the month. Estimates are excluded. Total PKR " +
      N(m.expenses) +
      ".",
    [
      ["Date", 95],
      ["Expense", 181],
      ["Details", 245],
      ["Method", 78],
      ["Updated by", 86],
      ["Paid", 89, true],
    ],
    d.expenses.map((x) => [
      x.date,
      x.name,
      x.note || "-",
      x.method || "Unspecified",
      x.actor,
      x.amount,
    ]),
  );
  table(
    "Payroll",
    "Paid by payment date. Pending salaries are listed for their payroll month and excluded from cash flow.",
    [
      ["Staff / position", 189],
      ["Month", 78],
      ["Paid on", 85],
      ["Method", 75],
      ["Status", 78],
      ["Base", 90, true],
      ["Deduction", 85, true],
      ["Net", 94, true],
    ],
    d.salary.map((x) => [
      x.name + " / " + x.position,
      x.month,
      x.paid ? x.date : "-",
      x.paid ? x.method || "Unspecified" : "-",
      x.paid ? "Paid" : "Pending",
      x.base,
      x.cut,
      x.amount,
    ]),
  );
  table(
    "Daily closing",
    "Recorded cash counts and differences at the time of closing.",
    [
      ["Date", 96],
      ["Opening", 102, true],
      ["Expected", 102, true],
      ["Counted", 102, true],
      ["Difference", 98, true],
      ["Recorded by", 94],
      ["Note", 180],
    ],
    d.closings.map((x) => [
      x.date,
      x.opening,
      x.expected,
      x.counted,
      x.counted - x.expected,
      x.actor,
      x.note || "-",
    ]),
  );
  table(
    "Activity history",
    "Counts of ledger entries created, updated, cancelled or restored during this period.",
    [
      ["Account", 240],
      ["Action", 334],
      ["Entries", 200, true],
    ],
    d.changes.map((x) => [x.actor, x.action, x.n]),
  );
  doc.getPages().forEach((p, i) => {
    page = p;
    box(L, 557, C, 1, color("d6dfec"));
    text(
      sample
        ? "FICTIONAL SAMPLE   /   NOT INSTITUTE RECORDS"
        : "CONFIDENTIAL   /   JINNAH INSTITUTE",
      L,
      568,
      8,
      muted,
      true,
    );
    text(
      period + "    /    " + (i + 1) + " of " + doc.getPageCount(),
      R,
      566,
      9,
      muted,
      true,
      245,
      true,
    );
  });
  return doc.save();
}
