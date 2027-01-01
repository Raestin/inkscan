// Fictional demo. Deploy with verify_jwt=false. Only a digest of the disposable token is stored.
const digest = "0df32334ea2c23404141c93011517024bc8a7e1009bf853c3794057450210aa7";
const expires = Date.parse("2027-01-02T14:58:00.000Z");
const cards = [
  { id: "ferry", name: "Moonlit Ferry", qty: 4 },
  { id: "heron", name: "Glass Heron", qty: 3 },
  { id: "bell", name: "Fog Bell", qty: 2 },
];
const deck = { id: "harbor", name: "Lantern Harbor", total: 9 };
const routes = new Map<string, object>([
  ["/v1/decks", { decks: [deck] }],
  ["/v1/decks/harbor", { deck: { ...deck, cards } }],
  ["/v1/collection", { collection: cards.map(({id, name}, i) =>
    ({ id, name, owned: [5, 2, 2][i] })) }],
]);

async function authorized(req: Request) {
  const match = /^Bearer ([a-f0-9]{64})$/i.exec(req.headers.get("authorization") ?? "");
  if (!match || !(Date.now() < expires)) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(match[1])));
  let diff = 0;
  for (let i = 0; i < hash.length; i++) {
    diff |= hash[i] ^ parseInt(digest.slice(i * 2, i * 2 + 2), 16);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  const requestId = crypto.randomUUID();
  function reply(status: number, data: object, headers: Record<string, string> = {}) {
    return Response.json({ fictional: true, requestId, ...data }, {
      status, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId, ...headers }
    });
  }
  if (!await authorized(req)) {
    return reply(401, { error: "unauthorized" }, { "WWW-Authenticate": "Bearer" });
  }
  if (req.method !== "GET") return reply(405, { error: "read_only" }, { Allow: "GET" });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/(?:functions\/v1\/)?inkscan-donut-test(?=\/)/, "");
  const data = !url.search && routes.get(path);
  return data ? reply(200, data) : reply(404, { error: "not_found" });
});
