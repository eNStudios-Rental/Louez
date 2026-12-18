"use client";

import { useEffect } from "react";

import { usePublicEnv } from "@/components/shared/public-env-provider";
import { loadPostHog } from "@/lib/posthog-facade";

export const PostHogBootstrap = (): null => {
  const publicEnv = usePublicEnv();

  useEffect(() => {
    // Load PostHog after mount so the SDK and its config stay out of the
    // initial client bundle. Queued analytics calls flush in order once ready.
    void loadPostHog(publicEnv);
  }, [publicEnv]);

  return null;
};
