import { renderReport, monthData, sendReport } from "../report.js";
import { loadKey, mailDir } from "./mail-key.js";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const date = "2026-11-07";
const rows = [];
for (let i = 0; i < 6; i++) {
  const id = "s" + i,
    amount = [12500, 14000, 9000, 18000, 12000, 13000][i];
  rows.push({
    kind: "student",
    id,
    name: "Sample Student " + (i + 1),
    roll: "DEMO-0" + (i + 1),
    course: ["LHV", "CMW", "Pharmacy"][i % 3],
    batch: i < 3 ? "Sep 2026–28" : "Sep 2025–27",
    status: "Active",
    year: i < 3 ? "1" : "2",
    admission: 20000,
    opening: i < 3 ? 10000 : 20000,
    date: i === 1 ? date : i < 3 ? "2026-09-01" : "2025-09-01",
  });
  rows.push({
    kind: "plan",
    id: "fee" + i,
    student: id,
    head: "Tuition",
    date: "2026-09-01",
    year: i < 3 ? "1" : "2",
    amount: 72000,
    opening: 6000,
    count: 12,
    interval: 1,
  });
  rows.push({
    kind: "payment",
    id: "p" + i,
    bill: "fee" + i,
    date: "2026-11-" + (11 + i),
    actor: i % 2 ? "admin" : "accountant",
    amount,
    receipt: "EX-00" + (i + 1),
    method: i % 2 ? "Bank" : "Cash",
  });
}
rows.push(
  {
    kind: "expense",
    name: "Electricity",
    amount: 5000,
    note: "November bill",
    date,
    method: "Bank",
    actor: "admin",
  },
  {
    kind: "expense",
    name: "Stationery",
    amount: 2300,
    note: "Exam forms and printing",
    date,
    method: "Cash",
    actor: "accountant",
  },
  {
    kind: "salary",
    name: "Sample Employee",
    position: "Instructor",
    paid: true,
    month: "2026-11",
    date,
    method: "Bank",
    base: 32000,
    cut: 1500,
    amount: 30500,
  },
  {
    kind: "closing",
    date,
    opening: 5000,
    expected: 2700,
    counted: 2700,
    actor: "accountant",
  },
);
rows.push(
  {
    kind: "payment",
    id: "old",
    bill: "fee5",
    date: "2026-10-05",
    actor: "admin",
    amount: 10000,
    receipt: "EX-000",
    method: "Bank",
  },
  {
    kind: "expense",
    name: "Electricity",
    amount: 4500,
    date: "2026-10-12",
    method: "Cash",
    actor: "admin",
  },
);
const data = monthData(rows, "2026-11", [
  { actor: "admin", action: "add", n: 6 },
  { actor: "accountant", action: "add", n: 5 },
]);
const env = {
  reportFont: () =>
    readFileSync(new URL("../public/report-urdu.woff", import.meta.url)),
};
if (process.argv[2] === "--send") {
  const config = JSON.parse(
    readFileSync(join(mailDir, "addresses.json"), "utf8"),
  );
  const id = await sendReport(
    { ...env, ...config, BREVO_KEY: loadKey() },
    data,
    fetch,
    true,
  );
  if (id)
    writeFileSync(
      join(mailDir, "last-sample.json"),
      JSON.stringify({ id, recipient: config.REPORT_TO }),
      { mode: 0o600 },
    );
  console.log("Sample accepted by Brevo");
} else {
  mkdirSync("output/pdf", { recursive: true });
  writeFileSync(
    "output/pdf/Jinnah-Monthly-Sample.pdf",
    await renderReport(data, env, true),
  );
}
