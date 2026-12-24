import { HOME_DESCRIPTION, HOME_TITLE, SITE_NAME, SOCIAL_IMAGE } from "@/lib/seo";
import { ContentProtection } from "@/components/security/ContentProtection";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { AttributionCapture } from "@/components/sales/PlansExtras";
import { Toaster } from "@/components/ui/sonner";
import { OfflineBanner } from "@/components/qbank/OfflineBanner";
import { registerAppServiceWorker } from "@/lib/sw-register";
import { initNativeAuth } from "@/lib/native-auth";
import { startAppUsageTracking } from "@/lib/app-usage";
import { OnboardingGate } from "@/components/qbank/OnboardingGate";
import { FeatureRouteGate } from "@/components/qbank/FeatureGate";
import { AppearanceProvider } from "@/components/AppearanceProvider";
import { DeviceGate } from "@/components/qbank/DeviceGate";
import { LibraryTimerProvider } from "@/contexts/LibraryTimerContext";
import { AlarmCenter } from "@/components/alarms/AlarmCenter";
import { FloatingMiniTimer } from "@/components/library/FloatingMiniTimer";
import { FocusTimerOverlay } from "@/components/library/FocusTimerOverlay";
import { useHardwareVolumeRocker } from "@/lib/volume-rocker";
import { isPublicSeoPath } from "@/lib/public-paths";
import { AnalyticsConsent } from "@/components/AnalyticsConsent";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      {/* React 19 moves these into <head>: keep missing pages out of search results. */}
      <title>Page not found | Elixir</title>
      <meta name="robots" content="noindex, follow" />
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved. These might help:
        </p>
        <nav aria-label="Helpful links" className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-primary">
          <Link to="/neet-pg-question-bank" className="underline-offset-4 hover:underline">NEET PG question bank</Link>
          <Link to="/subjects" className="underline-offset-4 hover:underline">Subjects</Link>
          <Link to="/guide" className="underline-offset-4 hover:underline">How to use Elixir</Link>
          <Link to="/faq" className="underline-offset-4 hover:underline">FAQ</Link>
          <Link to="/blog" className="underline-offset-4 hover:underline">Blog</Link>
          <Link to="/contact" className="underline-offset-4 hover:underline">Contact</Link>
        </nav>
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

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    // After an app update, an old cached screen can ask for files that no longer exist.
    // Reload once to fetch the fresh version instead of showing this error.
    const msg = String((error as Error)?.message ?? error);
    if (/dynamically imported module|Importing a module script|Failed to fetch|Loading chunk|module script/i.test(msg)) {
      const key = "elixir-reloaded-at";
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 30000) { sessionStorage.setItem(key, String(Date.now())); window.location.reload(); }
    }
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
        <p className="mt-3 break-words text-xs text-muted-foreground/80">Error: {String((error as Error)?.message ?? error).slice(0, 200)}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              void router;
              reset();
              window.location.reload();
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
      { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#178C8E" },
      { title: HOME_TITLE },
      { name: "description", content: HOME_DESCRIPTION },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: "en_IN" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: SOCIAL_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Elixir: NEET PG, INI-CET and FMGE question bank" },
      { name: "twitter:image", content: SOCIAL_IMAGE },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", href: "/favicon.png?v=elixir4", type: "image/png", sizes: "64x64" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=elixir" },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,300..800;1,300..800&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400;1,6..72,500&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className="dark">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem("elixir-appearance");var isLight=s==="light";if(isLight){document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";}else{document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}}catch(e){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}})();`,
          }}
        />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: s => s.location.pathname });
  const isPublicLegalPath = ["/privacy", "/terms", "/delete-account", "/contact", "/refund-policy", "/shipping-policy"].includes(pathname.replace(/\/$/, ""));
  // Public information pages (guides, exam and subject pages, blog) hold no paid content, so they render straight away
  // for visitors and search engines instead of waiting behind the sign-in, device and onboarding checks.
  const notFound = useRouterState({ select: s => s.matches.some(m => m.status === "notFound" || (m as { _notFound?: boolean })._notFound === true) });
  const isPublicInfoPath = isPublicSeoPath(pathname) || notFound;
  useHardwareVolumeRocker();
  useEffect(() => {
    void registerAppServiceWorker();
    initNativeAuth();
    startAppUsageTracking();
    // Android app: hide the native logo screen the moment the real page is ready (no white gap).
    (window as unknown as { Capacitor?: { Plugins?: { SplashScreen?: { hide: (o?: object) => Promise<void> } } } }).Capacitor?.Plugins?.SplashScreen?.hide({ fadeOutDuration: 0 }).catch(() => {});
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AppearanceProvider>
        <LibraryTimerProvider>
          {/* Wide screens: soft drifting light and a faint molecular pattern so the page never looks empty. */}
          <div aria-hidden className="app-ambient">
            <span className="app-ambient-orb app-ambient-orb-1" />
            <span className="app-ambient-orb app-ambient-orb-2" />
            <span className="app-ambient-orb app-ambient-orb-3" />
          </div>
          <ContentProtection />
          <OfflineBanner />
          <AttributionCapture />
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          {/* Legal pages must always open without sign-in, onboarding or device checks (Google Play requirement). */}
          {isPublicLegalPath ? <Outlet /> : isPublicInfoPath ? <FeatureRouteGate><Outlet /></FeatureRouteGate> : <DeviceGate><OnboardingGate><FeatureRouteGate><Outlet /></FeatureRouteGate></OnboardingGate></DeviceGate>}
          <AnalyticsConsent />
          <FloatingMiniTimer />
          <FocusTimerOverlay />
          <AlarmCenter />
          <Toaster />
        </LibraryTimerProvider>
      </AppearanceProvider>
    </QueryClientProvider>
  );
}
