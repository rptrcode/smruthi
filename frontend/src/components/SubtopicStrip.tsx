import type { ReactNode } from "react";

export function SubtopicStrip({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="mx-auto flex w-full min-w-0 max-w-5xl flex-nowrap items-center gap-1 overflow-x-auto overscroll-x-contain px-3 py-1.5 sm:justify-center sm:gap-2 sm:px-5"
    >
      {children}
    </div>
  );
}
