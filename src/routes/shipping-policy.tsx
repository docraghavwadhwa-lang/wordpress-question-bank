import { canonical } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, LEGAL_NAME, LegalPage } from "@/components/legal/Legal";

export const Route = createFileRoute("/shipping-policy")({
  head: () => ({
    meta: [
      { title: "Shipping & Delivery Policy | Elixir" },
      { name: "description", content: "Elixir Pro is delivered online: access unlocks on your account as soon as payment is confirmed. Nothing is shipped." },
      { property: "og:title", content: "Elixir Shipping & Delivery Policy" },
      { property: "og:type", content: "article" },
      ...canonical("/shipping-policy").meta,
    ],
    links: canonical("/shipping-policy").links,
  }),
  component: ShippingPolicy,
});

function ShippingPolicy() {
  return (
    <LegalPage title="Shipping & Delivery Policy" updated="8 December 2026">
      <p>Elixir by Nirmaya Care, operated by {LEGAL_NAME}, is an online service. We don't sell or ship any physical products, so there are no shipping charges.</p>

      <h2>How your plan is delivered</h2>
      <ul>
        <li>Your Pro plan is delivered digitally to the account you're signed in with.</li>
        <li>Access usually unlocks within a few minutes of your payment being confirmed by Cashfree Payments.</li>
        <li>Once active, your plan works on elixir.nirmayacare.com and in the Elixir Android app when you sign in with the same account.</li>
      </ul>

      <h2>If access doesn't unlock</h2>
      <p>If your plan hasn't unlocked within 24 hours of a successful payment, contact us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or <a href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a> with your registered email and Cashfree order ID, and we'll fix it.</p>
    </LegalPage>
  );
}
