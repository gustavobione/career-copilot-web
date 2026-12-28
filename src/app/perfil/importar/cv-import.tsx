"use client";

import { useEffect, useRef } from "react";
import { ChooseStep } from "@/app/perfil/importar/choose-step";
import { ReviewStep } from "@/app/perfil/importar/review-step";
import { SendStep } from "@/app/perfil/importar/send-step";
import { useCvImport, type Step } from "@/app/perfil/importar/use-cv-import";

const TITLES: Record<Step, string> = {
  choose: "Escolher os CVs",
  review: "Conferir o texto",
  send: "Organizar",
};

/** Imports CVs in PDF: choose, check what leaves the PC, send one by one. */
export function CvImport({ hasProfile, hasDraft }: { hasProfile: boolean; hasDraft: boolean }) {
  const state = useCvImport();
  const { step, running } = state;
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const previous = useRef({ step, running });

  // Each step is announced by its heading; a button that goes away must not take
  // the keyboard focus with it.
  useEffect(() => {
    const before = previous.current;
    previous.current = { step, running };
    if (before.step !== step) heading.current?.focus();
    else if (before.running !== running && document.activeElement === document.body) {
      (running ? action : heading).current?.focus();
    }
  }, [step, running]);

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
        <ChooseStep state={state} hasProfile={hasProfile} hasDraft={hasDraft} />
      )}
      {step === "review" && <ReviewStep state={state} />}
      {step === "send" && <SendStep state={state} cancelRef={action} />}
    </div>
  );
}
