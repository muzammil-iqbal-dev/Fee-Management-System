import { randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  mkdtempSync,
} from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { backup } from "node:sqlite";
import { localSnapshot, seal, open, restore } from "./backup.js";
import {
  saveSessions,
  sessionFormat,
  sessionFolder,
  sessionFiles,
} from "./session-backup.js";

export const previewDir = () =>
  process.env.JINNAH_LOCAL || join(homedir(), ".jinnah-sandbox");
export const keyName = "recovery.key";
const filePattern = /^jinnah-\d{8}-\d{9}-\d+-[a-f0-9-]{36}\.bak$/;
const privateFile = { flag: "wx", mode: 0o600, flush: true };
export function archives(dir) {
  const folder = join(dir, "backups");
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((x) => x.isFile() && filePattern.test(x.name))
    .map((x) => x.name)
    .sort()
    .reverse();
}
function readKey(path) {
  const key = readFileSync(path);
  if (key.length !== 32) throw Error("Invalid recovery key");
  return key;
}
function prune(dir, current) {
  // Keep ten recent saves and a daily copy for the last 30 active days.
  const days = new Set();
  for (const [i, name] of archives(dir).entries()) {
    const date = name.slice(7, 15);
    if (!days.has(date) && days.size < 30) {
      days.add(date);
      continue;
    }
    if (i >= 10 && name !== current) unlinkSync(join(dir, "backups", name));
  }
}
function unpack(bytes, key) {
  const snapshot = open(bytes, key);
  if (
    snapshot.format === sessionFormat &&
    typeof snapshot.batch === "string" &&
    snapshot.batch.length
  ) {
    const db = restore(snapshot);
    db.exec("CREATE TABLE local_archive(batch TEXT NOT NULL)");
    db.prepare("INSERT INTO local_archive VALUES (?)").run(snapshot.batch);
    return { db, snapshot };
  }
  if (
    snapshot.format !== "jinnah-preview-v1" ||
    typeof snapshot.pepper !== "string" ||
    snapshot.pepper.length < 32
  )
    throw Error("Not a local preview backup");
  return { snapshot, db: restore(snapshot) };
}
export function localBackups(dir, raw, pepper) {
  let status = {};
  const folder = join(dir, "backups"),
    keyPath = join(dir, keyName);
  function save(requestedBatch) {
    try {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      if (!existsSync(keyPath)) {
        if (archives(dir).length || sessionFiles(dir).length)
          throw Error("Missing recovery key");
        writeFileSync(keyPath, randomBytes(32), privateFile);
      }
      const key = readKey(keyPath);
      const now = new Date(),
        stamp = new Date(+now + 18000000).toISOString().replace(/[-:.TZ]/g, "");
      const snapshot = {
        ...localSnapshot(raw),
        format: "jinnah-preview-v1",
        pepper,
        at: now.toISOString(),
      };
      const name =
        "jinnah-" +
        stamp.slice(0, 8) +
        "-" +
        stamp.slice(8) +
        "-" +
        snapshot.last +
        "-" +
        randomUUID() +
        ".bak";
      const file = join(folder, name),
        temp = file + ".pending";
      writeFileSync(temp, seal(snapshot, key), privateFile);
      const bytes = readFileSync(temp);
      const { db } = unpack(bytes, key);
      try {
        const select = "SELECT id,version,data FROM records ORDER BY id";
        if (
          JSON.stringify(db.prepare(select).all()) !==
          JSON.stringify(raw.prepare(select).all())
        )
          throw Error("Recovery mismatch");
      } finally {
        db.close();
      }
      renameSync(temp, file);
      const previous = status.sessions || [];
      status = {
        at: snapshot.at,
        version: snapshot.last,
        name,
        sessions: previous,
      };
      try {
        prune(dir, name);
      } catch {
        console.warn("Could not rotate local backups.");
      }
      let download;
      try {
        const sessions = saveSessions(
          dir,
          snapshot,
          key,
          previous,
          requestedBatch,
        );
        status.sessions = sessions.list;
        download = sessions.download;
      } catch (err) {
        status.sessionFailed = true;
        console.warn("Academic session backup failed.", err.code || err.name);
      }
      return requestedBatch === undefined ? { name, bytes } : download;
    } catch (err) {
      status = { ...status, failed: true };
      console.warn(
        "Local backup failed. Check free space, permissions and recovery.key.",
        err.code || err.name,
      );
      return null;
    }
  }
  return {
    save,
    status: () => ({
      ...status,
      folder,
      keyPath,
      sessionFolder: sessionFolder(dir),
    }),
  };
}

// Always build a new, separate working directory. Do not touch the source DB.
export async function recoverCopy(file, keyFile, root) {
  const key = readKey(keyFile);
  const { db, snapshot } = unpack(readFileSync(file), key);
  try {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const dir = mkdtempSync(join(root, "copy-"));
    const partial = snapshot.format === sessionFormat;
    writeFileSync(
      join(dir, "preview.key"),
      partial ? randomUUID() : snapshot.pepper,
      privateFile,
    );
    if (!partial) writeFileSync(join(dir, keyName), key, privateFile);
    const output = join(dir, "preview.sqlite");
    writeFileSync(output, "", privateFile);
    await backup(db, output);
    writeFileSync(
      join(dir, "recovered.txt"),
      snapshot.at +
        (partial
          ? " | read-only session " +
            snapshot.batch.replace(/[\x00-\x1f\x7f]/g, " ")
          : " | ledger " + snapshot.last),
      privateFile,
    );
    return dir;
  } finally {
    db.close();
  }
}
