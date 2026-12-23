import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { sessionFiles, sessionFolder } from "./session-backup.js";
import {
  archives,
  previewDir as getPreviewDir,
  keyName,
  recoverCopy,
} from "./local-backup.js";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (prompt) =>
  (await rl.question(prompt)).trim().replace(/^"(.*)"$/, "$1");
const previewDir = getPreviewDir();
const root = join(previewDir, "recovered");
async function choose() {
  console.log(
    "Jinnah Fees | Local recovery\nThe original ledger stays unchanged. Close any older recovery window first.",
  );
  const names = archives(previewDir);
  const sessions = sessionFiles(previewDir);
  const copies = existsSync(root)
    ? readdirSync(root).filter(
        (x) =>
          /^copy-[a-zA-Z0-9]+$/.test(x) &&
          ["preview.sqlite", "preview.key", "recovered.txt"].every((f) =>
            existsSync(join(root, x, f)),
          ),
      )
    : [];
  for (const [i, name] of names.entries()) {
    const t = name.slice(7);
    console.log(
      i +
        1 +
        ". " +
        t.slice(0, 4) +
        "-" +
        t.slice(4, 6) +
        "-" +
        t.slice(6, 8) +
        "  " +
        t.slice(9, 11) +
        ":" +
        t.slice(11, 13) +
        ":" +
        t.slice(13, 15) +
        " PKT | ledger " +
        t.split("-")[2],
    );
  }
  for (const [i, name] of sessions.entries())
    console.log("S" + (i + 1) + ". Academic session (read-only) | " + name);
  for (const [i, name] of copies.entries()) {
    const dir = join(root, name);
    console.log(
      "R" +
        (i + 1) +
        ". Resume " +
        name +
        " | " +
        readFileSync(join(dir, "recovered.txt"), "utf8") +
        " | last used " +
        statSync(join(dir, "preview.sqlite")).mtime.toLocaleString(),
    );
  }
  const choice = await ask(
    "Choose a full backup number, S-number for a session, R-number to resume, or paste a .bak path. Enter to cancel\n> ",
  );
  if (!choice) return;
  if (/^R\d+$/i.test(choice)) {
    const copy = copies[Number(choice.slice(1)) - 1];
    if (!copy) throw Error();
    return join(root, copy);
  }
  const isSession = /^S\d+$/i.test(choice);
  const local = isSession
    ? sessions[Number(choice.slice(1)) - 1]
    : names[Number(choice) - 1];
  const file = local
    ? join(
        isSession ? sessionFolder(previewDir) : join(previewDir, "backups"),
        local,
      )
    : choice;
  if (!file.toLowerCase().endsWith(".bak") || !existsSync(file)) throw Error();
  let key = join(previewDir, keyName);
  if (!local || !existsSync(key))
    key =
      (await ask(
        "Paste the path to the matching recovery.key file, or press Enter for the local key\n> ",
      )) || key;
  return await recoverCopy(file, key, root);
}
try {
  const dir = await choose();
  rl.close();
  if (dir) {
    console.log(
      "\nRecovered copy at " +
        dir +
        "\nCheck balances and receipt numbers. Academic sessions are read-only. To reopen this copy choose its R-number.",
    );
    process.env.JINNAH_LOCAL = dir;
    process.env.PORT = "8792";
    await import("../local.js");
  }
} catch {
  rl.close();
  console.error(
    "Could not open this copy. Check the archive, matching key file and free space. Try an earlier backup if needed. The original has not been replaced.",
  );
  process.exitCode = 1;
}
