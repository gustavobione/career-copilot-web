import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiOffline } from "@/components/api-offline";

afterEach(cleanup);

describe("ApiOffline", () => {
  it("diz como ligar a API", () => {
    render(<ApiOffline />);
    expect(screen.getByRole("alert").textContent).toBe(
      "A API não está rodando. Inicie com npm run dev no career-copilot-api.",
    );
    expect(screen.getByText("npm run dev").tagName).toBe("CODE");
  });
});
