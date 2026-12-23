import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes, randomUUID } from "node:crypto";
import { database } from "../sqlite.js";
import { localBackups, recoverCopy, archives } from "../ops/local-backup.js";
import { spawn } from "node:child_process";

test("Automatic copies keep recent versions and reject the wrong recovery key", async () => {
  const dir = mkdtempSync(join(tmpdir(), "jinnah-copy-"));
  const db = database().raw;
  const service = localBackups(dir, db, randomUUID());
  for (let i = 1; i <= 12; i++) {
    db.prepare(
      "INSERT INTO journal(nonce,at,actor,action,reason,item,current) VALUES (?,?,'admin','add','','x',?)",
    ).run(
      randomUUID(),
      new Date().toISOString(),
      JSON.stringify({ id: "x", amount: i * 100 }),
    );
    assert.ok(service.save());
  }
  db.close();
  assert.equal(service.status().version, 12);
  assert.ok(archives(dir).length >= 10 && archives(dir).length <= 11);
  const file = join(dir, "backups", service.status().name);
  const wrong = join(dir, "wrong.key");
  writeFileSync(wrong, randomBytes(32));
  await assert.rejects(recoverCopy(file, wrong, join(dir, "recovered")));
  assert.equal(existsSync(join(dir, "recovered")), false);
  const copy = await recoverCopy(
    file,
    join(dir, "recovery.key"),
    join(dir, "recovered"),
  );
  const reader = database(join(copy, "preview.sqlite")).raw;
  assert.equal(
    JSON.parse(reader.prepare("SELECT data FROM records").get().data).amount,
    1200,
  );
  reader.close();
});

test(
  "Recovery launcher starts the selected copy when the original database is gone",
  { timeout: 18000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "jinnah-lost-"));
    const db = database().raw;
    const service = localBackups(dir, db, randomUUID());
    db.prepare(
      "INSERT INTO journal(nonce,at,actor,action,reason,item,current) VALUES (?,?,'admin','add','','expense',?)",
    ).run(
      randomUUID(),
      new Date().toISOString(),
      JSON.stringify({ id: "expense", kind: "expense", amount: 5000 }),
    );
    service.save();
    db.close();
    const child = spawn(process.execPath, ["ops/recover.js"], {
      env: { ...process.env, JINNAH_LOCAL: dir },
      stdio: ["pipe", "pipe", "inherit"],
    });
    t.after(() => {
      child.kill();
    });
    child.stdin.write("1\n");
    let output = "";
    for await (const chunk of child.stdout) {
      output += chunk.toString();
      if (!output.includes("LOCAL PREVIEW ONLY")) continue;
      const copy = output.match(/Recovered copy at ([^\r\n]+)/)[1];
      assert.equal(archives(copy).length, 1);
      assert.equal(existsSync(join(dir, "preview.sqlite")), false);
      assert.equal(archives(dir).length, 1);
      assert.ok(readFileSync(join(copy, "preview.sqlite")).length > 0);
      child.kill();
      return;
    }
    assert.fail("Recovery preview failed to start");
  },
);

test("Session archives follow plan payments and corrections while excluding all other batches and office data", async () => {
  const dir = mkdtempSync(join(tmpdir(), "jinnah-sessions-"));
  const db = database().raw;
  const service = localBackups(dir, db, randomUUID());
  const { open } = await import("../ops/backup.js");
  const { sessionFiles } = await import("../ops/session-backup.js");
  const put = (x) =>
    db
      .prepare(
        "INSERT INTO journal(nonce,at,actor,action,reason,item,current) VALUES (?,?,'admin','add','',?,?)",
      )
      .run(randomUUID(), new Date().toISOString(), x.id, JSON.stringify(x));
  put({ kind: "student", id: "a", batch: "Sep/2026" });
  put({ kind: "student", id: "b", batch: "Sep-2026", name: "Outside batch" });
  put({ kind: "student", id: "c", batch: "Sep/2026" });
  put({ kind: "plan", id: "ap", student: "a", opening: 3000 });
  put({ kind: "plan", id: "bp", student: "b" });
  put({ kind: "payment", id: "p1", bill: "ap", amount: 8000 });
  put({ kind: "payment", id: "p2", bill: "bp", amount: 9000 });
  put({ kind: "track", id: "card", student: "c" });
  put({ kind: "expense", id: "power", amount: 2000 });
  db.exec(
    "INSERT INTO security(at,role,event) VALUES ('2026','admin','Signed in')",
  );
  assert.ok(service.save());
  assert.equal(sessionFiles(dir).length, 2);
  const first = service.status().sessions.find((x) => x.batch === "Sep/2026");
  const path = join(service.status().sessionFolder, first.name);
  const earlier = readFileSync(path);
  put({ kind: "payment", id: "p1", bill: "ap", amount: 7000 });
  assert.ok(service.save());
  const bytes = readFileSync(path);
  assert.notDeepEqual(bytes, earlier);
  const data = open(bytes, readFileSync(join(dir, "recovery.key")));
  assert.deepEqual(
    data.journal.map((row) => row.item),
    ["a", "c", "ap", "p1", "card", "p1"],
  );
  assert.equal(data.security.length, 0);
  assert.equal(data.pepper, undefined);
  assert.equal(data.journal.at(-1).current.includes("7000"), true);
  assert.equal(
    service.status().sessions.find((x) => x.batch === "Sep/2026").students,
    2,
  );
  assert.equal(sessionFiles(dir).length, 2);
  db.close();
});
