import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Crown, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { WEB_PURCHASE_NOTE } from "@/lib/store-mode";

export const CONTACT_EMAIL = "elixir@nirmayacare.com";
/** Registered legal name of the business that operates Elixir (must match Cashfree KYC exactly). */
export const LEGAL_NAME = "RAGHAV TUTION CENTER";
export const CONTACT_PHONE = "+91 9108630772";
export const CONTACT_PHONE_HREF = "tel:+919108630772";

export const MEDICAL_DISCLAIMER =
  "Elixir is an educational preparation resource intended strictly for medical students, doctors, and exam aspirants (NEET-PG / FMGE / INI-CET). It does not provide medical diagnosis, clinical treatment advice, or patient management guidance.";

export function MedicalDisclaimer({ className }: { className?: string }) {
  return (
    <p className={cn("flex gap-2 text-xs leading-relaxed text-muted-foreground", className)}>
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
      <span>{MEDICAL_DISCLAIMER}</span>
    </p>
  );
}

export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs", className)}>
      <Link to="/privacy" className="underline-offset-4 hover:underline">Privacy Policy</Link>
      <Link to="/terms" className="underline-offset-4 hover:underline">Terms of Use</Link>
      <Link to="/refund-policy" className="underline-offset-4 hover:underline">Refunds &amp; Cancellation</Link>
      <Link to="/shipping-policy" className="underline-offset-4 hover:underline">Shipping &amp; Delivery</Link>
      <Link to="/contact" className="underline-offset-4 hover:underline">Contact Us</Link>
      <Link to="/delete-account" className="underline-offset-4 hover:underline">Delete account</Link>
    </nav>
  );
}

/** One-line business identity: legal name, phone and email. */
export function BusinessLine({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs leading-relaxed", className)}>
      Elixir is operated by {LEGAL_NAME} · <a className="underline-offset-4 hover:underline" href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a> · <a className="underline-offset-4 hover:underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </p>
  );
}

/** Shown in the Android app wherever the website would offer plans or checkout. Plain text only: no link, no price. */
export function WebOnlyPurchaseNotice({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-xl border bg-secondary/50 p-4 text-sm text-foreground", className)}>
      <p className="flex gap-2"><Crown className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden /><span>{WEB_PURCHASE_NOTE}</span></p>
      <p className="mt-2 text-xs text-muted-foreground">Plans can't be bought in the app. Once your plan is active, sign in here with the same Google account and your Pro access unlocks automatically.</p>
    </div>
  );
}

export function NativePlansPage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl text-primary">Elixir Pro</h1>
      <WebOnlyPurchaseNotice className="mt-6" />
      <a className="mt-8 inline-block text-primary underline" href="/">Return home</a>
    </main>
  );
}

/** Public, sign-in-free layout for the legal, policy and contact pages. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <a href="/" className="flex items-center gap-3">
            <img src="/icon-192.png" alt="" width={36} height={36} className="h-9 w-9 rounded-lg" />
            <span className="font-display text-lg text-primary">Elixir by Nirmaya Care</span>
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-4xl text-primary">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated {updated}</p>
        <div className="legal-prose mt-8 space-y-4 text-[15px] leading-relaxed [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:text-primary [&_h3]:mt-6 [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ol>li]:list-decimal [&_a]:text-primary [&_a]:underline">
          {children}
        </div>
        <footer className="mt-14 space-y-4 border-t pt-6 text-muted-foreground">
          <MedicalDisclaimer />
          <LegalLinks />
          <BusinessLine />
        </footer>
      </main>
    </div>
  );
}
