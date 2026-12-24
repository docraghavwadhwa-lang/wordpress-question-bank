import { createFileRoute } from "@tanstack/react-router";
import { canonical, HOME_DESCRIPTION, HOME_JSON_LD, HOME_TITLE } from "@/lib/seo";
import { HomeScreen } from "@/components/qbank/HomeScreen";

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
  return <HomeScreen />;
}
