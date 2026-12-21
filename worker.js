import { createRemoteJWKSet, jwtVerify } from "jose";
import { api, monthly } from "./api.js";
let keys;
export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith("/api/"))
      return env.ASSETS.fetch(req);
    try {
      const iss = env.ACCESS_ISSUER;
      if (
        !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(iss) ||
        !env.ACCESS_AUD ||
        !env.ADMIN_EMAIL ||
        !env.ACCOUNTANT_EMAIL ||
        env.ADMIN_EMAIL.toLowerCase() === env.ACCOUNTANT_EMAIL.toLowerCase()
      )
        throw Error();
      keys ??= createRemoteJWKSet(new URL(iss + "/cdn-cgi/access/certs"));
      const { payload } = await jwtVerify(
        req.headers.get("Cf-Access-Jwt-Assertion"),
        keys,
        {
          issuer: iss,
          audience: env.ACCESS_AUD,
          algorithms: ["RS256"],
          requiredClaims: ["exp", "email"],
        },
      );
      const email = payload.email.toLowerCase();
      const role =
        email === env.ADMIN_EMAIL.toLowerCase()
          ? "admin"
          : email === env.ACCOUNTANT_EMAIL.toLowerCase()
            ? "accountant"
            : null;
      if (!role) throw Error();
      return api(req, env, role);
    } catch {
      return Response.json(
        { error: "Verified institute email required" },
        { status: 403 },
      );
    }
  },
  scheduled(event, env, ctx) {
    ctx.waitUntil(monthly(env, event.scheduledTime));
  },
};
