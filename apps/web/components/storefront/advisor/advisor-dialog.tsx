"use client";

import { useAdvisor, useAdvisorRuntime } from "@/contexts/advisor-context";

import { AdvisorPanel } from "./advisor-panel";

/**
 * The advisor conversation panel, loaded on first open. The chat runtime lives
 * in AdvisorProvider and the launcher is rendered separately, so this module
 * only pulls the sheet stack when the visitor asks for it.
 */
export const AdvisorDialog = () => {
  const { isOpen, close, intent, clearIntent, inlineActive } = useAdvisor();
  const { messages, isLoading, hasError, errorCode, send, restart, displayName, welcomeMessage } =
    useAdvisorRuntime();

  if (inlineActive) return null;

  return (
    <AdvisorPanel
      isOpen={isOpen}
      onClose={close}
      displayName={displayName}
      welcomeMessage={welcomeMessage}
      intent={intent}
      onIntentConsumed={clearIntent}
      messages={messages}
      isLoading={isLoading}
      hasError={hasError}
      errorCode={errorCode}
      onSend={send}
      onRestart={restart}
    />
  );
};
