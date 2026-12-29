// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  discardDraft,
  getDraft,
  getHiddenTerms,
  getLlmStatus,
  getProfile,
  importCv,
  publishDraft,
  readCvPdf,
  removeHiddenTerm,
  saveDraft,
  startDraft,
  type CvImport,
  type ProfileDraft,
} from "@/lib/api/browser";

const fetchMock = vi.fn<(request: Request) => Promise<Response>>();
vi.stubGlobal("fetch", fetchMock);

function respond(status: number, body?: unknown) {
  fetchMock.mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}

function sentRequest() {
  expect(fetchMock).toHaveBeenCalledOnce();
  return fetchMock.mock.calls[0][0];
}

function sent() {
  const request = sentRequest();
  return [request.method, new URL(request.url).pathname];
}

const body: CvImport = {
  fileName: "qa.pdf",
  lang: "pt-BR",
  text: "[NOME_1]",
  hidden: [{ placeholder: "[NOME_1]", value: "Ana Exemplo", kind: "NOME" }],
  identity: { name: "Ana Exemplo", location: "", email: "", phone: "", links: [] },
};

afterEach(() => {
  fetchMock.mockReset();
});

describe("chamadas do navegador à API", () => {
  it.each([
    ["getLlmStatus", () => getLlmStatus(), "GET", "/llm/status"],
    ["getHiddenTerms", () => getHiddenTerms(), "GET", "/hidden-terms"],
    ["importCv", () => importCv(body), "POST", "/cv-import/cvs"],
    ["getProfile", () => getProfile(), "GET", "/profile"],
    ["getDraft", () => getDraft(), "GET", "/profile-draft"],
    ["startDraft", () => startDraft("EMPTY"), "POST", "/profile-draft"],
    ["saveDraft", () => saveDraft("v1", {} as ProfileDraft), "PUT", "/profile-draft"],
    ["publishDraft", () => publishDraft("v1"), "POST", "/profile-draft/publish"],
  ])("%s chama %s %s", async (_, call, method, path) => {
    respond(200, { ok: 1 });
    await expect(call()).resolves.toEqual({ ok: true, data: { ok: 1 } });
    expect(sent()).toEqual([method, path]);
    expect(new URL(sentRequest().url).origin).toBe("http://127.0.0.1:3001");
  });

  it("salvar e publicar dizem qual versão do rascunho viram", async () => {
    respond(200, {});
    await saveDraft("v1", {} as ProfileDraft);
    await expect(sentRequest().json()).resolves.toEqual({ version: "v1", draft: {} });
    fetchMock.mockClear();
    respond(200, {});
    await publishDraft("v2");
    await expect(sentRequest().json()).resolves.toEqual({ version: "v2" });
  });

  it("discardDraft chama DELETE /profile-draft e aceita o 204", async () => {
    respond(204);
    await expect(discardDraft()).resolves.toMatchObject({ ok: true });
    expect(sent()).toEqual(["DELETE", "/profile-draft"]);
  });

  it("removeHiddenTerm chama DELETE /hidden-terms/:id e aceita o 204", async () => {
    respond(204);
    await expect(removeHiddenTerm(7)).resolves.toMatchObject({ ok: true });
    expect(sent()).toEqual(["DELETE", "/hidden-terms/7"]);
  });

  it("startDraft e importCv enviam JSON", async () => {
    respond(201, {});
    await startDraft("PROFILE");
    await expect(sentRequest().json()).resolves.toEqual({ from: "PROFILE" });

    fetchMock.mockClear();
    respond(201, {});
    await importCv(body);
    expect(sentRequest().headers.get("content-type")).toBe("application/json");
    await expect(sentRequest().json()).resolves.toEqual(body);
  });

  it.each(["", "application/octet-stream"])(
    "readCvPdf envia os bytes como application/pdf, com o tipo do arquivo %j",
    async (type) => {
      respond(200, {});
      await readCvPdf(new File(["%PDF-1.7 fictício"], "qa.pdf", { type }));
      expect(sent()).toEqual(["POST", "/cv-import/pdf"]);
      expect(sentRequest().headers.get("content-type")).toBe("application/pdf");
      await expect(sentRequest().text()).resolves.toBe("%PDF-1.7 fictício");
    },
  );

  it("erro da API → código, mensagem e status", async () => {
    const error = { code: "LLM_LIMIT", message: "O limite do plano acabou." };
    respond(429, { error });
    await expect(importCv(body)).resolves.toEqual({
      ok: false,
      kind: "error",
      status: 429,
      error,
    });
  });

  // Each browser words it differently: "Failed to fetch", "NetworkError…", "Load failed".
  it.each(["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"])(
    "TypeError do fetch (%s) → offline",
    async (message) => {
      fetchMock.mockRejectedValue(new TypeError(message));
      await expect(getLlmStatus()).resolves.toEqual({ ok: false, kind: "offline" });
    },
  );

  it("chamada cancelada rejeita com AbortError", async () => {
    fetchMock.mockImplementation(async (request) => {
      request.signal.throwIfAborted();
      return new Response("{}");
    });
    const controller = new AbortController();
    controller.abort();
    await expect(importCv(body, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("o signal chega à requisição", async () => {
    respond(200, {});
    const controller = new AbortController();
    await readCvPdf(new File(["a"], "a.pdf"), controller.signal);
    expect(sentRequest().signal.aborted).toBe(false);
    controller.abort();
    expect(sentRequest().signal.aborted).toBe(true);
  });
});
