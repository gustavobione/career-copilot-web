import { describe, expect, it } from "vitest";
import { hideTerm } from "@/app/perfil/importar/hide-term";

function file(text: string, hidden: { placeholder: string; value: string; kind: "OUTRO" }[] = []) {
  return { text, hidden };
}

const outro = (number: number, value: string) => ({
  placeholder: `[OUTRO_${number}]`,
  value,
  kind: "OUTRO" as const,
});

describe("hideTerm", () => {
  it("troca palavras inteiras, sem olhar maiúsculas, com uma marca por grafia", () => {
    const { files, found } = hideTerm([file("Nimbus, NIMBUS e Nimbus. Nimbuses não.")], "nimbus");
    expect(found).toBe(true);
    expect(files[0]).toEqual({
      text: "[OUTRO_1], [OUTRO_2] e [OUTRO_1]. Nimbuses não.",
      hidden: [outro(1, "Nimbus"), outro(2, "NIMBUS")],
    });
  });

  it("numera por arquivo, continuando do que já existe", () => {
    const { files } = hideTerm(
      [file("[OUTRO_4] Acme", [outro(4, "Beta")]), file("Acme")],
      "Acme",
    );
    expect(files[0].text).toBe("[OUTRO_4] [OUTRO_5]");
    expect(files[0].hidden).toEqual([outro(4, "Beta"), outro(5, "Acme")]);
    expect(files[1].hidden).toEqual([outro(1, "Acme")]);
  });

  it("reusa a marca de uma grafia já oculta", () => {
    const { files } = hideTerm([file("Acme", [outro(1, "Acme")])], "acme");
    expect(files[0]).toEqual({ text: "[OUTRO_1]", hidden: [outro(1, "Acme")] });
  });

  it.each(["NOME", "1", "NOME_1", "[NOME_1]", "Rua [NOME_1]"])(
    "não mexe dentro de uma marca (%s)",
    (term) => {
      const input = file("Rua [NOME_1]");
      const { files } = hideTerm([file("[NOME_1]")], term);
      expect(files[0].text).toBe("[NOME_1]");
      expect(hideTerm([input], "NOME").files[0]).toBe(input);
    },
  );

  it("aceita termos com símbolos e nomes quebrados em linhas", () => {
    const { files } = hideTerm([file("C++ (Acme)\nMaria\nExemplo")], "Maria Exemplo");
    expect(files[0].text).toBe("C++ (Acme)\n[OUTRO_1]");
    expect(files[0].hidden).toEqual([outro(1, "Maria\nExemplo")]);
    expect(hideTerm([file("uso C++ hoje")], "C++").files[0].text).toBe("uso [OUTRO_1] hoje");
  });

  it("não parte palavras com acento", () => {
    expect(hideTerm([file("Joãozinho e João")], "João").files[0].text).toBe(
      "Joãozinho e [OUTRO_1]",
    );
  });

  it("termo que não aparece: nada muda", () => {
    const input = file("Acme");
    const { files, found } = hideTerm([input], "Zeta");
    expect(found).toBe(false);
    expect(files[0]).toBe(input);
  });

  it("termo vazio não faz nada", () => {
    const input = file("Acme");
    expect(hideTerm([input], "   ").files[0]).toBe(input);
  });
});
