export async function onRequest({ request }) {
  const host = new URL(request.url).hostname.replace(/^www\./, "");
  const r = await fetch("https://web.thetanoli.com/feed/" + host + ".xml", { cf: { cacheTtl: 3600, cacheEverything: true } });
  return new Response(r.body, { status: r.status, headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
