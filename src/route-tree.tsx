import {
  createRootRoute,
  createRoute,
  lazyRouteComponent,
  redirect,
} from "@tanstack/react-router"

import { AppRoot, NotFoundPage, RouteErrorPage } from "@/app/root-document"

const rootRoute = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { title: "Ovaal" },
    ],
  }),
  component: AppRoot,
  notFoundComponent: NotFoundPage,
  errorComponent: RouteErrorPage,
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: lazyRouteComponent(() => import("@/pages/Login"), "Login"),
  head: () => ({
    meta: [
      { title: "Sign in | Ovaal" },
      {
        name: "description",
        content: "Sign in to your restaurant workspace.",
      },
    ],
  }),
})

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_app",
  component: lazyRouteComponent(
    () => import("@/components/layout/main-layout"),
    "MainLayout"
  ),
})

const overviewRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/overview",
  component: lazyRouteComponent(() => import("@/pages/Overview"), "Overview"),
  head: () => ({
    meta: [
      { title: "Overview | Ovaal" },
      {
        name: "description",
        content: "Your restaurant's live operations overview.",
      },
    ],
  }),
})

const ordersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/orders",
  validateSearch: (
    search: Record<string, unknown>
  ): { desk?: "status" | "history" } => ({
    ...search,
    desk:
      search.desk === "status" || search.desk === "history"
        ? search.desk
        : undefined,
  }),
  component: lazyRouteComponent(() => import("@/pages/Orders"), "Orders"),
  head: () => ({ meta: [{ title: "Orders | Ovaal" }] }),
})

const performanceRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/performance",
  component: lazyRouteComponent(
    () => import("@/pages/Performance"),
    "Performance"
  ),
  head: () => ({ meta: [{ title: "Performance | Ovaal" }] }),
})

const branchesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/branches",
  component: lazyRouteComponent(() => import("@/pages/Branches"), "Branches"),
  head: () => ({ meta: [{ title: "Branches | Ovaal" }] }),
})

const sharedMenuRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/branches/menu",
  component: lazyRouteComponent(
    () => import("@/pages/SharedMenu"),
    "SharedMenu"
  ),
  head: () => ({ meta: [{ title: "Shared menu | Ovaal" }] }),
})

const branchSalesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/branches/sales",
  component: lazyRouteComponent(
    () => import("@/pages/BranchSales"),
    "BranchSales"
  ),
  head: () => ({ meta: [{ title: "Item sales by branch | Ovaal" }] }),
})

const teamRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/team",
  component: lazyRouteComponent(() => import("@/pages/Team"), "Team"),
  head: () => ({ meta: [{ title: "Team | Ovaal" }] }),
})

const customersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/customers",
  component: lazyRouteComponent(() => import("@/pages/Customers"), "Customers"),
  head: () => ({ meta: [{ title: "Customers | Ovaal" }] }),
})

const offersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/offers",
  component: lazyRouteComponent(() => import("@/pages/Offers"), "OffersPage"),
  head: () => ({ meta: [{ title: "Offers | Ovaal" }] }),
})

const paymentsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/payments",
  component: lazyRouteComponent(() => import("@/pages/Payments"), "Payments"),
  head: () => ({ meta: [{ title: "Payments | Ovaal" }] }),
})

const tablesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/tables",
  component: lazyRouteComponent(() => import("@/pages/Tables"), "Tables"),
  head: () => ({ meta: [{ title: "Tables | Ovaal" }] }),
})

const shiftRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/shift",
  component: lazyRouteComponent(() => import("@/pages/Shift"), "Shift"),
  head: () => ({ meta: [{ title: "Shift & cash | Ovaal" }] }),
})

const menuRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/menu",
  component: lazyRouteComponent(() => import("@/pages/Menu"), "Menu"),
  head: () => ({ meta: [{ title: "Menu | Ovaal" }] }),
})

const taxesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/taxes",
  component: lazyRouteComponent(() => import("@/pages/Taxes"), "Taxes"),
  head: () => ({ meta: [{ title: "Taxes | Ovaal" }] }),
})

const inventoryRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/inventory",
  component: lazyRouteComponent(() => import("@/pages/Inventory"), "Inventory"),
  head: () => ({ meta: [{ title: "Inventory | Ovaal" }] }),
})

const discountsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/discounts",
  component: lazyRouteComponent(() => import("@/pages/Discounts"), "Discounts"),
  head: () => ({ meta: [{ title: "Discounts | Ovaal" }] }),
})

const settingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/settings",
  validateSearch: (search: Record<string, unknown>): { settings?: string } => ({
    ...search,
    settings: typeof search.settings === "string" ? search.settings : undefined,
  }),
  component: lazyRouteComponent(() => import("@/pages/Settings"), "Settings"),
  head: () => ({ meta: [{ title: "Settings | Ovaal" }] }),
})

const legacyDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dashboard",
  beforeLoad: () => {
    throw redirect({ to: "/overview", replace: true })
  },
})

const noIndexMeta = [{ name: "robots", content: "noindex, nofollow" }]

const onboardingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/onboarding",
  component: lazyRouteComponent(
    () => import("@/pages/Onboarding"),
    "Onboarding"
  ),
  head: () => ({
    meta: [
      { title: "Set up your till | Ovaal" },
      {
        name: "description",
        content: "Add your team and opening menu the first time you sign in.",
      },
    ],
  }),
})

const opsLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ops/login",
  component: lazyRouteComponent(() => import("@/pages/OpsLogin"), "OpsLogin"),
  head: () => ({
    meta: [{ title: "Platform admin | Ovaal" }, ...noIndexMeta],
  }),
})

const opsAcceptRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ops/accept",
  component: lazyRouteComponent(() => import("@/pages/OpsAccept"), "OpsAccept"),
  head: () => ({
    meta: [{ title: "Join operations | Platform" }, ...noIndexMeta],
  }),
})

const opsLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_ops",
  component: lazyRouteComponent(() => import("@/pages/Ops"), "Ops"),
})

const opsRestaurantsRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops",
  component: lazyRouteComponent(
    () => import("@/pages/OpsRestaurants"),
    "OpsRestaurants"
  ),
  head: () => ({
    meta: [{ title: "Restaurants | Platform" }, ...noIndexMeta],
  }),
})

const opsOnboardingRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/onboarding",
  component: lazyRouteComponent(
    () => import("@/pages/OpsOnboarding"),
    "OpsOnboarding"
  ),
  head: () => ({
    meta: [{ title: "Onboarding | Platform" }, ...noIndexMeta],
  }),
})

const opsProvisionRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/new",
  component: lazyRouteComponent(
    () => import("@/pages/OpsProvision"),
    "OpsProvision"
  ),
  head: () => ({
    meta: [{ title: "Add restaurant | Platform" }, ...noIndexMeta],
  }),
})

const opsRestaurantDetailRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/restaurants/$restaurantId",
  validateSearch: (
    search: Record<string, unknown>
  ): {
    tab: "general" | "billing" | "payments" | "compliance" | "audit"
  } => ({
    tab:
      search.tab === "billing" ||
      search.tab === "payments" ||
      search.tab === "compliance" ||
      search.tab === "audit"
        ? search.tab
        : "general",
  }),
  component: lazyRouteComponent(
    () => import("@/pages/OpsRestaurant"),
    "OpsRestaurant"
  ),
  head: () => ({ meta: [{ title: "Restaurant | Platform" }, ...noIndexMeta] }),
})

const opsMetricsRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/metrics",
  component: lazyRouteComponent(
    () => import("@/pages/OpsMetrics"),
    "OpsMetrics"
  ),
  head: () => ({
    meta: [{ title: "Metrics | Platform" }, ...noIndexMeta],
  }),
})

const opsSubscriptionsRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/subscriptions",
  component: lazyRouteComponent(
    () => import("@/pages/OpsSubscriptions"),
    "OpsSubscriptions"
  ),
  head: () => ({
    meta: [{ title: "Subscriptions | Platform" }, ...noIndexMeta],
  }),
})

const opsSubscriptionTierRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/subscriptions/$tierId",
  validateSearch: (
    search: Record<string, unknown>
  ): { tab: "analytics" | "renewals" | "restaurants" | "changes" } => ({
    tab:
      search.tab === "renewals" ||
      search.tab === "restaurants" ||
      search.tab === "changes"
        ? search.tab
        : "analytics",
  }),
  component: lazyRouteComponent(
    () => import("@/pages/OpsSubscriptionTier"),
    "OpsSubscriptionTierPage"
  ),
  head: () => ({
    meta: [{ title: "Subscription tier | Platform" }, ...noIndexMeta],
  }),
})

const opsHealthRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/health",
  component: lazyRouteComponent(() => import("@/pages/OpsHealth"), "OpsHealth"),
  head: () => ({
    meta: [{ title: "Pilot health | Platform" }, ...noIndexMeta],
  }),
})

const opsBrandsRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/brands",
  component: lazyRouteComponent(() => import("@/pages/OpsBrands"), "OpsBrands"),
  head: () => ({ meta: [{ title: "Brands | Platform" }, ...noIndexMeta] }),
})

const opsTeamRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/team",
  component: lazyRouteComponent(() => import("@/pages/OpsTeam"), "OpsTeam"),
  head: () => ({ meta: [{ title: "Team | Platform" }, ...noIndexMeta] }),
})

const opsPartnersRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/partners",
  component: lazyRouteComponent(
    () => import("@/pages/OpsPartners"),
    "OpsPartners"
  ),
  head: () => ({
    meta: [{ title: "Partner applications | Platform" }, ...noIndexMeta],
  }),
})

const opsAuditRoute = createRoute({
  getParentRoute: () => opsLayoutRoute,
  path: "/ops/audit",
  component: lazyRouteComponent(() => import("@/pages/OpsAudit"), "OpsAudit"),
  head: () => ({
    meta: [{ title: "Audit log | Platform" }, ...noIndexMeta],
  }),
})

const guestOrderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/r/$slug",
  validateSearch: (
    search: Record<string, unknown>
  ): { t?: string; v?: "tap" } => ({
    t: typeof search.t === "string" && search.t ? search.t : undefined,
    // On links written to NFC tags.
    v: search.v === "tap" ? "tap" : undefined,
  }),
  component: lazyRouteComponent(
    () => import("@/pages/GuestOrder"),
    "GuestOrder"
  ),
  head: () => ({ meta: [{ title: "Order" }, ...noIndexMeta] }),
})

const guestPaidRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/r/$slug/paid",
  validateSearch: (
    search: Record<string, unknown>
  ): { reference?: string } => ({
    reference:
      typeof search.reference === "string" && search.reference
        ? search.reference
        : typeof search.trxref === "string" && search.trxref
          ? search.trxref
          : undefined,
  }),
  component: lazyRouteComponent(() => import("@/pages/GuestPaid"), "GuestPaid"),
  head: () => ({ meta: [{ title: "Payment" }, ...noIndexMeta] }),
})

const hallPaidRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/r/$slug/hall-paid",
  validateSearch: guestPaidRoute.options.validateSearch,
  component: lazyRouteComponent(() => import("@/pages/HallPaid"), "HallPaid"),
  head: () => ({ meta: [{ title: "Payment" }, ...noIndexMeta] }),
})

const guestBillRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/pay",
  // In the search, not the path: analytics never keeps the search.
  validateSearch: (search: Record<string, unknown>): { b?: string } => ({
    b: typeof search.b === "string" && search.b ? search.b : undefined,
  }),
  component: lazyRouteComponent(() => import("@/pages/GuestBill"), "GuestBill"),
  head: () => ({ meta: [{ title: "Bill" }, ...noIndexMeta] }),
})

const guestThanksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/r/$slug/thanks",
  component: lazyRouteComponent(
    () => import("@/pages/GuestThanks"),
    "GuestThanks"
  ),
  head: () => ({ meta: [{ title: "Payment" }, ...noIndexMeta] }),
})

const guestStopOffersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/stop/$token",
  component: lazyRouteComponent(
    () => import("@/pages/GuestStopOffers"),
    "GuestStopOffers"
  ),
  head: () => ({ meta: [{ title: "Stop offers" }, ...noIndexMeta] }),
})

const readyScreenRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ready",
  validateSearch: (search: Record<string, unknown>): { t?: string } => ({
    t: typeof search.t === "string" && search.t ? search.t : undefined,
  }),
  component: lazyRouteComponent(
    () => import("@/pages/ReadyScreen"),
    "ReadyScreen"
  ),
  head: () => ({ meta: [{ title: "Ready to collect" }, ...noIndexMeta] }),
})

export const routeTree = rootRoute.addChildren([
  readyScreenRoute,
  guestOrderRoute,
  guestPaidRoute,
  hallPaidRoute,
  guestBillRoute,
  guestThanksRoute,
  guestStopOffersRoute,
  loginRoute,
  appLayoutRoute.addChildren([
    overviewRoute,
    ordersRoute,
    performanceRoute,
    teamRoute,
    branchesRoute,
    sharedMenuRoute,
    branchSalesRoute,
    customersRoute,
    offersRoute,
    paymentsRoute,
    tablesRoute,
    menuRoute,
    inventoryRoute,
    shiftRoute,
    taxesRoute,
    discountsRoute,
    settingsRoute,
  ]),
  legacyDashboardRoute,
  onboardingRoute,
  opsLoginRoute,
  opsAcceptRoute,
  opsLayoutRoute.addChildren([
    opsRestaurantsRoute,
    opsRestaurantDetailRoute,
    opsOnboardingRoute,
    opsProvisionRoute,
    opsMetricsRoute,
    opsHealthRoute,
    opsTeamRoute,
    opsBrandsRoute,
    opsPartnersRoute,
    opsSubscriptionsRoute,
    opsSubscriptionTierRoute,
    opsAuditRoute,
  ]),
])
