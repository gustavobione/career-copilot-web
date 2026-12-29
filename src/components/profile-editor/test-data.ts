// Fictional data for the specs of the editor.
import type { ProfileDraft, ProfileDraftView } from "@/lib/api/browser";

export function sampleDraft(): ProfileDraft {
  return {
    profile: {
      identity: {
        name: "Ana Exemplo",
        location: "Cidade Exemplo",
        email: "ana@example.com",
        phone: "",
        links: [
          { label: "Site", url: "https://example.com" },
          { label: "Blog", url: "https://example.com/blog" },
        ],
      },
      targets: {
        roles: ["QA", "Front-end"],
        contracts: ["PJ"],
        workModels: ["REMOTO"],
        cities: [],
        salaryMin: null,
        salaryTarget: 9000,
      },
      experiences: [
        {
          id: "nimbus",
          company: "Nimbus",
          role: "QA",
          contract: "CLT",
          start: "2023-01",
          end: null,
          context: "",
          translations: { en: { role: "", context: "" } },
          bullets: [bullet("nimbus-1", ["React"]), bullet("nimbus-2", ["Git"])],
        },
        {
          id: "acme",
          company: "Acme",
          role: "Dev",
          contract: "PJ",
          start: "2022-01",
          end: "2022-12",
          context: "",
          translations: { en: { role: "", context: "" } },
          bullets: [bullet("acme-1", ["React", "Git"])],
        },
      ],
      projects: [
        {
          id: "loja",
          name: "Loja",
          url: "",
          description: "Loja de exemplo",
          translations: { en: { description: "" } },
          bullets: [bullet("loja-1", ["Git"])],
        },
      ],
      skills: [skill("React"), skill("Git")],
      education: [
        {
          id: "faculdade",
          institution: "Faculdade Exemplo",
          course: "Sistemas",
          kind: "GRADUACAO",
          start: "2020-02",
          end: "2024",
          status: "CONCLUIDO",
          translations: { en: { course: "" } },
        },
        {
          id: "curso",
          institution: "Escola Exemplo",
          course: "Testes",
          kind: "CURSO",
          start: "2021-03",
          end: "2021-06",
          status: "CONCLUIDO",
          translations: { en: { course: "" } },
        },
      ],
      languages: [
        { name: "Inglês", level: "B2", translations: { en: { name: "English", level: "" } } },
        { name: "Espanhol", level: "A2", translations: { en: { name: "", level: "" } } },
      ],
      variants: [
        {
          id: "qa-pt",
          name: "QA PT",
          lang: "pt-BR",
          headline: "QA",
          summary: "Resumo",
          bulletIds: ["nimbus-1", "acme-1", "loja-1", "nimbus-2"],
          skillNames: ["React", "Git"],
          sourceDocUrl: "",
        },
      ],
    },
    notes: [
      { id: "note-1", list: "education", itemId: "faculdade", field: "course", message: "Não achei este texto no PDF. Confira." },
      { id: "note-2", list: "languages", itemId: "Inglês", field: "level", message: "Confira o nível." },
      { id: "note-3", list: "bullets", itemId: "nimbus-1", field: "text", message: "Confira o item." },
      { id: "note-4", list: "skills", itemId: "React", field: "name", message: "Confira a skill." },
      { id: "note-5", list: "experiences", itemId: "nimbus", field: "company", message: "Confira a empresa." },
      { id: "note-6", list: "variants", itemId: "qa-pt", field: "headline", message: "Confira o título." },
    ],
    files: [{ name: "qa.pdf", lang: "pt-BR", variantId: "qa-pt" }],
  };
}

function bullet(id: string, skills: string[]) {
  return { id, text: `Texto ${id}`, translations: { en: { text: "" } }, skills };
}

function skill(name: string): ProfileDraft["profile"]["skills"][number] {
  return {
    name,
    translations: { en: { name: "" } },
    category: "FRONT",
    level: "BASICO",
    aliases: [],
  };
}

/** The size the plan speaks of: 100 items and 12 versions, each with all of them. */
export function bigDraft(): ProfileDraft {
  const draft = sampleDraft();
  const { profile } = draft;
  profile.experiences = Array.from({ length: 10 }, (_, e) => ({
    ...profile.experiences[1],
    id: `exp-${e}`,
    company: `Empresa ${e}`,
    bullets: Array.from({ length: 10 }, (_, b) => bullet(`exp-${e}-${b}`, ["React"])),
  }));
  profile.projects = [];
  draft.notes = [];
  draft.files = [];
  const ids = profile.experiences.flatMap((experience) => experience.bullets.map((each) => each.id));
  profile.variants = Array.from({ length: 12 }, (_, v) => ({
    ...profile.variants[0],
    id: `cv-${v}`,
    name: `Versão ${v}`,
    bulletIds: ids,
  }));
  return draft;
}

export function view(
  draft: ProfileDraft = sampleDraft(),
  issues: ProfileDraftView["issues"] = [],
): ProfileDraftView {
  return { draft, issues, version: "v1" };
}
