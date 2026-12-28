import type { Env } from "./env";
import { handleApi } from "./api";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return handleApi(req, env, ctx);
    // 화면 파일은 assets 설정이 먼저 내줘요. 여기까지 오면 화면으로 넘겨요.
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
