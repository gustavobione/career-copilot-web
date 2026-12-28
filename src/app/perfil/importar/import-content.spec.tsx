import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImportContent } from "@/app/perfil/importar/import-content";
import { getProfile, getProfileDraft, type ApiError, type ApiResult } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({ getProfile: vi.fn(), getProfileDraft: vi.fn() }));
vi.mock("@/app/perfil/importar/cv-import", () => ({
  CvImport: (props: object) => <p>{JSON.stringify(props)}</p>,
}));

const ok = { ok: true, data: {} } as never;
const offline = { ok: false, kind: "offline" } as const;

function error(status: number, code: ApiError["code"]): ApiResult<never> {
  return { ok: false, kind: "error", status, error: { code, message: "x" } };
}

async function renderContent(profile: ApiResult<never>, draft: ApiResult<never>) {
  vi.mocked(getProfile).mockResolvedValue(profile);
  vi.mocked(getProfileDraft).mockResolvedValue(draft);
  render(await ImportContent());
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("ImportContent", () => {
  it.each([
    ["sem nada", error(404, "NOT_FOUND"), error(404, "NOT_FOUND"), false, false],
    ["com perfil e rascunho", ok, ok, true, true],
    ["só com perfil", ok, error(404, "NOT_FOUND"), true, false],
    // Something is there, even if it cannot be read.
    ["com erro", error(500, "INTERNAL"), error(500, "INTERNAL"), true, true],
  ])("%s", async (_, profile, draft, hasProfile, hasDraft) => {
    await renderContent(profile, draft);
    expect(screen.getByText(JSON.stringify({ hasProfile, hasDraft }))).toBeInTheDocument();
  });

  it("API fora do ar → só o aviso", async () => {
    await renderContent(offline, offline);
    expect(screen.getByRole("alert")).toHaveTextContent("A API não está rodando.");
    expect(screen.queryByText(/hasProfile/)).not.toBeInTheDocument();
  });
});
