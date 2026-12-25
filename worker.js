import { api, monthly } from "./api.js";
export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith("/api/"))
      return env.ASSETS.fetch(req);
    return api(req, env, null);
  },
  scheduled(event, env, ctx) {
    ctx.waitUntil(monthly(env, event.scheduledTime));
  },
};
