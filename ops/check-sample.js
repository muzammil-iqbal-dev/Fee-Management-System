import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mailDir, loadKey } from "./mail-key.js";
const { id, recipient } = JSON.parse(
  readFileSync(join(mailDir, "last-sample.json"), "utf8"),
);
if (!id || !recipient) throw Error("Missing sample message details");
const query = new URLSearchParams({ email: recipient, days: "1", limit: "50" });
const res = await fetch(
  "https://api.brevo.com/v3/smtp/statistics/events?" + query,
  { headers: { "api-key": loadKey() }, signal: AbortSignal.timeout(20000) },
);
if (!res.ok) throw Error("Brevo delivery check returned " + res.status);
const events = (await res.json()).events || [];
const normalize = (id) => String(id).trim().replace(/^<|>$/g, "");
const matches = events.filter(
  (e) =>
    normalize(e.messageId) === normalize(id) &&
    e.email?.toLowerCase() === recipient.toLowerCase(),
);
const states = matches.map((e) => e.event);
if (!states.length)
  console.log("Events for this recipient in the past day:", events.length);
for (const e of matches)
  if (
    [
      "blocked",
      "hard_bounce",
      "soft_bounce",
      "invalid_email",
      "deferred",
      "error",
    ].includes(e.event)
  )
    console.log(String(e.reason || "").slice(0, 180));
console.log(
  "Sample status:",
  states.length ? [...new Set(states)].join(", ") : "no matching events yet",
);
