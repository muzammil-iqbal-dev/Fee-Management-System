import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function database(file = ":memory:") {
  const db = new DatabaseSync(file);
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='journal'").get())
    db.exec(
      readFileSync(new URL("./migrations/0001.sql", import.meta.url), "utf8"),
    );
  return {
    raw: db,
    prepare(sql) {
      const stmt = db.prepare(sql);
      let args = [];
      return {
        bind(...values) {
          args = values;
          return this;
        },
        all() {
          return { results: stmt.all(...args) };
        },
        first() {
          return stmt.get(...args);
        },
        run() {
          return stmt.run(...args);
        },
      };
    },
    batch(list) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const res = list.map((q) => q.all());
        db.exec("COMMIT");
        return res;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
