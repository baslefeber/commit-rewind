// Swaps a GitHub sign-in code for a token. GitHub wants a secret for that step, and a secret cannot live in a web page.
// Nothing is stored or logged. Runs on Supabase Edge Functions or anything else with Deno.
// The first two are public. Running your own copy? Put your own values in.
const CLIENT_ID = "Iv23liQsbF6bayCenbcX", SITE = "https://baslefeber.github.io";

export async function handle(req: Request, env = { id: CLIENT_ID, secret: Deno.env.get("COMMIT_REWIND_GITHUB_SECRET") ?? "", site: SITE }, wait = 8000): Promise<Response> {
  const headers = { "Access-Control-Allow-Origin": env.site, "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST", "Cache-Control": "no-store", "Content-Type": "application/json", Vary: "Origin" };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST" || !env.site || req.headers.get("origin") !== env.site) return reply(403, { error: "not allowed" });
  const { code, verifier } = (await req.json().catch(() => null)) ?? {};
  if (!/^[\w-]{10,200}$/.test(code ?? "") || !/^[\w-]{43,128}$/.test(verifier ?? "")) return reply(400, { error: "bad request" });
  // GitHub gets 8 seconds. No answer, or not a readable one, is told apart from a refused code, so the page can say whose fault it is.
  const data = await fetch("https://github.com/login/oauth/access_token", {
    signal: AbortSignal.timeout(wait),
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: env.id, client_secret: env.secret, code, code_verifier: verifier }),
  }).then((res) => res.json()).catch(() => null);
  if (!data) return reply(502, { error: "github did not answer" });
  // Only the short-lived token goes back, never the refresh token. GitHub's error is a fixed word like bad_verification_code.
  return data.access_token ? reply(200, { token: data.access_token }) : reply(401, { error: data.error ?? "refused" });
}

Deno.serve((req) => handle(req));
