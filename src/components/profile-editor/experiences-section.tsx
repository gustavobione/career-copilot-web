import { BulletsEditor } from "@/components/profile-editor/bullets-editor";
import { CardItem } from "@/components/profile-editor/card-item";
import { AddCard, useIds } from "@/components/profile-editor/card-list";
import { EnglishLabel } from "@/components/profile-editor/english-label";
import { Field, SelectField } from "@/components/profile-editor/field";
import { CONTRACTS } from "@/components/profile-editor/labels";
import { MonthField } from "@/components/profile-editor/month-field";
import { Section } from "@/components/profile-editor/section";
import { TextareaField } from "@/components/profile-editor/textarea-field";
import { TranslationFields } from "@/components/profile-editor/translation-fields";
import { useConfirmedRemoval } from "@/components/profile-editor/use-confirmed-removal";
import { Button } from "@/components/ui/button";
import type { ProfileDraft } from "@/lib/api/browser";

type Experience = ProfileDraft["profile"]["experiences"][number];

const LIST = ["experiences"];

/** "QA, Nimbus". */
export function experienceTitle(item: unknown) {
  const { role, company } = (item ?? {}) as Partial<Experience>;
  return [role, company].filter(Boolean).join(", ");
}

const empty = (id: string) => ({
  id,
  company: "",
  role: "",
  contract: "",
  start: "",
  end: "",
  context: "",
  translations: { en: { role: "", context: "" } },
  bullets: [],
});

export function ExperiencesSection() {
  const ids = useIds(LIST);
  const { ref, ask, dialog } = useConfirmedRemoval<Experience>(LIST, (item, index) => ({
    title: `Remover a experiência ${experienceTitle(item) || index + 1}?`,
    description: "Os itens dela saem também dos CVs.",
  }));

  return (
    <Section title="Experiências">
      <div ref={ref} className="space-y-3">
        {ids.map((id, index) => (
          <ExperienceCard key={id} index={index} onRemove={() => ask(index)} />
        ))}
        <AddCard list={LIST} cards={ref} prefix="experiencia" empty={empty}>
          Adicionar experiência
        </AddCard>
      </div>
      {dialog}
    </Section>
  );
}

function ExperienceCard({ index, onRemove }: { index: number; onRemove: () => void }) {
  const item = [...LIST, index];
  return (
    <CardItem path={item} fallback="Experiência" title={experienceTitle}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field path={[...item, "role"]} label="Cargo" />
        <Field path={[...item, "company"]} label="Empresa" />
        <SelectField path={[...item, "contract"]} label="Contrato" options={CONTRACTS} />
        <div className="hidden sm:block" />
        <MonthField path={[...item, "start"]} label="Início" />
        <MonthField path={[...item, "end"]} label="Fim" openLabel="Até hoje" />
      </div>
      <TextareaField path={[...item, "context"]} label="Contexto (opcional)" />
      <TranslationFields item={item}>
        <Field path={[...item, "translations", "en", "role"]} label={<EnglishLabel of="Cargo" />} lang="en" />
        <TextareaField
          path={[...item, "translations", "en", "context"]}
          label={<EnglishLabel of="Contexto" />}
          lang="en"
        />
      </TranslationFields>
      <BulletsEditor path={[...item, "bullets"]} />
      <Button variant="ghost" size="sm" aria-label={`Remover experiência ${index + 1}`} onClick={onRemove}>
        Remover experiência
      </Button>
    </CardItem>
  );
}
