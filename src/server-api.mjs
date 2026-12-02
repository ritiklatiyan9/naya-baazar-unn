const routes = new Map([
  ["/api/shops", { method: "GET", path: "shops" }],
  ["/api/orders", { method: "POST", path: "orders" }],
  ["/api/checkout/resume", { method: "POST", path: "checkout/resume" }],
  ["/api/checkout/release", { method: "POST", path: "checkout/release" }],
  ["/api/payments/verify", { method: "POST", path: "payments/verify" }],
  ["/api/payments/status", { method: "POST", path: "payments/status" }],
]);
const headers = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};
const maxInputBytes = 4096;

function error(status, message, extraHeaders) {
  return Response.json({ message }, { status, headers: { ...headers, ...extraHeaders } });
}

async function readJson(request) {
  if (!request.body || Number(request.headers.get("content-length")) > maxInputBytes) {
    return null;
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let input = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxInputBytes) {
        void reader.cancel().catch(() => {});
        return null;
      }
      input += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(input + decoder.decode());
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function accountsEndpoint(base, path) {
  const url = new URL(base);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
      url.username || url.password || url.search || url.hash) {
    throw new Error("Invalid Accounts API URL");
  }
  url.pathname = `${url.pathname.replace(/\/$/, "")}/public/naya-baazar/${path}`;
  return url;
}

export async function handleApi(request, env, publicOrigin = new URL(request.url).origin) {
  const route = routes.get(new URL(request.url).pathname);
  if (!route) return error(404, "Endpoint not found.");
  if (request.method !== route.method) {
    return error(405, "Method not allowed.", { Allow: route.method });
  }
  let body;
  if (route.method === "POST") {
    const origin = request.headers.get("origin");
    if (origin && origin !== publicOrigin) return error(403, "Origin not allowed.");
    const contentType = request.headers.get("content-type")?.split(";")[0].trim();
    if (contentType !== "application/json") return error(415, "Expected JSON.");
    const data = await readJson(request);
    if (!data) return error(400, "Invalid booking request.");
    body = JSON.stringify(data);
  }

  if (!env.ACCOUNTS_API_URL) return error(503, "The booking service is temporarily unavailable.");
  const message = "Could not reach the booking service. Please try again.";
  try {
    const response = await fetch(accountsEndpoint(env.ACCOUNTS_API_URL, route.path), {
      method: route.method,
      headers: body
        ? { Accept: "application/json", "Content-Type": "application/json" }
        : { Accept: "application/json" },
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(route.method === "GET" ? 7000 : 25000),
    });
    // Never send booking details to a redirect destination.
    if (response.status >= 300 && response.status < 400) return error(503, message);
    const data = await response.json();
    if (response.status >= 500) return error(503, message);
    return Response.json(data, { status: response.status, headers });
  } catch {
    return error(503, message);
  }
}
