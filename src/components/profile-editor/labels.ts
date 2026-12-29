// The Portuguese names of every enum of the profile.
import type { ProfileDraft } from "@/lib/api/browser";

type Profile = ProfileDraft["profile"];
/** One name for each value, leaving out the '' of "not chosen". */
type Labels<Value extends string> = Record<Exclude<Value, "">, string>;

export const CONTRACTS: Labels<Profile["experiences"][number]["contract"]> = {
  CLT: "CLT",
  PJ: "PJ",
  ESTAGIO: "Estágio",
  FREELA: "Freela",
  SOCIO: "Sócio",
};

export const TARGET_CONTRACTS: Labels<Profile["targets"]["contracts"][number]> = {
  CLT: CONTRACTS.CLT,
  PJ: CONTRACTS.PJ,
  ESTAGIO: CONTRACTS.ESTAGIO,
  FREELA: CONTRACTS.FREELA,
};

export const WORK_MODELS: Labels<Profile["targets"]["workModels"][number]> = {
  REMOTO: "Remoto",
  HIBRIDO: "Híbrido",
  PRESENCIAL: "Presencial",
};

export const SKILL_CATEGORIES: Labels<Profile["skills"][number]["category"]> = {
  FRONT: "Front-end",
  BACK: "Back-end",
  DATA: "Dados",
  QA: "QA",
  INFRA: "Infra",
  DESIGN: "Design",
  BUSINESS: "Negócios",
  OTHER: "Outra",
};

export const SKILL_LEVELS: Labels<Profile["skills"][number]["level"]> = {
  BASICO: "Básico",
  INTERMEDIARIO: "Intermediário",
  AVANCADO: "Avançado",
};

export const EDUCATION_KINDS: Labels<Profile["education"][number]["kind"]> = {
  GRADUACAO: "Graduação",
  CURSO: "Curso",
  EXTENSAO: "Extensão",
};

export const EDUCATION_STATUSES: Labels<Profile["education"][number]["status"]> = {
  CONCLUIDO: "Concluído",
  EM_ANDAMENTO: "Em andamento",
  TRANCADO: "Trancado",
};

export const LANGUAGES: Labels<Profile["variants"][number]["lang"]> = {
  "pt-BR": "Português",
  en: "Inglês",
};
