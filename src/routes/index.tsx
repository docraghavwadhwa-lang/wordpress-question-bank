import { createFileRoute } from "@tanstack/react-router";
import { canonical, HOME_DESCRIPTION, HOME_JSON_LD, HOME_TITLE } from "@/lib/seo";
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { HomeScreen } from "@/components/qbank/HomeScreen";
import { useAuth } from "@/hooks/use-auth";
import { fetchAccess } from "@/lib/subscriptions";
import { getAdminView } from "@/lib/admin-mode";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: HOME_TITLE },
      { name: "description", content: HOME_DESCRIPTION },
      { property: "og:title", content: HOME_TITLE },
      { property: "og:description", content: HOME_DESCRIPTION },
      { property: "og:type", content: "website" },
      ...canonical("/").meta,
    ],
    links: canonical("/").links,
    scripts: [{ type: "application/ld+json", children: JSON.stringify(HOME_JSON_LD) }],
  }),
  component: HomeRoute,
});

function HomeRoute() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const access = useQuery({ queryKey: ["access", user?.id], queryFn: fetchAccess, enabled: !!user });
  // Admins open straight into the Control Centre unless they switched to the app.
  useEffect(() => {
    if (access.data?.admin && getAdminView() === "control") void navigate({ to: "/admin", replace: true });
  }, [access.data?.admin, navigate]);
  return <HomeScreen />;
}
