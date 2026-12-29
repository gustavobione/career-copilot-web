import { useRef } from "react";
import { EditorHeader } from "@/app/perfil/editar/editor-header";
import { covers, fieldsIn, GoneNotice, Lock, reveal } from "@/app/perfil/editar/form-parts";
import { Unlisted } from "@/app/perfil/editar/unlisted";
import type { EditorSession } from "@/app/perfil/editar/use-editor-session";
import { EducationSection } from "@/components/profile-editor/education-section";
import { ExperiencesSection } from "@/components/profile-editor/experiences-section";
import { IdentitySection } from "@/components/profile-editor/identity-section";
import { LanguagesSection } from "@/components/profile-editor/languages-section";
import { ProjectsSection } from "@/components/profile-editor/projects-section";
import { SkillsSection } from "@/components/profile-editor/skills-section";
import { TargetsSection } from "@/components/profile-editor/targets-section";
import { VariantsSection } from "@/components/profile-editor/variants-section";

// One element for good: the form rendering again does not render the sections.
// A new section goes here, in the profile's order.
const SECTIONS = (
  <>
    <IdentitySection />
    <TargetsSection />
    <ExperiencesSection />
    <ProjectsSection />
    <SkillsSection />
    <EducationSection />
    <LanguagesSection />
    <VariantsSection />
  </>
);

/** The draft being reviewed. It reads no state: its parts each follow their own. */
export function DraftForm({ session }: { session: EditorSession }) {
  const form = useRef<HTMLDivElement>(null);
  const unlisted = useRef<HTMLUListElement>(null);

  /** The first pending field in the order of the screen; else the list of the others. */
  function goToMissing() {
    const { issues } = session.store.get();
    const field = fieldsIn(form.current!).find((element) => issues.some((issue) => covers(element, issue.path)));
    const target = field ?? unlisted.current;
    if (field) reveal(form.current!, field);
    target?.focus();
    target?.scrollIntoView?.({ block: "center" });
  }

  /** Publishing, or confirming it, stops at what is still pending. */
  async function publish(how = session.publish) {
    if (!(await how())) goToMissing();
  }

  return (
    <div ref={form} className="space-y-4">
      <EditorHeader
        session={session}
        onMissing={goToMissing}
        onPublish={() => publish()}
        onConfirm={() => publish(session.confirmPublish)}
      />
      <GoneNotice />
      <Unlisted ref={unlisted} />
      <Lock>{SECTIONS}</Lock>
    </div>
  );
}
