import { canonical } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_PHONE_HREF,
  LEGAL_NAME,
  LegalPage,
} from "@/components/legal/Legal";

const UPDATED = "8 December 2026";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy | Elixir" },
      {
        name: "description",
        content:
          "What student data Elixir by Nirmaya Care collects, why, who it is shared with, and how to delete it.",
      },
      { property: "og:title", content: "Elixir Privacy Policy" },
      { property: "og:type", content: "article" },
      ...canonical("/privacy").meta,
    ],
    links: canonical("/privacy").links,
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated={UPDATED}>
      <p>
        This policy explains how Nirmaya Care, operated by {LEGAL_NAME} ("we", "us"), handles
        personal data in Elixir, our medical exam preparation service available at
        elixir.nirmayacare.com and in the Elixir Android app. It applies to everyone who uses
        Elixir.
      </p>
      <p>
        <strong>In short:</strong> we collect what we need to run your account and track your study
        progress. We do not sell your data, we do not share it with data brokers, and we do not show
        third-party advertising.
      </p>

      <h2>1. Data we collect</h2>
      <h3>Account details</h3>
      <ul>
        <li>
          Your name, email address and profile photo, received from Google when you sign in with
          Google.
        </li>
      </ul>
      <h3>Study profile</h3>
      <ul>
        <li>Course and year of study, state, college or institute, and year of admission.</li>
        <li>Phone number (with country code).</li>
        <li>
          Optional details you add in Profile, such as date of birth, target exam, city and daily
          study goal.
        </li>
      </ul>
      <h3>Study activity</h3>
      <ul>
        <li>
          Quiz and test attempts: the questions you answer, your choices, scores, time taken and
          saved reviews.
        </li>
        <li>
          Bookmarks, Mistake Vault entries, streak statistics, daily goals and progress statistics.
        </li>
        <li>Study sessions, focus timers, to-dos and study-group messages, if you use them.</li>
        <li>
          Friends (study friends): friend requests and connections, and the display name and
          progress information shown to your friends.
        </li>
        <li>
          Questions you ask Elixir AI (Beta) (your chat history is stored on your device), and
          questions you report as incorrect.
        </li>
      </ul>
      <h3>Device and security information</h3>
      <ul>
        <li>
          A device name and a randomly generated device identifier, used to enforce the two-device
          limit on each account.
        </li>
        <li>Sign-in session information needed to keep you signed in securely.</li>
      </ul>
      <h3>Purchases (website only)</h3>
      <ul>
        <li>
          The plan, duration, amount, coupon code and payment order reference for subscriptions
          bought on our website.
        </li>
        <li>
          Payments are processed by Cashfree Payments. We do not receive or store your full card,
          UPI or bank details.
        </li>
        <li>
          Basic purchase-journey events (for example, that the plans page was opened on web or
          Android) to help us improve the experience.
        </li>
      </ul>
      <h3>Stored on your device</h3>
      <ul>
        <li>
          App preferences, questions downloaded for offline practice, and study reminders. Reminders
          are scheduled on your device as local notifications.
        </li>
      </ul>

      <h2>2. How we use your data</h2>
      <ul>
        <li>
          To create and secure your account and keep your progress in sync across your devices.
        </li>
        <li>
          To provide quizzes, reviews, streaks, statistics, Beat the Clock rankings and other study
          features.
        </li>
        <li>To give you access to the subjects included in your plan or trial.</li>
        <li>To answer your Elixir AI (Beta) questions.</li>
        <li>To respond to support requests and question reports, and to improve our content.</li>
        <li>To prevent account sharing, fraud and misuse, and to meet legal obligations.</li>
      </ul>

      <h2>3. Who we share it with</h2>
      <p>
        We share personal data only with service providers that help us run Elixir, and only for
        that purpose:
      </p>
      <ul>
        <li>
          <strong>Supabase</strong>: database, sign-in and file storage.
        </li>
        <li>
          <strong>Google</strong>: Google Sign-In, and the Gemini API, which receives the text of
          questions you ask Elixir AI (Beta) to generate an answer.
        </li>
        <li>
          <strong>Cashfree Payments</strong>: processing subscription payments made on our website.
        </li>
        <li>Our website hosting provider, which serves the site and app content.</li>
      </ul>
      <p>
        We may also disclose information if required by law or to protect the rights and safety of
        our users. We <strong>do not sell</strong> personal data, and we{" "}
        <strong>do not share</strong> it with third-party data brokers or advertisers.
      </p>

      <h2>4. How long we keep it</h2>
      <p>
        We keep your data while your account is active. When you delete your account, your profile,
        study activity, bookmarks, streaks and subscriptions are deleted from our systems.
        Transaction records held by our payment processor, Cashfree Payments, are kept by them as
        required by law. Saved quiz reviews expire automatically after 72 hours.
      </p>

      <h2>5. Security</h2>
      <p>
        All data is sent over encrypted connections (HTTPS). Access to account data is restricted by
        account-level access rules, and only authorised administrators can view student records for
        support and operations.
      </p>

      <h2>6. Your choices and rights</h2>
      <ul>
        <li>
          View and update your study profile in <strong>Profile &amp; Settings</strong>.
        </li>
        <li>
          Delete your account and data at any time. See{" "}
          <Link to="/delete-account">how to delete your account</Link>.
        </li>
        <li>
          Ask us for a copy of your data, or to correct it, by emailing{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </li>
      </ul>
      <p>
        We handle these requests in line with applicable data protection law, including India's
        Digital Personal Data Protection Act, 2023.
      </p>

      <h2>7. Age requirement</h2>
      <p>
        Elixir is intended for medical students, doctors and exam aspirants aged 18 or over. It is
        not directed at children, and we do not knowingly collect data from anyone under 18.
      </p>

      <h2>8. Changes to this policy</h2>
      <p>
        If we make material changes, we will update the date at the top of this page and, where
        appropriate, notify you in the app.
      </p>

      <h2>9. Contact</h2>
      <p>
        {LEGAL_NAME} (Nirmaya Care) · Phone <a href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a> · Email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </LegalPage>
  );
}
