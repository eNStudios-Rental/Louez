import { dashboardRouter } from "./routers/dashboard";
import { publicRouter } from "./routers/public";
import { storefrontRouter } from "./routers/storefront";

/**
 * Root application router
 * Combines all sub-routers for dashboard and storefront
 */
type AppRouterDefinition = {
  public: typeof publicRouter;
  dashboard: typeof dashboardRouter;
  storefront: typeof storefrontRouter;
};

export const appRouter: AppRouterDefinition = {
  public: publicRouter,
  dashboard: dashboardRouter,
  storefront: storefrontRouter,
};

export type AppRouter = typeof appRouter;
