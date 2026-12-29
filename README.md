# career-copilot · Web

[![CI](https://github.com/gustavobione/career-copilot-web/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gustavobione/career-copilot-web/actions/workflows/ci.yml)

Estas são as telas da ferramenta que estou construindo para organizar a minha busca por vagas e freelas.
Hoje dá para importar os meus CVs em PDF, revisar e editar o perfil e abrir cada versão de CV em PDF. As outras telas ainda são uma maquete navegável, que mostra o que está planejado.

API: [career-copilot-api](https://github.com/gustavobione/career-copilot-api)

## Telas

| Tela | Para quê | Marco | Situação |
|---|---|---|---|
| Perfil | Resumo do perfil, importação de CVs em PDF, revisão e edição, YAML | M1 | Funciona |
| CVs | Versões de CV, em PDF e HTML | M1 | Funciona |
| Hoje | Follow-ups vencidos, melhores vagas novas, post da semana | M3 | Maquete |
| Radar | Vagas e freelas encontrados, com nota de aderência | M2 · M5 | Maquete |
| Oportunidade | Nota, melhor CV, CV adaptado, carta ou proposta para copiar | M2 · M4 | Maquete |
| Pipeline | Kanban de candidaturas e propostas de freela | M3 | Maquete |
| Dados | Funil e conversão por etapa, fonte e versão de CV | M6 | Maquete |
| Estudar | Skills que mais destravam vagas | M6 | Maquete |
| Posts | Rascunhos para o LinkedIn, que eu publico à mão | M7 | Maquete |

## Como rodar

Precisa do Node 22.13+, 24 ou 26 e da [API](https://github.com/gustavobione/career-copilot-api#como-rodar) rodando.

```bash
npm install
npm run dev            # http://localhost:3000
```

Não precisa de arquivo `.env`: a web procura a API em `http://127.0.0.1:3001`. Para apontar para outro endereço, copie o `.env.example` para `.env` e troque as URLs.

Verificações: `npm test`, `npm run lint`, `npm run typecheck` e `npm run build`.
Quando a API muda, `npm run api:types` (com ela rodando) atualiza os tipos.

## Stack

Next.js 16 (App Router, Cache Components), TypeScript, Tailwind 4, shadcn/ui (Base UI), Vitest com Testing Library, `openapi-typescript` e `openapi-fetch`.

## Tema

Claro, escuro ou do sistema, pelo botão no topo. As cores ficam em `src/app/globals.css`, como variáveis da paleta do Tailwind.

## Decisões

- **Tipos gerados a partir da API.** O cliente usa o OpenAPI dela. Se uma rota muda e eu gero os tipos de novo, a checagem de tipos aponta o que quebrou.
- **Erro explicado na própria tela.** Com a API desligada ou um YAML recusado, a tela diz o que aconteceu, sem cair em uma página de erro.
- **Meus dados ficam no computador, com uma exceção.** A web fala só com a API local, e `npm run dev` escuta apenas em `127.0.0.1`. Quando eu peço para importar um CV, o texto dele vai ao Claude, depois que a API esconde os dados pessoais que reconhece. Os detalhes estão em [o que sai do computador](https://github.com/gustavobione/career-copilot-api#o-que-sai-do-computador).
