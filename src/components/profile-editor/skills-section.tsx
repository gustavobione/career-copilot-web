import { useState } from "react";
import { AddSkill } from "@/components/profile-editor/add-skill";
import { useSlice } from "@/components/profile-editor/editor-store";
import { Section, useRemoval } from "@/components/profile-editor/section";
import { SkillRow } from "@/components/profile-editor/skill-row";
import { useStableKeys } from "@/components/profile-editor/use-stable-keys";

const LIST = ["skills"];

export function SkillsSection() {
  const names = useSlice((state) => state.draft?.profile.skills.map((skill) => skill.name).join("\n") ?? "");
  /** One sign per skill: whether its level is still to be chosen. */
  const levels = useSlice((state) => state.draft?.profile.skills.map((skill) => (skill.level ? "1" : "0")).join("") ?? "");
  const { keys } = useStableKeys(names);
  const { ref, remove } = useRemoval(LIST);
  /** While filtering, the rows on the screen: one stays after its level is chosen. */
  const [shown, setShown] = useState<Set<number> | null>(null);

  const unrated = keys.filter((_, index) => levels[index] === "0");
  if (shown && unrated.some((key) => !shown.has(key))) setShown(new Set([...shown, ...unrated]));
  const nothing = shown !== null && !keys.some((key) => shown.has(key));

  return (
    <Section title="Skills">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          data-filter
          className="size-4 accent-primary"
          checked={shown !== null}
          onChange={(event) => setShown(event.target.checked ? new Set(unrated) : null)}
        />
        Só sem nível
      </label>
      <div ref={ref} className="space-y-3">
        {nothing && <p className="text-muted-foreground">Todas as skills têm nível.</p>}
        <ul className="space-y-2">
          {keys.map((key, index) => (
            <SkillRow key={key} index={index} hidden={shown !== null && !shown.has(key)} onRemove={() => remove(index)} />
          ))}
        </ul>
        <AddSkill />
        <p className="text-muted-foreground">Uma skill nova não entra em nenhum CV sozinha: coloque em Versões de CV.</p>
      </div>
    </Section>
  );
}
