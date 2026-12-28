import type { ReactNode } from "react";
import type { Screen } from "@/lib/nav";

export function ScreenHeader({
  screen,
  title = screen.label,
  children,
}: {
  screen: Screen;
  title?: string;
  children?: ReactNode;
}) {
  const Icon = screen.icon;
  return (
    <div className="flex items-center gap-3">
      <Icon className="size-6 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}
