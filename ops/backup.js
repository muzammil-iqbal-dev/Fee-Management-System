// An immutable journal is sufficient to reconstruct the records table.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { database } from "../sqlite.js";
import { pathToFileURL } from "node:url";
const tables = {
  journal: "seq",
  security: "seq",
  pins: "generation",
  mail: "month",
};
export function localSnapshot(db) {
  db.exec("BEGIN");
  try {
    const snapshot = {};
    for (const [table, key] of Object.entries(tables))
      snapshot[table] = db
        .prepare("SELECT * FROM " + table + " ORDER BY " + key)
        .all();
    snapshot.last = snapshot.journal.at(-1)?.seq ?? 0;
    return snapshot;
  } finally {
    db.exec("ROLLBACK");
  }
}
export function seal(snapshot, key) {
  const nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ct = Buffer.concat([
    cipher.update(gzipSync(JSON.stringify(snapshot))),
    cipher.final(),
  ]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ct]);
}
export function open(bytes, key) {
  const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    gunzipSync(
      Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]),
    ),
  );
}
export function restore(snapshot) {
  if (
    snapshot.journal.length !== snapshot.last ||
    snapshot.journal.some((row, i) => row.seq !== i + 1)
  )
    throw Error("Incomplete journal");
  const db = database().raw;
  try {
    for (const table of Object.keys(tables)) {
      const keys = db
        .prepare("PRAGMA table_info(" + table + ")")
        .all()
        .map((c) => c.name);
      const stmt = db.prepare(
        "INSERT INTO " +
          table +
          " VALUES(" +
          keys.map(() => "?").join(",") +
          ")",
      );
      for (const row of snapshot[table]) stmt.run(...keys.map((k) => row[k]));
    }
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Restore failed");
    for (const { data } of db.prepare("SELECT data FROM records").iterate()) {
      const item = JSON.parse(data);
      if (
        item.kind === "access" &&
        !db
          .prepare("SELECT digest FROM pins WHERE generation=?")
          .get(item.generation)
      )
        throw Error("PIN record missing");
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
async function pull() {
  const { CF_ACCOUNT, D1_ID, D1_READ_TOKEN } = process.env;
  const query = async (sql, params = []) => {
    const r = await fetch(
      "https://api.cloudflare.com/client/v4/accounts/" +
        CF_ACCOUNT +
        "/d1/database/" +
        D1_ID +
        "/query",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + D1_READ_TOKEN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sql, params }),
      },
    );
    if (!r.ok) throw Error("D1 export failed: " + r.status);
    const v = await r.json();
    if (!v.success || !v.result[0].success) throw Error("D1 export failed");
    return v.result[0].results;
  };
  const last = (await query("SELECT coalesce(max(seq),0) AS n FROM journal"))[0]
    .n;
  const snapshot = { last };
  for (const [table, key] of Object.entries(tables)) {
    const out = (snapshot[table] = []);
    while (true) {
      const page = await query(
        "SELECT * FROM " +
          table +
          " WHERE " +
          key +
          ">? " +
          (table === "journal" ? "AND seq<=" + Number(last) : "") +
          " ORDER BY " +
          key +
          " LIMIT 250",
        [out.at(-1)?.[key] ?? (key === "seq" ? 0 : "")],
      );
      out.push(...page);
      if (page.length < 250) break;
    }
  }
  return snapshot;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const key = Buffer.from(process.env.BACKUP_KEY || "", "base64");
  if (key.length !== 32)
    throw Error("Provide a base64 encoded 32-byte BACKUP_KEY");
  const [mode, path, output] = process.argv.slice(2);
  if (mode === "save") {
    const encrypted = seal(await pull(), key);
    restore(open(encrypted, key)).close();
    writeFileSync(path, encrypted, { flag: "wx", mode: 0o600 });
  } else if (mode === "restore") {
    const db = restore(open(readFileSync(path), key));
    // Export only into a new local SQLite file. Never touch a live database.
    const { backup } = await import("node:sqlite");
    writeFileSync(output, "", { flag: "wx", mode: 0o600 });
    await backup(db, output);
    db.close();
  } else throw Error("Use save or restore");
}
