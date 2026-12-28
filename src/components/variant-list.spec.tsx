import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { VariantList } from "@/components/variant-list";
import type { Variant } from "@/lib/api/client";

const variants: Variant[] = [
  { id: "qa-pt", name: "QA", lang: "pt-BR" },
  { id: "front-en", name: "Front", lang: "en" },
];

afterEach(cleanup);

describe("VariantList", () => {
  it("renderiza um item por variante com o link do PDF", () => {
    render(<VariantList variants={variants} apiUrl="http://api.test" />);

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole("heading", { name: "QA" })).toBeInTheDocument();
    expect(within(items[0]).getByText("PT")).toBeInTheDocument();
    expect(within(items[1]).getByText("EN")).toBeInTheDocument();

    const pdf = within(items[0]).getByRole("link", { name: /^Abrir PDF/ });
    expect(pdf).toHaveAttribute("href", "http://api.test/resumes/variants/qa-pt/pdf");
    const html = within(items[1]).getByRole("link", { name: /^Ver HTML/ });
    expect(html).toHaveAttribute("href", "http://api.test/resumes/variants/front-en/html");
    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveAttribute("target", "_blank");
    }
  });

  it("o nome acessível de cada link diz a variante e que abre em nova aba", () => {
    render(<VariantList variants={variants} apiUrl="http://api.test" />);

    for (const name of [
      "Abrir PDF de QA, em nova aba",
      "Ver HTML de QA, em nova aba",
      "Abrir PDF de Front, em nova aba",
      "Ver HTML de Front, em nova aba",
    ]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });

  it("o idioma do selo vem da tag, para qualquer idioma", () => {
    render(
      // The API only sends "pt-BR" and "en" today.
      <VariantList
        variants={[{ id: "a", name: "A", lang: "es-419" as Variant["lang"] }]}
        apiUrl="http://api.test"
      />,
    );
    expect(screen.getByText("ES")).toBeInTheDocument();
  });
});
