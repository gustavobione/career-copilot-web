import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { describeIssue } from "@/app/perfil/editar/describe-issue";
import { EditorHeader } from "@/app/perfil/editar/editor-header";
import type { EditorSession } from "@/app/perfil/editar/use-editor-session";
import { EducationSection } from "@/components/profile-editor/education-section";
import { useSlice } from "@/components/profile-editor/editor-store";
import { IdentitySection } from "@/components/profile-editor/identity-section";
import type { Issue } from "@/components/profile-editor/issues";
import { LanguagesSection } from "@/components/profile-editor/languages-section";
import { TargetsSection } from "@/components/profile-editor/targets-section";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

/** The draft being reviewed. A new section goes in the fieldset, in the profile's order. */
export function DraftForm({ session }: { session: EditorSession }) {
  const phase = useSlice((state) => state.phase);
  const issues = useSlice((state) => state.issues);
  const form = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [unlisted, setUnlisted] = useState<Issue[]>([]);

  // Which issues have no field is only known once the fields are on the screen.
  useLayoutEffect(() => {
    const fields = new Set(
      [...form.current!.querySelectorAll<HTMLElement>("[data-path]")].map((field) => field.dataset.path),
    );
    setUnlisted(issues.filter((issue) => !fields.has(issue.path)));
  }, [issues]);

  /** The first pending field in the order of the screen; else the list of the others. */
  function goToMissing() {
    const pending = new Set(session.store.get().issues.map((issue) => issue.path));
    const field = [...form.current!.querySelectorAll<HTMLElement>("[data-path]")].find((element) =>
      pending.has(element.dataset.path!),
    );
    const target = field ?? list.current;
    target?.focus();
    target?.scrollIntoView?.({ block: "center" });
  }

  async function publish() {
    if (!(await session.publish())) goToMissing();
  }

  return (
    <div ref={form} className="space-y-4">
      <EditorHeader session={session} onMissing={goToMissing} onPublish={publish} />

      {phase === "gone" && (
        <Alert variant="destructive">
          <AlertDescription className="space-y-2">
            <p>Este rascunho não existe mais: ele foi salvo ou descartado.</p>
            <Link href="/perfil" className={buttonVariants({ variant: "outline" })}>
              Ir para o perfil
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {session.actionError && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{session.actionError}</AlertDescription>
        </Alert>
      )}
      {unlisted.length > 0 && phase !== "gone" && (
        <Alert role="note">
          <AlertDescription>
            <ul
              ref={list}
              tabIndex={-1}
              aria-label="Pendências sem campo nesta tela"
              className="list-disc space-y-1 pl-5 wrap-anywhere"
            >
              {unlisted.map((issue) => (
                <li key={issue.path}>
                  {describeIssue(issue, session.store.get().draft!.profile)}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <fieldset disabled={phase !== "ready"} className="min-w-0 space-y-4">
        <IdentitySection />
        <TargetsSection />
        <EducationSection />
        <LanguagesSection />
      </fieldset>
    </div>
  );
}
