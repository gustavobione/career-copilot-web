import { useSlice } from "@/components/profile-editor/editor-store";
import { SKILL_CATEGORIES } from "@/components/profile-editor/labels";
import { VariantChoices } from "@/components/profile-editor/variant-choices";

export function VariantSkills({ index, lang }: { index: number; lang: string }) {
  const text = useSlice((state) =>
    JSON.stringify(
      state.draft?.profile.skills.map(({ name, category, translations }) => [name, category, translations.en.name]) ?? [],
    ),
  );
  const skills = JSON.parse(text) as [name: string, category: string, en: string][];
  const english = new Map(skills.map(([name, , en]) => [name, en]));
  const groups = [...Object.entries(SKILL_CATEGORIES), ["", "Sem categoria"]].map(([category, title]) => ({
    key: category || "none",
    title,
    values: skills.filter((skill) => skill[1] === category).map(([name]) => name),
  }));
  const shown = (name: string) => (lang === "en" && english.get(name)) || name;

  return (
    <VariantChoices
      path={["variants", index, "skillNames"]}
      label="Skills"
      moved="Skill movida"
      groups={groups}
      nameOf={shown}
    >
      {(name) => (
        <p data-text className="wrap-anywhere">
          {shown(name)}
        </p>
      )}
    </VariantChoices>
  );
}
