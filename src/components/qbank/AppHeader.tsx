import { REPLAY_TOUR_EVENT } from "@/components/tour/ProductTour";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  LogOut,
  Smartphone,
  UserRound,
  Crown,
  ShieldCheck,
  Phone,
  Moon,
  Sun,
  Headphones,
  Compass,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { fetchProfile } from "@/lib/profile";
import { isNativeApp } from "@/lib/native-auth";
import { BottomNav } from "@/components/qbank/BottomNav";
import { fetchAccess } from "@/lib/subscriptions";
import { fetchSalesRole } from "@/lib/sales/api";
import { useAppearance } from "@/components/AppearanceProvider";
import { ProControl } from "./ProControl";
import { setAdminView } from "@/lib/admin-mode";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { AmbiencePopover } from "@/components/ambience/AmbiencePopover";
import { FloatingAmbienceWidget } from "@/components/ambience/FloatingAmbienceWidget";

function AppearanceItem() {
  const { appearance, toggle } = useAppearance();
  const dark = appearance === "dark";
  return (
    <DropdownMenuItem onClick={toggle}>
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      {dark ? "Light Mode" : "Dark Mode"}
    </DropdownMenuItem>
  );
}

export function UserAvatar({
  src,
  name,
  size = 36,
}: {
  src?: string | null | undefined;
  name?: string | null | undefined;
  size?: number;
}) {
  const initials = (name || "?")
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return src ? (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
      className="rounded-full object-cover ring-2 ring-accent/60"
    />
  ) : (
    <span
      style={{ width: size, height: size }}
      className="grid place-items-center rounded-full bg-primary font-display text-primary-foreground ring-2 ring-accent/60"
    >
      {initials}
    </span>
  );
}

export const HELP_PHONE_DISPLAY = "+91 63607-59145";
export const HELP_PHONE_TEL = "tel:+916360759145";

function GetHelpItem() {
  return (
    <DropdownMenuItem asChild>
      <a href={HELP_PHONE_TEL} aria-label={`Call help line ${HELP_PHONE_DISPLAY}`}>
        <Phone className="h-4 w-4" /> Get help here
      </a>
    </DropdownMenuItem>
  );
}

/** Clean, uncluttered persistent AppHeader */
export function AppHeader({ onHome, controlCentre = false }: { onHome?: () => void; controlCentre?: boolean }) {
  const { user } = useAuth();
  const [ambienceModalOpen, setAmbienceModalOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const profile = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => (user ? fetchProfile(user.id) : Promise.resolve(null)),
    enabled: !!user,
  });
  const access = useQuery({
    queryKey: ["access", user?.id],
    queryFn: fetchAccess,
    enabled: !!user,
  });
  // Callers and viewers on the sales team get a link to the Sales desk.
  const salesRole = useQuery({
    queryKey: ["sales", "role", user?.id],
    queryFn: () => fetchSalesRole().catch(() => null),
    enabled: !!user && access.isSuccess && !access.data?.admin,
    staleTime: 10 * 60_000,
  });
  const isApp = isNativeApp();
  const name = profile.data?.full_name || user?.email;

  async function signOut() {
    try {
      await supabase.rpc("release_account_device");
    } catch {
      /* still sign out */
    }
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut({ scope: "local" });
    void navigate({ to: "/", replace: true });
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-brand-foreground/15 bg-header pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:py-3">
          {/* Left: Elixir Logo */}
          <Link to="/" onClick={onHome} className="flex min-w-0 items-center gap-2.5">
            <img
              src="/elixir-header-latest.webp"
              alt="Elixir by Nirmaya Care"
              width={725}
              height={187}
              className="h-auto w-36 max-w-full object-contain sm:w-44"
            />
          </Link>

          {/* Right Action Icons: Notification Bell, ProControl (Crown), User Avatar */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {!isApp && !user && (
              <Link
                to="/app"
                aria-label="Get the app"
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-brand-foreground hover:bg-brand-foreground/10"
              >
                <Smartphone className="h-4 w-4" />
                <span className="hidden sm:inline">Get the app</span>
              </Link>
            )}

            {user ? (
              <>
                {!controlCentre && <NotificationBell compact />}
                {!controlCentre && <ProControl compact />}

                <DropdownMenu>
                  <DropdownMenuTrigger
                    data-tour="account"
                    className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring ml-0.5 cursor-pointer"
                    aria-label="Account menu"
                  >
                    <UserAvatar
                      src={
                        profile.data?.avatar_url ??
                        (user.user_metadata?.["avatar_url"] as string | undefined)
                      }
                      name={name}
                      size={34}
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-60">
                    <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                      {name}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {controlCentre && (
                      <DropdownMenuItem
                        className="cc-switch font-semibold text-primary"
                        onClick={() => {
                          setAdminView("app");
                          void navigate({ to: "/" });
                        }}
                      >
                        <Smartphone className="h-4 w-4" /> Switch to the app
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => navigate({ to: "/profile" })}>
                      <UserRound className="h-4 w-4" /> Profile & Settings
                    </DropdownMenuItem>
                    {!isApp && (
                      <DropdownMenuItem onClick={() => navigate({ to: "/plans" })}>
                        <Crown className="h-4 w-4" /> Subscription plans
                      </DropdownMenuItem>
                    )}
                    {access.data?.admin ? (
                      controlCentre ? null : (
                        <DropdownMenuItem
                          className="font-semibold"
                          onClick={() => {
                            setAdminView("control");
                            void navigate({ to: "/admin" });
                          }}
                        >
                          <ShieldCheck className="h-4 w-4 text-accent" /> Switch to Control Centre
                        </DropdownMenuItem>
                      )
                    ) : salesRole.data ? (
                      <DropdownMenuItem onClick={() => navigate({ to: "/admin", search: { tab: "sales_today" } })}>
                        <ShieldCheck className="h-4 w-4 text-accent" /> Sales desk
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem
                      onClick={() => {
                        void navigate({ to: "/" }).then(() =>
                          window.setTimeout(() => window.dispatchEvent(new Event(REPLAY_TOUR_EVENT)), 400),
                        );
                      }}
                    >
                      <Compass className="h-4 w-4" /> Take the app tour
                    </DropdownMenuItem>
                    <GetHelpItem />
                    <AppearanceItem />
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={signOut}
                      className="text-destructive focus:text-destructive"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <Link
                to="/auth"
                className="rounded-md bg-primary px-3 py-1.5 text-xs sm:text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Persistent floating sound controller when ambience is playing */}
      <FloatingAmbienceWidget />

      {/* Quick Ambience Soundscapes Dialog triggered from Menu */}
      {ambienceModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setAmbienceModalOpen(false)}>
          <DialogContent className="max-w-md p-6 bg-[#072a2b] border border-[#0e4547] text-[#f3fbfb] rounded-2xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-display text-[#f3fbfb] flex items-center gap-2">
                <Headphones className="h-5 w-5 text-[#5fcfcb]" /> Apothecary Ambience
              </DialogTitle>
            </DialogHeader>
            <div className="pt-2">
              <AmbiencePopover />
            </div>
          </DialogContent>
        </Dialog>
      )}

      {user && !controlCentre && <BottomNav onHome={onHome} />}
    </>
  );
}
