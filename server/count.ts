// Adds one to a total for today, like "story". It gets one word from the page and nothing about who sent it: no name, no address, no cookie.
// The table with the totals is in server/count.sql. Running your own copy? Put your own site in.
const SITE = "https://baslefeber.github.io", EVENTS = ["visit", "visit_friend", "story", "story_friend", "share", "star"];

export async function handle(req: Request, env = { url: Deno.env.get("SUPABASE_URL"), key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), site: SITE }): Promise<Response> {
  const reply = (status: number) => new Response(null, { status, headers: { "Access-Control-Allow-Origin": env.site, "Cache-Control": "no-store", Vary: "Origin" } });
  if (req.method !== "POST" || req.headers.get("origin") !== env.site) return reply(403);
  if (Number(req.headers.get("content-length") ?? 99) > 20) return reply(400);
  const what = await req.text().catch(() => "");
  if (!EVENTS.includes(what)) return reply(400);
  const res = await fetch(`${env.url}/rest/v1/rpc/commit_rewind_count`, {
    signal: AbortSignal.timeout(5000),
    method: "POST",
    headers: { apikey: env.key!, Authorization: `Bearer ${env.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ what }),
  }).catch(() => null);
  return reply(res?.ok ? 204 : 502);
}

Deno.serve((req) => handle(req));
