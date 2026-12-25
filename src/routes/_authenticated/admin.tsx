import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { AppHeader } from "@/components/qbank/AppHeader";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { fetchAccess } from "@/lib/subscriptions";
import { fetchSalesRole } from "@/lib/sales/api";

const searchSchema = z.object({ tab: z.string().regex(/^[a-z_]{2,40}$/).optional().catch(undefined) });

export const Route = createFileRoute("/_authenticated/admin")({ validateSearch: searchSchema, head: () => ({ meta: [{ title: "Administration | Elixir" }, { name: "description", content: "Manage students, sales calls, purchase progress, plans, features and subscriptions in Elixir." }, { property: "og:title", content: "Elixir subscription administration" }, { property: "og:description", content: "Student subscriptions, sales desk and payment approvals." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }), component: AdminPage });
function AdminPage() {
  const { user } = useAuth();
  const { tab } = Route.useSearch();
  const access = useQuery({ queryKey: ["access", user?.id], queryFn: fetchAccess, enabled: !!user });
  // Sales team members (callers, viewers) get the Sales desk only; site admins get everything.
  const sales = useQuery({ queryKey: ["sales", "role", user?.id], queryFn: () => fetchSalesRole().catch(() => null), enabled: !!user && access.isSuccess && !access.data?.admin, staleTime: 60_000 });
  const role = access.data?.admin ? "admin" : sales.data ?? null;
  const pending = access.isPending || (!access.data?.admin && access.isSuccess && sales.isPending);
  return <div className="min-h-screen bg-background text-foreground"><AppHeader controlCentre={!!access.data?.admin} />{pending ? <main className="p-8">Checking access…</main> : access.error ? <main role="alert" className="p-8 text-destructive">Unable to verify administrator access. Please reconnect.</main> : !role ? <main className="p-8"><h1 className="text-3xl text-primary">Administrator access required</h1></main> : <AdminConsole salesRole={role} initialTab={tab} />}</div>;
}
