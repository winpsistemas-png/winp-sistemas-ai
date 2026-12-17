import { receiveWebhook, verifyChallenge } from "./webhook";
import { handleDemoChat } from "./demo";
import { runAlertEscalationJob, verifyCronAuth } from "./escalation-jobs";

interface Env {
  ASSETS: Fetcher;
  AI: Ai;
  DEMO_USER_RATE: RateLimit;
  DEMO_GLOBAL_RATE: RateLimit;
  META_APP_SECRET?: string;
  META_VERIFY_TOKEN?: string;
  META_ACCESS_TOKEN?: string;
  META_GRAPH_API_VERSION?: string;
  OPENAI_API_KEY?: string;
  OPENAI_TEXT_MODEL?: string;
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  BREVO_API_KEY?: string;
  BREVO_FROM_EMAIL?: string;
  BREVO_FROM_NAME?: string;
  JOBS_CRON_SECRET?: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/demo/chat")
      return handleDemoChat(request, env.AI, env.DEMO_USER_RATE, env.DEMO_GLOBAL_RATE);
    if (url.pathname === "/api/winp/chat")
      return handleDemoChat(request, env.AI, env.DEMO_USER_RATE, env.DEMO_GLOBAL_RATE, "winp");
    if (url.pathname === "/api/public/whatsapp/webhook") {
      if (request.method === "GET") return verifyChallenge(url, env.META_VERIFY_TOKEN);
      if (request.method === "POST")
        return receiveWebhook(request, env.META_APP_SECRET, {
          url: env.SUPABASE_URL,
          secretKey: env.SUPABASE_SECRET_KEY,
          openaiApiKey: env.OPENAI_API_KEY,
          openaiModel: env.OPENAI_TEXT_MODEL,
          metaAccessToken: env.META_ACCESS_TOKEN,
          metaApiVersion: env.META_GRAPH_API_VERSION,
          brevoApiKey: env.BREVO_API_KEY,
          brevoFromEmail: env.BREVO_FROM_EMAIL,
          brevoFromName: env.BREVO_FROM_NAME,
          waitUntil: ctx.waitUntil.bind(ctx),
        });
      return new Response("method not allowed", { status: 405 });
    }
    if (url.pathname === "/api/internal/jobs/escalate") {
      if (request.method !== "POST") return new Response("method not allowed", { status: 405 });
      if (!verifyCronAuth(request.headers.get("authorization"), env.JOBS_CRON_SECRET)) {
        return Response.json(
          { error: "unauthorized" },
          { status: 403, headers: { "cache-control": "no-store" } },
        );
      }
      const result = await runAlertEscalationJob({
        supabaseUrl: env.SUPABASE_URL,
        supabaseSecretKey: env.SUPABASE_SECRET_KEY,
        brevoApiKey: env.BREVO_API_KEY,
        brevoFromEmail: env.BREVO_FROM_EMAIL,
        brevoFromName: env.BREVO_FROM_NAME,
      });
      return Response.json(result, {
        status: result.ok ? 200 : 503,
        headers: { "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/api/status") {
      const whatsappConfigured = Boolean(
        env.META_APP_SECRET &&
        env.META_VERIFY_TOKEN &&
        env.META_ACCESS_TOKEN &&
        env.SUPABASE_URL &&
        env.SUPABASE_SECRET_KEY &&
        env.OPENAI_API_KEY,
      );
      return Response.json(
        {
          app: "winp-atendimento",
          version: "0.1.0",
          mode: "piloto_web",
          channels: {
            web: "piloto_ativo",
            whatsapp: whatsappConfigured
              ? "configurado_aguardando_validacao"
              : "aguardando_ativacao",
            telephone: "aguardando_ativacao",
            whatsapp_calls: "aguardando_ativacao",
          },
        },
        { headers: { "cache-control": "no-store" } },
      );
    }
    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "rota_indisponivel" }, { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      runAlertEscalationJob({
        supabaseUrl: env.SUPABASE_URL,
        supabaseSecretKey: env.SUPABASE_SECRET_KEY,
        brevoApiKey: env.BREVO_API_KEY,
        brevoFromEmail: env.BREVO_FROM_EMAIL,
        brevoFromName: env.BREVO_FROM_NAME,
      }),
    );
  },
} satisfies ExportedHandler<Env>;
