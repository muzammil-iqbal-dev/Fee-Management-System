import { check, changes, roleInfo } from "./rules.js";
import { day } from "./public/model.js";
import { reportData, renderReport } from "./report.js";
export { monthly } from "./report.js";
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
async function hashPassword(env, password, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  check(env.PEPPER?.length >= 32, "Authentication is not configured", 503);
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(env.PEPPER),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = hex(await crypto.subtle.sign("HMAC", key, bytes(salt + "|" + password)));
  return salt + "$" + mac;
}
async function verifyPassword(env, password, stored) {
  const [salt] = String(stored || "").split("$");
  if (!salt) return false;
  const given = await hashPassword(env, password, salt);
  return (await digest(stored)) === (await digest(given));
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
    const cookieName =
      url.protocol === "https:"
        ? "__Host-jinnah"
        : url.port === "8792"
          ? "jinnah-recovered"
          : "jinnah";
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
      if (typeof body.email === "string") {
        const email = body.email.trim().toLowerCase(),
          password = body.password;
        check(
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
          "Enter a valid email address",
        );
        check(
          typeof password === "string" &&
            password.length >= 6 &&
            password.length <= 128,
          "Enter a password (at least 6 characters)",
        );
        const existingCount = (await first("SELECT count(*) AS n FROM users"))?.n || 0;
        if (existingCount === 0) {
          const seedAdminEmail = (env.ADMIN_EMAIL || "admin@jinnah.local")
            .trim()
            .toLowerCase();
          const seedAdminPass = env.ADMIN_PIN || "849684";
          const seedBatch = [
            q(
              "INSERT INTO users(id,name,email,role,password_hash,must_change,enabled,generation,created_at) VALUES(?,?,?,?,?,0,1,?,?)",
              crypto.randomUUID(),
              "Admin",
              seedAdminEmail,
              "admin",
              await hashPassword(env, seedAdminPass),
              crypto.randomUUID(),
              at,
            ),
          ];
          if (env.ACCOUNTANT_EMAIL && env.ACCOUNTANT_PIN) {
            seedBatch.push(
              q(
                "INSERT INTO users(id,name,email,role,password_hash,must_change,enabled,generation,created_at) VALUES(?,?,?,?,?,0,1,?,?)",
                crypto.randomUUID(),
                "Accountant",
                env.ACCOUNTANT_EMAIL.trim().toLowerCase(),
                "accountant",
                await hashPassword(env, env.ACCOUNTANT_PIN),
                crypto.randomUUID(),
                at,
              ),
            );
          }
          await db.batch(seedBatch);
        }
        const key = "user:" + email;
        const limit = await first(
          "INSERT INTO throttle VALUES(?,?,1) ON CONFLICT(name) DO UPDATE SET hits=CASE WHEN until_ms<=? THEN 1 ELSE hits+1 END,until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END RETURNING hits",
          key,
          now + 900000,
          now,
          now,
        );
        check(limit.hits <= 5, "Too many attempts. Try after 15 minutes.", 429);
        const user = await first(
          "SELECT * FROM users WHERE lower(email)=?",
          email,
        );
        const ok =
          user &&
          user.enabled &&
          (await verifyPassword(env, password, user.password_hash));
        if (!ok) {
          await log(email, "Login rejected").run();
          check(false, "Invalid email or password", 401);
        }
        check(
          !env.archiveBatch || user.role === "admin",
          "Session archive is Admin only",
          403,
        );
        if (user.role === "accountant") {
          const accInfo = await profile("accountant");
          check(accInfo.enabled, "Accountant access is currently paused", 403);
        }
        const token = crypto.randomUUID() + crypto.randomUUID();
        const ttl = 604800; // 7 days
        await db.batch([
          q("DELETE FROM throttle WHERE name=?", key),
          q("DELETE FROM sessions WHERE expiry<=?", now),
          q(
            "INSERT INTO sessions(token,role,expiry,generation,user_id) VALUES(?,?,?,?,?)",
            await digest(token),
            user.role,
            now + ttl * 1000,
            user.generation,
            user.id,
          ),
          log(user.name, "Signed in (" + user.email + ")"),
        ]);
        return response(
          {
            role: user.role,
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
              must_change: !!user.must_change,
            },
          },
          200,
          cookie(token, ttl),
        );
      }
      const { role, pin } = body;
      check(
        !env.archiveBatch || role === "admin",
        "Session archive is Admin only",
        403,
      );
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
    const authUser = session.user_id
      ? await first("SELECT * FROM users WHERE id=?", session.user_id)
      : null;
    const actor = authUser ? authUser.name : role;
    if (session.user_id) {
      check(
        authUser &&
          authUser.enabled &&
          session.generation === authUser.generation &&
          (admin || access.enabled),
        "Session revoked",
        401,
      );
    } else {
      check(
        access.enabled && session.generation === access.generation,
        "Session revoked",
        401,
      );
    }
    if (path === "logout" && post) {
      await db.batch([
        q("DELETE FROM sessions WHERE token=?", token),
        log(actor, "Signed out"),
      ]);
      return response({}, 200, cookie("", 0));
    }
    if (path === "password" && post) {
      check(authUser, "User account required", 400);
      const { current, next } = body;
      check(
        typeof current === "string" &&
          typeof next === "string" &&
          next.length >= 6 &&
          next.length <= 128,
        "New password must be at least 6 characters",
      );
      check(
        await verifyPassword(env, current, authUser.password_hash),
        "Current password is incorrect",
        403,
      );
      await db.batch([
        q(
          "UPDATE users SET password_hash=?, must_change=0 WHERE id=?",
          await hashPassword(env, next),
          authUser.id,
        ),
        log(authUser.name, "Changed password"),
      ]);
      return response({ ok: true });
    }
    if (path === "users") {
      check(admin && !env.archiveBatch, "Admin access required", 403);
      if (!post) {
        const users = await all(
          "SELECT id,name,email,role,must_change,enabled,created_at FROM users ORDER BY created_at ASC",
        );
        return response({ users });
      }
      const { action } = body;
      if (action === "create") {
        const name = String(body.name || "").trim(),
          email = String(body.email || "").trim().toLowerCase(),
          uRole = body.role,
          password = body.password;
        check(name.length >= 2 && name.length <= 60, "Enter staff name (2–60 chars)");
        check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address");
        check(["admin", "accountant"].includes(uRole), "Select Admin or Accountant");
        check(
          typeof password === "string" && password.length >= 6 && password.length <= 128,
          "Temporary password must be at least 6 characters",
        );
        const dup = await first("SELECT 1 FROM users WHERE lower(email)=?", email);
        check(!dup, "An account with this email already exists");
        const uid = crypto.randomUUID();
        await db.batch([
          q(
            "INSERT INTO users(id,name,email,role,password_hash,must_change,enabled,generation,created_at) VALUES(?,?,?,?,?,1,1,?,?)",
            uid,
            name,
            email,
            uRole,
            await hashPassword(env, password),
            crypto.randomUUID(),
            at,
          ),
          log(actor, "Added " + uRole + " · " + name + " (" + email + ")"),
        ]);
        return response({ ok: true, id: uid });
      }
      if (action === "toggle") {
        const target = await first("SELECT * FROM users WHERE id=?", String(body.id || ""));
        check(target, "User not found", 404);
        check(!authUser || target.id !== authUser.id, "Cannot disable your own account");
        const nextEnabled = body.enabled ? 1 : 0;
        const stmts = [
          q(
            "UPDATE users SET enabled=?, generation=? WHERE id=?",
            nextEnabled,
            nextEnabled ? target.generation : crypto.randomUUID(),
            target.id,
          ),
          log(actor, (nextEnabled ? "Enabled " : "Disabled ") + target.name + " (" + target.email + ")"),
        ];
        if (!nextEnabled) stmts.push(q("DELETE FROM sessions WHERE user_id=?", target.id));
        await db.batch(stmts);
        return response({ ok: true });
      }
      if (action === "reset") {
        const target = await first("SELECT * FROM users WHERE id=?", String(body.id || ""));
        check(target, "User not found", 404);
        const password = body.password;
        check(
          typeof password === "string" && password.length >= 6 && password.length <= 128,
          "New password must be at least 6 characters",
        );
        await db.batch([
          q(
            "UPDATE users SET password_hash=?, must_change=1, generation=? WHERE id=?",
            await hashPassword(env, password),
            crypto.randomUUID(),
            target.id,
          ),
          q("DELETE FROM sessions WHERE user_id=?", target.id),
          log(actor, "Reset password for " + target.name + " (" + target.email + ")"),
        ]);
        return response({ ok: true });
      }
      check(false, "Unknown action");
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
    if (path === "report" && !post) {
      check(admin && !env.archiveBatch, "Admin access required", 403);
      const month = url.searchParams.get("month");
      check(
        /^20\d\d-(0[1-9]|1[012])$/.test(month) && month <= day().slice(0, 7),
        "Choose a current or previous month",
      );
      const data = await reportData(db, month);
      const pdf = await renderReport(data, env);
      await log(role, "Monthly statement downloaded · " + month).run();
      return new Response(pdf, {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "no-store",
          "Content-Disposition":
            'attachment; filename="Jinnah-Accounts-' + month + '.pdf"',
        },
      });
    }
    if (path === "backup" && post && env.localBackups) {
      check(admin, "Admin access required", 403);
      if (body.batch !== undefined) {
        check(
          typeof body.batch === "string" &&
            body.batch.length > 0 &&
            body.batch.length <= 20,
          "Select an academic session",
        );
        check(
          await first(
            "SELECT 1 FROM records WHERE json_extract(data,'$.kind')='student' AND json_extract(data,'$.batch')=? LIMIT 1",
            body.batch,
          ),
          "Unknown academic session",
          404,
        );
      }
      await log(
        role,
        body.batch
          ? "Session backup requested · " + body.batch
          : "Local encrypted backup requested",
      ).run();
      const file = env.localBackups.save(body.batch);
      check(file, "Backup failed. Check storage and the recovery key.", 503);
      return new Response(file.bytes, {
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/octet-stream",
          "Content-Disposition": 'attachment; filename="' + file.name + '"',
          "X-Content-Type-Options": "nosniff",
        },
      });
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
        user: authUser
          ? {
              id: authUser.id,
              name: authUser.name,
              email: authUser.email,
              role: authUser.role,
              must_change: !!authUser.must_change,
            }
          : null,
        version,
        rows,
        removed,
        expiry: session.expiry,
        deskVersion: 2,
        backup: admin ? env.localBackups?.status() : undefined,
        archiveBatch: env.archiveBatch,
        remaining: session.expiry - now,
      });
    }
    if (path === "students" && !post) {
      const p = Math.max(1, Number(url.searchParams.get("page") || 1));
      const limit = Math.min(100, Math.max(10, Number(url.searchParams.get("limit") || 50)));
      const offset = (p - 1) * limit;
      const course = url.searchParams.get("course") || "";
      const batch = url.searchParams.get("batch") || "";
      const yr = url.searchParams.get("yr") || "";
      const qStr = (url.searchParams.get("q") || "").trim().toLowerCase();
      const where = [
        "json_extract(data,'$.kind')='student'",
        "coalesce(json_extract(data,'$.void'),0)=0",
      ];
      const args = [];
      if (course) {
        where.push("json_extract(data,'$.course')=?");
        args.push(course);
      }
      if (batch) {
        where.push("json_extract(data,'$.batch')=?");
        args.push(batch);
      }
      if (yr) {
        where.push("json_extract(data,'$.year')=?");
        args.push(yr);
      }
      if (qStr) {
        where.push(
          "(lower(coalesce(json_extract(data,'$.name'),'')) LIKE ? OR lower(coalesce(json_extract(data,'$.roll'),'')) LIKE ? OR lower(coalesce(json_extract(data,'$.father'),'')) LIKE ? OR lower(coalesce(json_extract(data,'$.phone'),'')) LIKE ?)",
        );
        const like = "%" + qStr + "%";
        args.push(like, like, like, like);
      }
      const clause = where.join(" AND ");
      const countRow = await first(
        "SELECT count(*) AS total FROM records WHERE " + clause,
        ...args,
      );
      const total = countRow?.total || 0;
      const students = (
        await all(
          "SELECT data FROM records WHERE " +
            clause +
            " ORDER BY lower(coalesce(json_extract(data,'$.name'),'')) ASC LIMIT ? OFFSET ?",
          ...args,
          limit,
          offset,
        )
      ).map(parse);
      return response({
        students,
        total,
        page: p,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    }
    if (path === "delete-student" && post) {
      check(admin && !env.archiveBatch, "Admin access required", 403);
      const sid = String(body.id || "");
      const student = parse(await first("SELECT data FROM records WHERE id=?", sid));
      check(student && student.kind === "student", "Student not found", 404);
      const related = (
        await all(
          "SELECT id FROM records WHERE id=? OR json_extract(data,'$.student')=?",
          sid,
          sid,
        )
      ).map((r) => r.id);
      const billPlaceholders = related.map(() => "?").join(",");
      const paymentIds = (
        await all(
          `SELECT id FROM records WHERE json_extract(data,'$.kind')='payment' AND json_extract(data,'$.bill') IN (${billPlaceholders})`,
          ...related,
        )
      ).map((r) => r.id);
      const allIds = [...new Set([...related, ...paymentIds])];
      const delPlaceholders = allIds.map(() => "?").join(",");
      await db.batch([
        q(`DELETE FROM records WHERE id IN (${delPlaceholders})`, ...allIds),
        log(actor, "Permanently deleted student · " + student.name + " (" + student.roll + ")"),
      ]);
      return response({ ok: true, deleted: allIds });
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
    check(!env.archiveBatch, "Academic session archives are read-only.", 403);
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
    if (!session.user_id) {
      check(
        roleInfo(rows, role).generation === session.generation,
        "Session revoked",
        401,
      );
    }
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
        actor,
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
    // The ledger has committed. A failed backup must never prompt a repeated payment.
    const backupFailed = env.localBackups
      ? !env.localBackups.save() || !!env.localBackups.status().sessionFailed
      : false;
    return response({ item: x, backupFailed });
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
