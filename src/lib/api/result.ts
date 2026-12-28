import type { components } from "@/lib/api/schema";

export type ApiError = components["schemas"]["ApiError"]["error"];

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: "offline" }
  | { ok: false; kind: "error"; status: number; error: ApiError };

/** `isOffline` tells a network failure apart: server and browser word it differently. */
export async function toResult<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
  isOffline: (error: unknown) => boolean,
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
    // Everything else must propagate: an aborted call, and on the server the error
    // Next.js rejects uncached fetches with when a prerender ends.
    if (isOffline(error)) return { ok: false, kind: "offline" };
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
