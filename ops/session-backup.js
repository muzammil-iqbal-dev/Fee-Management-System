import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
} from "node:fs";
import { join } from "node:path";
import { seal, open, restore } from "./backup.js";

export const sessionFormat = "jinnah-academic-session-v1";
const filePattern = /^session-[a-z0-9_-]+-[0-9a-f]{16}\.bak$/i;
export const sessionFolder = (dir) => join(dir, "backups", "sessions");
export function sessionFiles(dir) {
  const folder = sessionFolder(dir);
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((x) => x.isFile() && filePattern.test(x.name))
    .map((x) => x.name)
    .sort();
}
function filename(batch) {
  const label =
    batch
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9_]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 45) || "batch";
  const suffix = createHash("sha256").update(batch).digest("hex").slice(0, 16);
  return "session-" + label + "-" + suffix + ".bak";
}

// Group by the student's fixed batch. A payment can point to the admission
// itself or to a separate fee plan. Keep cancelled records and their history.
function groupJournal(snapshot) {
  const items = new Map();
  for (const row of snapshot.journal)
    items.set(row.item, JSON.parse(row.current));
  const groups = new Map(),
    owner = new Map();
  for (const x of items.values()) {
    if (x.kind !== "student") continue;
    if (!groups.has(x.batch))
      groups.set(x.batch, {
        batch: x.batch,
        students: 0,
        journal: [],
        records: new Map(),
      });
    const group = groups.get(x.batch);
    if (!x.void) group.students++;
    owner.set(x.id, group);
  }
  for (const x of items.values())
    if (x.kind === "plan" || x.kind === "track")
      owner.set(x.id, owner.get(x.student));
  for (const x of items.values())
    if (x.kind === "payment") owner.set(x.id, owner.get(x.bill));
  for (const row of snapshot.journal) {
    const group = owner.get(row.item);
    if (!group) continue;
    group.records.set(row.item, row.current);
    group.version = row.seq;
    group.journal.push({ ...row, seq: group.journal.length + 1 });
  }
  return groups.values();
}
export function saveSessions(dir, snapshot, key, previous, requested) {
  const folder = sessionFolder(dir);
  const list = [];
  let download = null;
  for (const group of groupJournal(snapshot)) {
    const { batch, version, students, journal, records } = group;
    const name = filename(batch);
    const file = join(folder, name);
    const last = previous.find((x) => x.batch === batch);
    if (batch !== requested && last?.version === version && existsSync(file)) {
      list.push(last);
      continue;
    }
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const data = {
      format: sessionFormat,
      batch,
      at: snapshot.at,
      sourceVersion: version,
      last: journal.length,
      journal,
      pins: [],
      security: [],
      mail: [],
    };
    const temp = file + "." + randomUUID() + ".pending";
    writeFileSync(temp, seal(data, key), {
      flag: "wx",
      mode: 0o600,
      flush: true,
    });
    const bytes = readFileSync(temp);
    const db = restore(open(bytes, key));
    try {
      const rows = db.prepare("SELECT id,data FROM records").all();
      if (
        rows.length !== records.size ||
        rows.some((x) => x.data !== records.get(x.id))
      )
        throw Error("Session recovery mismatch");
    } finally {
      db.close();
    }
    renameSync(temp, file);
    list.push({ batch, students, version, at: data.at, name });
    if (batch === requested) download = { name, bytes };
  }
  return { list, download };
}
