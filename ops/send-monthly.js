// Windows preview only. Cloudflare uses the scheduled Worker instead.
import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { database } from "../sqlite.js";
import { day, advance } from "../public/model.js";
import { mailDir, loadKey } from "./mail-key.js";
import { homedir } from "node:os";
import { monthly } from "../report.js";
const dbFile = join(homedir(), ".jinnah-sandbox", "preview.sqlite");
const log = (msg) =>
  appendFileSync(
    join(mailDir, "monthly.log"),
    new Date().toISOString() + " " + msg + "\n",
  );
async function run() {
  const config = JSON.parse(
    readFileSync(join(mailDir, "addresses.json"), "utf8"),
  );
  if (!config.startMonth || !/^\d{4}-(0[1-9]|1[012])$/.test(config.startMonth))
    throw Error("Monthly schedule is not enabled");
  if (!existsSync(dbFile)) throw Error("Missing local database");
  const DB = database(dbFile);
  try {
    if (
      DB.raw
        .prepare("SELECT 1 FROM sqlite_master WHERE name='local_archive'")
        .get()
    )
      throw Error("Archive cannot send reports");
    const cutoff = day(Date.now() - 9 * 3600000).slice(0, 7);
    for (
      let month = config.startMonth;
      month < cutoff;
      month = advance(month + "-01", 1).slice(0, 7)
    ) {
      if (DB.raw.prepare("SELECT month FROM mail WHERE month=?").get(month))
        continue;
      const now = Date.now();
      const sent = await monthly(
        {
          DB,
          REPORT_TO: config.REPORT_TO,
          REPORT_FROM: config.REPORT_FROM,
          BREVO_KEY: loadKey(),
          reportFont: () =>
            readFileSync(
              new URL("../public/report-urdu.woff", import.meta.url),
            ),
        },
        now,
        fetch,
        month,
      );
      if (sent) log("Brevo accepted " + month);
    }
  } finally {
    DB.raw.close();
  }
}
try {
  await run();
} catch (e) {
  log(
    "Failed " + (e.message.startsWith("Brevo declined") ? e.message : e.name),
  );
  process.exitCode = 1;
}
