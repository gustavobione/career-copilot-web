import { useSlice } from "@/components/profile-editor/editor-store";
import { experienceTitle } from "@/components/profile-editor/experiences-section";
import { ItemLines } from "@/components/profile-editor/item-lines";
import { projectTitle } from "@/components/profile-editor/projects-section";
import { VariantChoices, type ChoiceGroup, type ChosenGroup } from "@/components/profile-editor/variant-choices";
import type { ProfileDraft } from "@/lib/api/browser";

type Profile = ProfileDraft["profile"];
type Source = "experiences" | "projects";
type Found = { text: string; en: string; source: Source; index: number };

const cache = new WeakMap<Profile["experiences"], { projects: Profile["projects"]; map: Map<string, Found> }>();

/** Every item by id. Kept while the lists are the same: many rows ask after each change. */
function itemsById({ experiences, projects }: Profile) {
  const kept = cache.get(experiences);
  if (kept?.projects === projects) return kept.map;
  const map = new Map<string, Found>();
  for (const [source, list] of [["experiences", experiences], ["projects", projects]] as const) {
    list.forEach((parent, index) =>
      parent.bullets.forEach(({ id, text, translations }) =>
        map.set(id, { text, en: translations.en.text, source, index }),
      ),
    );
  }
  cache.set(experiences, { projects, map });
  return map;
}

const titles = { experiences: experienceTitle, projects: projectTitle };
const fallbacks = { experiences: "Experiência", projects: "Projeto" };

function originName(profile: Profile, source: Source, index: number) {
  return titles[source](profile[source][index]) || `${fallbacks[source]} ${index + 1}`;
}

/** The text of an item as the version will show it. */
function ItemText({ id, lang }: { id: string; lang: string }) {
  const text = useSlice((state) => {
    const item = state.draft && itemsById(state.draft.profile).get(id);
    if (!item) return "Item que não existe mais";
    return (lang === "en" && item.en) || item.text || "Item sem texto";
  });
  const noEnglish = useSlice((state) => {
    const item = state.draft && itemsById(state.draft.profile).get(id);
    return lang === "en" && !!item && !item.en;
  });
  return <ItemLines text={text} noEnglish={noEnglish} />;
}

function OriginName({ source, index }: { source: Source; index: number }) {
  return useSlice((state) => (state.draft ? originName(state.draft.profile, source, index) : ""));
}

/**
 * The experiences and projects with their items, in the order of the résumé, as
 * `resume-html.ts` of the API builds it: experiences by start, most recent first (ties in
 * the profile's order), then projects. As text, so that it only changes when that does.
 */
function structure({ experiences, projects }: Profile) {
  const ids = (parent: { bullets: { id: string }[] }) => parent.bullets.map((bullet) => bullet.id);
  return JSON.stringify([
    ...experiences
      .map((experience, index) => ({ experience, index }))
      .sort((a, b) => b.experience.start.localeCompare(a.experience.start))
      .map(({ experience, index }) => ["experiences", index, ids(experience)]),
    ...projects.map((project, index) => ["projects", index, ids(project)]),
  ]);
}

export function VariantItems({ index, lang }: { index: number; lang: string }) {
  const text = useSlice((state) => (state.draft ? structure(state.draft.profile) : "[]"));
  const groups: ChoiceGroup[] = (JSON.parse(text) as [Source, number, string[]][]).map(([source, at, values]) => ({
    key: `${source}-${at}`,
    title: <OriginName source={source} index={at} />,
    values,
  }));

  /** The items of the version as the résumé shows them; those that are gone, at the end. */
  function arrange(chosen: string[]): ChosenGroup[] {
    const positions = (wanted: (id: string) => boolean) => chosen.flatMap((id, i) => (wanted(id) ? [i] : []));
    const known = new Set(groups.flatMap((group) => group.values));
    return [
      ...groups.map(({ key, title, values }) => ({ key, title, positions: positions((id) => values.includes(id)) })),
      { key: "gone", title: "Itens que não existem mais", positions: positions((id) => !known.has(id)), fixed: true },
    ].filter((group) => group.positions.length > 0);
  }

  return (
    <VariantChoices
      path={["variants", index, "bulletIds"]}
      label="Itens"
      moved="Item movido"
      groups={groups}
      arrange={arrange}
      nameOf={() => undefined}
    >
      {(id) => <ItemText id={id} lang={lang} />}
    </VariantChoices>
  );
}
