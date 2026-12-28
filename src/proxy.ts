import type { NextRequest } from "next/server";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

// Refuses any other `Host`, against DNS rebinding: a web page can point its own
// domain at 127.0.0.1, and with no login, being local is the only protection.
export function proxy(request: NextRequest): Response | undefined {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "");
  if (!LOCAL_HOSTS.has(host)) return new Response("Host não permitido.", { status: 403 });
}
