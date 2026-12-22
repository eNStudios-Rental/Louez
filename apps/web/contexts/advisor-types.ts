import type { UIMessage } from "@ai-sdk/react";

/**
 * Why the widget was opened. 'checkout' surfaces the reservation-validation
 * suggestion chip (required/recommended modes).
 */
export type AdvisorIntent = "checkout" | null;

/**
 * Stable controls + conversation identity. Its value only changes on genuine
 * control-state changes (open/close, conversation id, validation), NOT on every
 * streamed token — so consumers that need only these (the checkout gate, the
 * launcher) never re-render while a reply streams.
 */
export interface AdvisorControlValue {
  /** Whether the advisor is enabled for this store (widget displayed). */
  enabled: boolean;
  isOpen: boolean;
  open: (options?: { intent?: "checkout" }) => void;
  close: () => void;
  intent: AdvisorIntent;
  clearIntent: () => void;
  /** Current conversation id, persisted per store in localStorage. */
  conversationId: string | null;
  setConversationId: (id: string | null) => void;
  /** Bumped when the advisor validates the conversation — checkout refetches. */
  validationVersion: number;
  notifyValidated: () => void;
  /**
   * True while an inline chat surface (the checkout verification panel) is
   * mounted. The floating launcher/panel step aside so exactly one chat
   * surface is ever visible.
   */
  inlineActive: boolean;
  setInlineActive: (active: boolean) => void;
}

/**
 * The live chat runtime. Its value changes on every streamed token, so only
 * the two chat views (floating panel, inline checkout panel) subscribe to it.
 */
export interface AdvisorRuntimeValue {
  messages: UIMessage[];
  isLoading: boolean;
  /** True while the persisted conversation is being rehydrated on load. */
  isHydrating: boolean;
  hasError: boolean;
  errorCode: string;
  send: (text: string) => void;
  /**
   * Auto-start the required-mode checkout verification: sends a hidden kickoff
   * turn so the advisor opens directly on its first verification question. A
   * no-op once the conversation already has messages.
   */
  startVerification: () => void;
  restart: () => void;
  displayName?: string;
  welcomeMessage?: string;
}
