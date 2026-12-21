import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { seal, open, restore } from "../ops/backup.js";
test("Backup recovery recreates projection and rejects damaged archive", () => {
  const data = {
    last: 1,
    journal: [
      {
        seq: 1,
        at: "2026-01-01",
        nonce: "test",
        actor: "admin",
        action: "add",
        reason: "",
        item: "a",
        prior: null,
        current: '{"id":"a","amount":5300}',
      },
    ],
    pins: [],
    mail: [],
    security: [],
  };
  const key = randomBytes(32),
    file = seal(data, key);
  const restored = restore(open(file, key));
  assert.equal(
    JSON.parse(
      restored.prepare("SELECT data FROM records WHERE id='a'").get().data,
    ).amount,
    5300,
  );
  restored.close();
  file[51] ^= 1;
  assert.throws(() => open(file, key));
});
