"use client";

import { type ReactNode, createContext, useContext, useEffect, useState } from "react";
import dynamic from "next/dynamic";

import { type QuickAddFlow, useQuickAddFlow } from "./use-quick-add";

const QuickAddDialog = dynamic(
  () => import("./quick-add-dialog").then((mod) => mod.QuickAddDialog),
  { ssr: false },
);

const QuickAddContext = createContext<QuickAddFlow | null>(null);

/**
 * Holds the one quick add flow of the storefront and draws its dialog,
 * above the grids: a grid may be swapped for its skeleton while the
 * catalog fetches the dates just chosen, and the add must not go with it.
 * The dialog chunk is fetched on the first open, keeping its date picker
 * and carousel off every storefront page's initial load.
 */
export const QuickAddProvider = ({ children }: { children: ReactNode }) => {
  const flow = useQuickAddFlow();
  const isOpen = flow.state !== null;
  const [hasOpened, setHasOpened] = useState(false);

  useEffect(() => {
    if (isOpen) setHasOpened(true);
  }, [isOpen]);

  return (
    <QuickAddContext.Provider value={flow}>
      {children}
      {isOpen || hasOpened ? <QuickAddDialog flow={flow} /> : null}
    </QuickAddContext.Provider>
  );
};

export const useQuickAdd = (): QuickAddFlow => {
  const flow = useContext(QuickAddContext);
  if (!flow) {
    throw new Error("useQuickAdd must be used within a QuickAddProvider");
  }
  return flow;
};
