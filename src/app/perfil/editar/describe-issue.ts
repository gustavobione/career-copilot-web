import { valueAt } from "@/components/profile-editor/draft-state";
import type { Issue } from "@/components/profile-editor/issues";
import { languageKey } from "@/components/profile-editor/notes";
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

/** The path of the item a note is about: its id, or the name of a skill or a language. */
function itemPath({ experiences, projects, education, variants, skills, languages }: ProfileDraft["profile"], key: string) {
  const lists = { experiences, projects, education, variants };
  for (const [name, list] of Object.entries(lists)) {
    const at = list.findIndex((item) => item.id === key);
    if (at >= 0) return `${name}.${at}`;
  }
  for (const [name, list] of Object.entries({ experiences, projects })) {
    for (const [at, parent] of list.entries()) {
      const bullet = parent.bullets.findIndex((item) => item.id === key);
      if (bullet >= 0) return `${name}.${at}.bullets.${bullet}`;
    }
  }
  const skill = skills.findIndex((item) => item.name === key);
  if (skill >= 0) return `skills.${skill}`;
  const language = languages.findIndex((item) => languageKey(item) === key);
  return language >= 0 ? `languages.${language}` : null;
}

/** A note with no field: the item by name, or the message alone when it is gone. */
export function describeNote({ itemId, message }: { itemId: string; message: string }, profile: ProfileDraft["profile"]) {
  const path = itemPath(profile, itemId);
  return path ? describeIssue({ path, message }, profile) : message;
}
