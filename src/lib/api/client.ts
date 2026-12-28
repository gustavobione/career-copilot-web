import { io } from "next/cache";
import createClient from "openapi-fetch";
import type { components, paths } from "@/lib/api/schema";

export type Profile = components["schemas"]["Profile"];
export type ApiError = components["schemas"]["ApiError"]["error"];
export type Variant =
  paths["/resumes/variants"]["get"]["responses"][200]["content"]["application/json"][number];

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: "offline" }
  | { ok: false; kind: "error"; status: number; error: ApiError };

const api = createClient<paths>({
  baseUrl: process.env.API_URL || "http://127.0.0.1:3001",
  cache: "no-store",
  // Looked up on each call: Next.js patches `fetch` and tests stub it.
  // `io()` first: with only a `Request`, `next dev` misses its `no-store` and
  // calls the API while prerendering, which ends in a `Date.now()` error.
  fetch: async (request) => {
    await io();
    return globalThis.fetch(request);
  },
});

export function getProfile(): Promise<ApiResult<Profile>> {
  return toResult(api.GET("/profile"));
}

export function importProfile(yaml: string): Promise<ApiResult<Profile>> {
  return toResult(api.POST("/profile/import", { body: { yaml } }));
}

export function listVariants(): Promise<ApiResult<Variant[]>> {
  return toResult(api.GET("/resumes/variants"));
}

async function toResult<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<ApiResult<T>> {
  try {
    const { data, error, response } = await call;
    if (response.ok) return { ok: true, data: data as T };
    return {
      ok: false,
      kind: "error",
      status: response.status,
      error: isErrorBody(error)
        ? error.error
        : { code: "INTERNAL", message: "Resposta inesperada da API." },
    };
  } catch (error) {
    // Only a network failure means "offline". The rest must propagate: with Cache
    // Components, Next.js rejects uncached fetches with an error of its own when a
    // prerender ends.
    if (error instanceof TypeError && error.message === "fetch failed") {
      return { ok: false, kind: "offline" };
    }
    throw error;
  }
}

// The body is whatever answered on that port: a string when it is not JSON.
function isErrorBody(body: unknown): body is components["schemas"]["ApiError"] {
  const error = (body as Partial<components["schemas"]["ApiError"]> | null | undefined)?.error;
  return (
    typeof error?.code === "string" &&
    typeof error.message === "string" &&
    (error.issues === undefined || (Array.isArray(error.issues) && error.issues.every(isIssue)))
  );
}

function isIssue(issue: unknown) {
  const { path, message } = (issue ?? {}) as { path?: unknown; message?: unknown };
  return typeof path === "string" && typeof message === "string";
}
