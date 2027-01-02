import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "sonner";
import appCss from "../styles.css?url";
import { reportAppError } from "../lib/error-reporting";
import { AppProvider, useApp } from "../lib/store";
import { consumeSignOutRequest } from "../lib/api";
import { AppShell } from "../components/shell/AppShell";
import { ErrorState } from "../components/common/bits";
import { safeRedirect } from "../components/auth/flow";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportAppError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "TaskFlow — Smart Task & Project Management System" },
      {
        name: "description",
        content:
          "TaskFlow is a modern, smart task and project management application built for high-performing teams.",
      },
      { name: "author", content: "TaskFlow Studio" },
      { property: "og:title", content: "TaskFlow — Smart Task & Project Management System" },
      {
        property: "og:description",
        content:
          "TaskFlow is a modern, smart task and project management application built for high-performing teams.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@TaskFlow" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "alternate icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const themeScript = `try{var t=localStorage.getItem("tfp-theme");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/** Routes reachable without a session. */
const publicRoutes = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-otp",
  "/auth/callback",
  "/terms",
  "/privacy",
  "/invite/$token",
]);
/** Routes a signed-in user is sent away from. */
const guestRoutes = new Set(["/login", "/register"]);

function Loading({ full = false }: { full?: boolean }) {
  return (
    <div
      role="status"
      className={`flex items-center justify-center ${full ? "min-h-screen bg-background" : "py-24"}`}
    >
      <Loader2 className="size-6 animate-spin text-brand" aria-hidden />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function RootContent() {
  const router = useRouter();
  // The rendered match (not the pending location), so protected content never flashes.
  const routeId: string = useRouterState({
    select: (s) => s.matches[s.matches.length - 1]?.routeId ?? "__root__",
  });
  const { authStatus, loadError, retry } = useApp();

  const matched = routeId !== "__root__";
  const isPublic = publicRoutes.has(routeId);
  const isGuestOnly = guestRoutes.has(routeId);

  useEffect(() => {
    if (!matched) return;
    const { href, search, pathname } = router.state.location;
    if (authStatus === "signed_in") consumeSignOutRequest();
    if (authStatus === "signed_out" && !isPublic) {
      const redirect = consumeSignOutRequest() ? undefined : safeRedirect(href);
      void router.navigate({
        to: "/login",
        search: redirect ? { redirect } : {},
        replace: true,
      });
    } else if (
      authStatus === "signed_in" &&
      isGuestOnly &&
      guestRoutes.has(pathname.toLowerCase())
    ) {
      // (Skipped when the login page has already navigated on.)
      const { redirect } = search as { redirect?: unknown };
      router.history.replace(safeRedirect(redirect) ?? "/dashboard");
    }
  }, [authStatus, matched, isPublic, isGuestOnly, router]);

  if (!matched) return <Outlet />;
  if (isGuestOnly && authStatus === "signed_in") return <Loading full />;
  if (isPublic) return <Outlet />;
  // Server render and first client render both show the loader, so hydration matches.
  if (authStatus !== "signed_in") return <Loading full />;

  return (
    <AppShell>
      {loadError ? <ErrorState description={loadError} onRetry={retry} /> : <Outlet />}
    </AppShell>
  );
}

function ThemedToaster() {
  const { theme } = useApp();
  return <Toaster richColors position="bottom-right" theme={theme} />;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <RootContent />
        <ThemedToaster />
      </AppProvider>
    </QueryClientProvider>
  );
}
