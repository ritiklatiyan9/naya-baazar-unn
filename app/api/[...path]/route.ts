import { handleApi } from "../../../src/server-api.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const productionDomains = new Set(["www.nayabaazar.com", "nayabaazar.com"]);
const productionAccountsUrl = "https://rgaccountbackend.onrender.com";

function route(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("host");
  // Next's request URL may use the listener address instead of the browser host.
  if (host) {
    url.port = "";
    url.host = host;
  }
  const isPublicSite = productionDomains.has(url.hostname);
  if (isPublicSite || process.env.VERCEL === "1") url.protocol = "https:";

  const defaultAccountsUrl = process.env.NODE_ENV === "development"
    ? "http://127.0.0.1:8000"
    : isPublicSite ? productionAccountsUrl : undefined;
  const accountsUrl = process.env.ACCOUNTS_API_URL ?? defaultAccountsUrl;
  return handleApi(request, { ACCOUNTS_API_URL: accountsUrl }, url.origin);
}

export { route as GET, route as POST };
