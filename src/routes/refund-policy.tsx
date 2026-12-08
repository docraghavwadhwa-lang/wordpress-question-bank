import { canonical } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, LEGAL_NAME, LegalPage } from "@/components/legal/Legal";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    meta: [
      { title: "Refund & Cancellation Policy | Elixir" },
      { name: "description", content: "Refunds for Elixir Pro plans: failed or duplicate payments are refunded when reported within 7 days." },
      { property: "og:title", content: "Elixir Refund & Cancellation Policy" },
      { property: "og:type", content: "article" },
      ...canonical("/refund-policy").meta,
    ],
    links: canonical("/refund-policy").links,
  }),
  component: RefundPolicy,
});

function RefundPolicy() {
  return (
    <LegalPage title="Refund & Cancellation Policy" updated="8 December 2026">
      <p>This policy applies to Elixir Pro plans bought on elixir.nirmayacare.com. Elixir is operated by {LEGAL_NAME}, and payments are processed by Cashfree Payments.</p>

      <h2>1. Digital access, no general refunds</h2>
      <p>Elixir Pro is a digital service. Your access unlocks as soon as your payment is confirmed, so we don't offer refunds for change of mind, partial use, unused time on a plan, or exam results. Please try the free sample questions and read the plan details before you pay.</p>

      <h2>2. When we do refund</h2>
      <p>We refund the amount in full if:</p>
      <ul>
        <li><strong>Failed payment:</strong> money was debited from your account, but the payment failed and your plan did not unlock.</li>
        <li><strong>Double charge:</strong> you were charged more than once for the same plan.</li>
      </ul>

      <h2>3. How to request a refund</h2>
      <p>Contact us within <strong>7 days</strong> of the payment by email at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or by phone at <a href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a>. Include your registered email, the payment date and the Cashfree order or transaction ID (or a screenshot of the debit).</p>

      <h2>4. Processing time</h2>
      <p>Once we confirm the failed or duplicate payment, the refund is sent back to the original payment method (UPI, card, net banking or wallet). Your bank usually credits it within 5–7 working days.</p>

      <h2>5. Cancellation</h2>
      <p>Pro plans are one-time payments for a fixed period and do not renew automatically, so there's nothing to cancel. Your access simply ends when the plan period is over. You can delete your account at any time; see <Link to="/delete-account">how to delete your account</Link>. Deleting your account does not make a plan refundable.</p>

      <h2>6. Contact</h2>
      <p>{LEGAL_NAME} · Phone <a href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a> · Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
    </LegalPage>
  );
}
