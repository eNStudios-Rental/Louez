"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

import { AdvisorLauncher } from "@/components/storefront/advisor/advisor-launcher";
import { useAdvisor } from "@/contexts/advisor-context";
import { useCartDrawer } from "@/contexts/cart-context";

const AdvisorDialog = dynamic(
  () => import("@/components/storefront/advisor/advisor-dialog").then((mod) => mod.AdvisorDialog),
  { ssr: false },
);

const CartDrawer = dynamic(
  () => import("@/components/storefront/cart/cart-drawer").then((mod) => mod.CartDrawer),
  { ssr: false },
);

interface StorefrontOverlaysProps {
  advisorEnabled: boolean;
}

/**
 * Client-only overlays (cart drawer, AI advisor). The lightweight advisor
 * launcher renders on mount, but the drawer and advisor panel chunks are only
 * fetched once the visitor opens them, keeping the heavy dialog/sheet stack
 * off the initial page load.
 */
export const StorefrontOverlays = ({ advisorEnabled }: StorefrontOverlaysProps) => {
  const { isOpen: isCartOpen } = useCartDrawer();
  const { enabled, isOpen: isAdvisorOpen, open: openAdvisor, inlineActive } = useAdvisor();
  const [cartMounted, setCartMounted] = useState(false);
  const [advisorMounted, setAdvisorMounted] = useState(false);

  useEffect(() => {
    if (isCartOpen) setCartMounted(true);
  }, [isCartOpen]);

  useEffect(() => {
    if (isAdvisorOpen) setAdvisorMounted(true);
  }, [isAdvisorOpen]);

  const showAdvisor = advisorEnabled && enabled && !inlineActive;

  return (
    <>
      {isCartOpen || cartMounted ? <CartDrawer /> : null}
      {showAdvisor ? (
        <>
          <AdvisorLauncher isOpen={isAdvisorOpen} onClick={() => openAdvisor()} />
          {isAdvisorOpen || advisorMounted ? <AdvisorDialog /> : null}
        </>
      ) : null}
    </>
  );
};
