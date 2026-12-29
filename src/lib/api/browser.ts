// Calls made by the browser, straight to the API: PDFs and long imports do not fit
// a Server Action. Every function rejects with `AbortError` when its signal aborts.
import createClient from "openapi-fetch";
import { publicApiUrl } from "@/lib/api/public-url";
import { toResult, type ApiResult } from "@/lib/api/result";
import type { components, paths } from "@/lib/api/schema";

export type { ApiError, ApiResult } from "@/lib/api/result";
export type LlmStatus = components["schemas"]["LlmStatus"];
export type CvText = components["schemas"]["CvText"];
export type CvImport = components["schemas"]["CvImport"];
export type ProfileDraft = components["schemas"]["ProfileDraft"];
export type ProfileDraftView = components["schemas"]["ProfileDraftView"];
export type Profile = components["schemas"]["Profile"];
export type HiddenTerms = components["schemas"]["HiddenTerms"];
export type HiddenTerm = HiddenTerms["terms"][number];
export type DraftSource = "EMPTY" | "PROFILE";

const api = createClient<paths>({
  baseUrl: publicApiUrl,
  cache: "no-store",
  // Looked up on each call: tests stub it.
  fetch: (request) => globalThis.fetch(request),
});

// Each browser words a network failure its own way, so any TypeError counts.
function result<T>(call: Promise<{ data?: T; error?: unknown; response: Response }>) {
  return toResult(call, (error) => error instanceof TypeError);
}

export function getLlmStatus(signal?: AbortSignal): Promise<ApiResult<LlmStatus>> {
  return result(api.GET("/llm/status", { signal }));
}

export function readCvPdf(file: File, signal?: AbortSignal): Promise<ApiResult<CvText>> {
  return result(
    api.POST("/cv-import/pdf", {
      signal,
      // The API only takes this type, and a browser may not know the file's.
      headers: { "Content-Type": "application/pdf" },
      body: file as unknown as string,
      bodySerializer: (body) => body,
    }),
  );
}

export function importCv(
  body: CvImport,
  signal?: AbortSignal,
): Promise<ApiResult<ProfileDraftView>> {
  return result(api.POST("/cv-import/cvs", { signal, body }));
}

export function getHiddenTerms(signal?: AbortSignal): Promise<ApiResult<HiddenTerms>> {
  return result(api.GET("/hidden-terms", { signal }));
}

export function removeHiddenTerm(id: number, signal?: AbortSignal): Promise<ApiResult<unknown>> {
  return result(api.DELETE("/hidden-terms/{id}", { signal, params: { path: { id } } }));
}

export function getProfile(signal?: AbortSignal): Promise<ApiResult<Profile>> {
  return result(api.GET("/profile", { signal }));
}

export function getDraft(signal?: AbortSignal): Promise<ApiResult<ProfileDraftView>> {
  return result(api.GET("/profile-draft", { signal }));
}

export function startDraft(
  from: DraftSource,
  signal?: AbortSignal,
): Promise<ApiResult<ProfileDraftView>> {
  return result(api.POST("/profile-draft", { signal, body: { from } }));
}

/** Writes over `version`: if the draft is another one by now, the API answers CONFLICT. */
export function saveDraft(
  version: string,
  draft: ProfileDraft,
  signal?: AbortSignal,
): Promise<ApiResult<ProfileDraftView>> {
  return result(api.PUT("/profile-draft", { signal, body: { version, draft } }));
}

export function discardDraft(signal?: AbortSignal): Promise<ApiResult<unknown>> {
  return result(api.DELETE("/profile-draft", { signal }));
}

export function publishDraft(version: string, signal?: AbortSignal): Promise<ApiResult<Profile>> {
  return result(api.POST("/profile-draft/publish", { signal, body: { version } }));
}
