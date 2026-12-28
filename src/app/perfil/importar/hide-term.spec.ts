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
      hidden: [outro(1, "Nimbus"), outro(2, "NIMBUS"), outro(3, "nimbus")],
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
    expect(files[0]).toEqual({
      text: "[OUTRO_1]",
      hidden: [outro(1, "Acme"), outro(2, "acme")],
    });
  });

  it.each([
    ["a palavra da marca", "NOME", "[NOME_1] e o nome", "[NOME_1] e o [OUTRO_1]"],
    ["o número da marca", "1", "[NOME_1] sala 1", "[NOME_1] sala [OUTRO_1]"],
    ["o miolo da marca", "NOME_1", "[NOME_1] NOME_1", "[NOME_1] [OUTRO_1]"],
    ["a marca inteira", "[NOME_1]", "[NOME_1]", "[NOME_1]"],
    ["um trecho com a marca", "Rua [NOME_1]", "Rua [NOME_1]", "Rua [NOME_1]"],
  ])("não mexe dentro de uma marca: %s", (_, term, text, expected) => {
    const { files, found } = hideTerm([file(text)], term);
    expect(files[0].text).toBe(expected);
    expect(found).toBe(text !== expected);
  });

  it("aceita termos com símbolos e nomes quebrados em linhas", () => {
    const { files } = hideTerm([file("C++ (Acme)\nMaria\nExemplo")], "Maria Exemplo");
    expect(files[0].text).toBe("C++ (Acme)\n[OUTRO_1]");
    expect(files[0].hidden).toEqual([outro(1, "Maria\nExemplo"), outro(2, "Maria Exemplo")]);
    expect(hideTerm([file("uso C++ hoje")], "C++").files[0].text).toBe("uso [OUTRO_1] hoje");
  });

  it("não parte palavras com acento", () => {
    expect(hideTerm([file("Joãozinho e João")], "João").files[0].text).toBe(
      "Joãozinho e [OUTRO_1]",
    );
  });

  it("leva o termo à lista de todos os arquivos, mesmo onde não aparece", () => {
    const { files, found } = hideTerm([file("Acme"), file("[OUTRO_2]", [outro(2, "Beta")])], "Acme");
    expect(found).toBe(true);
    expect(files[1]).toEqual({ text: "[OUTRO_2]", hidden: [outro(2, "Beta"), outro(3, "Acme")] });
  });

  it("termo que não aparece em nenhum: o texto fica e ele entra na lista", () => {
    const { files, found } = hideTerm([file("Acme")], "  Zeta   Um ");
    expect(found).toBe(false);
    expect(files[0]).toEqual({ text: "Acme", hidden: [outro(1, "Zeta Um")] });
  });

  it("não repete uma grafia que já está na lista", () => {
    const input = file("Acme", [outro(1, "Zeta")]);
    expect(hideTerm([input], "Zeta").files[0]).toBe(input);
  });

  it("normaliza o termo para NFC", () => {
    const { files } = hideTerm([file("Jos\u00e9")], "Jose\u0301");
    expect(files[0].text).toBe("[OUTRO_1]");
    expect(files[0].hidden).toEqual([outro(1, "Jos\u00e9")]);
  });

  it("não termina antes de um acento solto", () => {
    expect(hideTerm([file("Jose\u0301 e Jose")], "Jose").files[0].text).toBe(
      "Jose\u0301 e [OUTRO_1]",
    );
  });

  it("termo vazio não faz nada", () => {
    const input = file("Acme");
    expect(hideTerm([input], "   ").files[0]).toBe(input);
  });
});
