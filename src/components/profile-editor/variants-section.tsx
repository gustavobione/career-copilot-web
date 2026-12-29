import { useState, type ReactNode } from "react";
import { CardItem } from "@/components/profile-editor/card-item";
import { AddCard, useIds } from "@/components/profile-editor/card-list";
import { Field, FieldFrame, SelectField, useValue } from "@/components/profile-editor/field";
import { LANGUAGES } from "@/components/profile-editor/labels";
import type { Path } from "@/components/profile-editor/paths";
import { Section } from "@/components/profile-editor/section";
import { TextareaField } from "@/components/profile-editor/textarea-field";
import { useConfirmedRemoval } from "@/components/profile-editor/use-confirmed-removal";
import { VariantItems } from "@/components/profile-editor/variant-items";
import { VariantSkills } from "@/components/profile-editor/variant-skills";
import { Button } from "@/components/ui/button";
import type { ProfileDraft } from "@/lib/api/browser";

type Variant = ProfileDraft["profile"]["variants"][number];

const LIST = ["variants"];

const variantTitle = (item: unknown) => (item as Partial<Variant> | undefined)?.name ?? "";

const empty = (id: string) => ({
  id,
  name: "",
  lang: "",
  headline: "",
  summary: "",
  bulletIds: [],
  skillNames: [],
  sourceDocUrl: "",
});

export function VariantsSection() {
  const ids = useIds(LIST);
  const { ref, ask, dialog } = useConfirmedRemoval<Variant>(LIST, (item, index) => ({
    title: `Remover a versão de CV ${item.name || index + 1}?`,
    description: "Os itens e as skills continuam no perfil.",
  }));

  return (
    <Section title="Versões de CV">
      <div ref={ref} className="space-y-3">
        {ids.map((id, index) => (
          <VariantCard key={id} index={index} onRemove={() => ask(index)} />
        ))}
        <AddCard list={LIST} cards={ref} prefix="cv" empty={empty}>
          Adicionar versão de CV
        </AddCard>
      </div>
      {dialog}
    </Section>
  );
}

/** A chosen list: its heading is always there, to be jumped to. */
function ChosenList({ path, label, title, children }: { path: Path; label: string; title: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <FieldFrame path={path} list>
        {(control) => (
          <div
            {...control}
            role="group"
            tabIndex={-1}
            aria-label={label}
            className="rounded-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {title}
          </div>
        )}
      </FieldFrame>
      {children}
    </div>
  );
}

function VariantCard({ index, onRemove }: { index: number; onRemove: () => void }) {
  const item = [...LIST, index];
  // Twelve versions of a hundred items would be thousands of buttons: rows only while open.
  const [open, setOpen] = useState(false);
  const [lang = ""] = useValue<string>([...item, "lang"]);

  return (
    <CardItem path={item} fallback="Versão de CV" title={variantTitle} onToggle={setOpen}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field path={[...item, "name"]} label="Nome da versão" />
        <SelectField path={[...item, "lang"]} label="Idioma do CV" options={LANGUAGES} />
      </div>
      <Field path={[...item, "headline"]} label="Título" />
      <TextareaField path={[...item, "summary"]} label="Resumo" />
      <Field path={[...item, "sourceDocUrl"]} label="Link do documento original (opcional)" inputMode="url" />
      <ChosenList path={[...item, "bulletIds"]} label="Itens deste CV" title="Itens">
        {open && <VariantItems index={index} lang={lang} />}
      </ChosenList>
      <ChosenList path={[...item, "skillNames"]} label="Skills deste CV" title="Skills">
        {open && <VariantSkills index={index} lang={lang} />}
      </ChosenList>
      <Button variant="ghost" size="sm" aria-label={`Remover versão ${index + 1}`} onClick={onRemove}>
        Remover versão
      </Button>
    </CardItem>
  );
}
