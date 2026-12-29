import { CheckGroup } from "@/components/profile-editor/check-group";
import { NumberField } from "@/components/profile-editor/field";
import { TARGET_CONTRACTS, WORK_MODELS } from "@/components/profile-editor/labels";
import { Section } from "@/components/profile-editor/section";
import { TextList } from "@/components/profile-editor/text-list";

export function TargetsSection() {
  return (
    <Section title="O que procuro">
      <TextList path={["targets", "roles"]} label="Cargo" addLabel="Adicionar cargo" />
      <CheckGroup path={["targets", "contracts"]} legend="Contratos" options={TARGET_CONTRACTS} />
      <CheckGroup path={["targets", "workModels"]} legend="Modelos de trabalho" options={WORK_MODELS} />
      <TextList path={["targets", "cities"]} label="Cidade" addLabel="Adicionar cidade" />
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField path={["targets", "salaryMin"]} label="Salário mínimo" />
        <NumberField path={["targets", "salaryTarget"]} label="Salário desejado" />
      </div>
    </Section>
  );
}
