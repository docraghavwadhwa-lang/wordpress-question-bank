import { canonical } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, LEGAL_NAME, LegalPage } from "@/components/legal/Legal";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Us | Elixir" },
      { name: "description", content: `Contact Elixir by Nirmaya Care, operated by ${LEGAL_NAME}, for support, billing and account questions.` },
      { property: "og:title", content: "Contact Elixir" },
      { property: "og:type", content: "article" },
      ...canonical("/contact").meta,
    ],
    links: canonical("/contact").links,
  }),
  component: Contact,
});

function Contact() {
  return (
    <LegalPage title="Contact Us" updated="8 December 2026">
      <p>Elixir by Nirmaya Care is an online medical exam preparation service operated by <strong>{LEGAL_NAME}</strong>. We're happy to help with your account, plans, payments or anything else.</p>

      <h2>Get in touch</h2>
      <ul>
        <li><strong>Legal name:</strong> {LEGAL_NAME}</li>
        <li><strong>Phone:</strong> <a href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a></li>
        <li><strong>Email:</strong> <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></li>
        <li><strong>Website:</strong> <a href="https://elixir.nirmayacare.com">elixir.nirmayacare.com</a></li>
      </ul>
      <p>We usually reply within 1–2 working days. For payment issues, please include your registered email and the Cashfree order or transaction ID.</p>

      <h2>Related policies</h2>
      <ul>
        <li><Link to="/refund-policy">Refund &amp; Cancellation Policy</Link></li>
        <li><Link to="/shipping-policy">Shipping &amp; Delivery Policy</Link></li>
        <li><Link to="/terms">Terms of Use</Link></li>
        <li><Link to="/privacy">Privacy Policy</Link></li>
      </ul>
    </LegalPage>
  );
}
