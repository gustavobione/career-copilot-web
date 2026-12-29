import { useSlice } from "@/components/profile-editor/editor-store";
import { experienceTitle } from "@/components/profile-editor/experiences-section";
import { projectTitle } from "@/components/profile-editor/projects-section";
import { VariantChoices, type ChoiceGroup } from "@/components/profile-editor/variant-choices";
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

/** The text of an item as the version will show it, and where it comes from. */
function ItemText({ id, lang, chosen }: { id: string; lang: string; chosen: boolean }) {
  const text = useSlice((state) => {
    const item = state.draft && itemsById(state.draft.profile).get(id);
    if (!item) return "Item que não existe mais";
    return (lang === "en" && item.en) || item.text || "Item sem texto";
  });
  const origin = useSlice((state) => {
    const item = chosen && state.draft ? itemsById(state.draft.profile).get(id) : undefined;
    return item ? originName(state.draft!.profile, item.source, item.index) : "";
  });
  return (
    <>
      <p data-text className="wrap-anywhere">
        {text}
      </p>
      {origin && (
        <p className="text-muted-foreground wrap-anywhere">
          {origin}
        </p>
      )}
    </>
  );
}

function OriginName({ source, index }: { source: Source; index: number }) {
  return useSlice((state) => (state.draft ? originName(state.draft.profile, source, index) : ""));
}

/** The groups as text, so that they only change when an item comes or goes. */
function structure({ experiences, projects }: Profile) {
  return JSON.stringify(
    [experiences, projects].map((list) => list.map((parent) => parent.bullets.map((bullet) => bullet.id))),
  );
}

export function VariantItems({ index, lang }: { index: number; lang: string }) {
  const text = useSlice((state) => (state.draft ? structure(state.draft.profile) : "[[],[]]"));
  const [experiences, projects] = JSON.parse(text) as string[][][];
  const group = (source: Source) => (values: string[], at: number): ChoiceGroup => ({
    key: `${source}-${at}`,
    title: <OriginName source={source} index={at} />,
    values,
  });

  return (
    <VariantChoices
      path={["variants", index, "bulletIds"]}
      label="Itens"
      moved="Item movido"
      groups={[...experiences.map(group("experiences")), ...projects.map(group("projects"))]}
      nameOf={() => undefined}
    >
      {(id, chosen) => <ItemText id={id} lang={lang} chosen={chosen} />}
    </VariantChoices>
  );
}
