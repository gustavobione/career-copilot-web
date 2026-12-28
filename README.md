# career-copilot · Web

[![CI](https://github.com/gustavobione/career-copilot-web/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gustavobione/career-copilot-web/actions/workflows/ci.yml)

> Interface do career-copilot, um "olheiro" pessoal de vagas e freelas: encontra oportunidades, dá nota de aderência,
> escolhe ou adapta o CV **sem inventar nada**, acompanha o funil e mostra o que estudar para conseguir mais vagas.

🚧 **Em construção** — hoje é a maquete navegável das telas. API: [career-copilot-api](https://github.com/gustavobione/career-copilot-api).

## Telas

| Tela | Para quê | Marco |
|---|---|---|
| Hoje | Follow-ups vencidos, melhores vagas novas, post da semana | M3 |
| Radar | Oportunidades encontradas pelo olheiro, com nota | M2 · M5 |
| Oportunidade | Nota, melhor CV, CV adaptado, carta/proposta para copiar, "Apliquei" | M2 · M4 |
| Pipeline | Kanban de candidaturas (emprego) e propostas (freela) | M3 |
| Dados | Funil, conversão por etapa, fonte e versão de CV | M6 |
| Estudar | Skills que mais destravam vagas | M6 |
| Posts | Rascunhos para o LinkedIn (publicação manual) | M7 |
| Perfil · CVs | Perfil-mestre e PDFs do CV | M1 |

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind 4 · shadcn/ui (Base UI) · Vitest + Testing Library ·
cliente tipado da API com `openapi-typescript` + `openapi-fetch`.

## Tema

Modo claro, escuro ou do sistema, pelo botão no topo. Todas as cores ficam em `src/app/globals.css`, como variáveis da paleta do Tailwind.

## Rodando local

Precisa do Node 22.13+, 24 ou 26.

```bash
npm install
npm run dev            # http://localhost:3000  (a API roda em 127.0.0.1:3001)
```

O Next.js lê o arquivo `.env` sozinho. Só ao clonar pela primeira vez é preciso criá-lo, a partir do `.env.example`.

Scripts: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run api:types` (com a API rodando).
