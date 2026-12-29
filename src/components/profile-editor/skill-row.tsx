import { useId } from "react";
import { AttentionDetails } from "@/components/profile-editor/attention-details";
import { useSlice, type EditorState } from "@/components/profile-editor/editor-store";
import { EnglishLabel } from "@/components/profile-editor/english-label";
import { Field, SelectField, useValue } from "@/components/profile-editor/field";
import { SKILL_CATEGORIES, SKILL_LEVELS } from "@/components/profile-editor/labels";
import { SkillNameField } from "@/components/profile-editor/skill-name-field";
import { TextList } from "@/components/profile-editor/text-list";
import { Button } from "@/components/ui/button";

const MORE = ["translations.en", "aliases"];

/** "Usada em 3 itens e 2 CVs.", or nothing. */
function usage({ draft }: EditorState, name: string) {
  if (!draft) return "";
  const { experiences, projects, variants } = draft.profile;
  const items = [...experiences, ...projects]
    .flatMap((item) => item.bullets)
    .filter((bullet) => bullet.skills.includes(name)).length;
  const versions = variants.filter((variant) => variant.skillNames.includes(name)).length;
  const parts = [
    items && `${items} ${items === 1 ? "item" : "itens"}`,
    versions && `${versions} ${versions === 1 ? "CV" : "CVs"}`,
  ].filter(Boolean);
  return parts.length ? `Usada em ${parts.join(" e ")}.` : "";
}

export function SkillRow({ index, hidden, onRemove }: { index: number; hidden: boolean; onRemove: () => void }) {
  const item = ["skills", index];
  const [name = ""] = useValue<string>([...item, "name"]);
  const used = useSlice((state) => usage(state, name));
  const usedId = useId();

  return (
    <li data-item="skills" hidden={hidden} aria-label={name} className="space-y-2 rounded-lg p-3 ring-1 ring-foreground/10">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-1">
          <SkillNameField index={index} />
        </div>
        <SelectField path={[...item, "category"]} label="Categoria" options={SKILL_CATEGORIES} />
        <SelectField path={[...item, "level"]} label="Nível" options={SKILL_LEVELS} />
      </div>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <AttentionDetails item={item} parts={MORE} label="Mais" className="open:basis-full">
          <TextList path={[...item, "aliases"]} label="Apelidos" addLabel="Adicionar apelido" />
          <Field path={[...item, "translations", "en", "name"]} label={<EnglishLabel of="Skill" />} lang="en" />
        </AttentionDetails>
        <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remover ${name}`}
            aria-describedby={used ? usedId : undefined}
            onClick={onRemove}
          >
            Remover
          </Button>
          {used && (
            <p id={usedId} className="text-muted-foreground">
              {used}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}
