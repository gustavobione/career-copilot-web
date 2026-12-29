// @vitest-environment node
import { revalidatePath } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";
import { importProfileAction, profileChangedAction } from "@/app/perfil/actions";
import { importProfile, type Profile } from "@/lib/api/client";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ importProfile: vi.fn() }));

function send(yaml: string) {
  const formData = new FormData();
  formData.set("yaml", yaml);
  return importProfileAction({ status: "idle" }, formData);
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("importProfileAction", () => {
  it("envia o YAML e, no sucesso, atualiza a página de perfil", async () => {
    vi.mocked(importProfile).mockResolvedValue({ ok: true, data: {} as Profile });
    await expect(send("identity: {}")).resolves.toEqual({ status: "ok" });
    expect(importProfile).toHaveBeenCalledExactlyOnceWith("identity: {}");
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/perfil");
  });

  it("devolve a mensagem e os issues do erro da API", async () => {
    const issues = [{ path: "linha 3", message: "Erro de sintaxe na coluna 1." }];
    vi.mocked(importProfile).mockResolvedValue({
      ok: false,
      kind: "error",
      status: 400,
      error: { code: "YAML_PARSE_ERROR", message: "Não foi possível ler o YAML.", issues },
    });
    await expect(send("a: [")).resolves.toEqual({
      status: "error",
      message: "Não foi possível ler o YAML.",
      issues,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("erro sem issues → lista vazia", async () => {
    vi.mocked(importProfile).mockResolvedValue({
      ok: false,
      kind: "error",
      status: 500,
      error: { code: "INTERNAL", message: "Erro interno do servidor." },
    });
    await expect(send("a: 1")).resolves.toEqual({
      status: "error",
      message: "Erro interno do servidor.",
      issues: [],
    });
  });

  it("API fora do ar → offline", async () => {
    vi.mocked(importProfile).mockResolvedValue({ ok: false, kind: "offline" });
    await expect(send("a: 1")).resolves.toEqual({ status: "offline" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("profileChangedAction", () => {
  it("atualiza a página de perfil", async () => {
    await profileChangedAction();
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/perfil");
  });
});
