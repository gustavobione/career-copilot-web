@AGENTS.md

# career-copilot-web — regras do projeto

- Spec e planos ficam no repo da API: `../career-copilot-api/docs/superpowers/`.
- Roda só local: web em `localhost:3000`, API em `127.0.0.1:3001` (`API_URL` / `NEXT_PUBLIC_API_URL`).
- A web nunca chama LLM nem guarda dados: tudo passa pela API.
- Repo PÚBLICO: nenhum dado pessoal real. Rodar `git status` antes de cada commit.
- Interface em português do Brasil; código em inglês.
- Next.js 16 com Cache Components: hooks de URL (`usePathname` etc.) e `params` dentro de `<Suspense>`.
- shadcn/ui no estilo Base UI: composição com a prop `render` (não `asChild`).
- Cores só em `src/app/globals.css`, como variáveis da paleta do Tailwind (`--primary: var(--color-blue-600)`), sempre nos blocos `:root` (claro) e `.dark` (escuro). Nos componentes, só os nomes do tema (`bg-primary`, `text-muted-foreground`); nada de `bg-blue-600`, hex ou `oklch`. Toda tela nova tem de funcionar nos dois modos.
- `src/lib/api/schema.d.ts` é gerado (`npm run api:types`) e versionado.
- Commits pequenos, só título, em português, prefixo `feat:`/`fix:`/`docs:`/`chore:`/`ci:`/`test:`. Push só com o ok do dono.
