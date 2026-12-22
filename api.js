import { check, changes, roleInfo } from "./rules.js";
import {
  books,
  summary,
  day,
  advance,
  money,
  courses,
} from "./public/model.js";
const bytes = (s) => new TextEncoder().encode(s);
const hex = (b) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join(
    "",
  );
const digest = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", bytes(s)));
async function pinHash(env, role, pin) {
  check(env.PEPPER?.length >= 32, "Authentication is not configured", 503);
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(env.PEPPER),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, bytes(role + "|" + pin)));
}
const response = (data, status = 200, h = {}) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...h,
    },
  });
const parse = (r) => (r ? JSON.parse(r.data) : null);
export async function api(req, env, identity) {
  try {
    const url = new URL(req.url),
      path = url.pathname.slice(5),
      db = env.DB;
    const q = (sql, ...args) =>
      args.length ? db.prepare(sql).bind(...args) : db.prepare(sql);
    const all = async (...args) => (await q(...args).all()).results;
    const first = (...args) => q(...args).first();
    const post = req.method === "POST";
    check(req.method === "GET" || post, "Method not allowed", 405);
    if (post)
      check(
        req.headers.get("origin") === url.origin &&
          req.headers.get("content-type") === "application/json",
        "Untrusted origin",
        403,
      );
    const maxBody = path === "change" ? 131072 : 8192;
    check(
      Number(req.headers.get("content-length") || 0) <= maxBody,
      "Request too large",
    );
    const raw = post ? await req.text() : "{}";
    check(raw.length <= maxBody, "Request too large");
    const body = JSON.parse(raw),
      now = Date.now(),
      at = new Date(now).toISOString();
    const log = (role, event) =>
      q("INSERT INTO security(at,role,event) VALUES(?,?,?)", at, role, event);
    const profile = async (role) =>
      parse(
        await first("SELECT data FROM records WHERE id=?", "access-" + role),
      ) || roleInfo([], role);
    const cookieName = url.protocol === "https:" ? "__Host-jinnah" : "jinnah";
    const cookie = (token, age) => ({
      "Set-Cookie":
        cookieName +
        "=" +
        token +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
        age +
        (url.protocol === "https:" ? "; Secure" : ""),
    });
    if (path === "login" && post) {
      const { role, pin } = body;
      check(
        ["admin", "accountant"].includes(role) &&
          typeof pin === "string" &&
          /^\d{6}$/.test(pin),
        "Enter six digits",
      );
      check(
        !identity || identity === role,
        "Account does not match verified email",
        403,
      );
      const info = await profile(role);
      const limit = await first(
        "INSERT INTO throttle VALUES(?,?,1) ON CONFLICT(name) DO UPDATE SET hits=CASE WHEN until_ms<=? THEN 1 ELSE hits+1 END,until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END RETURNING hits",
        role,
        now + 900000,
        now,
        now,
      );
      check(limit.hits <= 5, "Too many attempts. Try after 15 minutes.", 429);
      const stored =
        info.generation === "initial"
          ? await pinHash(
              env,
              role,
              role === "admin" ? env.ADMIN_PIN : env.ACCOUNTANT_PIN,
            )
          : (
              await first(
                "SELECT digest FROM pins WHERE generation=?",
                info.generation,
              )
            )?.digest;
      const given = await pinHash(env, role, pin);
      if (
        !info.enabled ||
        !stored ||
        (await digest(stored)) !== (await digest(given))
      ) {
        await log(role, "Login rejected").run();
        check(false, "Sign-in failed", 401);
      }
      const token = crypto.randomUUID() + crypto.randomUUID();
      await db.batch([
        q("DELETE FROM throttle WHERE name=?", role),
        q("DELETE FROM sessions WHERE expiry<=?", now),
        q(
          "INSERT INTO sessions VALUES(?,?,?,?)",
          await digest(token),
          role,
          now + 3600000,
          info.generation,
        ),
        log(role, "Signed in"),
      ]);
      return response({ role }, 200, cookie(token, 3600));
    }
    const token = await digest(
      (req.headers.get("cookie") || "")
        .split("; ")
        .find((s) => s.startsWith(cookieName + "="))
        ?.split("=")[1] || "",
    );
    const session = await first(
      "SELECT * FROM sessions WHERE token=? AND expiry>?",
      token,
      now,
    );
    check(
      session && (!identity || identity === session.role),
      "Please sign in again",
      401,
    );
    const role = session.role,
      admin = role === "admin",
      access = await profile(role);
    check(
      access.enabled && session.generation === access.generation,
      "Session revoked",
      401,
    );
    if (path === "logout" && post) {
      await db.batch([
        q("DELETE FROM sessions WHERE token=?", token),
        log(role, "Signed out"),
      ]);
      return response({}, 200, cookie("", 0));
    }
    const version = (
      await first("SELECT coalesce(max(seq),0) AS n FROM journal")
    ).n;
    const read = async (since) =>
      (
        await all(
          "SELECT data FROM records WHERE version>? AND version<=?",
          since,
          version,
        )
      ).map(parse);
    if (path === "print" && post) {
      check(
        body.version === version,
        "Record changed. Refresh before printing.",
        409,
      );
      check(typeof body.id === "string");
      const item = parse(
        await first("SELECT data FROM records WHERE id=?", body.id),
      );
      check(
        item &&
          !item.void &&
          ["student", "plan", "payment"].includes(item.kind),
        "Missing entry",
      );
      const event =
        item.kind === "payment"
          ? "Receipt print requested · " + item.receipt
          : "Challan print requested · " +
            item.id +
            " · installment " +
            Number(body.installment);
      await log(role, event).run();
      return response({ ok: true });
    }
    if (path === "state" && !post) {
      let since = Number(url.searchParams.get("since") || 0);
      check(Number.isSafeInteger(since) && since >= 0);
      const rows = (await read(since))
        .filter((x) => admin || (!x.void && x.kind !== "access"))
        .map((x) =>
          !admin && x.kind === "settings"
            ? { kind: x.kind, id: x.id, lock: x.lock, reason: x.reason }
            : x,
        );
      const removed = admin
        ? []
        : (
            await all(
              "SELECT id FROM records WHERE version>? AND version<=? AND json_extract(data,'$.void')=1",
              since,
              version,
            )
          ).map((x) => x.id);
      const current = await first(
        "SELECT coalesce(max(seq),0) AS n FROM journal",
      );
      check(
        current.n === version,
        "Ledger updated. Refresh to load the latest entries.",
        409,
      );
      return response({
        role,
        version,
        rows,
        removed,
        expiry: session.expiry,
        deskVersion: 2,
        remaining: session.expiry - now,
      });
    }
    if (path === "audit" && !post) {
      check(admin, "Admin access required", 403);
      const before = Number(
        url.searchParams.get("before") || Number.MAX_SAFE_INTEGER,
      );
      const item = url.searchParams.get("item");
      const events = await all(
        "SELECT * FROM journal WHERE seq<? " +
          (item ? "AND item=? " : "") +
          "ORDER BY seq DESC LIMIT 100",
        before,
        ...(item ? [item] : []),
      );
      return response({
        events: events.map((e) => ({
          ...e,
          prior: JSON.parse(e.prior),
          current: JSON.parse(e.current),
        })),
        security: await all(
          "SELECT * FROM security ORDER BY seq DESC LIMIT 100",
        ),
        report: await first("SELECT * FROM mail ORDER BY month DESC LIMIT 1"),
      });
    }
    check(path === "change" && post, "Unknown endpoint", 404);
    check(
      body.version === version,
      "Records changed. Reload and verify before saving.",
      409,
    );
    check(typeof body.nonce === "string" && /^[a-f0-9-]{36}$/.test(body.nonce));
    // Cash desk writes only need the target charge and its payments.
    // Resolve existing records server-side so the caller cannot misstate the kind.
    const existing =
      typeof body.id === "string"
        ? parse(await first("SELECT data FROM records WHERE id=?", body.id))
        : null;
    const payment =
      body.action === "add"
        ? body.data
        : ["edit", "void", "restore"].includes(body.action)
          ? existing
          : null;
    let rows;
    if (payment?.kind === "payment" && typeof payment.bill === "string") {
      const target = parse(
        await first("SELECT data FROM records WHERE id=?", payment.bill),
      );
      check(
        target && !target.void && ["plan", "student"].includes(target.kind),
        "No active fee found",
      );
      const student = target.student || target.id;
      rows = (
        await all(
          "SELECT data FROM records WHERE id IN (?,?, 'settings','access-accountant') OR json_extract(data,'$.bill')=?",
          student,
          target.id,
          target.id,
        )
      ).map(parse);
    } else rows = await read(0);
    check(
      roleInfo(rows, role).generation === session.generation,
      "Session revoked",
      401,
    );
    const entries = changes(rows, role, body, at);
    const { x, prior } = entries[0];
    const statements = [];
    if (x.kind === "access") {
      const pin = body.data.pin;
      check(
        !pin || (typeof pin === "string" && /^\d{6}$/.test(pin)),
        "Use six digits",
      );
      const last = prior?.generation;
      const hash = pin
        ? await pinHash(env, "accountant", pin)
        : last
          ? (await first("SELECT digest FROM pins WHERE generation=?", last))
              .digest
          : await pinHash(env, "accountant", env.ACCOUNTANT_PIN);
      statements.push(
        q(
          "INSERT INTO pins SELECT ?,? WHERE (SELECT coalesce(max(seq),0) FROM journal)=?",
          x.generation,
          hash,
          version,
        ),
      );
    }
    // One conditional statement covers the entire submission, including linked records.
    const payload = entries.map(({ prior, x, reason, action }, i) => ({
      nonce: i ? body.nonce + ":" + i : body.nonce,
      action,
      reason,
      item: x.id,
      prior: prior ? JSON.stringify(prior) : null,
      current: JSON.stringify(x),
    }));
    statements.push(
      q(
        "INSERT INTO journal(nonce,at,actor,action,reason,item,prior,current) " +
          "SELECT value->>'$.nonce',?,?,value->>'$.action',value->>'$.reason',value->>'$.item',value->>'$.prior',value->>'$.current' FROM json_each(?) " +
          "WHERE (SELECT coalesce(max(seq),0) FROM journal)=? AND NOT EXISTS (SELECT 1 FROM journal WHERE nonce=?) ORDER BY key RETURNING seq",
        at,
        role,
        JSON.stringify(payload),
        version,
        body.nonce,
      ),
    );
    const out = await db.batch(statements);
    check(
      out.at(-1).results.length === entries.length,
      "Entry already submitted or balance changed. Check the ledger.",
      409,
    );
    return response({ item: x });
  } catch (e) {
    if (!e.status) console.error("Request failed", e.name);
    return response(
      {
        error: e.status
          ? e.message
          : "Request failed. Check the ledger before retrying.",
      },
      e.status || 500,
    );
  }
}
export async function monthly(env, now = Date.now(), send = fetch) {
  const first = day(now).slice(0, 7) + "-01",
    month = advance(first, -1).slice(0, 7),
    end = day(Date.parse(first + "T00:00:00+05:00") - 1);
  const db = env.DB;
  if (
    await db.prepare("SELECT month FROM mail WHERE month=?").bind(month).first()
  )
    return;
  if (!env.BREVO_KEY || !env.REPORT_FROM || !env.ADMIN_EMAIL)
    throw Error("Configure monthly report secrets");
  const cutoff = new Date(Date.parse(first + "T00:00:00+05:00")).toISOString();
  const rows = (
    await db
      .prepare(
        "SELECT j.current AS data FROM journal j JOIN (SELECT max(seq) AS seq FROM journal WHERE at<? GROUP BY item) m ON j.seq=m.seq",
      )
      .bind(cutoff)
      .all()
  ).results
    .map(parse)
    .filter((x) => !x.void);
  const b = books(rows),
    m = summary(b, month, end);
  const changes = (
    await db
      .prepare(
        "SELECT action,count(*) AS n FROM journal WHERE at>=? AND at<? GROUP BY action",
      )
      .bind(
        new Date(Date.parse(month + "-01T00:00:00+05:00")).toISOString(),
        cutoff,
      )
      .all()
  ).results;
  const lines = [
    "Jinnah Institute of Medical Sciences",
    month,
    "Active students: " + m.students,
    "New admissions: " +
      b.students.filter((s) => s.date.startsWith(month)).length,
    "Collected: " + money(m.received),
    "Dues at close: " + money(m.dues),
    "Expenses: " + money(m.expenses),
    "Payroll: " + money(m.salary),
    "Net cash flow: " + money(m.net),
    "Edits: " + (changes.find((c) => c.action === "edit")?.n || 0),
    "Voids: " + (changes.find((c) => c.action === "void")?.n || 0),
  ];
  for (const course of courses) {
    const ids = new Set(
      b.bills.filter((x) => x.person.course === course).map((x) => x.id),
    );
    lines.push(
      course +
        ": " +
        money(
          b.payments
            .filter((p) => ids.has(p.bill) && p.date.startsWith(month))
            .reduce((n, p) => n + p.amount, 0),
        ),
    );
  }
  const res = await send("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_KEY, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { email: env.REPORT_FROM },
      to: [{ email: env.ADMIN_EMAIL }],
      subject: "Jinnah monthly accounts | " + month,
      textContent: lines.join("\n"),
    }),
  });
  if (!res.ok) throw Error("Monthly report failed " + res.status);
  await db
    .prepare("INSERT OR IGNORE INTO mail VALUES(?,?)")
    .bind(month, new Date(now).toISOString())
    .run();
}
