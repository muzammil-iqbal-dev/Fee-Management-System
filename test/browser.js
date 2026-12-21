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
  p.on("pageerror", (err) => errors.push(err.message));
  p.setDefaultTimeout(3500);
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
  await p.locator("[name=pin]").fill(info.match(/Admin (\d+)/)[1]);
  await shot("login");
  await p.locator("#login button.primary").click();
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
  await btn("logout");
  await p.locator("[data-id=accountant]").click();
  await p.locator("[name=pin]").fill(info.match(/Accountant (\d+)/)[1]);
  await p.locator("#login button.primary").click();
  await p.getByText("Admissions ledger", { exact: true }).waitFor();
  assert.equal(await p.locator('nav [data-id="1"]').count(), 0);
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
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
