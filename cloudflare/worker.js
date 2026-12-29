// Cloudflare serves the built website. Requests to /api go to the Python server named in API_ORIGIN.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const offline = () => Response.json(
      { detail: "The checking server is offline right now. See an example, or try again soon." }, { status: 503 });
    try {
      const response = await fetch(new Request(new URL(url.pathname + url.search, env.API_ORIGIN), request));
      // Cloudflare answers with its own HTML page when the server behind a tunnel is gone.
      const type = response.headers.get("content-type") || "";
      return response.status >= 502 && !type.includes("json") ? offline() : response;
    } catch {
      return offline();
    }
  },
};
