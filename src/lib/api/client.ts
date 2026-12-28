import { io } from "next/cache";
import createClient from "openapi-fetch";
import { toResult, type ApiError, type ApiResult } from "@/lib/api/result";
import type { components, paths } from "@/lib/api/schema";

export type Profile = components["schemas"]["Profile"];
export type { ApiError, ApiResult };
export type ProfileDraftView = components["schemas"]["ProfileDraftView"];
export type Variant =
  paths["/resumes/variants"]["get"]["responses"][200]["content"]["application/json"][number];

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
  return toResult(api.GET("/profile"), isOffline);
}

export function getProfileDraft(): Promise<ApiResult<ProfileDraftView>> {
  return toResult(api.GET("/profile-draft"), isOffline);
}

export function importProfile(yaml: string): Promise<ApiResult<Profile>> {
  return toResult(api.POST("/profile/import", { body: { yaml } }), isOffline);
}

export function listVariants(): Promise<ApiResult<Variant[]>> {
  return toResult(api.GET("/resumes/variants"), isOffline);
}

// Node's wording for a network failure; any other TypeError is a bug.
function isOffline(error: unknown) {
  return error instanceof TypeError && error.message === "fetch failed";
}
