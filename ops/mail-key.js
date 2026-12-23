import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";

export const mailDir = join(homedir(), ".jinnah-reports");
const file = join(mailDir, "brevo.dpapi");
function protect(value, encrypt) {
  const cmd = encrypt
    ? "$v = [Console]::ReadLine() | ConvertTo-SecureString -AsPlainText -Force; $v | ConvertFrom-SecureString"
    : "$v = [Console]::ReadLine() | ConvertTo-SecureString; [Console]::Write((New-Object System.Net.NetworkCredential('', $v)).Password)";
  const result = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop'; " + cmd,
    ],
    { windowsHide: true, input: value + "\n", encoding: "utf8" },
  );
  if (result.status !== 0 || !result.stdout.trim())
    throw Error("Windows credential protection unavailable");
  return result.stdout.trim();
}
export function saveKey(value) {
  if (!/^xkeysib-[A-Za-z0-9_-]{40,220}$/.test(value))
    throw Error("Invalid Brevo API key");
  const encoded = protect(value, true);
  if (protect(encoded, false) !== value)
    throw Error("Could not verify protected key");
  mkdirSync(mailDir, { recursive: true, mode: 0o700 });
  writeFileSync(file, encoded, { flag: "wx", mode: 0o600, flush: true });
}
export function loadKey() {
  return protect(readFileSync(file, "utf8"), false);
}
