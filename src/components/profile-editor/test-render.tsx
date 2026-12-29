// Renders a piece of the editor over a store, for the specs.
import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createEditorStore, EditorProvider } from "@/components/profile-editor/editor-store";
import { view } from "@/components/profile-editor/test-data";

export function renderEditor(ui: ReactNode, initial = view()) {
  const user = userEvent.setup();
  const store = createEditorStore(initial);
  const result = render(<EditorProvider store={store}>{ui}</EditorProvider>);
  const profile = () => store.get().draft!.profile;
  return { user, store, profile, ...result };
}
