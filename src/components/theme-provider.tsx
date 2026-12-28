"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

// O script que evita o "flash" de tema só precisa rodar no HTML vindo do servidor.
// No navegador vira texto, para o React não reclamar de <script> renderizado no cliente.
const scriptProps = { type: typeof window === "undefined" ? "text/javascript" : "text/plain" };

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      scriptProps={scriptProps}
    >
      {children}
    </NextThemesProvider>
  );
}
