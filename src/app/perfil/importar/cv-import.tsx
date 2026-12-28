"use client";

import { useCallback, useEffect, useRef } from "react";
import { ChooseStep } from "@/app/perfil/importar/choose-step";
import { ReviewStep } from "@/app/perfil/importar/review-step";
import { SendStep } from "@/app/perfil/importar/send-step";
import { isConnected } from "@/app/perfil/importar/use-claude-status";
import { useCvImport, type Step } from "@/app/perfil/importar/use-cv-import";
import type { PageDraft } from "@/app/perfil/importar/use-draft-choice";

const TITLES: Record<Step, string> = {
  choose: "Escolher os CVs",
  review: "Conferir o texto",
  send: "Organizar",
};

/** Imports CVs in PDF: choose, check what leaves the PC, send one by one. */
export function CvImport({ page }: { page: PageDraft }) {
  const state = useCvImport(page);
  const { step, running } = state;
  const connected = isConnected(state.claude.status);
  const { asked } = state.claude;
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const focusStep = useCallback(() => heading.current?.focus(), []);
  const previous = useRef({ step, running, connected });

  // Each step is announced by its heading; a button that goes away must not take
  // the keyboard focus with it.
  useEffect(() => {
    const before = previous.current;
    previous.current = { step, running, connected };
    if (before.step !== step) return heading.current?.focus();
    if (document.activeElement !== document.body) return;
    if (before.running !== running) (running ? action : heading).current?.focus();
    // "Tentar de novo" goes away once the Claude answers.
    else if (!before.connected && connected && asked) heading.current?.focus();
  }, [step, running, connected, asked]);

  return (
    <div className="space-y-4">
      <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
        {TITLES[step]}
      </h2>
      {/* Always rendered, so screen readers announce the text when it changes. */}
      <p role="status" className={step === "send" ? "text-muted-foreground" : "sr-only"}>
        {state.announcement}
      </p>
      {step === "choose" && (
        <ChooseStep state={state} hasProfile={page.hasProfile} focusStep={focusStep} />
      )}
      {step === "review" && <ReviewStep state={state} />}
      {step === "send" && <SendStep state={state} cancelRef={action} />}
    </div>
  );
}
