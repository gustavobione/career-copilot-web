// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getProfile,
  getProfileDraft,
  importProfile,
  listVariants,
  type Profile,
} from "@/lib/api/client";

const profile: Profile = {
  identity: { name: "Ana Exemplo", location: "Cidade Fictícia", email: "ana@example.com", links: [] },
  targets: { roles: [], contracts: [], workModels: [], cities: [] },
  experiences: [],
  projects: [],
  skills: [],
  education: [],
  languages: [],
  variants: [],
};

const { io } = vi.hoisted(() => ({ io: vi.fn(() => Promise.resolve()) }));
vi.mock("next/cache", () => ({ io }));

const fetchMock = vi.fn<(request: Request) => Promise<Response>>();
vi.stubGlobal("fetch", fetchMock);

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValue(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
}

function sentRequest() {
  expect(fetchMock).toHaveBeenCalledOnce();
  return fetchMock.mock.calls[0][0];
}

afterEach(() => {
  fetchMock.mockReset();
});

describe("cliente da API", () => {
  it("200 → ok com os dados", async () => {
    respond(200, profile);
    await expect(getProfile()).resolves.toEqual({ ok: true, data: profile });
    expect(sentRequest().method).toBe("GET");
    expect(new URL(sentRequest().url).pathname).toBe("/profile");
  });

  it("listVariants devolve as variantes de GET /resumes/variants", async () => {
    const variants = [{ id: "qa-pt", name: "QA PT", lang: "pt-BR" }];
    respond(200, variants);
    await expect(listVariants()).resolves.toEqual({ ok: true, data: variants });
    expect(new URL(sentRequest().url).pathname).toBe("/resumes/variants");
  });

  it("importProfile envia o YAML em JSON para POST /profile/import", async () => {
    respond(201, profile);
    await expect(importProfile("identity: {}")).resolves.toEqual({ ok: true, data: profile });

    const request = sentRequest();
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/profile/import");
    expect(request.headers.get("content-type")).toBe("application/json");
    await expect(request.json()).resolves.toEqual({ yaml: "identity: {}" });
  });

  it("não guarda as respostas em cache", async () => {
    respond(200, profile);
    await getProfile();
    expect(sentRequest().cache).toBe("no-store");
  });

  // In dev, Next.js only waits for the request time when told to.
  it("só chama o fetch depois que o io() resolve", async () => {
    let release = () => {};
    io.mockReturnValueOnce(new Promise<void>((resolve) => (release = resolve)));
    respond(200, profile);

    const result = getProfile();
    await new Promise((resolve) => setTimeout(resolve));
    expect(fetchMock).not.toHaveBeenCalled();

    release();
    await expect(result).resolves.toEqual({ ok: true, data: profile });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("fetch rejeitado por falha de rede → offline", async () => {
    fetchMock.mockRejectedValue(
      new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }),
    );
    await expect(getProfile()).resolves.toEqual({ ok: false, kind: "offline" });
  });

  it.each([
    ["erro interno do Next.js", Object.assign(new Error("prerender"), { digest: "HANGING_PROMISE_REJECTION" })],
    ["outro TypeError", new TypeError("Failed to parse URL")],
  ])("%s não vira offline: é propagado", async (_, error) => {
    fetchMock.mockRejectedValue(error);
    await expect(getProfile()).rejects.toBe(error);
  });

  it("404 → erro com o código NOT_FOUND", async () => {
    const error = { code: "NOT_FOUND", message: "Nenhum perfil cadastrado." };
    respond(404, { error });
    await expect(getProfile()).resolves.toEqual({ ok: false, kind: "error", status: 404, error });
  });

  it("400 → mantém os issues", async () => {
    const error = {
      code: "VALIDATION_ERROR",
      message: "Perfil inválido.",
      issues: [{ path: "identity.name", message: "Obrigatório." }],
    };
    respond(400, { error });
    await expect(importProfile("a: 1")).resolves.toEqual({
      ok: false,
      kind: "error",
      status: 400,
      error,
    });
  });

  it.each([
    ["texto que não é JSON", "<h1>Bad Gateway</h1>"],
    ["JSON de outro formato", { statusCode: 502 }],
    ["JSON nulo", "null"],
    ["corpo vazio", ""],
    ["issues que não é lista", { error: { code: "INTERNAL", message: "x", issues: "y" } }],
    ["issue nula", { error: { code: "INTERNAL", message: "x", issues: [null] } }],
    ["issue sem path", { error: { code: "INTERNAL", message: "x", issues: [{ message: "y" }] } }],
    [
      "issue com message que não é texto",
      { error: { code: "INTERNAL", message: "x", issues: [{ path: "a", message: {} }] } },
    ],
  ])("erro com %s → INTERNAL com o status real", async (_, body) => {
    respond(502, body);
    await expect(getProfile()).resolves.toEqual({
      ok: false,
      kind: "error",
      status: 502,
      error: { code: "INTERNAL", message: "Resposta inesperada da API." },
    });
  });
});

describe("rascunho do perfil", () => {
  it("getProfileDraft chama GET /profile-draft", async () => {
    respond(200, { draft: {}, issues: [] });
    await expect(getProfileDraft()).resolves.toEqual({
      ok: true,
      data: { draft: {}, issues: [] },
    });
    expect(new URL(sentRequest().url).pathname).toBe("/profile-draft");
  });
});
