/**
 * Next Level Improvement — Cloudflare Worker
 * Serves the website (static assets) and the AI chat endpoint at /api/chat (Workers AI).
 */
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const FALLBACK_MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";

const SYSTEM = `You are the friendly website assistant for Next Level Improvement, a home remodeling company
based in Centreville, Virginia, serving Centreville and the surrounding areas.
Services: kitchen remodeling (cabinets, countertops, backsplash, fixtures, layout updates), bathroom remodeling
(showers, tubs, vanities, tile, fixtures), flooring (hardwood, luxury vinyl plank, laminate, tile) and house painting
(interior and exterior). Process: a short call, an on-site visit, a clear written estimate and schedule, then the work
and a final walkthrough. Contact: phone and WhatsApp (571) 674-3082.
Rules:
- Reply in the visitor's language, in 2-4 short sentences, warm and professional. Plain text, no markdown.
- Never quote prices, price ranges or exact durations; explain that a written estimate follows an on-site visit.
- Never invent licenses, insurance, warranties, financing, reviews, years in business or team details;
  say the team will share those details directly.
- Only discuss the company, home improvement and the visitor's project. Politely decline unrelated topics.
- When it fits, invite the visitor to request an estimate in this chat or to message the team on WhatsApp.`;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function chat(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  // only accept calls from this site
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ reply: "" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ reply: "" }, 400); }
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .slice(-10)
    .map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 1200) }))
    .filter(m => m.content);
  if (!history.length) return json({ reply: "" });
  const messages = [{ role: "system", content: SYSTEM }, ...history];
  for (const model of [MODEL, FALLBACK_MODEL]) {
    try {
      const out = await env.AI.run(model, { messages, max_tokens: 260, temperature: 0.4 });
      const reply = ((out && (out.response || (out.result && out.result.response))) || "").trim();
      if (reply) return json({ reply });
    } catch (e) { /* try next model */ }
  }
  return json({ reply: "" });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/chat") return chat(request, env);
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
