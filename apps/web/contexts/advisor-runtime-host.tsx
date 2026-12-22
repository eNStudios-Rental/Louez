"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "@ai-sdk/react";
import { useQuery } from "@tanstack/react-query";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls } from "ai";

import type { AdvisorCartSnapshot } from "@louez/validations";

import type { AdvisorRuntimeValue } from "@/contexts/advisor-types";
import { useCartActions, useCartState } from "@/contexts/cart-context";
import { VERIFICATION_KICKOFF_PROMPT, isVerificationKickoff } from "@/lib/ai/advisor/kickoff";
import {
  findCartPeriodConflict,
  parseAdvisorAddToCartInput,
  toAdvisorCartLine,
} from "@/lib/ai/advisor/util.add-to-cart";
import { resolveRequiredAccessories } from "@/lib/ai/advisor/util.resolve-required-accessories";
import { orpcClient } from "@/lib/orpc";
import { storefrontQueries } from "@/lib/queries/storefront.queries";

/** Strict ISO 8601 (with offset) or undefined — never an invalid string. */
const toStrictIso = (value: string | null): string | undefined => {
  if (!value) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
};

/** The `record_qualification` tool answered and validated the conversation. */
const isValidatedQualification = (part: UIMessage["parts"][number]): boolean => {
  if (part.type !== "tool-record_qualification" || part.state !== "output-available") {
    return false;
  }
  const output: unknown = part.output;
  return (
    typeof output === "object" &&
    output !== null &&
    "validated" in output &&
    output.validated === true
  );
};

interface AdvisorRuntimeHostProps {
  storeSlug: string;
  enabled: boolean;
  conversationId: string | null;
  setConversationId: (id: string | null) => void;
  storageRead: boolean;
  notifyValidated: () => void;
  displayName?: string;
  welcomeMessage?: string;
  onRuntimeChange: (runtime: AdvisorRuntimeValue) => void;
}

/**
 * The heavy advisor chat runtime (AI SDK, transport, hydration query, tool
 * execution). Loaded on demand by AdvisorProvider through `next/dynamic` so
 * stores without the advisor never download it, and reports its runtime to the
 * provider so `useAdvisorRuntime()` consumers keep the same API. Renders
 * nothing: it only owns the runtime state and effects.
 */
export const AdvisorRuntimeHost = ({
  storeSlug,
  enabled,
  conversationId,
  setConversationId,
  storageRead,
  notifyValidated,
  displayName,
  welcomeMessage,
  onRuntimeChange,
}: AdvisorRuntimeHostProps) => {
  // Conversation whose transcript is already in `useChat` (fetched, or
  // written locally), so the hydration query does not run for it.
  const [hydratedConversationId, setHydratedConversationId] = useState<string | null>(null);

  const cartState = useCartState();
  const { addItem } = useCartActions();

  // Latest state via refs: the transport body and tool handler run outside the
  // render cycle and must never see stale closures.
  const conversationIdRef = useRef<string | null>(conversationId);
  conversationIdRef.current = conversationId;

  const cartStateRef = useRef(cartState);
  cartStateRef.current = cartState;

  // Capture the conversation id issued by the API on first message.
  const customFetch = useCallback(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await fetch(input, init);
      const newConversationId = res.headers.get("X-Conversation-Id");
      if (newConversationId && newConversationId !== conversationIdRef.current) {
        setConversationId(newConversationId);
      }
      return res;
    },
    [setConversationId],
  );

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/storefront/chat",
        headers: () => ({ "x-store-slug": storeSlug }),
        body: (): { conversationId: string | undefined; cart: AdvisorCartSnapshot } => {
          const currentCart = cartStateRef.current;
          return {
            conversationId: conversationIdRef.current ?? undefined,
            cart: {
              items: currentCart.items.map((item) => ({
                productId: item.productId,
                quantity: item.quantity,
              })),
              // Cart dates come from localStorage — normalize to strict ISO
              // (the API schema requires an offset) and drop invalid values.
              startDate: toStrictIso(currentCart.globalStartDate),
              endDate: toStrictIso(currentCart.globalEndDate),
            },
          };
        },
        fetch: customFetch,
      }),
    [storeSlug, customFetch],
  );

  /**
   * Client-side execution of the advisor's add_to_cart tool. Pricing and
   * availability are resolved server-side through the same endpoint the cart
   * itself uses; the local cart state is only updated on success.
   */
  const handleAddToCart = useCallback(
    async (rawInput: unknown) => {
      const parsed = parseAdvisorAddToCartInput(rawInput);
      if (!parsed.ok) {
        return { success: false as const, reason: parsed.reason };
      }
      const { request } = parsed;
      const currentCart = cartStateRef.current;

      const conflict = findCartPeriodConflict(
        {
          hasItems: currentCart.items.length > 0,
          startDate: currentCart.globalStartDate,
          endDate: currentCart.globalEndDate,
        },
        request,
      );
      if (conflict) {
        return { success: false as const, reason: "date_conflict", ...conflict };
      }

      try {
        const resolved = await orpcClient.storefront.cart.resolve({
          lines: [{ lineId: "advisor-add", ...request }],
        });
        const line = resolved.lines[0];
        if (!line || line.status !== "resolved") {
          return {
            success: false as const,
            reason: line?.status === "unavailable" ? line.reason : "unavailable",
          };
        }

        // Required accessories travel with the product: resolve them through
        // the same endpoint so their price and stock are server-authoritative.
        const requiredAccessories =
          line.requiredAccessories.length > 0
            ? await resolveRequiredAccessories({
                requiredAccessories: line.requiredAccessories,
                parentQuantity: request.quantity,
                startDate: request.startDate,
                endDate: request.endDate,
              })
            : [];

        // The period travels with the line: an empty cart adopts it, a cart
        // with the same period keeps it (the conflict check ran above).
        addItem(toAdvisorCartLine(line, request, requiredAccessories));

        return {
          success: true as const,
          productName: line.productName,
          // addItem merges same-product lines and caps at availability — tell
          // the model so it never overstates what is in the cart.
          requestedQuantity: request.quantity,
          maxAvailableQuantity: line.maxQuantity,
        };
      } catch {
        return { success: false as const, reason: "error" };
      }
    },
    [addItem],
  );

  const { messages, sendMessage, status, setMessages, error, clearError, addToolResult } = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    async onToolCall({ toolCall }) {
      if (toolCall.toolName === "add_to_cart") {
        const output = await handleAddToCart(toolCall.input);
        addToolResult({
          tool: "add_to_cart",
          toolCallId: toolCall.toolCallId,
          output,
        });
      }
    },
  });

  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Rehydrate the thread after a page reload: the conversation id survives in
  // localStorage but useChat state does not. Inert when the advisor is off so
  // a disabled store fires no chat network calls, and skipped when the thread
  // already holds messages (an id issued mid-conversation).
  const needsHydration =
    enabled &&
    storageRead &&
    conversationId !== null &&
    hydratedConversationId !== conversationId &&
    messages.length === 0;

  const storedMessagesQuery = useQuery({
    ...storefrontQueries.advisorMessages(conversationId ?? ""),
    enabled: needsHydration,
    retry: false,
  });

  useEffect(() => {
    if (!needsHydration || conversationId === null) return;

    if (storedMessagesQuery.isSuccess) {
      const stored = storedMessagesQuery.data.messages;
      if (stored.length > 0 && messagesRef.current.length === 0) {
        setMessages(
          stored.map((message) => ({
            id: message.id,
            role: message.role,
            parts: [{ type: "text" as const, text: message.content }],
          })),
        );
      }
      setHydratedConversationId(conversationId);
      return;
    }

    // A stale/unknown id resets to a fresh conversation instead of erroring.
    if (storedMessagesQuery.isError) {
      setConversationId(null);
    }
  }, [
    needsHydration,
    conversationId,
    storedMessagesQuery.isSuccess,
    storedMessagesQuery.isError,
    storedMessagesQuery.data,
    setMessages,
    setConversationId,
  ]);

  const isHydrating = !storageRead || (needsHydration && storedMessagesQuery.isPending);

  // Surface advisor validation to the checkout gate (record_qualification tool
  // output with validated=true). This is the trigger that flips the inline
  // verification panel and the confirm button to the validated state.
  const notifiedValidationsRef = useRef(new Set<string>());
  useEffect(() => {
    for (const message of messages) {
      for (const part of message.parts) {
        if (
          isValidatedQualification(part) &&
          "toolCallId" in part &&
          !notifiedValidationsRef.current.has(part.toolCallId)
        ) {
          notifiedValidationsRef.current.add(part.toolCallId);
          notifyValidated();
        }
      }
    }
  }, [messages, notifyValidated]);

  const isLoading = status === "submitted" || status === "streaming";

  const send = useCallback(
    (text: string) => {
      if (!enabled || !text.trim() || isLoading) return;
      clearError();
      sendMessage({ text: text.trim() });
    },
    [enabled, isLoading, clearError, sendMessage],
  );

  const startVerification = useCallback(() => {
    if (!enabled || isLoading) return;
    // Fire once per conversation: bail only if a kickoff sentinel is already in
    // the thread (fresh, rehydrated, or validated). Prior *browsing* messages
    // must NOT block the verification from starting.
    if (messagesRef.current.some(isVerificationKickoff)) return;
    clearError();
    sendMessage({ text: VERIFICATION_KICKOFF_PROMPT });
  }, [enabled, isLoading, clearError, sendMessage]);

  const restart = useCallback(() => {
    setConversationId(null);
    setHydratedConversationId(null);
    setMessages([]);
    clearError();
  }, [setConversationId, setMessages, clearError]);

  const runtime = useMemo<AdvisorRuntimeValue>(
    () => ({
      messages,
      isLoading,
      isHydrating,
      hasError: Boolean(error),
      errorCode: error?.message?.trim() ?? "",
      send,
      startVerification,
      restart,
      displayName,
      welcomeMessage,
    }),
    [
      messages,
      isLoading,
      isHydrating,
      error,
      send,
      startVerification,
      restart,
      displayName,
      welcomeMessage,
    ],
  );

  useEffect(() => {
    onRuntimeChange(runtime);
  }, [onRuntimeChange, runtime]);

  return null;
};
