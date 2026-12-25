import type { Env } from "./env";
import { handleApi, refresh } from "./api";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return handleApi(req, env, ctx);
    // 화면 파일은 assets 설정이 먼저 내줘요. 여기까지 오면 화면으로 넘겨요.
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("Not found", { status: 404 });
  },

  // 5분마다 노션을 미리 읽어 캐시를 채워요.
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(refresh(env).then(() => undefined));
  },
} satisfies ExportedHandler<Env>;
