"use server";

import { revalidatePath } from "next/cache";
import { importProfile, type ApiError } from "@/lib/api/client";

export type ImportState =
  | { status: "idle" }
  | { status: "ok" }
  | { status: "offline" }
  | { status: "error"; message: string; issues: NonNullable<ApiError["issues"]> };

export async function importProfileAction(
  _prev: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const result = await importProfile(String(formData.get("yaml") ?? ""));
  if (result.ok) {
    revalidatePath("/perfil");
    return { status: "ok" };
  }
  if (result.kind === "offline") return { status: "offline" };
  return { status: "error", message: result.error.message, issues: result.error.issues ?? [] };
}

/** The browser saved or discarded a review: the kept screens read the server again. */
export async function profileChangedAction(): Promise<void> {
  revalidatePath("/perfil");
}
