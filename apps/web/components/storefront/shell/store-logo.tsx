"use client";

import Image from "next/image";

import { cn } from "@louez/utils";

import { StorefrontLink } from "@/components/storefront/ui/storefront-link";

interface StoreLogoProps {
  storeName: string;
  logoUrl?: string | null;
  /** Store-relative home href; the marketplace keeps its channel param. */
  href?: string;
  className?: string;
  prefetch?: boolean;
}

/** Logo (or the store name) linking home; 44 px tall so it is a real target. */
export const StoreLogo = ({
  storeName,
  logoUrl,
  href = "/",
  className,
  prefetch,
}: StoreLogoProps) => (
  <StorefrontLink
    href={href}
    prefetch={prefetch}
    aria-label={storeName}
    className={cn(
      "flex min-h-11 min-w-0 items-center gap-2 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      className,
    )}
  >
    {logoUrl ? (
      logoUrl.startsWith("/") && !logoUrl.startsWith("//") ? (
        <Image
          src={logoUrl}
          alt={`${storeName} – Wypożyczalnia sprzętu`}
          width={140}
          height={36}
          sizes="(min-width: 768px) 144px, 128px"
          loading="eager"
          className="h-8 w-auto max-w-32 object-contain md:h-9"
        />
      ) : (
        <img
          src={logoUrl}
          alt={`${storeName} – Wypożyczalnia sprzętu`}
          width={140}
          height={36}
          decoding="async"
          className="h-8 w-auto max-w-32 object-contain md:h-9"
        />
      )
    ) : (
      <span className="truncate text-base font-semibold tracking-tight">{storeName}</span>
    )}
  </StorefrontLink>
);
