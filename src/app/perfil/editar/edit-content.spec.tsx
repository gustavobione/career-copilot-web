import { describe, expect, it, vi } from "vitest";
import { EditContent } from "@/app/perfil/editar/edit-content";
import { getProfile, getProfileDraft } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({ getProfile: vi.fn(), getProfileDraft: vi.fn() }));

const ok = { ok: true, data: {} } as never;
const offline = { ok: false, kind: "offline" } as const;
const error = (code: "NOT_FOUND" | "INTERNAL") =>
  ({ ok: false, kind: "error", status: 500, error: { code, message: "x" } }) as const;

async function page(draft: unknown, profile: unknown) {
  vi.mocked(getProfileDraft).mockResolvedValue(draft as never);
  vi.mocked(getProfile).mockResolvedValue(profile as never);
  return (await EditContent()).props.page;
}

describe("EditContent", () => {
  it("entrega o rascunho e se há perfil", async () => {
    expect(await page(ok, ok)).toEqual({ view: {}, failure: null, hasProfile: true });
  });

  it("sem rascunho não é erro", async () => {
    expect(await page(error("NOT_FOUND"), error("NOT_FOUND"))).toEqual({
      view: null,
      failure: null,
      hasProfile: false,
    });
  });

  it.each([offline, error("INTERNAL")])("repassa a falha (%j) sem trocar de tela", async (failure) => {
    expect(await page(failure, offline)).toEqual({ view: null, failure, hasProfile: false });
  });
});
