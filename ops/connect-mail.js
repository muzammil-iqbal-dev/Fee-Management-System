// One-time, loopback-only form. Nothing is sent to Brevo from this page.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { saveKey } from "./mail-key.js";
const csrf = randomUUID();
const host = "127.0.0.1:18796";
const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'",
  );
  if (req.headers.host !== host || req.url !== "/") {
    res.writeHead(404).end();
    return;
  }
  const base =
    "<!doctype html><title>Jinnah | Connect Brevo</title><style>body{background:#edeef7;color:#192045;font:18px Segoe UI;margin:12vh auto;max-width:530px}main{padding:40px;background:white;border-radius:20px}input,button{display:block;width:100%;box-sizing:border-box;padding:16px;margin:18px 0;font-size:17px;border-radius:10px;border:1px solid #ccd1ec}button{background:#5947d1;color:white;cursor:pointer}small{color:#515a7a}</style><main><strong>Jinnah Institute · Monthly reports</strong>";
  if (req.method === "GET") {
    res.end(
      base +
        '<h1>Connect Brevo</h1><p>Paste the restricted transactional email key. Windows will protect it for your account on this PC.</p><form method="post" autocomplete="off"><input type="hidden" name="check" value="' +
        csrf +
        '"><label>Brevo API key<input name="key" type="password" autocomplete="off" required maxlength="230"></label><button>Save encrypted key</button></form><small>Local setup only · No email will be sent by this page.</small>',
    );
    return;
  }
  if (
    req.method !== "POST" ||
    req.headers.origin !== "http://" + host ||
    !(Number(req.headers["content-length"]) <= 1000)
  ) {
    res.writeHead(403).end();
    return;
  }
  try {
    let body = "";
    for await (const part of req) {
      body += part;
      if (body.length > 1000) throw Error();
    }
    const params = new URLSearchParams(body);
    if (params.get("check") !== csrf) throw Error();
    saveKey(params.get("key").trim());
    res.end(
      base +
        "<h1>Key protected</h1><p>Saved in Windows for this account. Close this tab.</p>",
    );
    server.close();
    clearTimeout(timer);
  } catch {
    res
      .writeHead(400)
      .end(
        base +
          "<p>Could not save. Check the key and whether a protected key already exists.</p>",
      );
  }
});
server.listen(18796, "127.0.0.1", () =>
  console.log("Local key form ready at http://" + host),
);
const timer = setTimeout(() => server.close(), 1200000);
