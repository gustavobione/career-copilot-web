import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEditorStore, type EditorStore } from "@/components/profile-editor/editor-store";
import { view } from "@/components/profile-editor/test-data";
import { createAutosave } from "@/components/profile-editor/use-autosave";
import { saveDraft, type ApiResult, type ProfileDraft, type ProfileDraftView } from "@/lib/api/browser";

vi.mock("@/lib/api/browser", () => ({ saveDraft: vi.fn(), getDraft: vi.fn() }));
const save = vi.mocked(saveDraft);

const answer = (draft: ProfileDraft, issues: ProfileDraftView["issues"] = []): ApiResult<ProfileDraftView> => ({
  ok: true,
  data: { draft, issues, version: "v2" },
});

/** A save that answers only when told to. */
function pending() {
  let resolve!: (result: ApiResult<ProfileDraftView>) => void;
  save.mockImplementationOnce(() => new Promise((done) => (resolve = done)));
  return (result: ApiResult<ProfileDraftView>) => {
    resolve(result);
    return vi.advanceTimersByTimeAsync(0);
  };
}

let store: EditorStore;
let autosave: ReturnType<typeof createAutosave>;
let stop: () => void;

const type = (name: string) => store.dispatch({ type: "set", path: ["identity", "name"], value: name });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const sentName = (call: number) => save.mock.calls[call][1].profile.identity.name;
const leaving = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  vi.useFakeTimers();
  save.mockImplementation(async (_, draft) => answer(draft));
  store = createEditorStore(view());
  autosave = createAutosave(store);
  stop = autosave.watch();
});

afterEach(async () => {
  store.load(null);
  stop();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("salvamento automático", () => {
  it("junta mudanças seguidas numa chamada, 800 ms depois da última", async () => {
    type("B");
    await wait(500);
    type("Bi");
    await wait(500);
    type("Bia");
    expect(store.get().save).toBe("saving");
    await wait(799);
    expect(save).not.toHaveBeenCalled();
    await wait(1);
    expect(save).toHaveBeenCalledOnce();
    expect(sentName(0)).toBe("Bia");
    expect(store.get().save).toBe("saved");
  });

  it("uma chamada por vez: o que muda enquanto isso vai em mais uma", async () => {
    const respond = pending();
    type("Bia");
    await wait(800);
    type("Bia S");
    await wait(800);
    type("Bia Souza");
    await wait(800);
    expect(save).toHaveBeenCalledOnce();
    await respond(answer(view().draft));
    expect(save).toHaveBeenCalledTimes(2);
    expect(sentName(1)).toBe("Bia Souza");
  });

  it("a resposta não muda o rascunho, e a atrasada não diz que salvou", async () => {
    const respond = pending();
    type("Bia");
    await wait(800);
    type("Bia Souza");
    await respond(answer(view().draft));
    expect(store.get().draft!.profile.identity.name).toBe("Bia Souza");
    expect(store.get().save).toBe("saving");
  });

  it("as pendências de uma resposta atrasada seguem o que mudou depois", async () => {
    const respond = pending();
    type("Bia");
    await wait(800);
    store.dispatch({ type: "remove", list: ["education"], index: 0 });
    await respond(
      answer(view().draft, [
        { path: "education.0.kind", message: "Preencha este campo." },
        { path: "education.1.kind", message: "Preencha este campo." },
      ]),
    );
    expect(store.get().issues.map((issue) => issue.path)).toEqual(["education.0.kind"]);
  });

  it.each([
    ["offline", { ok: false, kind: "offline" }, "A API não está rodando."],
    [
      "erro",
      { ok: false, kind: "error", status: 500, error: { code: "INTERNAL", message: "Falhou." } },
      "Falhou.",
    ],
  ] as const)("falha (%s) avisa o motivo e tentar de novo salva", async (_, failure, message) => {
    save.mockResolvedValueOnce(failure);
    type("Bia");
    await wait(800);
    expect(store.get()).toMatchObject({ save: "failed", saveError: message });
    await expect(autosave.flush()).resolves.toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(store.get().save).toBe("saved");
  });

  it("uma chamada que rejeita também é falha", async () => {
    save.mockRejectedValueOnce(new Error("x"));
    type("Bia");
    await wait(800);
    expect(store.get()).toMatchObject({ save: "failed", saveError: "Resposta inesperada da API." });
  });

  it("404: o rascunho não existe mais e nada mais é salvo", async () => {
    save.mockResolvedValueOnce({
      ok: false,
      kind: "error",
      status: 404,
      error: { code: "NOT_FOUND", message: "Nenhum rascunho em andamento." },
    });
    type("Bia");
    await wait(800);
    expect(store.get().phase).toBe("gone");
    type("Bia Souza");
    await expect(autosave.flush()).resolves.toBe(false);
    expect(save).toHaveBeenCalledOnce();
    expect(leaving()).toBe(false);
  });

  it("flush salva na hora e espera a chamada em andamento", async () => {
    const respond = pending();
    type("Bia");
    await wait(800);
    type("Bia Souza");
    const flushed = autosave.flush();
    await respond(answer(view().draft));
    await expect(flushed).resolves.toBe(true);
    expect(sentName(1)).toBe("Bia Souza");
    await wait(2000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("soltar depois de segurar espera quem ainda está digitando", async () => {
    const release = await autosave.hold();
    type("Bia");
    release();
    expect(save).not.toHaveBeenCalled();
    await wait(800);
    expect(save).toHaveBeenCalledOnce();
  });

  it("soltar salva o que o tempo já venceu", async () => {
    const release = await autosave.hold();
    type("Bia");
    await wait(800);
    expect(save).not.toHaveBeenCalled();
    release();
    expect(save).toHaveBeenCalledOnce();
  });

  it("quem segurou antes não solta o que outro segurou depois", async () => {
    const first = await autosave.hold();
    const second = await autosave.hold();
    type("Bia");
    await wait(800);
    first();
    expect(save).not.toHaveBeenCalled();
    second();
    expect(save).toHaveBeenCalledOnce();
  });

  it("enquanto há mudança não salva, fechar a página pede confirmação", async () => {
    expect(leaving()).toBe(false);
    save.mockResolvedValueOnce({ ok: false, kind: "offline" });
    type("Bia");
    expect(leaving()).toBe(true);
    await wait(800);
    expect(leaving()).toBe(true);
    await autosave.flush();
    expect(leaving()).toBe(false);
  });

  it.each(["done", "discarding"] as const)("depois (%s), nada mais salva", async (phase) => {
    type("Bia");
    store.patch({ phase });
    await wait(800);
    await autosave.flush();
    expect(save).not.toHaveBeenCalled();
  });
});
