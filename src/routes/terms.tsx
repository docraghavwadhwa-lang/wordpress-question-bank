import { canonical } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, LEGAL_NAME, LegalPage, MEDICAL_DISCLAIMER } from "@/components/legal/Legal";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Use | Elixir" },
      { name: "description", content: "Terms for using Elixir by Nirmaya Care, an educational medical exam preparation service." },
      { property: "og:title", content: "Elixir Terms of Use" },
      { property: "og:type", content: "article" },
      ...canonical("/terms").meta,
    ],
    links: canonical("/terms").links,
  }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage title="Terms of Use" updated="8 December 2026">
      <p>These terms apply to Elixir by Nirmaya Care on the web and in the Android app. Elixir is operated by {LEGAL_NAME} ("we", "us"). By creating an account or using Elixir, you agree to them.</p>

      <h2>1. Educational use only</h2>
      <p>{MEDICAL_DISCLAIMER}</p>
      <p>Questions, explanations and Elixir AI (Beta) answers are study material. They are not a substitute for professional medical judgement and must not be used to diagnose or treat patients. AI-generated answers can contain errors; always verify against standard references.</p>

      <h2>2. Who can use Elixir</h2>
      <p>You must be 18 or over. Your account is for you alone; you may use it on up to two devices at a time. Sharing your account or sign-in is not allowed.</p>

      <h2>3. Plans and payments</h2>
      <p>Free access includes a sample of each subject. Pro plans are purchased on our website, elixir.nirmayacare.com, and payments are processed by Cashfree Payments. The price, duration and subjects of each plan are shown on the website before you pay. Once a payment is confirmed, your access unlocks on every device where you sign in with the same account.</p>
      <p>Plans cannot be purchased inside the Android app. Refunds are covered by our <Link to="/refund-policy">Refund &amp; Cancellation Policy</Link>. For billing questions, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>

      <h2>4. Acceptable use</h2>
      <ul>
        <li>Do not copy, scrape, resell or redistribute questions, explanations or other Elixir content.</li>
        <li>Do not attempt to bypass access controls, device limits or subscription checks.</li>
        <li>Do not misuse Elixir AI (Beta), Friends or question reports to harass others or post unlawful content.</li>
      </ul>

      <h2>5. Content and intellectual property</h2>
      <p>Elixir's questions, explanations, design and software belong to Nirmaya Care or its licensors. Your plan gives you a personal, non-transferable licence to use them for your own study.</p>

      <h2>6. Suspension and deletion</h2>
      <p>We may suspend or close accounts that break these terms. You can delete your account at any time; see <Link to="/delete-account">how to delete your account</Link>.</p>

      <h2>7. Liability</h2>
      <p>Elixir is provided "as is". To the extent permitted by law, Nirmaya Care is not liable for exam outcomes, clinical decisions or indirect losses arising from use of the service.</p>

      <h2>8. Privacy</h2>
      <p>How we handle your data is described in our <Link to="/privacy">Privacy Policy</Link>.</p>

      <h2>9. Changes and governing law</h2>
      <p>We may update these terms and will change the date above when we do. These terms are governed by the laws of India.</p>

      <h2>10. Contact</h2>
      <p>{LEGAL_NAME} · Phone <a href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a> · Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
    </LegalPage>
  );
}
