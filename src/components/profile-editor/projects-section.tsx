import { BulletsEditor } from "@/components/profile-editor/bullets-editor";
import { CardItem } from "@/components/profile-editor/card-item";
import { AddCard, useIds } from "@/components/profile-editor/card-list";
import { EnglishLabel } from "@/components/profile-editor/english-label";
import { Field } from "@/components/profile-editor/field";
import { Section } from "@/components/profile-editor/section";
import { TextareaField } from "@/components/profile-editor/textarea-field";
import { TranslationFields } from "@/components/profile-editor/translation-fields";
import { useConfirmedRemoval } from "@/components/profile-editor/use-confirmed-removal";
import { Button } from "@/components/ui/button";
import type { ProfileDraft } from "@/lib/api/browser";

type Project = ProfileDraft["profile"]["projects"][number];

const LIST = ["projects"];

export const projectTitle = (item: unknown) => (item as Partial<Project> | undefined)?.name ?? "";

const empty = (id: string) => ({
  id,
  name: "",
  url: "",
  description: "",
  translations: { en: { description: "" } },
  bullets: [],
});

export function ProjectsSection() {
  const ids = useIds(LIST);
  const { ref, ask, dialog } = useConfirmedRemoval<Project>(LIST, (item, index) => ({
    title: `Remover o projeto ${projectTitle(item) || index + 1}?`,
    description: "Os itens dele saem também dos CVs.",
  }));

  return (
    <Section title="Projetos">
      <div ref={ref} className="space-y-3">
        {ids.map((id, index) => (
          <ProjectCard key={id} index={index} onRemove={() => ask(index)} />
        ))}
        <AddCard list={LIST} cards={ref} prefix="projeto" empty={empty}>
          Adicionar projeto
        </AddCard>
      </div>
      {dialog}
    </Section>
  );
}

function ProjectCard({ index, onRemove }: { index: number; onRemove: () => void }) {
  const item = [...LIST, index];
  return (
    <CardItem path={item} fallback="Projeto" title={projectTitle}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field path={[...item, "name"]} label="Nome do projeto" />
        <Field path={[...item, "url"]} label="Endereço (opcional)" inputMode="url" />
      </div>
      <TextareaField path={[...item, "description"]} label="Descrição" />
      <TranslationFields item={item}>
        <TextareaField
          path={[...item, "translations", "en", "description"]}
          label={<EnglishLabel of="Descrição" />}
          lang="en"
        />
      </TranslationFields>
      <BulletsEditor path={[...item, "bullets"]} />
      <Button variant="ghost" size="sm" aria-label={`Remover projeto ${index + 1}`} onClick={onRemove}>
        Remover projeto
      </Button>
    </CardItem>
  );
}
