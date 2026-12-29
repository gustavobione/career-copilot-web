"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { profileChangedAction } from "@/app/perfil/actions";
import { openProfileDraft } from "@/app/perfil/open-draft";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** One click from the profile to its editor. */
export function EditProfileButton() {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const visible = useRef(false);

  // The screen is kept while hidden: it must not come back with an old failure.
  useLayoutEffect(() => {
    visible.current = true;
    return () => {
      visible.current = false;
      setError("");
    };
  }, []);

  async function edit() {
    setOpening(true);
    setError("");
    const opened = await openProfileDraft();
    setOpening(false);
    if (!opened.ok) {
      if (visible.current) setError(opened.message);
      return;
    }
    // Whoever left meanwhile is not taken back.
    if (visible.current) router.push("/perfil/editar");
    // After the push: it takes this button away, as this screen now has a review to show.
    void profileChangedAction().catch(() => {});
  }

  return (
    <div className="space-y-2">
      <Button onClick={edit} disabled={opening} focusableWhenDisabled className="aria-disabled:opacity-50">
        {opening ? "Abrindo…" : "Editar perfil"}
      </Button>
      {error && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
