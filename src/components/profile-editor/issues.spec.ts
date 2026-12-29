import { describe, expect, it } from "vitest";
import { adjustIssues } from "@/components/profile-editor/issues";

const issues = [
  "identity.name",
  "education.0.kind",
  "education.1.start",
  "education.10.start",
  "targets.contracts.0",
].map((path) => ({ path, message: "Preencha este campo." }));
const paths = (list: typeof issues) => list.map((issue) => issue.path);

describe("adjustIssues", () => {
  it("set tira a pendência do caminho e do que está dentro", () => {
    expect(paths(adjustIssues(issues, { type: "set", path: ["identity", "name"], value: "A" }))).not.toContain(
      "identity.name",
    );
    expect(
      paths(adjustIssues(issues, { type: "set", path: ["targets", "contracts"], value: [] })),
    ).not.toContain("targets.contracts.0");
  });

  it("remove tira as do item e puxa as seguintes", () => {
    expect(paths(adjustIssues(issues, { type: "remove", list: ["education"], index: 0 }))).toEqual([
      "identity.name",
      "education.0.start",
      "education.9.start",
      "targets.contracts.0",
    ]);
  });

  it("move troca as duas posições", () => {
    expect(paths(adjustIssues(issues, { type: "move", list: ["education"], index: 1, by: -1 }))).toEqual([
      "identity.name",
      "education.1.kind",
      "education.0.start",
      "education.10.start",
      "targets.contracts.0",
    ]);
  });

  it.each([
    { type: "set", path: ["identity", "phone"], value: "0" },
    { type: "remove", list: ["languages"], index: 0 },
    { type: "move", list: ["languages"], index: 0, by: 1 },
  ] as const)("sem nada a mudar (%o), devolve a mesma lista", (action) => {
    expect(adjustIssues(issues, { ...action } as never)).toBe(issues);
  });

  it("renameSkill tira a do nome; add e dismissNote não mexem", () => {
    const skills = [{ path: "skills.0.name", message: "Preencha este campo." }];
    expect(adjustIssues(skills, { type: "renameSkill", index: 0, name: "Git" })).toEqual([]);
    expect(adjustIssues(issues, { type: "dismissNote", id: "note-1" })).toEqual(issues);
    expect(adjustIssues(issues, { type: "add", list: ["education"], item: {} })).toEqual(issues);
  });
});
