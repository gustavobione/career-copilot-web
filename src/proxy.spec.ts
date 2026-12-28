// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

function request(host?: string) {
  const headers = new Headers(host === undefined ? {} : { host });
  return proxy(new NextRequest("http://127.0.0.1:3000/perfil", { headers }));
}

describe("proxy", () => {
  it.each(["localhost", "localhost:3000", "127.0.0.1", "127.0.0.1:3900"])("deixa passar %s", (host) => {
    expect(request(host)).toBeUndefined();
  });

  it.each([undefined, "", "evil.example:3000", "localhost.evil.example"])("recusa %s", async (host) => {
    const response = request(host);
    expect(response?.status).toBe(403);
    await expect(response?.text()).resolves.toBe("Host não permitido.");
  });
});
