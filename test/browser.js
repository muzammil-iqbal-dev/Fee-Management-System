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
    if (i === 1) await p.getByText("Record history").waitFor();
    for (let j = 0; j < (await p.locator("main [data-a=tab]").count()); j++)
      await p.locator("main [data-a=tab]").nth(j).click();
  }
  await page(8);
  await p.evaluate(() => {
    window.print = () => {
      window.printed = document.querySelector("#paper").innerText;
    };
  });
  await btn("print");
  await p.waitForFunction(() => window.printed);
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
