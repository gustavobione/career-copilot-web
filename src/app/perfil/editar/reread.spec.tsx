// A re-read that ends after something newer happened.
import { act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  button,
  name,
  read,
  save,
  saveState,
  saved,
  serve,
  server,
  setup,
  write,
} from "@/app/perfil/editar/editor-server";
import type { ApiResult, ProfileDraftView } from "@/lib/api/browser";

vi.mock("@/lib/api/browser", () => ({
  getDraft: vi.fn(),
  getProfile: vi.fn(),
  saveDraft: vi.fn(),
  startDraft: vi.fn(),
  discardDraft: vi.fn(),
  publishDraft: vi.fn(),
}));
vi.mock("@/app/perfil/actions", () => ({ profileChangedAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeEach(serve);

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

/** A read that takes the server's draft now and answers when told to. */
function slowRead() {
  let answer!: () => Promise<void>;
  read.mockImplementationOnce(() => {
    const data = structuredClone(server.draft!);
    return new Promise<ApiResult<ProfileDraftView>>((resolve) => {
      answer = () => act(async () => resolve({ ok: true, data }));
    });
  });
  return () => answer();
}

const failed = () => waitFor(() => expect(saveState()).toHaveTextContent("Não consegui salvar"), { timeout: 3000 });

describe("a releitura que chega atrasada", () => {
  it("não troca o que foi salvo enquanto ela vinha", async () => {
    save.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await failed();
    // Leaving tries once more.
    save.mockResolvedValueOnce({ ok: false, kind: "offline" });
    await leave();
    const answer = slowRead();
    await back();
    await user.click(button("Tentar de novo"));
    await saved();
    await answer();
    expect(name()).toHaveValue("Ana Exemplo!");
    expect(server.draft!.draft.profile.identity.name).toBe("Ana Exemplo!");
  });

  it("que não é a última não solta o que a mais nova segurou", async () => {
    save.mockResolvedValue({ ok: false, kind: "offline" });
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await failed();
    await leave();
    const first = slowRead();
    await back();
    await leave();
    const second = slowRead();
    await back();

    save.mockImplementation(write);
    const calls = save.mock.calls.length;
    await first();
    expect(save).toHaveBeenCalledTimes(calls);

    await second();
    await saved();
    expect(server.draft!.draft.profile.identity.name).toBe("Ana Exemplo!");
  });
});
