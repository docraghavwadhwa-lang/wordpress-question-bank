import { canonical } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CONTACT_EMAIL, LegalPage } from "@/components/legal/Legal";

const MAIL = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Delete my Elixir account")}&body=${encodeURIComponent("Please delete my Elixir account and its data.\n\nRegistered email: ")}`;

export const Route = createFileRoute("/delete-account")({
  head: () => ({
    meta: [
      { title: "Delete your account | Elixir" },
      { name: "description", content: "How to delete your Elixir by Nirmaya Care account and data, in the app or by email." },
      { property: "og:title", content: "Delete your Elixir account" },
      { property: "og:type", content: "article" },
      ...canonical("/delete-account").meta,
    ],
    links: canonical("/delete-account").links,
  }),
  component: DeleteAccount,
});

function DeleteAccount() {
  return (
    <LegalPage title="Delete your Elixir account" updated="4 December 2026">
      <p>You can delete your Elixir by Nirmaya Care account and its data at any time. You don't need the app installed to request deletion.</p>

      <h2>Option 1: Delete it yourself (immediate)</h2>
      <ol>
        <li>Open the Elixir app, or go to elixir.nirmayacare.com and sign in.</li>
        <li>Tap your profile picture at the top right and choose <strong>Profile &amp; Settings</strong>.</li>
        <li>Scroll to <strong>Danger Zone</strong> and tap <strong>Delete Account</strong>.</li>
        <li>Type <strong>DELETE</strong> to confirm. Your account is deleted straight away.</li>
      </ol>

      <h2>Option 2: Ask us by email</h2>
      <p>
        Email <a href={MAIL}>{CONTACT_EMAIL}</a> from the email address you use to sign in, with the subject
        "Delete my Elixir account". We will confirm and complete the deletion within 30 days.
      </p>

      <h2>What gets deleted</h2>
      <ul>
        <li>Your account and study profile (name, email, photo, phone number, college and course details).</li>
        <li>All quiz and test attempts, reviews, bookmarks, Mistake Vault entries, streaks and statistics.</li>
        <li>Study sessions, to-dos, Friends connections and study-group messages.</li>
        <li>Registered devices, payment requests, and active subscription or trial access.</li>
        <li>Elixir AI (Beta) chat history is stored only on your device; clear it from the Elixir AI (Beta) screen or by uninstalling the app.</li>
      </ul>

      <h2>What we may keep</h2>
      <p>Transaction records held by our payment processor, Cashfree Payments, are kept by them as required by law. Deleted data cannot be recovered.</p>

      <p>Read more in our <Link to="/privacy">Privacy Policy</Link>.</p>
    </LegalPage>
  );
}
