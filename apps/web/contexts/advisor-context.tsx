"use client";

import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import dynamic from "next/dynamic";

import type { AdvisorControlValue, AdvisorIntent, AdvisorRuntimeValue } from "./advisor-types";

export type { AdvisorIntent };

const AdvisorRuntimeHost = dynamic(
  () => import("./advisor-runtime-host").then((mod) => mod.AdvisorRuntimeHost),
  { ssr: false },
);

const AdvisorControlContext = createContext<AdvisorControlValue | undefined>(undefined);
const AdvisorRuntimeContext = createContext<AdvisorRuntimeValue | undefined>(undefined);

const storageKey = (storeSlug: string) => `louez_advisor_${storeSlug}`;

const noop = () => {};

interface AdvisorProviderProps {
  children: ReactNode;
  storeSlug: string;
  enabled: boolean;
  displayName?: string;
  welcomeMessage?: string;
}

/**
 * Owns the advisor's control state and provides both contexts. The chat
 * runtime (AI SDK, transport, hydration query) lives in a lazily loaded host
 * rendered only when the advisor is enabled, so stores without the advisor
 * never download it. Until the host reports its runtime, consumers get an
 * inert runtime whose `isHydrating` is true while enabled — keeping the
 * checkout verification from deciding before rehydration.
 */
export const AdvisorProvider = ({
  children,
  storeSlug,
  enabled,
  displayName,
  welcomeMessage,
}: AdvisorProviderProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [intent, setIntent] = useState<AdvisorIntent>(null);
  const [conversationId, setConversationIdState] = useState<string | null>(null);
  const [validationVersion, setValidationVersion] = useState(0);
  const [inlineActive, setInlineActive] = useState(false);
  // False until localStorage has been read: gates the hydration query and
  // the checkout auto-start so neither races the stored conversation id.
  const [storageRead, setStorageRead] = useState(false);
  // Runtime reported by the lazy host; null until its chunk loads (or when
  // the advisor is disabled).
  const [hostRuntime, setHostRuntime] = useState<AdvisorRuntimeValue | null>(null);

  useEffect(() => {
    try {
      setConversationIdState(localStorage.getItem(storageKey(storeSlug)));
    } catch {
      // Storage unavailable — the conversation just won't persist
    }
    setStorageRead(true);
  }, [storeSlug]);

  // Drop a runtime reported for a previous enabled store; before the host
  // reloads, consumers fall back to the inert runtime.
  useEffect(() => {
    if (!enabled) setHostRuntime(null);
  }, [enabled]);

  const setConversationId = useCallback(
    (id: string | null) => {
      setConversationIdState(id);
      try {
        if (id) {
          localStorage.setItem(storageKey(storeSlug), id);
        } else {
          localStorage.removeItem(storageKey(storeSlug));
        }
      } catch {
        // Storage unavailable — the conversation just won't persist
      }
    },
    [storeSlug],
  );

  const open = useCallback(
    (options?: { intent?: "checkout" }) => {
      if (!enabled) return;
      if (options?.intent) setIntent(options.intent);
      setIsOpen(true);
    },
    [enabled],
  );

  const close = useCallback(() => setIsOpen(false), []);
  const clearIntent = useCallback(() => setIntent(null), []);
  const notifyValidated = useCallback(() => setValidationVersion((version) => version + 1), []);

  const handleRuntimeChange = useCallback((runtime: AdvisorRuntimeValue) => {
    setHostRuntime(runtime);
  }, []);

  const inertRuntime = useMemo<AdvisorRuntimeValue>(
    () => ({
      messages: [],
      isLoading: false,
      isHydrating: enabled,
      hasError: false,
      errorCode: "",
      send: noop,
      startVerification: noop,
      restart: noop,
      displayName,
      welcomeMessage,
    }),
    [enabled, displayName, welcomeMessage],
  );

  const runtime = enabled && hostRuntime !== null ? hostRuntime : inertRuntime;

  const control = useMemo<AdvisorControlValue>(
    () => ({
      enabled,
      isOpen,
      open,
      close,
      intent,
      clearIntent,
      conversationId,
      setConversationId,
      validationVersion,
      notifyValidated,
      inlineActive,
      setInlineActive,
    }),
    [
      enabled,
      isOpen,
      open,
      close,
      intent,
      clearIntent,
      conversationId,
      setConversationId,
      validationVersion,
      notifyValidated,
      inlineActive,
    ],
  );

  return (
    <AdvisorControlContext.Provider value={control}>
      <AdvisorRuntimeContext.Provider value={runtime}>
        {children}
        {enabled ? (
          <AdvisorRuntimeHost
            storeSlug={storeSlug}
            enabled={enabled}
            conversationId={conversationId}
            setConversationId={setConversationId}
            storageRead={storageRead}
            notifyValidated={notifyValidated}
            displayName={displayName}
            welcomeMessage={welcomeMessage}
            onRuntimeChange={handleRuntimeChange}
          />
        ) : null}
      </AdvisorRuntimeContext.Provider>
    </AdvisorControlContext.Provider>
  );
};

export const useAdvisor = (): AdvisorControlValue => {
  const context = useContext(AdvisorControlContext);
  if (context === undefined) {
    throw new Error("useAdvisor must be used within an AdvisorProvider");
  }
  return context;
};

export const useAdvisorRuntime = (): AdvisorRuntimeValue => {
  const context = useContext(AdvisorRuntimeContext);
  if (context === undefined) {
    throw new Error("useAdvisorRuntime must be used within an AdvisorProvider");
  }
  return context;
};
