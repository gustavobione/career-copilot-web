import {
  ChartColumn,
  FileText,
  GraduationCap,
  PenLine,
  Radar,
  SquareKanban,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export type Screen = {
  href: string;
  label: string;
  icon: LucideIcon;
  milestone: string;
  summary: string;
  features: string[];
};

export const screens = {
  hoje: {
    href: "/",
    label: "Hoje",
    icon: Sun,
    milestone: "M3",
    summary: "O que fazer agora, sem abrir planilha.",
    features: [
      "Follow-ups vencidos",
      "As 3–5 melhores oportunidades novas",
      "Post da semana",
      "Placar rápido da semana",
    ],
  },
  radar: {
    href: "/radar",
    label: "Radar",
    icon: Radar,
    milestone: "M2 · M5",
    summary: "O olheiro: vagas e freelas encontrados, já com nota de aderência.",
    features: [
      "Colar vaga ou link de página pública",
      "Buscar agora nos alertas do Gmail e em APIs públicas",
      "Filtros: emprego/freela, nota, fonte, contrato",
      "Salvar ou descartar",
    ],
  },
  pipeline: {
    href: "/pipeline",
    label: "Pipeline",
    icon: SquareKanban,
    milestone: "M3",
    summary: "Kanban das candidaturas e propostas, por etapa.",
    features: [
      "Emprego: aplicada → triagem → teste → entrevistas → proposta → contratado",
      "Freela: proposta enviada → conversa → negociação → ganho",
      "Arrastar muda a etapa e registra no histórico",
    ],
  },
  dados: {
    href: "/dados",
    label: "Dados",
    icon: ChartColumn,
    milestone: "M6",
    summary: "Quantas oportunidades você ganhou, perdeu e em que etapa parou.",
    features: [
      "Funil: aplicadas → cada etapa → ganhas/perdidas",
      "Conversão por etapa, por fonte e por versão de CV",
      "Ritmo semanal e tempo médio por etapa",
    ],
  },
  estudar: {
    href: "/estudar",
    label: "Estudar",
    icon: GraduationCap,
    milestone: "M6",
    summary: "O que estudar para destravar mais vagas.",
    features: [
      "Skills que faltam, ordenadas pelas vagas \"quase\" que destravariam",
      "Em quantas vagas cada skill aparece como obrigatória",
      "Skills mais citadas nas candidaturas perdidas",
    ],
  },
  posts: {
    href: "/posts",
    label: "Posts",
    icon: PenLine,
    milestone: "M7",
    summary: "Rascunhos para o LinkedIn no seu tom. Você copia e publica.",
    features: ["Banco de ideias", "Rascunhos", "Calendário semanal", "Copiar e marcar como publicado"],
  },
  perfil: {
    href: "/perfil",
    label: "Perfil",
    icon: UserRound,
    milestone: "M1",
    summary: "O perfil-mestre: a fonte única da verdade da sua carreira.",
    features: ["Resumo do perfil", "Importar YAML", "Exportar YAML"],
  },
  cvs: {
    href: "/cvs",
    label: "CVs",
    icon: FileText,
    milestone: "M1",
    summary: "As versões do seu CV, geradas a partir do perfil-mestre.",
    features: ["Lista de variantes (PT/EN)", "Abrir PDF amigável a ATS", "Ver HTML"],
  },
  oportunidade: {
    href: "/oportunidades",
    label: "Oportunidade",
    icon: Radar,
    milestone: "M2 · M4",
    summary: "Tudo para se candidatar a uma vaga ou freela em 1 minuto.",
    features: [
      "Nota 0–100: o que bate, o que falta, se vale aplicar",
      "Melhor CV sugerido",
      "CV adaptado com o que mudou (sem inventar nada)",
      "Carta ou proposta com botão de copiar",
      "Botão \"Apliquei\" que cria a candidatura",
    ],
  },
} satisfies Record<string, Screen>;

export const navGroups: { label: string; items: Screen[] }[] = [
  { label: "Busca", items: [screens.hoje, screens.radar, screens.pipeline] },
  { label: "Evolução", items: [screens.dados, screens.estudar, screens.posts] },
  { label: "Você", items: [screens.perfil, screens.cvs] },
];
