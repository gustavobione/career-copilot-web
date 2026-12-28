import type { ApiResult } from "@/lib/api/browser";

export const UNEXPECTED = "Resposta inesperada da API.";

export type Failure = Extract<ApiResult<unknown>, { ok: false }>;

/** Why a call failed, in words for the screen. */
export function reason(failure: Failure) {
  if (failure.kind === "offline") return "A API não está rodando.";
  const { message, issues = [] } = failure.error;
  return [message, ...issues.map((issue) => issue.message)].join(" ");
}
