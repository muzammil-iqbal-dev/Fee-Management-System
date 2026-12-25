import { database } from "./sqlite.js";
import { api } from "./api.js";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { randomInt } from "node:crypto";
import { join } from "node:path";
import { archives, localBackups, previewDir } from "./ops/local-backup.js";
const dir = previewDir();
mkdirSync(dir, { recursive: true });
if (!existsSync(join(dir, "preview.sqlite")) && archives(dir).length)
  throw Error(
    "Ledger missing. Run Recover Backup.cmd to open a separate recovered copy.",
  );
const pin = () => String(randomInt(100000, 1000000));
const localKey = join(dir, "preview.key");
if (!existsSync(localKey) && archives(dir).length)
  throw Error(
    "Preview key missing. Run Recover Backup.cmd to restore a separate copy.",
  );
if (!existsSync(localKey))
  writeFileSync(localKey, crypto.randomUUID(), { mode: 0o600, flag: "wx" });
const env = {
  DB: database(join(dir, "preview.sqlite")),
  PEPPER: readFileSync(localKey, "utf8"),
  reportFont:()=>readFileSync(new URL("./public/report-urdu.woff",import.meta.url)),
  ADMIN_PIN: pin(),
  ACCOUNTANT_PIN: pin(),
};
env.DB.raw.exec(`
  DELETE FROM sessions;
  DELETE FROM throttle;
  CREATE TABLE IF NOT EXISTS users(
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK(role IN ('admin','accountant')),
    password_hash TEXT NOT NULL,
    must_change INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    generation TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS records_kind ON records(json_extract(data,'$.kind'));
  CREATE INDEX IF NOT EXISTS records_student ON records(json_extract(data,'$.student'));
  CREATE INDEX IF NOT EXISTS records_void ON records(json_extract(data,'$.void'));
  CREATE INDEX IF NOT EXISTS records_course ON records(json_extract(data,'$.course'));
`);
try {
  env.DB.raw.exec("ALTER TABLE sessions ADD COLUMN user_id TEXT;");
} catch {}
if (
  env.DB.raw
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='local_archive'",
    )
    .get()
) {
  env.archiveBatch = env.DB.raw
    .prepare("SELECT batch FROM local_archive")
    .get().batch;
} else {
  env.localBackups = localBackups(dir, env.DB.raw, env.PEPPER);
  env.localBackups.save();
}
const host = "127.0.0.1:" + (process.env.PORT || 8791);
const types = {
  "/": "text/html",
  "/desk.js": "text/javascript",
  "/app.js": "text/javascript",
  "/model.js": "text/javascript",
  "/logo.svg": "image/svg+xml",
  "/style.css": "text/css",
};
createServer(async (req, res) => {
  try {
    if (req.headers.host !== host) {
      res.writeHead(403).end();
      return;
    }
    const url = new URL(req.url, "http://" + host);
    if (url.origin !== "http://" + host) throw Error();
    if (url.pathname.startsWith("/api/")) {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 131072) throw Error();
      }
      const out = await api(
        new Request(url, {
          headers: req.headers,
          method: req.method,
          body: body || undefined,
        }),
        env,
        null,
      );
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    if (!Object.hasOwn(types, url.pathname)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[url.pathname] + "; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    res.end(
      readFileSync(
        new URL(
          "./public" + (url.pathname === "/" ? "/index.html" : url.pathname),
          import.meta.url,
        ),
      ),
    );
  } catch {
    res.writeHead(400).end();
  }
}).listen(Number(host.split(":")[1]), "127.0.0.1", () =>
  console.log(
    "LOCAL PREVIEW ONLY http://" +
      host +
      "  Admin " +
      env.ADMIN_PIN +
      (env.archiveBatch
        ? "  | Read-only academic session. Admin only."
        : "  Accountant " +
          (env.DB.raw
            .prepare("SELECT 1 FROM records WHERE id='access-accountant'")
            .get()
            ? "Use the PIN set by Admin or reset in Access & rules"
            : env.ACCOUNTANT_PIN)),
  ),
);
