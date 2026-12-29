import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { Field } from "@/components/profile-editor/field";
import { Item, Section, useRemoval } from "@/components/profile-editor/section";
import { Button } from "@/components/ui/button";

const LINKS = ["identity", "links"];

export function IdentitySection() {
  const { store } = useEditor();
  const links = useSlice((state) => state.draft?.profile.identity.links.length ?? 0);
  const { ref, remove } = useRemoval(LINKS);

  return (
    <Section title="Dados pessoais">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field path={["identity", "name"]} label="Nome" autoComplete="off" />
        <Field path={["identity", "location"]} label="Onde moro" autoComplete="off" />
        <Field path={["identity", "email"]} label="E-mail" type="email" autoComplete="off" />
        <Field path={["identity", "phone"]} label="Telefone" type="tel" autoComplete="off" />
      </div>
      <div ref={ref} className="space-y-3">
        <h3 className="font-medium">Links</h3>
        {Array.from({ length: links }, (_, index) => (
          <Item key={index} list={LINKS} legend={`Link ${index + 1}`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field path={[...LINKS, index, "label"]} label="Nome do link" />
              <Field path={[...LINKS, index, "url"]} label="Endereço" type="url" />
            </div>
            <Button variant="ghost" size="sm" onClick={() => remove(index)}>
              Remover link {index + 1}
            </Button>
          </Item>
        ))}
        <Button
          data-add={LINKS.join(".")}
          variant="outline"
          onClick={() => store.dispatch({ type: "add", list: LINKS, item: { label: "", url: "" } })}
        >
          Adicionar link
        </Button>
      </div>
    </Section>
  );
}
