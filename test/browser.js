import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const temp = mkdtempSync(join(tmpdir(), "ji-test-"));
const server = spawn(process.execPath, ["local.js"], {
  env: { ...process.env, PORT: "17965", JINNAH_LOCAL: temp },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  const info = (await once(server.stdout, "data"))[0].toString();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on("pageerror", (err) => {
    console.error(err.stack);
    errors.push(err.message);
  });
  p.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().includes("401"))
      console.error(msg.text());
  });
  p.setDefaultTimeout(7000);
  const btn = (k, root = "") =>
    p
      .locator(root + ' [data-a="' + k + '"]')
      .first()
      .click();
  const fill = (k, v) => p.locator('dialog [name="' + k + '"]').fill(v);
  const save = () => p.locator("#editor button.primary").click();
  const page = (i) => p.locator('nav [data-id="' + i + '"]').click();
  const shot = async (f) => {
    if (process.env.JI_CAPTURE)
      await p.screenshot({ path: process.env.JI_CAPTURE + "/" + f + ".png" });
  };
  await p.goto("http://127.0.0.1:17965");

  await p.waitForTimeout(950);
  await shot("login");
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("phoneLogin");
  assert.equal(
    await p
      .locator("#login")
      .evaluate((el) => el.getBoundingClientRect().right <= innerWidth),
    true,
  );
  await p.setViewportSize({ width: 1440, height: 900 });
  const pin = p.locator("[name=pin]");
  await pin.fill("12");
  await p.click("#reveal");
  assert.equal(await pin.getAttribute("type"), "text");
  await p.click("[data-id=accountant]");
  assert.equal(await pin.inputValue(), "");
  await p.click("[data-id=admin]");
  assert.equal(await pin.getAttribute("type"), "password");
  await pin.fill(info.match(/Admin (\d+)/)[1]);
  await p.locator("#login button.primary").click();
  await p.locator(".quick").waitFor();
  await shot("empty");
  await btn("addStudent");
  const plan = p.locator("[name=admissionCount]");
  const interval = p.locator("[name=admissionInterval]");
  assert.equal(await plan.inputValue(), "1");
  assert.equal(await plan.locator('option[value="0"]').count(), 0);
  assert.equal(await interval.isVisible(), false);
  await plan.selectOption("2");
  assert.equal(await interval.isVisible(), true);
  await interval.selectOption("3");
  await plan.selectOption("1");
  assert.equal(await interval.isDisabled(), true);
  for (const [k, v] of Object.entries({
    name: "Test Student",
    roll: "TEST-1",
    father: "Example Parent",
    admission: "35000",
  }))
    await fill(k, v);
  await save();
  await btn("pay", "dialog");
  await fill("amount", "11000");
  await save();
  await p.getByText("Review payment", { exact: true }).waitFor();
  await save();
  await p.getByText("Receipt JI-000002").waitFor();
  await p.evaluate(() => {
    window.print = () => {
      window.printed = document.querySelector("#paper").innerText;
      window.printCount = (window.printCount || 0) + 1;
    };
  });
  const printSlip = async (mode, count, file) => {
    await p.locator("#receiptCopies").selectOption(mode);
    const before = await p.evaluate(() => window.printCount || 0);
    await btn("printReceipt", "dialog");
    await p.waitForFunction((n) => window.printCount > n, before);
    assert.equal(await p.locator("#paper .fee-slip").count(), count);
    const pdf = await p.pdf({
      preferCSSPageSize: true,
      printBackground: false,
      displayHeaderFooter: true,
      format: "A4",
    });
    if (process.env.JI_RECEIPT_DIR) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(join(process.env.JI_RECEIPT_DIR, file + ".pdf"), pdf);
    }
    const { PDFDocument } = await import("pdf-lib");
    assert.equal((await PDFDocument.load(pdf)).getPageCount(), 1);
  };
  await printSlip("both", 2, "receipt");
  const slips = p.locator("#paper .fee-slip");
  assert.match(await slips.first().textContent(), /Student copy/);
  assert.match(await slips.last().textContent(), /Office copy/);
  assert.match(
    await slips.first().textContent(),
    /Eleven thousand rupees only/,
  );
  assert.match(await slips.first().textContent(), /Rs. 24,000/);
  await printSlip("office", 1, "office");
  assert.match(await slips.first().textContent(), /Office copy/);
  await printSlip("student", 1, "student");
  await btn("ledger", "dialog");
  await btn("addPlan", "dialog");
  await fill("amount", "90000");
  await p.locator("[name=mode]").selectOption("custom");
  await fill("count", "3");
  await fill("interval", "3");
  await save();
  await p.locator("dialog").waitFor({ state: "hidden" });
  await page(0);
  await p.getByText("Rs. 11,000").first().waitFor();
  await shot("home");
  for (let i = 1; i < 10; i++) {
    await page(i);
    if (i === 1) {
      await p.getByText("Record history", { exact: true }).waitFor();
      await p.locator(".collection-entry").getByText("Test Student").waitFor();
      await p.locator(".collection-line").getByText("Rs. 114,000").waitFor();
      await p
        .locator(".collection-slip")
        .getByText("Admin", { exact: true })
        .waitFor();
      await shot("daily");
      await p.locator('[data-filter="auditDate"]').fill("2020-01-01");
      await p.getByText("No matching payments on this date.").waitFor();
      await btn("todayAudit");
      await btn("history", ".collection-slip");
      await p
        .locator("dialog")
        .getByText("Rs. 24,000", { exact: true })
        .waitFor();
      await p
        .locator("dialog")
        .evaluate((el) =>
          Promise.all(el.getAnimations().map((a) => a.finished)),
        );
      await shot("historyDetail");
      await btn("close", "dialog");
      await p.locator('.audit-nav [data-id="1"]').click();
      await p
        .locator(".audit-table")
        .getByText("Fee plan", { exact: true })
        .or(p.locator(".audit-table").getByText("Tuition", { exact: true }))
        .first()
        .waitFor();
      await shot("historyLog");
      await btn("history", ".audit-table");
      const changeText = await p.locator("dialog").innerText();
      assert.match(changeText, /Test Student · TEST-1/);
      assert.doesNotMatch(changeText, /[a-f0-9-]{36}|\[object Object\]/i);
      await btn("close", "dialog");
    }
    for (let j = 0; j < (await p.locator("main [data-a=tab]").count()); j++)
      await p.locator("main [data-a=tab]").nth(j).click();
  }
  await page(8);
  await btn("print");
  await p.waitForFunction(() => /Bank copy/i.test(window.printed));
  assert.match(await p.evaluate(() => window.printed), /Bank copy/i);
  await page(3);
  await btn("ledger");
  await btn("history", "dialog");
  await p.getByText("Change history").waitFor();
  await btn("close");
  await btn("addStudent");
  for (const [k, v] of Object.entries({
    name: "Monthly Student",
    father: "Example Parent",
    roll: "TEST-2",
    batch: "Sep 2026–28",
    admission: "20000",
  }))
    await fill(k, v);
  await plan.selectOption("24");
  await save();
  const monthly = p.locator("main tbody tr").filter({ hasText: "TEST-2" });
  await p.locator("dialog .month-link").waitFor();
  assert.match(await monthly.innerText(), /Due Today/);
  await btn("pay", "dialog");
  await fill("amount", "2502");
  assert.equal(await p.locator("#allocation .row").count(), 3);
  await save();
  await p.getByText("Review payment", { exact: true }).waitFor();
  await save();
  await p.getByText("Receipt JI-000005").waitFor();
  await printSlip("both", 2, "installments");
  assert.equal(await p.locator("#paper .slip-parts>div").count(), 6);
  assert.match(
    await p.locator("#paper .fee-slip").first().textContent(),
    /Two thousand five hundred two rupees only/,
  );
  await btn("close", "dialog");
  assert.match(await monthly.innerText(), /Up to Date/);
  assert.match(await monthly.innerText(), /3\/24 installments paid/);
  await shot("admission-months");
  await monthly.locator(".month-link").click();
  const months = p.locator("dialog .month-item");
  assert.equal(await months.count(), 24);
  assert.equal(await months.getByText("Paid", { exact: true }).count(), 3);
  assert.equal(await months.nth(3).getAttribute("data-state"), "Unpaid");
  assert.match(await months.nth(3).innerText(), /Rs. 834 left/);
  await shot("months");

  // Target a later month without clearing the earlier unpaid month.
  await months.nth(5).locator("[data-a=pay]").click();
  const target = await p.locator("dialog [name=target]").inputValue();
  assert.match(target, /^20\d\d-\d\d-\d\d$/);
  await save();
  await save();
  await p.getByText("Receipt JI-000006").waitFor();
  await btn("close", "dialog");
  await monthly.locator(".month-link").click();
  assert.equal(await months.nth(3).getAttribute("data-state"), "Unpaid");
  assert.equal(await months.nth(5).getAttribute("data-state"), "Paid");
  await btn("close", "dialog");
  await page(9);
  await btn("category", "main");
  await fill("name", "Electricity bill");
  await fill("amount", "50000");
  await save();
  await btn("expense", "main table");
  await save();
  await p.getByText("Expense ledger · Rs. 50,000").waitFor();
  await btn("editBill");
  await fill("amount", "5000");
  await fill("reason", "Corrected extra zero");
  await p.locator('dialog [value="both"]').check();
  await save();
  await p.getByText("Expense ledger · Rs. 5,000").waitFor();
  await shot("expensesDesk");
  await page(12);
  await p.locator("[name=counted]").fill("9336");
  await btn("closeDay");
  await save();
  await p.getByText("Last counted").waitFor();
  await page(3);
  await btn("import");
  await fill(
    "rows",
    "A-01,Example student,LHV,2025-09-01,20000,20000,72000,6000,12\nA-02,Example two,CMW,2025-09-02,15000,15000,60000,0,12",
  );
  await save();
  await save();
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p
    .locator("main")
    .getByText("Example student", { exact: true })
    .waitFor();
  await page(10);
  await p.locator("#find").fill("A-01");
  await p.locator("main").getByText("Rs. 26,000").waitFor();
  await page(11);
  await btn("remind");
  await btn("close", "dialog");
  await page(13);
  const reportDownload = p.waitForEvent("download", { timeout: 15000 });
  await btn("reportPdf");
  const pdf = await reportDownload;
  assert.match(pdf.suggestedFilename(), /^Jinnah-Accounts-\d{4}-\d{2}\.pdf$/);
  const { readFileSync } = await import("node:fs");
  assert.equal(
    readFileSync(await pdf.path())
      .subarray(0, 5)
      .toString(),
    "%PDF-",
  );
  await page(0);
  await shot("deskDashboard");
  await p.locator("#q").fill("A-01");
  await p.locator("#q").press("Enter");
  await p.locator("dialog[open]").waitFor();
  await btn("close", "dialog");
  await p.reload();
  await p.locator(".quick").waitFor();
  await p.getByText("Rs. 14,336").first().waitFor();
  await page(3);
  await monthly.locator(".month-link").click();
  assert.equal(await months.nth(3).getAttribute("data-state"), "Unpaid");
  assert.equal(await months.nth(5).getAttribute("data-state"), "Paid");
  await btn("close", "dialog");

  await page(2);
  await p
    .locator(".backup-details")
    .getByText("Verified", { exact: true })
    .waitFor();
  const downloadPromise = p.waitForEvent("download", { timeout: 8000 });
  await btn("backup");
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^jinnah-.*\.bak$/);
  const { recoverCopy } = await import("../ops/local-backup.js");
  const dir = await recoverCopy(
    await download.path(),
    join(temp, "recovery.key"),
    join(temp, "recovered"),
  );
  const { database } = await import("../sqlite.js");
  const recovered = database(join(dir, "preview.sqlite")).raw;
  const { books, summary } = await import("../public/model.js");
  const ledger = books(
    recovered
      .prepare("SELECT data FROM records")
      .all()
      .map((row) => JSON.parse(row.data)),
  );
  assert.equal(summary(ledger).received, 14336);
  assert.equal(summary(ledger).expenses, 5000);
  assert.equal(ledger.closings[0].counted, 9336);
  assert.equal(ledger.students.find((s) => s.roll === "A-01").opening, 20000);
  const monthlyBill = ledger.bills.find((x) => x.count === 24);
  assert.equal(monthlyBill.schedule[3].paid, 0);
  assert.equal(monthlyBill.schedule[5].left, 0);
  assert.ok(ledger.payments.some((p) => p.receipt === "JI-000002"));
  recovered.close();
  const singleDownload = p.waitForEvent("download", { timeout: 8000 });
  await p.locator('[data-a="sessionBackup"][data-id="Sep 2026–28"]').click();
  const single = await singleDownload;
  assert.match(single.suggestedFilename(), /^session-Sep-2026-28-/);
  const sessionDir = await recoverCopy(
    await single.path(),
    join(temp, "recovery.key"),
    join(temp, "recovered"),
  );
  const sessionDB = database(join(sessionDir, "preview.sqlite")).raw;
  const filtered = books(
    sessionDB
      .prepare("SELECT data FROM records")
      .all()
      .map((row) => JSON.parse(row.data)),
  );
  assert.deepEqual(
    filtered.students.map((x) => x.roll),
    ["TEST-2"],
  );
  assert.equal(filtered.expenses.length, 0);
  assert.equal(filtered.closings.length, 0);
  assert.equal(filtered.payments.length, 2);
  assert.equal(filtered.bills[0].schedule[3].paid, 0);
  assert.equal(filtered.bills[0].schedule[5].left, 0);
  assert.equal(
    sessionDB.prepare("SELECT batch FROM local_archive").get().batch,
    "Sep 2026–28",
  );
  sessionDB.close();
  await btn("logout");
  await p.locator("[data-id=accountant]").click();
  await p.locator("[name=pin]").fill(info.match(/Accountant (\d+)/)[1]);
  await p.locator("#login button.primary").click();
  await page(3);
  await p.getByText("Admissions ledger", { exact: true }).waitFor();
  assert.equal(await p.locator('nav [data-id="1"]').count(), 0);
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  await monthly.locator(".month-link").click();
  assert.equal(await months.count(), 24);
  assert.equal(
    await p
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await shot("mobile-months");
  await btn("close", "dialog");
  await p.setViewportSize({ width: 1440, height: 900 });
  // A different user correcting a receipt must not take credit for its collection.
  const submitPayment = (id) =>
    p.evaluate(async (id) => {
      const { version, rows } = await (await fetch("/api/state")).json();
      const { bill, date } = rows.find((r) => r.receipt === "JI-000002");
      const response = await fetch("/api/change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: id ? "edit" : "add",
          id,
          version,
          nonce: crypto.randomUUID(),
          reason: id ? "Corrected amount" : "",
          data: {
            kind: "payment",
            bill,
            date,
            amount: id ? 750 : 1000,
            method: "Bank",
          },
        }),
      });
      const out = await response.json();
      if (!response.ok) throw Error(out.error);
      return out.item;
    }, id);
  const entry = await submitPayment();
  await btn("logout");
  await pin.fill(info.match(/Admin (\d+)/)[1]);
  await p.locator("#login button.primary").click();
  await p.locator(".quick").waitFor();
  await submitPayment(entry.id);
  await btn("dailyActivity");
  const row = p.locator(".collection-entry").filter({ hasText: "TEST-1" });
  await row.locator(".collection-amount").getByText("Rs. 11,750").waitFor();
  await row.locator(".collection-line").getByText("Rs. 113,250").waitFor();
  const slip = row
    .locator(".collection-slip")
    .filter({ hasText: entry.receipt });
  await slip.getByText("Accountant", { exact: true }).waitFor();
  await p
    .locator(".audit-metrics")
    .getByText("Rs. 750", { exact: true })
    .first()
    .waitFor();
  await shot("dailyFull");
  await slip.locator("[data-a=receipt]").click();
  await p
    .locator(".receipt-preview")
    .getByText("Accountant", { exact: true })
    .waitFor();
  await btn("close", "dialog");
  await page(3);
  await p
    .locator(".admission-list")
    .getByText("Received by Accountant")
    .waitFor();
  await page(1);
  await slip.waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("dailyMobile");
  const fits = (el) =>
    el.scrollWidth <= el.clientWidth &&
    el.getBoundingClientRect().right <= innerWidth;
  assert.ok(await p.locator(".audit-page").evaluate(fits));
  await slip.locator("[data-a=history]").click();
  await p
    .locator(".trace-summary")
    .getByText("Accountant", { exact: true })
    .waitFor();
  await p
    .locator(".trace-event")
    .filter({ hasText: "Corrected amount" })
    .getByText("Admin", { exact: true })
    .waitFor();
  assert.ok(await p.locator(".trace").evaluate(fits));
  await btn("close", "dialog");
  assert.deepEqual(errors, []);
  console.log("Browser workflow passed");
} catch (err) {
  for (const p of browser?.contexts()[0]?.pages() || [])
    console.error((await p.locator("body").innerText()).slice(-500));
  throw err;
} finally {
  await browser?.close();
  server.kill();
}
