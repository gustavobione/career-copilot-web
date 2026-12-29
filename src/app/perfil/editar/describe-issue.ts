import { valueAt } from "@/components/profile-editor/draft-state";
import type { Issue } from "@/components/profile-editor/issues";
import { languageKey, type NoteOwner } from "@/components/profile-editor/notes";
import type { ProfileDraft } from "@/lib/api/browser";

const LISTS: Record<string, string> = {
  experiences: "Experiência",
  projects: "Projeto",
  bullets: "item",
  skills: "Skill",
  education: "Formação",
  languages: "Idioma",
  variants: "Versão de CV",
  links: "Link",
  roles: "cargo",
  cities: "cidade",
};

const WORDS: Record<string, string> = {
  identity: "Dados pessoais",
  targets: "O que procuro",
  bullets: "itens",
  roles: "cargos",
  cities: "cidades",
  links: "links",
  translations: "",
  en: "em inglês",
  id: "id",
  name: "nome",
  company: "empresa",
  role: "cargo",
  contract: "contrato",
  start: "início",
  end: "fim",
  context: "contexto",
  text: "texto",
  url: "endereço",
  description: "descrição",
  category: "categoria",
  level: "nível",
  aliases: "apelidos",
  lang: "idioma",
  headline: "título",
  summary: "resumo",
  bulletIds: "itens",
  skillNames: "skills",
};

/** "Experiência 1 (Nimbus), empresa": where an issue with no field on the screen is. */
export function describeIssue({ path, message }: Issue, profile: ProfileDraft["profile"]) {
  const keys = path.split(".");
  const words: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    const list = LISTS[keys[i]];
    if (list && /^\d+$/.test(keys[i + 1] ?? "")) {
      const item = valueAt(profile, keys.slice(0, i + 2)) as { company?: string; name?: string };
      const title = item?.company || item?.name;
      words.push(`${list} ${Number(keys[i + 1]) + 1}${title ? ` (${title})` : ""}`);
      i++;
    } else {
      words.push(WORDS[keys[i]] ?? list ?? keys[i]);
    }
  }
  return `${words.filter(Boolean).join(", ")}: ${message}`;
}

/** The path of the item a note is about, in the list it says. */
function itemPath(profile: ProfileDraft["profile"], { list, itemId }: NoteOwner) {
  if (list === "bullets") {
    for (const source of ["experiences", "projects"] as const) {
      for (const [at, parent] of profile[source].entries()) {
        const bullet = parent.bullets.findIndex((item) => item.id === itemId);
        if (bullet >= 0) return `${source}.${at}.bullets.${bullet}`;
      }
    }
    return null;
  }
  const at =
    list === "skills"
      ? profile.skills.findIndex((item) => item.name === itemId)
      : list === "languages"
        ? profile.languages.findIndex((item) => languageKey(item) === itemId)
        : profile[list].findIndex((item) => item.id === itemId);
  return at >= 0 ? `${list}.${at}` : null;
}

/** A note with no field: the item by name, or the message alone when it is gone. */
export function describeNote(note: ProfileDraft["notes"][number], profile: ProfileDraft["profile"]) {
  const path = itemPath(profile, note);
  return path ? describeIssue({ path, message: note.message }, profile) : note.message;
}
