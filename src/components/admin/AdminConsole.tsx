import { useState, useDeferredValue, useEffect, useMemo } from "react";
import type { CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAdminSeen, useUnreadCounts, unreadSince, isSeenKey, SEEN_KEYS, type SeenKey } from "@/lib/admin-seen";
import { adminReleaseDevice } from "@/lib/device-access";
import { setAdminView } from "@/lib/admin-mode";
import {
  Search,
  RefreshCw,
  ShieldCheck,
  Phone,
  Pencil,
  Plus,
  Check,
  X,
  Users,
  Route,
  SlidersHorizontal,
  Crown,
  Ticket,
  BookOpen,
  History,
  Bell,
  Trash2,
  AlertTriangle,
  Sparkles,
  Download,
  GraduationCap,
  Activity,
  Menu,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  FileText,
  BadgeAlert,
  ArrowLeft,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  allPlans,
  consoleUsers,
  studentDetail,
  allocateCustom,
  allocateTrial,
  stageLabel,
  type Plan,
  type Subscription,
} from "@/lib/admin";
import { fetchFeatures } from "@/lib/features";
import {
  fetchPayments,
  fetchCoupons,
  saveCoupon,
  money,
  dateLabel,
  allocationEnd,
  fetchPlanSubjects,
} from "@/lib/subscriptions";
import { fetchDecks } from "@/lib/qbank";
import { subjectLabel, compareSubjects } from "@/lib/subjects";
import { todayKey } from "@/lib/daily";
import { TRIAL_PRESETS, trialEnd, trialSchema } from "@/lib/trials";
import { downloadColorCodedExcelReport, downloadExcelReport } from "@/lib/excel-export";
import { cn } from "@/lib/utils";

import { Trials, TrialEngagement } from "./Trials";
import { AdminNotifications } from "./AdminNotifications";
import { ElixirAINotesAdmin } from "./ElixirAINotesAdmin";
import { AdminQuestionReports } from "./AdminQuestionReports";
import { AdminUserReports } from "./AdminUserReports";
import { StudentProgressTracker } from "./StudentProgressTracker";
import { TrafficAnalytics } from "./TrafficAnalytics";
import { PhoneCall, LayoutDashboard, KanbanSquare, Hourglass, CreditCard, MessageSquareQuote, BarChart3, BadgePercent, Settings2, ListChecks, ScanSearch } from "lucide-react";
import type { SalesRole } from "@/lib/sales/types";
import { SalesToday } from "./sales/SalesToday";
import { SalesLeads } from "./sales/SalesLeads";
import { SalesDesk, SalesBoard } from "./sales/SalesDesk";
import { SalesTrials, SalesRecovery } from "./sales/SalesTrials";
import { SalesReports } from "./sales/SalesReports";
import { SalesOffers } from "./sales/SalesOffers";
import { SalesScripts } from "./sales/SalesScripts";
import { SalesSettings } from "./sales/SalesSettings";
import { StudentSearch } from "./sales/StudentSearch";
import { SalesFilterBar } from "./sales/SalesFilters";
import { FavoritesPanel } from "./sales/Favorites";
import { AdminQuestionHealth } from "./AdminQuestionHealth";

export const SALES_TABS = ["sales_today", "sales_desk", "sales_leads", "sales_board", "sales_trials", "sales_recovery", "sales_scripts", "sales_reports", "sales_offers", "sales_settings"] as const;

type Target = {
  user: string;
  name: string;
  plan: string;
  amount: number;
  months: number;
  request?: string;
  subscription?: Subscription;
};

// Navigation menu groups matching a modern WordPress-like admin dashboard
interface MenuItem {
  key: string;
  label: string;
  icon: typeof Route;
  badgeCount?: number | undefined;
}

interface MenuGroup {
  title: string;
  items: MenuItem[];
}

function useAdminAction() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    run: async (fn: () => Promise<unknown>, message: string) => {
      setBusy(true);
      try {
        await fn();
        toast.success(message);
        await qc.invalidateQueries({
          predicate: (q) =>
            ["admin", "features", "plans", "plan-subjects", "access", "decks"].includes(
              String(q.queryKey[0])
            ),
        });
        return true;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save this change");
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}

function LoadState({
  pending,
  error,
  empty,
}: {
  pending: boolean;
  error: unknown;
  empty?: boolean;
}) {
  return pending ? (
    <p className="py-8 text-center text-muted-foreground">Loading records…</p>
  ) : error ? (
    <p role="alert" className="py-8 text-center text-destructive">
      Couldn't load these records. Refresh to try again.
    </p>
  ) : empty ? (
    <p className="py-8 text-center text-muted-foreground">No records found.</p>
  ) : null;
}

function PageButtons({
  offset,
  count,
  size,
  change,
}: {
  offset: number;
  count: number;
  size: number;
  change: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={offset === 0}
        onClick={() => change(Math.max(0, offset - size))}
      >
        Previous
      </Button>
      <span className="text-xs text-muted-foreground">
        {count ? `${offset + 1}–${offset + count}` : "0"}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={count < size}
        onClick={() => change(offset + size)}
      >
        Next
      </Button>
    </div>
  );
}

export function AdminConsole({ salesRole = "admin", initialTab }: { salesRole?: SalesRole; initialTab?: string | undefined } = {}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const isAdmin = salesRole === "admin";
  const allowed = (key: string) => isAdmin || ((SALES_TABS as readonly string[]).includes(key) && !(salesRole === "caller" && ["sales_offers", "sales_settings", "sales_reports"].includes(key)) && !(salesRole === "viewer" && ["sales_desk", "sales_settings", "sales_scripts"].includes(key)));
  const fallback = isAdmin ? "sales_today" : salesRole === "viewer" ? "sales_reports" : "sales_today";
  const [tab, setTabState] = useState(initialTab && allowed(initialTab) ? initialTab : fallback);
  useEffect(() => {
    if (initialTab && allowed(initialTab)) setTabState(initialTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTab]);
  const setTab = (key: string) => {
    setTabState(key);
    void navigate({ to: "/admin", search: { tab: key }, replace: true });
  };
  const [target, setTarget] = useState<Target | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshAll = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      window.dispatchEvent(new Event("elixir-admin-refresh"));
      await qc.invalidateQueries({ refetchType: "active" });
      const failed = qc.getQueryCache().findAll({ type: "active" }).some((q) => q.state.status === "error");
      if (failed) toast.error("Some records couldn't be refreshed. Check your connection and try again.");
      else toast.success("Records refreshed");
    } catch {
      toast.error("Couldn't refresh records. Check your connection and try again.");
    } finally {
      setRefreshing(false);
    }
  };

  const plans = useQuery({ queryKey: ["admin", "plans"], queryFn: allPlans, enabled: isAdmin });

  // Update badges: new activity on each page since the admin last pressed "Mark as read" there.
  const seen = useAdminSeen(true);
  const seenKeys = useMemo(() => SEEN_KEYS.filter((k) => allowed(k)), [salesRole]); // eslint-disable-line react-hooks/exhaustive-deps
  const unread = useUnreadCounts(seen.seen, seen.ready, seenKeys);
  const badge = (key: SeenKey) => unread.data?.[key];
  const markRead = (key: SeenKey) =>
    seen.markRead.mutate(key, {
      onSuccess: () => toast.success("Marked as read"),
      onError: () => toast.error("Couldn't mark as read. Please try again."),
    });
  const readBar = (key: SeenKey) => (
    <MarkReadBar count={badge(key) ?? 0} onMarkRead={() => markRead(key)} busy={seen.markRead.isPending && seen.markRead.variables === key} />
  );

  function allocate(
    user: string,
    name: string,
    plan = "panacea",
    amount = 0,
    months = 12,
    request?: string
  ) {
    setTarget({ user, name, plan, amount, months, ...(request ? { request } : {}) });
  }

  // Grouped Menu structure with badges in front of items
  const salesGroup: MenuGroup = {
    title: "Sales desk",
    items: [
      { key: "sales_today", label: "Today", icon: LayoutDashboard },
      { key: "sales_desk", label: "Call Desk", icon: PhoneCall },
      { key: "sales_leads", label: "Leads", icon: ListChecks },
      { key: "sales_board", label: "Call board", icon: KanbanSquare },
      { key: "sales_trials", label: "Trial Desk", icon: Hourglass },
      { key: "sales_recovery", label: "Checkout recovery", icon: CreditCard },
      { key: "sales_scripts", label: "Scripts & templates", icon: MessageSquareQuote },
      { key: "sales_reports", label: "Sales reports", icon: BarChart3 },
      { key: "sales_offers", label: "Offers & pricing", icon: BadgePercent },
      { key: "sales_settings", label: "Sales settings", icon: Settings2 },
    ].filter((i) => allowed(i.key)),
  };
  const allGroups: MenuGroup[] = [
    salesGroup,
    {
      title: "Commerce & Sales",
      items: [
        {
          key: "journeys",
          label: "Purchase progress",
          icon: Route,
          badgeCount: badge("journeys"),
        },
        { key: "analytics", label: "Traffic & Analytics", icon: Activity },
        {
          key: "trials",
          label: "Trials",
          icon: Crown,
          badgeCount: badge("trials"),
        },
        {
          key: "payments",
          label: "Payment requests",
          icon: Check,
          badgeCount: badge("payments"),
        },
        { key: "access", label: "Subscriptions", icon: Crown, badgeCount: badge("access") },
      ],
    },
    {
      title: "Students & Learning",
      items: [
        { key: "students", label: "Student directory", icon: Users, badgeCount: badge("students") },
        { key: "progress_tracker", label: "Student Progress Tracker", icon: GraduationCap },
        { key: "notifications", label: "Notifications & Alerts", icon: Bell },
        {
          key: "user_reports",
          label: "Chat reports",
          icon: ShieldAlert,
          badgeCount: badge("user_reports"),
        },
      ],
    },
    {
      title: "Content & Curriculum",
      items: [
        { key: "content", label: "Q-bank content", icon: BookOpen },
        { key: "question_health", label: "Question health", icon: ScanSearch },
        {
          key: "reports",
          label: "Question reports",
          icon: AlertTriangle,
          badgeCount: badge("reports"),
        },
        { key: "plans", label: "Plans & pricing", icon: Crown },
        { key: "features", label: "Feature settings", icon: SlidersHorizontal },
        { key: "coupons", label: "Discount coupons", icon: Ticket },
        { key: "elixir_ai", label: "Elixir AI (Beta) notes", icon: Sparkles },
      ],
    },
    {
      title: "System",
      items: [{ key: "audit", label: "Change history", icon: History, badgeCount: badge("audit") }],
    },
  ];
  // Every page with an update feed shows its unread count in the menu.
  const menuGroups = (isAdmin ? allGroups : [salesGroup]).map((g) => ({
    ...g,
    items: g.items.map((i) => (isSeenKey(i.key) ? { ...i, badgeCount: badge(i.key) } : i)),
  }));

  const currentItemLabel =
    menuGroups.flatMap((g) => g.items).find((i) => i.key === tab)?.label || "Administration";

  // Sidebar Component for WordPress styling
  const SidebarContent = () => (
    <aside className="flex h-full w-full flex-col bg-[#072a2b] text-[#f3fbfb]">
      {/* Brand & WordPress style header */}
      <div className="flex items-center justify-between border-b border-[#0e4547] p-4">
        <div className="flex items-center gap-2.5">
          <div className="cc-logo flex h-8 w-8 items-center justify-center rounded-lg bg-[#5fcfcb] text-[#072a2b] font-bold shadow-xs">
            E
          </div>
          <div>
            <h2 className="font-display font-semibold text-sm leading-tight text-[#f3fbfb]">
              Elixir Control
            </h2>
            <p className="text-[10px] text-[#5fcfcb] font-mono">v2.4 Admin Suite</p>
          </div>
        </div>
        <Link
          to="/"
          onClick={() => setAdminView("app")}
          className="rounded p-1.5 text-xs text-[#f3fbfb]/70 hover:bg-[#0e4547] hover:text-[#5fcfcb] transition-colors"
          title="Switch to the app"
        >
          <ExternalLink className="h-4 w-4" />
        </Link>
      </div>

      {/* Menu Categories */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {menuGroups.map((group, gi) => (
          <div key={group.title} className="space-y-1 cc-nav-group" style={{ "--g": gi } as CSSProperties}>
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#5fcfcb]/80">
              {group.title}
            </p>
            <div className="space-y-0.5 pt-1">
              {group.items.map((item, ii) => {
                const active = tab === item.key;
                const count = item.badgeCount ?? 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    style={{ "--i": gi * 4 + ii } as CSSProperties}
                    data-active={active || undefined}
                    onClick={() => {
                      setTab(item.key);
                      setMobileNavOpen(false);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={cn(
                      "cc-nav-item group relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-all cursor-pointer",
                      active
                        ? "bg-[#0e4547] text-[#f3fbfb] shadow-xs font-semibold ring-1 ring-[#5fcfcb]/40"
                        : "text-[#f3fbfb]/80 hover:bg-[#0e4547]/50 hover:text-[#f3fbfb]"
                    )}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      {/* Notice: Badge written in front of the item as requested */}
                      {count > 0 && (
                        <span className="cc-badge inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white shadow-xs">
                          {count}
                        </span>
                      )}
                      <item.icon
                        className={cn(
                          "cc-nav-icon h-4 w-4 shrink-0 transition-colors",
                          active ? "text-[#5fcfcb]" : "text-[#f3fbfb]/60 group-hover:text-[#f3fbfb]"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {active && <ChevronRight className="h-3.5 w-3.5 text-[#5fcfcb] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Footer */}
      <div className="border-t border-[#0e4547] p-3 text-[11px] text-[#f3fbfb]/60 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> {isAdmin ? "Admin Secured" : salesRole === "caller" ? "Sales caller" : "Sales viewer"}
        </span>
        <button
          type="button"
          onClick={() => void refreshAll()}
          disabled={refreshing}
          className="hover:text-[#5fcfcb] transition-colors disabled:opacity-60"
          title="Refresh database records"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
        </button>
      </div>
    </aside>
  );

  return (
    <div className="cc-root relative min-h-screen bg-background flex flex-col md:flex-row">
      <div aria-hidden className="cc-aurora pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <span className="cc-blob cc-blob-a" />
        <span className="cc-blob cc-blob-b" />
        <span className="cc-blob cc-blob-c" />
      </div>
      {/* Desktop WordPress Sidebar */}
      <div className="cc-sidebar relative z-10 hidden md:block w-64 shrink-0 border-r border-[#0e4547] bg-[#072a2b] sticky top-0 h-screen">
        <SidebarContent />
      </div>

      {/* Mobile Header with Hamburger Trigger */}
      <div className="cc-mobilebar md:hidden sticky top-0 z-40 flex items-center justify-between border-b bg-[#072a2b] px-4 py-3 text-[#f3fbfb]">
        <div className="flex items-center gap-2.5">
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-[#f3fbfb] hover:bg-[#0e4547] h-8 w-8"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-72 bg-[#072a2b] border-r border-[#0e4547]">
              <SidebarContent />
            </SheetContent>
          </Sheet>
          <span className="font-display font-semibold text-sm">Control Centre</span>
        </div>

        <span key={currentItemLabel} className="cc-crumb text-xs font-semibold px-2 py-0.5 rounded bg-[#0e4547] text-[#5fcfcb]">
          {currentItemLabel}
        </span>
      </div>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Top Breadcrumb Bar */}
        <div className="cc-topbar flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link to="/" onClick={() => setAdminView("app")} className="hover:text-primary transition-colors flex items-center gap-1">
              <ArrowLeft className="h-3 w-3" /> App
            </Link>
            <span>/</span>
            <span>Control centre</span>
            <span>/</span>
            <span key={currentItemLabel} className="cc-crumb font-semibold text-foreground">{currentItemLabel}</span>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refreshAll()}
              disabled={refreshing}
              className="gap-1.5 h-8 text-xs font-medium"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              Refresh Data
            </Button>
          </div>
        </div>

        <div key={tab} className="cc-panel space-y-6">
        {/* Student search on every Sales desk page */}
        {(SALES_TABS as readonly string[]).includes(tab) && <StudentSearch role={salesRole} />}
        {(SALES_TABS as readonly string[]).includes(tab) && !["sales_scripts", "sales_settings"].includes(tab) && <SalesFilterBar />}
        {["sales_desk", "sales_leads", "sales_board"].includes(tab) && <FavoritesPanel role={salesRole} />}

        {/* Dynamic Section Content */}
        {tab === "sales_today" && <SalesToday role={salesRole} onOpenDesk={() => setTab(salesRole === "viewer" ? "sales_leads" : "sales_desk")} />}
        {tab === "sales_desk" && <SalesDesk role={salesRole} />}
        {tab === "sales_leads" && <SalesLeads role={salesRole} />}
        {tab === "sales_board" && <SalesBoard role={salesRole} />}
        {tab === "sales_trials" && <SalesTrials role={salesRole} onRequests={() => setTab(isAdmin ? "trials" : "sales_trials")} />}
        {tab === "sales_recovery" && <SalesRecovery role={salesRole} />}
        {tab === "sales_scripts" && <SalesScripts role={salesRole} />}
        {tab === "sales_reports" && <SalesReports role={salesRole} />}
        {tab === "sales_offers" && <SalesOffers role={salesRole} />}
        {tab === "sales_settings" && <SalesSettings role={salesRole} />}
        {isSeenKey(tab) && tab !== "journeys" && readBar(tab)}
        {!isAdmin ? null : <>
        {tab === "journeys" && <Students journeys onDetail={setDetail} onAllocate={allocate} newCount={badge("journeys") ?? 0} seenAt={seen.seen.journeys ?? null} onMarkRead={() => markRead("journeys")} markingRead={seen.markRead.isPending && seen.markRead.variables === "journeys"} />}
        {tab === "analytics" && <TrafficAnalytics />}
        {tab === "students" && <><Students onDetail={setDetail} onAllocate={allocate} /></>}
        {tab === "progress_tracker" && (
          <StudentProgressTracker onDetail={setDetail} onAllocate={allocate} />
        )}
        {tab === "notifications" && <AdminNotifications onDetail={setDetail} />}
        {tab === "trials" && <><Trials onDetail={setDetail} /></>}
        {tab === "payments" && <><Payments onAllocate={allocate} onDetail={setDetail} /></>}
        {tab === "access" && (
          <Access
            onEdit={(s) =>
              setTarget({
                user: s.user_id,
                name: s.user_id,
                plan: s.plan_id,
                amount: s.amount_paid_paise ?? 0,
                months: Math.max(
                  1,
                  Math.round((Date.parse(s.ends_at) - Date.parse(s.starts_at)) / (30.4375 * 86400000))
                ),
                subscription: s,
              })
            }
            onDetail={setDetail}
          />
        )}
        {tab === "plans" && <Plans />}
        {tab === "features" && <Features />}
        {tab === "content" && <Content />}
        {tab === "question_health" && <AdminQuestionHealth />}
        {tab === "reports" && <><AdminQuestionReports /></>}
        {tab === "user_reports" && <><AdminUserReports /></>}
        {tab === "coupons" && <Coupons />}
        {tab === "elixir_ai" && <ElixirAINotesAdmin />}
        {tab === "audit" && <><Audit /></>}
        </>}
        </div>
      </main>

      {/* Target Subscription Allocation Modal */}
      {target && (
        <Allocation target={target} plans={plans.data ?? []} onClose={() => setTarget(null)} />
      )}

      {/* Student Deep Detail Modal */}
      {detail && (
        <StudentDetail
          id={detail}
          onClose={() => setDetail(null)}
          onAllocate={(id, name) => {
            setDetail(null);
            allocate(id, name);
          }}
        />
      )}
    </div>
  );
}

/** Students & Purchase Progress with Scroll-To-Bottom Color Coded Excel Export */
function Students({
  journeys = false,
  onDetail,
  onAllocate,
  newCount = 0,
  seenAt = null,
  onMarkRead,
  markingRead = false,
}: {
  journeys?: boolean;
  onDetail: (id: string) => void;
  onAllocate: (id: string, name: string) => void;
  newCount?: number;
  seenAt?: string | null;
  onMarkRead?: () => void;
  markingRead?: boolean;
}) {
  const since = Date.parse(unreadSince(seenAt));
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search);
  const [offset, setOffset] = useState(0);
  const rows = useQuery({
    queryKey: ["admin", "users", term, offset, journeys],
    queryFn: () => consoleUsers(term, offset, journeys),
    refetchInterval: journeys ? 30000 : false,
  });

  const students = rows.data ?? [];

  // Color-coded priority Excel generator
  const handleExport = () => {
    if (!students.length) return;

    if (journeys) {
      // Purchase Progress: Red for failures/cancelled/pending; Yellow for opened/page; Green for plans viewed
      const columns = [
        { key: "name", label: "Student Name", width: 22 },
        { key: "email", label: "Email Address", width: 26 },
        { key: "phone", label: "Phone", width: 16 },
        { key: "college", label: "College / State", width: 24 },
        { key: "stage", label: "Latest Purchase Stage", width: 22 },
        { key: "plan", label: "Plan & Duration", width: 18 },
        { key: "payment_status", label: "Payment Status", width: 18 },
        { key: "platform", label: "Device Platform", width: 14 },
        { key: "stage_at", label: "Stage Timestamp", width: 22 },
        { key: "priority", label: "Sales Outreach Priority", width: 26 },
      ];

      const exportRows = students.map((s) => {
        const stage = s.latest_stage || "";
        let priority = "🟢 Low / Normal (Browsed Plans)";
        if (
          ["payment_failed", "verification_pending", "payment_cancelled", "payment_page"].includes(
            stage
          )
        ) {
          priority = "🔴 High Priority (Payment Friction - Approach First)";
        } else if (["payment_opened", "coupon_page"].includes(stage)) {
          priority = "🟡 Medium Priority (High Buying Intent - Follow Up)";
        }

        return {
          name: s.full_name || "Doctor",
          email: s.email,
          phone: s.phone || "—",
          college: s.college || "—",
          stage: stageLabel(s.latest_stage),
          plan: s.plan_id ? `${s.plan_id} (${s.months || 12}m)` : "No plan selected",
          payment_status: s.payment_status || "None",
          platform: s.platform || "web",
          stage_at: s.stage_at ? new Date(s.stage_at).toLocaleString("en-IN") : "—",
          priority,
        };
      });

      downloadColorCodedExcelReport(
        `elixir-purchase-progress-${new Date().toISOString().slice(0, 10)}`,
        "Elixir Purchase Progress & Sales Pipeline",
        columns,
        exportRows,
        (r) => (r.priority.includes("🔴") ? "high" : r.priority.includes("🟡") ? "medium" : "low")
      );
    } else {
      // Student Directory: Red for Unsubscribed (high conversion potential); Green for Subscribed
      const columns = [
        { key: "name", label: "Student Name", width: 22 },
        { key: "email", label: "Email Address", width: 26 },
        { key: "phone", label: "Phone", width: 16 },
        { key: "college", label: "Medical College", width: 24 },
        { key: "study_year", label: "Academic Year", width: 18 },
        { key: "plan", label: "Current Subscription", width: 20 },
        { key: "priority", label: "Subscription Status", width: 24 },
      ];

      const exportRows = students.map((s) => {
        const isSubscribed = !!s.plan_id;
        const priority = !isSubscribed
          ? "🔴 High - Unsubscribed (Approach for Subscription)"
          : "🟢 Subscribed Doctor";

        return {
          name: s.full_name || "Doctor",
          email: s.email,
          phone: s.phone || "—",
          college: s.college || "—",
          study_year: s.study_year || "—",
          plan: s.plan_id || "Unsubscribed",
          priority,
        };
      });

      downloadColorCodedExcelReport(
        `elixir-students-directory-${new Date().toISOString().slice(0, 10)}`,
        "Elixir Doctors & Student Directory",
        columns,
        exportRows,
        (r) => (r.priority.includes("🔴") ? "high" : "low")
      );
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl text-primary font-display">
            {journeys ? "Purchase Progress Pipeline" : "Student Directory"}
          </h2>
          {journeys && (
            <p className="mt-1 text-sm text-muted-foreground">
              Real-time funnel stages. Reach out promptly to students with payment friction to rescue sales.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {journeys && onMarkRead && (
            <Button
              onClick={onMarkRead}
              variant="outline"
              disabled={markingRead || newCount === 0}
              className="gap-2 border-primary/20 text-primary font-medium"
            >
              <Check className="h-4 w-4" />
              {newCount > 0 ? `Mark ${newCount} as read` : "All caught up"}
            </Button>
          )}
          <Button
            onClick={handleExport}
            variant="outline"
            disabled={!students.length}
            className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export Excel (.xlsx)
          </Button>
        </div>
      </div>

      <div className="flex max-w-xl items-center gap-2 rounded-lg border bg-card px-3 py-1 shadow-xs">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" />
        <Input
          aria-label="Search students"
          placeholder="Search by name, email, phone or college..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOffset(0);
          }}
          className="border-0 shadow-none focus-visible:ring-0 text-sm"
        />
      </div>

      <LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} />

      {!!rows.data?.length && (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b bg-muted/60 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-14 px-4 py-3.5">S.No.</th>
                <th className="px-4 py-3.5">Doctor / Student</th>
                <th className="px-4 py-3.5">Course / College</th>
                {journeys ? (
                  <>
                    <th className="px-4 py-3.5">Purchase Stage</th>
                    <th className="px-4 py-3.5">Selected Plan</th>
                    <th className="px-4 py-3.5">Lead Priority</th>
                  </>
                ) : (
                  <>
                    <th className="px-4 py-3.5">Contact Phone</th>
                    <th className="px-4 py-3.5">Status</th>
                  </>
                )}
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.data.map((s, idx) => {
                const stage = s.latest_stage || "";
                const isUrgent = [
                  "payment_failed",
                  "verification_pending",
                  "payment_cancelled",
                  "payment_page",
                ].includes(stage);
                const isWarm = ["payment_opened", "coupon_page"].includes(stage);

                return (
                  <tr key={s.user_id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-4 align-top tabular-nums text-muted-foreground">{offset + idx + 1}</td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        {s.phone && (
                          <a
                            href={`tel:${s.phone.replace(/[^+\d]/g, "")}`}
                            aria-label={`Call ${s.full_name || s.email}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <p className="font-semibold text-primary">{s.full_name || "Doctor"}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                    </td>

                    <td className="max-w-64 px-4">
                      <p className="font-medium text-foreground">{s.study_year || "Not supplied"}</p>
                      <p className="text-xs text-muted-foreground">{s.college || "—"}</p>
                    </td>

                    {journeys ? (
                      <>
                        <td className="px-4">
                          <p className="font-medium">
                            {stageLabel(s.latest_stage)}
                            {newCount > 0 && s.stage_at && Date.parse(s.stage_at) > since && (
                              <span className="ml-2 inline-flex items-center rounded-full bg-rose-500/15 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-400">
                                New
                              </span>
                            )}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {s.stage_at ? new Date(s.stage_at).toLocaleString("en-IN") : "—"} ·{" "}
                            {s.platform}
                          </p>
                        </td>

                        <td className="px-4 capitalize">
                          {s.plan_id || "No plan selected"}
                          {s.months ? ` · ${s.months}m` : ""}
                          <p className="text-xs text-muted-foreground">
                            Payment: {s.payment_status || "No request"}
                          </p>
                        </td>

                        <td className="px-4">
                          {isUrgent ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-300/40">
                              🔴 Approach First
                            </span>
                          ) : isWarm ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-300/40">
                              🟡 Follow Up
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs text-muted-foreground bg-muted">
                              🟢 Standard
                            </span>
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4">{s.phone || "—"}</td>
                        <td className="px-4">
                          {!s.plan_id ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300/40">
                              🔴 Unsubscribed
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                              🟢 Subscribed
                            </span>
                          )}
                        </td>
                      </>
                    )}

                    <td className="px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => onDetail(s.user_id)}>
                          View student
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          aria-label={`Allocate access to ${s.full_name || s.email}`}
                          onClick={() => onAllocate(s.user_id, s.email)}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                        {s.phone && (
                          <Button size="icon" variant="outline" asChild>
                            <a
                              aria-label={`Call ${s.full_name || s.email}`}
                              href={`tel:${s.phone}`}
                            >
                              <Phone className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Bottom Export & Pagination Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t pt-4">
        <PageButtons
          offset={offset}
          count={rows.data?.length ?? 0}
          size={50}
          change={setOffset}
        />

        {/* Scroll to bottom Excel Download */}
        <Button
          onClick={handleExport}
          disabled={!students.length}
          className="gap-2 bg-[#072a2b] text-[#f3fbfb] hover:bg-[#0e4547] font-semibold"
        >
          <Download className="h-4 w-4 text-[#5fcfcb]" />
          Download Excel Spreadsheet (.xlsx)
        </Button>
      </div>
    </section>
  );
}

function StudentDetail({
  id,
  onClose,
  onAllocate,
}: {
  id: string;
  onClose: () => void;
  onAllocate: (id: string, name: string) => void;
}) {
  const row = useQuery({ queryKey: ["admin", "detail", id], queryFn: () => studentDetail(id) });
  const [releasing, setReleasing] = useState<string | null>(null);
  const a = useAdminAction();
  const qc = useQueryClient();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const studentName = row.data?.profile.full_name || row.data?.email || "Student";

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-account", {
        body: { target_user_id: id },
      });
      if (error) throw new Error(error.message || "Failed to delete account");
      if (data?.error) throw new Error(data.error);

      toast.success(`Account for ${studentName} was permanently deleted`);
      setDeleteDialogOpen(false);
      onClose();
      await qc.invalidateQueries({ queryKey: ["admin", "users"] });
    } catch (err: any) {
      toast.error(err.message || "Could not delete user account");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-2xl text-primary font-display">Student record</DialogTitle>
            <DialogDescription>{row.data?.email || "Contact and study history"}</DialogDescription>
          </DialogHeader>
          <LoadState pending={row.isPending} error={row.error} />
          {row.data && (
            <>
              <StudentForm
                data={row.data}
                busy={a.busy || deleting}
                save={(d) =>
                  void a.run(async () => {
                    const { error } = await supabase.rpc("admin_save_student", {
                      _user: id,
                      _name: d.name,
                      _phone: d.phone,
                      _year: d.year,
                      _college: d.college,
                    });
                    if (error) throw error;
                  }, "Student details saved")
                }
              />
              <dl className="grid grid-cols-3 gap-4 border-y py-4 text-sm">
                {[
                  ["Questions attempted", row.data.attempts],
                  ["Correct answers", row.data.correct],
                  ["Bookmarks", row.data.bookmarks],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="mt-1 text-xl font-semibold text-primary">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted-foreground">
                Joined {dateLabel(row.data.profile.created_at)} ·{" "}
                {row.data.profile.college_state || "State not supplied"} · Admission{" "}
                {row.data.profile.admission_year || "—"}
              </p>
              <Button onClick={() => onAllocate(id, row.data?.email ?? id)}>
                <Plus />
                Allocate subscription
              </Button>
              <h3 className="font-semibold text-primary">Subscriptions</h3>
              {row.data.subscriptions.length ? (
                row.data.subscriptions.map((s, idx) => (
                  <p className="text-sm" key={s.id}>
                    {idx + 1}. {s.plan_id} · {dateLabel(s.starts_at)} → {dateLabel(s.ends_at)} ·{" "}
                    {s.amount_paid_paise === null
                      ? "Amount not recorded"
                      : s.amount_paid_paise === 0
                      ? "Free allocation"
                      : money(s.amount_paid_paise)}
                    {s.revoked ? " · Revoked" : ""}
                  </p>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No subscriptions</p>
              )}
              <TrialEngagement user={id} />
              <h3 className="font-semibold text-primary">Payments</h3>
              {row.data.payments.map((p, idx) => (
                <p key={p.id} className="text-sm">
                  {idx + 1}. {p.plan_id} · {money(p.total_paise)} · {p.status} · {dateLabel(p.created_at)}
                </p>
              ))}
              <h3 className="font-semibold text-primary">
                Active devices <span className="text-xs font-normal text-muted-foreground">({row.data.devices.length} of 2)</span>
              </h3>
              {row.data.devices.length ? (
                row.data.devices.map((d, i) => (
                  <div key={d.session_id ?? i} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <p>
                      {i + 1}. {d.device_name}
                      <span className="block text-xs text-muted-foreground">
                        Last used {new Date(d.updated_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                        {d.created_at ? ` · Signed in ${new Date(d.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}` : ""}
                      </span>
                    </p>
                    {d.session_id && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        disabled={releasing === d.session_id}
                        onClick={() => {
                          if (!d.session_id || !window.confirm(`Sign ${d.device_name} out? The student will need to sign in again on it.`)) return;
                          const session = d.session_id;
                          setReleasing(session);
                          adminReleaseDevice(id, session)
                            .then(() => {
                              toast.success("Device signed out");
                              return qc.invalidateQueries({ queryKey: ["admin", "detail", id] });
                            })
                            .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't sign the device out"))
                            .finally(() => setReleasing(null));
                        }}
                      >
                        Sign out device
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No devices signed in</p>
              )}
              <h3 className="font-semibold text-primary">Purchase timeline</h3>
              <div className="divide-y">
                {row.data.journey.length ? (
                  row.data.journey.map((j, idx) => (
                    <div key={j.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                      <span>
                        {idx + 1}. {stageLabel(j.stage)} · {j.plan_id || "Plans"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(j.created_at).toLocaleString()} · {j.platform}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No purchase activity recorded yet.</p>
                )}
              </div>

              {/* Danger Zone: Admin-only Account Deletion */}
              <div className="mt-8 rounded-xl border border-destructive/40 bg-destructive/5 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-semibold text-destructive text-sm flex items-center gap-1.5">
                      <Trash2 className="h-4 w-4" /> Danger Zone: Delete Student Account
                    </h4>
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                      Permanently delete this user from auth, profiles, test attempts, study sessions, and buddy connections.
                    </p>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={a.busy || deleting}
                    onClick={() => setDeleteDialogOpen(true)}
                    className="shrink-0 gap-1.5"
                  >
                    <Trash2 className="h-4 w-4" /> Delete user account
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog for Permanent User Deletion */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Permanently Delete User Account?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2 text-xs text-muted-foreground">
              <p>
                Are you sure you want to permanently delete the account for{" "}
                <strong className="text-foreground">{studentName}</strong> ({row.data?.email || id})?
              </p>
              <p className="text-destructive font-medium">
                This will delete their auth credentials, study history, subscriptions, and all related database records. This action cannot be reversed.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteAccount();
              }}
            >
              {deleting ? "Deleting…" : "Yes, permanently delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function StudentForm({
  data,
  busy,
  save,
}: {
  data: Awaited<ReturnType<typeof studentDetail>>;
  busy: boolean;
  save: (d: { name: string; phone: string; year: string; college: string }) => void;
}) {
  const [form, setForm] = useState({
    name: data.profile.full_name ?? "",
    phone: data.profile.phone ?? "",
    year: data.profile.study_year ?? "",
    college: data.profile.college ?? "",
  });
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save(form);
      }}
    >
      {(
        [
          ["name", "Name"],
          ["phone", "Phone (with country code)"],
          ["college", "College"],
        ] as const
      ).map(([k, label]) => (
        <div key={k}>
          <Label htmlFor={`student-${k}`}>{label}</Label>
          <Input
            id={`student-${k}`}
            className="mt-2"
            maxLength={150}
            value={form[k]}
            onChange={(e) => setForm({ ...form, [k]: e.target.value })}
          />
        </div>
      ))}
      <div>
        <Label htmlFor="student-year">Course / year</Label>
        <select
          id="student-year"
          className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm"
          value={form.year}
          onChange={(e) => setForm({ ...form, year: e.target.value })}
        >
          {[
            "",
            "MBBS - First year",
            "MBBS - Second year",
            "MBBS - Third year",
            "MBBS - Fourth year",
            "Housemanship/Internship",
            "Post MBBS",
          ].map((v) => (
            <option value={v} key={v}>
              {v || "Not supplied"}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Student-locked details can be corrected here. Every change is recorded.
      </p>
      <Button type="submit" className="sm:col-span-2" disabled={busy}>
        <Check />
        Save student details
      </Button>
    </form>
  );
}

function Payments({
  onAllocate,
  onDetail,
}: {
  onAllocate: (
    user: string,
    name: string,
    plan: string,
    amount: number,
    months: number,
    request: string
  ) => void;
  onDetail: (id: string) => void;
}) {
  const rows = useQuery({
    queryKey: ["admin", "payments"],
    queryFn: fetchPayments,
    refetchInterval: 30000,
  });
  const a = useAdminAction();

  const handleExport = () => {
    if (!rows.data?.length) return;
    const columns = [
      { key: "user_id", label: "User ID", width: 22 },
      { key: "plan_id", label: "Plan", width: 16 },
      { key: "months", label: "Months", width: 12 },
      { key: "amount", label: "Amount (₹)", width: 14 },
      { key: "payment_reference", label: "Payment Reference", width: 24 },
      { key: "status", label: "Status", width: 14 },
      { key: "created_at", label: "Requested At", width: 22 },
      { key: "priority", label: "Approval Priority", width: 20 },
    ];

    const exportRows = rows.data.map((p) => ({
      ...p,
      amount: (p.total_paise / 100).toFixed(2),
      created_at: new Date(p.created_at).toLocaleString("en-IN"),
      priority:
        p.status === "pending"
          ? "🔴 Urgent (Pending Verification)"
          : p.status === "approved"
          ? "🟢 Approved"
          : "⚪ Rejected",
    }));

    downloadColorCodedExcelReport(
      `elixir-payments-${new Date().toISOString().slice(0, 10)}`,
      "Elixir Payment Requests & Settlements",
      columns,
      exportRows,
      (r) => (r.priority.includes("🔴") ? "high" : "low")
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl text-primary font-display">Payment requests</h2>
        <Button
          onClick={handleExport}
          variant="outline"
          disabled={!rows.data?.length}
          className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          Export Payments (.xlsx)
        </Button>
      </div>

      <LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} />

      <div className="divide-y border-y rounded-xl bg-card">
        {rows.data?.map((p, idx) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <span className="mr-2 tabular-nums text-muted-foreground">{idx + 1}.</span>
              <Button
                className="h-auto p-0 font-mono text-xs"
                variant="link"
                onClick={() => onDetail(p.user_id)}
              >
                View student · {p.user_id.slice(0, 8)}
              </Button>
              <p className="font-semibold capitalize text-primary">
                {p.plan_id} · {p.months} months · {money(p.total_paise)}
              </p>
              <p className="break-all text-xs text-muted-foreground">
                {p.payment_reference} · {dateLabel(p.created_at)} · {p.status}
              </p>
            </div>
            {p.status === "pending" && (
              <div className="flex gap-2">
                <Button
                  disabled={a.busy}
                  onClick={() =>
                    onAllocate(p.user_id, p.user_id, p.plan_id, p.total_paise, p.months, p.id)
                  }
                >
                  <Check />
                  Review & approve
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={a.busy}
                  aria-label="Reject payment"
                  onClick={() =>
                    void a.run(async () => {
                      const { error } = await supabase.rpc("reject_payment", { _request: p.id });
                      if (error) throw error;
                    }, "Payment rejected")
                  }
                >
                  <X />
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Bottom Export Bar */}
      <div className="flex items-center justify-between border-t pt-4">
        <p className="text-xs text-muted-foreground">
          Showing latest 100 requests. Full per-student records are available in Students.
        </p>
        <Button
          onClick={handleExport}
          disabled={!rows.data?.length}
          className="gap-2 bg-[#072a2b] text-[#f3fbfb] hover:bg-[#0e4547] font-semibold"
        >
          <Download className="h-4 w-4 text-[#5fcfcb]" />
          Download Payments Excel (.xlsx)
        </Button>
      </div>
    </section>
  );
}

function Access({
  onEdit,
  onDetail,
}: {
  onEdit: (s: Subscription) => void;
  onDetail: (id: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  const a = useAdminAction();
  const rows = useQuery({
    queryKey: ["admin", "access", offset],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("*")
        .order("created_at", { ascending: false })
        .range(offset, offset + 49);
      if (error) throw error;
      return data ?? [];
    },
  });

  const handleExport = () => {
    if (!rows.data?.length) return;
    const columns = [
      { key: "user_id", label: "User ID", width: 22 },
      { key: "plan_id", label: "Plan", width: 16 },
      { key: "amount", label: "Amount (₹)", width: 14 },
      { key: "starts_at", label: "Starts At", width: 16 },
      { key: "ends_at", label: "Ends At", width: 16 },
      { key: "status", label: "Subscription Status", width: 18 },
      { key: "allocation_note", label: "Admin Note", width: 26 },
    ];

    const exportRows = rows.data.map((s) => {
      const expired = Date.parse(s.ends_at) < Date.now();
      const status = s.revoked
        ? "🔴 Revoked"
        : expired
        ? "🟡 Expired"
        : "🟢 Active";

      return {
        ...s,
        amount: s.amount_paid_paise ? (s.amount_paid_paise / 100).toFixed(2) : "0",
        starts_at: dateLabel(s.starts_at),
        ends_at: dateLabel(s.ends_at),
        status,
      };
    });

    downloadColorCodedExcelReport(
      `elixir-subscriptions-${new Date().toISOString().slice(0, 10)}`,
      "Elixir Subscription Allocations",
      columns,
      exportRows,
      (r) => (r.status.includes("🔴") ? "high" : r.status.includes("🟡") ? "medium" : "low")
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl text-primary font-display">Subscription allocations</h2>
        <Button
          onClick={handleExport}
          variant="outline"
          disabled={!rows.data?.length}
          className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          Export Subscriptions (.xlsx)
        </Button>
      </div>

      <LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} />

      <div className="divide-y border-y rounded-xl bg-card">
        {rows.data?.map((s, idx) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <span className="mr-2 tabular-nums text-muted-foreground">{offset + idx + 1}.</span>
              <Button
                variant="link"
                className="h-auto p-0 font-mono text-xs"
                onClick={() => onDetail(s.user_id)}
              >
                View student · {s.user_id.slice(0, 8)}
              </Button>
              <p className="font-semibold capitalize text-primary">
                {s.plan_id} ·{" "}
                {s.amount_paid_paise === null
                  ? "Amount not recorded"
                  : s.amount_paid_paise === 0
                  ? "Free allocation"
                  : money(s.amount_paid_paise)}
              </p>
              <p className="text-sm text-muted-foreground">
                {dateLabel(s.starts_at)} → {dateLabel(s.ends_at)}
                {s.revoked
                  ? " · Revoked"
                  : Date.parse(s.ends_at) < Date.now()
                  ? " · Expired"
                  : " · Active"}
              </p>
              <p className="text-xs text-muted-foreground">{s.allocation_note}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => onEdit(s)}>
                <Pencil className="h-3.5 w-3.5 mr-1" />
                Edit
              </Button>
              {!s.revoked && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={a.busy}
                  onClick={() =>
                    void a.run(async () => {
                      const { error } = await supabase.rpc("revoke_subscription", { _id: s.id });
                      if (error) throw error;
                    }, "Access revoked")
                  }
                >
                  Revoke
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t pt-4">
        <PageButtons
          offset={offset}
          count={rows.data?.length ?? 0}
          size={50}
          change={setOffset}
        />
        <Button
          onClick={handleExport}
          disabled={!rows.data?.length}
          className="gap-2 bg-[#072a2b] text-[#f3fbfb] hover:bg-[#0e4547] font-semibold"
        >
          <Download className="h-4 w-4 text-[#5fcfcb]" />
          Download Subscriptions Excel (.xlsx)
        </Button>
      </div>
    </section>
  );
}

function Allocation({
  target,
  plans,
  onClose,
}: {
  target: Target;
  plans: Plan[];
  onClose: () => void;
}) {
  const [plan, setPlan] = useState(target.plan);
  const [months, setMonths] = useState(Math.min(36, target.months));
  const [start, setStart] = useState(target.subscription?.starts_at.slice(0, 10) ?? todayKey());
  const [amount, setAmount] = useState(String(target.amount / 100));
  const [note, setNote] = useState(target.subscription?.allocation_note ?? "");
  const [revoked, setRevoked] = useState(target.subscription?.revoked ?? false);
  const a = useAdminAction();
  const [trial, setTrial] = useState(target.subscription?.is_trial ?? false);
  const [days, setDays] = useState(
    target.subscription?.is_trial
      ? Math.round(
          (Date.parse(target.subscription.ends_at) - Date.parse(target.subscription.starts_at)) /
            86400000
        )
      : 14
  );

  async function save() {
    const paise = Math.round(Number(amount) * 100);
    const ok = await a.run(async () => {
      if (trial) {
        await allocateTrial(
          { user: target.user, plan, days, start, note: note.replace(/^Trial · /, "") },
          target.subscription?.id
        );
      } else if (target.subscription) {
        const { error } = await supabase.rpc("admin_update_access", {
          _id: target.subscription.id,
          _start: start,
          _months: months,
          _amount: paise,
          _note: note,
          _revoked: revoked,
        });
        if (error) throw error;
      } else {
        await allocateCustom(
          { user: target.user, plan, months, start, amount: paise, note },
          target.request
        );
      }
    }, target.subscription ? "Subscription updated" : "Subscription allocated");
    if (ok) onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-2xl text-primary font-display">
            {target.subscription ? "Edit subscription" : "Allocate subscription"}
          </DialogTitle>
          <DialogDescription className="break-all">{target.name}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="access-plan">Plan</Label>
            <select
              id="access-plan"
              className="mt-2 h-10 w-full rounded-md border bg-background px-3"
              disabled={!!target.request || !!target.subscription}
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {!p.enabled ? " (hidden)" : ""}
                </option>
              ))}
            </select>
          </div>

          {!target.request &&
            (!target.subscription || target.subscription.allocation_note.startsWith("Trial · ")) && (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={!trial ? "default" : "outline"}
                  size="sm"
                  disabled={!!target.subscription}
                  onClick={() => setTrial(false)}
                >
                  Standard Subscription
                </Button>
                <Button
                  type="button"
                  variant={trial ? "default" : "outline"}
                  size="sm"
                  onClick={() => setTrial(true)}
                >
                  Free Trial
                </Button>
              </div>
            )}

          {trial ? (
            <div>
              <Label htmlFor="trial-days">Trial duration (days)</Label>
              <div className="my-3 flex flex-wrap gap-2">
                {TRIAL_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    variant={days === preset ? "default" : "outline"}
                    size="sm"
                    onClick={() => setDays(preset)}
                  >
                    {preset} days
                  </Button>
                ))}
              </div>
              <Input
                id="trial-days"
                type="number"
                min={1}
                max={3650}
                step={1}
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              />
            </div>
          ) : (
            <div>
              <Label>Duration · {months} months</Label>
              <Slider
                className="my-4"
                aria-label="Subscription months"
                min={1}
                max={36}
                step={1}
                value={[months]}
                onValueChange={(v) => setMonths(v[0] ?? 1)}
              />
              <Input
                aria-label="Months"
                min={1}
                max={36}
                type="number"
                value={months}
                onChange={(e) => setMonths(Math.min(36, Math.max(1, Number(e.target.value))))}
              />
            </div>
          )}

          <div>
            <Label htmlFor="access-start">Start date</Label>
            <Input
              id="access-start"
              className="mt-2"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>

          {!trial && (
            <div>
              <Label htmlFor="access-amount">Recorded payment amount (₹)</Label>
              <Input
                id="access-amount"
                className="mt-2"
                type="number"
                min={0}
                step="0.01"
                disabled={!!target.request}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                {target.request
                  ? "Amount matches the payment request. Verify receipt before approving."
                  : "Set ₹0 for free access. This records an allocation; it does not collect a payment."}
              </p>
              {!target.request && (
                <Button variant="link" className="h-auto px-0" onClick={() => setAmount("0")}>
                  Make this free
                </Button>
              )}
            </div>
          )}

          <div>
            <Label htmlFor="access-note">Internal note</Label>
            <Textarea
              id="access-note"
              className="mt-2"
              maxLength={trial ? 480 : 500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {target.subscription && !trial && (
            <div className="flex items-center justify-between">
              <Label htmlFor="access-revoked">Access revoked</Label>
              <Switch
                id="access-revoked"
                checked={revoked}
                onCheckedChange={setRevoked}
              />
            </div>
          )}

          {start && (
            <p className="text-sm font-medium text-primary">
              {dateLabel(start)} →{" "}
              {dateLabel(
                trial
                  ? trialEnd(
                      start,
                      Number.isInteger(days) && days >= 1 && days <= 3650 ? days : 7
                    )
                  : allocationEnd(start, months)
              )}
            </p>
          )}

          <Button
            className="w-full"
            disabled={
              a.busy ||
              !start ||
              (trial
                ? !trialSchema.safeParse({
                    user: target.user,
                    plan,
                    days,
                    start,
                    note: note.replace(/^Trial · /, ""),
                  }).success
                : amount === "" || Number(amount) < 0)
            }
            onClick={() => void save()}
          >
            <Check className="mr-1.5 h-4 w-4" />
            {a.busy
              ? "Saving…"
              : target.request
              ? "Verify payment & approve"
              : trial
              ? "Save trial"
              : "Save allocation"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Features() {
  const rows = useQuery({ queryKey: ["features"], queryFn: fetchFeatures });
  const a = useAdminAction();
  return (
    <section className="space-y-4">
      <h2 className="text-2xl text-primary font-display">Feature availability</h2>
      <p className="text-sm text-muted-foreground">
        Changes apply to students on the app and website. Administrators retain access.
      </p>
      <LoadState pending={rows.isPending} error={rows.error} />
      <div className="grid gap-x-8 sm:grid-cols-2 rounded-xl border bg-card p-4">
        {rows.data?.map((f, idx) => (
          <div key={f.key} className="flex items-center justify-between gap-4 border-b py-4">
            <div>
              <Label htmlFor={`feature-${f.key}`} className="text-base text-primary">
                {idx + 1}. {f.label}
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                {f.enabled ? "Enabled for students" : "Disabled for students"}
              </p>
            </div>
            <Switch
              id={`feature-${f.key}`}
              checked={f.enabled}
              disabled={a.busy}
              onCheckedChange={(enabled) =>
                void a.run(
                  async () => {
                    const { error } = await supabase
                      .from("feature_settings")
                      .update({ enabled })
                      .eq("key", f.key);
                    if (error) throw error;
                  },
                  `${f.label} ${enabled ? "enabled" : "disabled"}`
                )
              }
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function Plans() {
  const rows = useQuery({ queryKey: ["admin", "plans"], queryFn: allPlans });
  const [editing, setEditing] = useState<Plan | null>(null);
  return (
    <section className="space-y-4">
      <h2 className="text-2xl text-primary font-display">Plans & pricing</h2>
      <LoadState pending={rows.isPending} error={rows.error} />
      <div className="divide-y border-y rounded-xl bg-card">
        {rows.data?.map((p, idx) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <h3 className="font-semibold text-primary">
                {idx + 1}. {p.name} · {p.enabled ? "Visible" : "Hidden"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {money(p.price_year)} / year · {money(p.price_two_year)} / 2 years ·{" "}
                {money(p.price_three_year ?? 0)} / 3 years
              </p>
              <p className="mt-1 max-w-xl text-xs text-muted-foreground">{p.description}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditing(p)}>
              <Pencil className="h-3.5 w-3.5 mr-1" />
              Edit plan
            </Button>
          </div>
        ))}
      </div>
      {editing && <PlanEditor plan={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function PlanEditor({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const coverage = useQuery({ queryKey: ["plan-subjects"], queryFn: fetchPlanSubjects });
  const decks = useQuery({ queryKey: ["decks"], queryFn: fetchDecks });
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description);
  const [year, setYear] = useState(String(plan.price_year / 100));
  const [two, setTwo] = useState(String(plan.price_two_year / 100));
  const [original, setOriginal] = useState(
    String((plan.original_price_year ?? plan.price_year) / 100)
  );
  const [originalTwo, setOriginalTwo] = useState(
    String((plan.original_price_two_year ?? plan.price_two_year) / 100)
  );
  const [enabled, setEnabled] = useState(plan.enabled);
  const [subjects, setSubjects] = useState<string[] | null>(null);
  const a = useAdminAction();
  const [perks, setPerks] = useState(plan.perks.join("\n"));
  const [three, setThree] = useState(String((plan.price_three_year ?? 0) / 100));
  const [originalThree, setOriginalThree] = useState(
    plan.original_price_three_year === null
      ? ""
      : String(plan.original_price_three_year / 100)
  );
  const selected =
    subjects ??
    coverage.data?.filter((p) => p.plan_id === plan.id).map((p) => p.subject) ??
    [];

  async function save() {
    const ok = await a.run(async () => {
      const { error } = await supabase.rpc("admin_save_plan_three_year", {
        _id: plan.id,
        _name: name,
        _description: description,
        _year: Math.round(Number(year) * 100),
        _two_year: Math.round(Number(two) * 100),
        _three_year: Math.round(Number(three) * 100),
        _original_year: Math.round(Number(original) * 100),
        _original_two_year: Math.round(Number(originalTwo) * 100),
        _original_three_year: Math.round(Number(originalThree === "" ? three : originalThree) * 100),
        _enabled: enabled,
        _subjects: selected,
        _perks: perks
          .split("\n")
          .map((p) => p.trim())
          .filter(Boolean),
      });
      if (error) throw error;
    }, "Plan updated");
    if (ok) onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit {plan.name}</DialogTitle>
          <DialogDescription>
            Coverage changes also affect existing subscribers to this plan.
          </DialogDescription>
        </DialogHeader>
        <Label htmlFor="plan-name">Plan name</Label>
        <Input
          id="plan-name"
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
        />
        <Label htmlFor="plan-description">Description</Label>
        <Textarea
          id="plan-description"
          value={description}
          maxLength={1000}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-4">
          {[
            { label: "1-year offer (₹)", value: year, set: setYear },
            { label: "2-year offer (₹)", value: two, set: setTwo },
            { label: "3-year offer (₹)", value: three, set: setThree },
            { label: "1-year original (₹)", value: original, set: setOriginal },
            { label: "2-year original (₹)", value: originalTwo, set: setOriginalTwo },
            { label: "3-year original (₹), optional", value: originalThree, set: setOriginalThree },
          ].map((f) => (
            <div key={f.label}>
              <Label>{f.label}</Label>
              <Input
                aria-label={f.label}
                className="mt-2"
                type="number"
                min={0}
                step="0.01"
                value={f.value}
                onChange={(e) => f.set(e.target.value)}
              />
            </div>
          ))}
        </div>
        <div className="flex justify-between">
          <Label htmlFor="plan-enabled">Available for purchase</Label>
          <Switch id="plan-enabled" checked={enabled} onCheckedChange={setEnabled} />
        </div>
        <div>
          <Label htmlFor="plan-perks">Plan benefits (one per line)</Label>
          <Textarea
            id="plan-perks"
            className="mt-2 min-h-40"
            value={perks}
            onChange={(e) => setPerks(e.target.value)}
          />
        </div>
        <h3 className="font-semibold text-primary">Included subjects</h3>
        <LoadState pending={decks.isPending || coverage.isPending} error={decks.error || coverage.error} />
        <div className="grid gap-3 sm:grid-cols-2">
          {decks.data
            ?.filter((d) => d.depth === 1)
            .sort((a, b) => compareSubjects(a.subject, b.subject))
            .map((d) => (
              <label key={d.subject} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={selected.includes(d.subject)}
                  onCheckedChange={(v) =>
                    setSubjects(v ? [...selected, d.subject] : selected.filter((s) => s !== d.subject))
                  }
                />
                {subjectLabel(d.subject)}
              </label>
            ))}
        </div>
        <Button disabled={a.busy || !selected.length || coverage.isPending} onClick={() => void save()}>
          <Check />
          Save plan
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Coupons() {
  const rows = useQuery({ queryKey: ["admin", "coupons"], queryFn: fetchCoupons });
  const a = useAdminAction();
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [percent, setPercent] = useState(10);
  const [amountRupees, setAmountRupees] = useState(500);

  const handleExport = () => {
    if (!rows.data?.length) return;
    const columns = [
      { key: "code", label: "Coupon Code", width: 18 },
      { key: "discount", label: "Discount", width: 18 },
      { key: "status", label: "Status", width: 14 },
    ];
    const exportRows = rows.data.map((c) => ({
      code: c.code,
      discount: c.discount_type === "fixed" ? `₹${(c.discount_amount_paise / 100).toLocaleString("en-IN")}` : `${c.percent}%`,
      status: c.enabled ? "Active" : "Disabled",
    }));
    downloadExcelReport(
      `elixir-coupons-${new Date().toISOString().slice(0, 10)}`,
      "Discount Coupons",
      columns,
      exportRows
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl text-primary font-display">Coupons & discounts</h2>
        <Button
          onClick={handleExport}
          variant="outline"
          disabled={!rows.data?.length}
          className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          Export Coupons (.xlsx)
        </Button>
      </div>

      <form
        className="my-4 flex flex-wrap items-end gap-3 border-b pb-6"
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(
            () => saveCoupon({
              code,
              discount_type: discountType,
              percent: discountType === "percent" ? percent : 0,
              discount_amount_paise: discountType === "fixed" ? amountRupees * 100 : 0,
              enabled: true,
            }),
            "Coupon saved"
          );
        }}
      >
        <div>
          <Label htmlFor="coupon-code">Code</Label>
          <Input
            id="coupon-code"
            className="mt-2"
            value={code}
            maxLength={32}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </div>
        <div>
          <Label htmlFor="coupon-type">Discount type</Label>
          <select
            id="coupon-type"
            className="mt-2 h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as "percent" | "fixed")}
          >
            <option value="percent">Percentage</option>
            <option value="fixed">Fixed amount (₹)</option>
          </select>
        </div>
        {discountType === "percent" ? (
          <div>
            <Label htmlFor="coupon-percent">Discount %</Label>
            <Input
              id="coupon-percent"
              className="mt-2 w-28"
              type="number"
              min={1}
              max={100}
              value={percent}
              onChange={(e) => setPercent(Number(e.target.value))}
            />
          </div>
        ) : (
          <div>
            <Label htmlFor="coupon-amount">Discount amount (₹)</Label>
            <Input
              id="coupon-amount"
              className="mt-2 w-36"
              type="number"
              min={1}
              step={1}
              value={amountRupees}
              onChange={(e) => setAmountRupees(Number(e.target.value))}
            />
          </div>
        )}
        <Button type="submit" disabled={a.busy}>
          <Plus />
          Create / update
        </Button>
      </form>

      <LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} />

      <div className="divide-y rounded-xl bg-card border">
        {rows.data?.map((c, idx) => (
          <div key={c.code} className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-mono font-semibold text-primary"><span className="mr-2 tabular-nums text-muted-foreground">{idx + 1}.</span>{c.code}</p>
              <p className="text-sm text-muted-foreground">
                {c.discount_type === "fixed" ? `₹${(c.discount_amount_paise / 100).toLocaleString("en-IN")} off` : `${c.percent}% off`}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                size="icon"
                aria-label={`Edit ${c.code}`}
                onClick={() => {
                  setCode(c.code);
                  setDiscountType(c.discount_type === "fixed" ? "fixed" : "percent");
                  setPercent(c.percent || 10);
                  setAmountRupees(c.discount_amount_paise ? c.discount_amount_paise / 100 : 500);
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Switch
                aria-label={`Enable ${c.code}`}
                disabled={a.busy}
                checked={c.enabled}
                onCheckedChange={(enabled) =>
                  void a.run(() => saveCoupon({ ...c, discount_type: c.discount_type === "fixed" ? "fixed" : "percent", enabled }), "Coupon updated")
                }
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Content() {
  const decks = useQuery({ queryKey: ["decks"], queryFn: fetchDecks });
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search);
  const [offset, setOffset] = useState(0);
  const rows = useQuery({
    queryKey: ["admin", "content", subject, term, offset],
    enabled: !!subject,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_bank_content", {
        _subject: subject,
        _search: term,
        _offset: offset,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
  const [editing, setEditing] = useState<NonNullable<typeof rows.data>[number] | null>(null);

  const handleExport = () => {
    if (!rows.data?.length) return;
    const columns = [
      { key: "id", label: "Question ID", width: 14 },
      { key: "deck_path", label: "Subject / Chapter", width: 26 },
      { key: "stem", label: "Question Stem", width: 50 },
      { key: "answer", label: "Answer Letter", width: 14 },
    ];
    downloadExcelReport(
      `elixir-qbank-${subject}-${new Date().toISOString().slice(0, 10)}`,
      "Q-Bank Content",
      columns,
      rows.data
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl text-primary font-display">Q-bank content</h2>
        {subject && (
          <Button
            onClick={handleExport}
            variant="outline"
            disabled={!rows.data?.length}
            className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export Questions (.xlsx)
          </Button>
        )}
      </div>

      <div className="my-4 flex flex-wrap gap-3">
        <select
          aria-label="Content subject"
          className="h-10 rounded-md border bg-background px-3 text-sm"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setOffset(0);
          }}
        >
          <option value="">Choose a subject</option>
          {decks.data
            ?.filter((d) => d.depth === 1)
            .sort((a, b) => compareSubjects(a.subject, b.subject))
            .map((d) => (
              <option key={d.subject} value={d.subject}>
                {subjectLabel(d.subject)}
              </option>
            ))}
        </select>
        <Input
          className="max-w-md"
          aria-label="Search question content"
          placeholder="Question ID, chapter or text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOffset(0);
          }}
        />
      </div>

      {subject && (
        <>
          <LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} />
          <div className="divide-y border-y rounded-xl bg-card">
            {rows.data?.map((q, idx) => (
              <div key={q.id} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-primary">
                    {offset + idx + 1}. #{q.id} · {q.deck_path}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {q.stem.replace(/<[^>]*>/g, " ")}
                  </p>
                </div>
                <Button variant="outline" size="sm" className="shrink-0" onClick={() => setEditing(q)}>
                  <Pencil className="h-3.5 w-3.5 mr-1" />
                  Edit
                </Button>
              </div>
            ))}
          </div>
          <PageButtons
            offset={offset}
            count={rows.data?.length ?? 0}
            size={20}
            change={setOffset}
          />
        </>
      )}

      {editing && <QuestionEditor question={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function QuestionEditor({
  question,
  onClose,
}: {
  question: {
    id: number;
    stem: string;
    options: unknown;
    answer: string | null;
    explanation: string | null;
  };
  onClose: () => void;
}) {
  const [stem, setStem] = useState(question.stem);
  const [options, setOptions] = useState(JSON.stringify(question.options, null, 2));
  const [answer, setAnswer] = useState(question.answer ?? "");
  const [explanation, setExplanation] = useState(question.explanation ?? "");
  const a = useAdminAction();

  async function save() {
    const ok = await a.run(async () => {
      const parsed: unknown = JSON.parse(options);
      if (!Array.isArray(parsed) || !parsed.every((o) => typeof o === "string"))
        throw new Error("Options must be a JSON list of answer strings");
      const { error } = await supabase.rpc("admin_save_question", {
        _id: question.id,
        _stem: stem,
        _options: parsed,
        _answer: answer,
        _explanation: explanation,
      });
      if (error) throw error;
    }, "Question updated");
    if (ok) onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit question #{question.id}</DialogTitle>
          <DialogDescription>
            Existing image references and bank identifiers are preserved unless you edit the question text.
          </DialogDescription>
        </DialogHeader>
        {[
          { label: "Question (HTML)", value: stem, set: setStem },
          { label: "Options (JSON list)", value: options, set: setOptions },
          { label: "Correct answer letter (A–E)", value: answer, set: setAnswer },
          { label: "Explanation (HTML)", value: explanation, set: setExplanation },
        ].map((f) => (
          <div key={f.label}>
            <Label>{f.label}</Label>
            <Textarea
              aria-label={f.label}
              className="mt-2 min-h-24 font-mono text-xs"
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
            />
          </div>
        ))}
        <Button disabled={a.busy} onClick={() => void save()}>
          <Check />
          Save question
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Audit() {
  const [offset, setOffset] = useState(0);
  const rows = useQuery({
    queryKey: ["admin", "audit", offset],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_audit")
        .select("*")
        .order("created_at", { ascending: false })
        .range(offset, offset + 49);
      if (error) throw error;
      return data ?? [];
    },
  });

  const handleExport = () => {
    if (!rows.data?.length) return;
    const columns = [
      { key: "action", label: "Action", width: 18 },
      { key: "entity", label: "Entity", width: 18 },
      { key: "record_key", label: "Record Key", width: 22 },
      { key: "actor_id", label: "Admin ID", width: 20 },
      { key: "created_at", label: "Timestamp", width: 22 },
    ];
    downloadExcelReport(
      `elixir-audit-logs-${new Date().toISOString().slice(0, 10)}`,
      "Admin Audit Logs",
      columns,
      rows.data.map((r) => ({
        ...r,
        created_at: new Date(r.created_at).toLocaleString("en-IN"),
      }))
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl text-primary font-display">Change history / Audit logs</h2>
        <Button
          onClick={handleExport}
          variant="outline"
          disabled={!rows.data?.length}
          className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          Export Audit Logs (.xlsx)
        </Button>
      </div>

      <LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} />

      <div className="divide-y border-y rounded-xl bg-card">
        {rows.data?.map((r, idx) => (
          <div key={r.id} className="flex flex-wrap justify-between gap-3 p-4 text-sm">
            <div>
              <p className="font-medium text-primary">
                {offset + idx + 1}. {r.action} · {r.entity.replaceAll("_", " ")}
              </p>
              <p className="break-all text-xs text-muted-foreground">
                Record {r.record_key} · Admin {r.actor_id?.slice(0, 8) || "System"}
              </p>
              <p className="text-xs text-muted-foreground">
                Changed: {Array.isArray(r.changed_fields) ? r.changed_fields.join(", ") : "—"}
              </p>
            </div>
            <time className="text-xs text-muted-foreground">
              {new Date(r.created_at).toLocaleString()}
            </time>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t pt-4">
        <PageButtons
          offset={offset}
          count={rows.data?.length ?? 0}
          size={50}
          change={setOffset}
        />
        <Button
          onClick={handleExport}
          disabled={!rows.data?.length}
          className="gap-2 bg-[#072a2b] text-[#f3fbfb] hover:bg-[#0e4547] font-semibold"
        >
          <Download className="h-4 w-4 text-[#5fcfcb]" />
          Download Audit Excel (.xlsx)
        </Button>
      </div>
    </section>
  );
}

/** "N new since you last checked" strip with a Mark as read button, shown at the top of admin pages. */
function MarkReadBar({ count, onMarkRead, busy }: { count: number; onMarkRead: () => void; busy: boolean }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
      <span className="flex items-center gap-2 text-muted-foreground">
        {count > 0 ? (
          <>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{count}</span>
            {count === 1 ? "1 new update since you last checked" : `${count} new updates since you last checked`}
          </>
        ) : (
          "No new updates"
        )}
      </span>
      <Button size="sm" variant="outline" className="h-8" disabled={busy || count === 0} onClick={onMarkRead}>
        <Check className="h-3.5 w-3.5" />
        {count > 0 ? "Mark as read" : "All caught up"}
      </Button>
    </div>
  );
}
