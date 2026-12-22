"use client";

import type { PublicEnv } from "@/lib/validators/validator.public-env";

export type PostHogProperties = Record<string, unknown>;

export type PostHogSdk = typeof import("posthog-js").default;

export interface PostHogClient {
  capture(event: string, properties?: PostHogProperties): void;
  identify(distinctId: string, properties?: PostHogProperties): void;
  register(properties: PostHogProperties): void;
  register_for_session(properties: PostHogProperties): void;
  unregister_for_session(property: string): void;
  reset(): void;
  opt_out_capturing(): void;
}

type QueuedOperation = (client: PostHogClient) => void;

const MAX_QUEUED_OPERATIONS = 100;

let initializedClient: PostHogClient | null = null;
let loadPromise: Promise<void> | null = null;
let isDisabled = false;
let queuedOperations: QueuedOperation[] = [];

const runOperation = (operation: QueuedOperation, client: PostHogClient): void => {
  try {
    operation(client);
  } catch {
    // Analytics is best-effort and must never break application flows.
  }
};

const enqueue = (operation: QueuedOperation): void => {
  if (isDisabled) {
    return;
  }

  if (initializedClient) {
    runOperation(operation, initializedClient);
    return;
  }

  if (queuedOperations.length >= MAX_QUEUED_OPERATIONS) {
    queuedOperations.shift();
  }

  queuedOperations.push(operation);
};

/**
 * Loads the PostHog SDK and its surface configuration as an async chunk, then
 * flushes every queued call in order.
 */
export const loadPostHog = (config: PublicEnv): Promise<void> => {
  if (!config.NEXT_PUBLIC_POSTHOG_KEY) {
    isDisabled = true;
    queuedOperations = [];
    return Promise.resolve();
  }

  if (loadPromise) {
    return loadPromise;
  }

  isDisabled = false;
  loadPromise = (async () => {
    try {
      const [posthogModule, posthogClientModule] = await Promise.all([
        import("posthog-js"),
        import("@/lib/posthog-client"),
      ]);
      const client = posthogClientModule.initializePostHog(config, posthogModule.default);

      if (!client) {
        isDisabled = true;
        queuedOperations = [];
        return;
      }

      initializedClient = client;
      const pendingOperations = queuedOperations;
      queuedOperations = [];

      for (const operation of pendingOperations) {
        runOperation(operation, client);
      }
    } catch {
      isDisabled = true;
      queuedOperations = [];
      // PostHog is optional analytics; a failed chunk load must not affect the page.
    }
  })();

  return loadPromise;
};

export const posthog: PostHogClient = {
  capture: (event, properties) => {
    enqueue((client) => client.capture(event, properties));
  },
  identify: (distinctId, properties) => {
    enqueue((client) => client.identify(distinctId, properties));
  },
  register: (properties) => {
    enqueue((client) => client.register(properties));
  },
  register_for_session: (properties) => {
    enqueue((client) => client.register_for_session(properties));
  },
  unregister_for_session: (property) => {
    enqueue((client) => client.unregister_for_session(property));
  },
  reset: () => {
    enqueue((client) => client.reset());
  },
  opt_out_capturing: () => {
    enqueue((client) => client.opt_out_capturing());
  },
};

export const usePostHog = (): PostHogClient => posthog;
