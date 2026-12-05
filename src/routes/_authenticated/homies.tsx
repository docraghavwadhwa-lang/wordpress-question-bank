import { createFileRoute, redirect } from "@tanstack/react-router";

// "Homies" was renamed to "Friends". Keep old links (notifications, shared invites) working.
export const Route = createFileRoute("/_authenticated/homies")({
  beforeLoad: () => {
    throw redirect({ to: "/friends", search: { tab: "friends" }, replace: true });
  },
  component: () => null,
});
