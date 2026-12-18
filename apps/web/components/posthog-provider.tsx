"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

import { usePublicEnv } from "@/components/shared/public-env-provider";
import { usePostHog } from "@/lib/posthog-facade";

type SalesChannel = "marketplace";

interface PostHogProviderProps {
  children: React.ReactNode;
  channel?: SalesChannel;
  user?: {
    id: string;
    email: string;
    name?: string | null;
  };
}

/**
 * Tracks page views on route changes in Next.js App Router.
 * Must be used inside a Suspense boundary.
 */
const PostHogPageView = ({ channel }: { channel?: SalesChannel }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const posthog = usePostHog();

  useEffect(() => {
    if (!pathname) {
      return;
    }

    let url = window.origin + pathname;
    const search = searchParams?.toString();
    if (search) {
      url = `${url}?${search}`;
    }

    posthog.capture("$pageview", {
      $current_url: url,
      ...(channel && { channel }),
    });
  }, [channel, pathname, posthog, searchParams]);

  return null;
};

/**
 * Identifies user in PostHog for attribution and future session replay.
 */
const PostHogIdentify = ({ user }: { user: PostHogProviderProps["user"] }) => {
  const posthog = usePostHog();

  useEffect(() => {
    if (!user) {
      return;
    }

    posthog.identify(user.id, {
      email: user.email,
      name: user.name || undefined,
    });
  }, [posthog, user]);

  return null;
};

/**
 * PostHog analytics provider for client-side tracking.
 *
 * Tracks page views on route changes, identifies signed-in users, and scopes
 * session properties to a sales channel. The root PostHogBootstrap lazily
 * loads the SDK; calls made before it is ready are queued by the facade.
 */
export const PostHogProvider = ({ children, channel, user }: PostHogProviderProps) => {
  const { NEXT_PUBLIC_POSTHOG_KEY: posthogKey } = usePublicEnv();
  const posthog = usePostHog();

  useEffect(() => {
    if (!posthogKey) {
      return;
    }

    if (channel) {
      posthog.register_for_session({ channel });
    } else {
      posthog.unregister_for_session("channel");
    }
  }, [channel, posthog, posthogKey]);

  // Skip rendering analytics tracking if PostHog is not configured
  if (!posthogKey) {
    return <>{children}</>;
  }

  return (
    <>
      <Suspense fallback={null}>
        <PostHogPageView channel={channel} />
      </Suspense>
      {user && <PostHogIdentify user={user} />}
      {children}
    </>
  );
};
