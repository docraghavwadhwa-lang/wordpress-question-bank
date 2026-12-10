import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { AppHeader } from "@/components/qbank/AppHeader";
import { Button } from "@/components/ui/button";
import { LegalLinks, MedicalDisclaimer } from "@/components/legal/Legal";
import { cn } from "@/lib/utils";

/** Links between Elixir's public pages, so search engines and visitors can reach every one of them. */
export const EXPLORE_LINKS = [
  { to: "/neet-pg-question-bank", label: "NEET PG" },
  { to: "/inicet-question-bank", label: "INI-CET" },
  { to: "/fmge-question-bank", label: "FMGE" },
  { to: "/subjects", label: "Subjects" },
  { to: "/blog", label: "Blog" },
  { to: "/faq", label: "FAQ" },
  { to: "/about", label: "About" },
] as const;

export function ExploreLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Explore Elixir" className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs", className)}>
      {EXPLORE_LINKS.map((l) => (
        <Link key={l.to} to={l.to} className="underline-offset-4 hover:underline">{l.label}</Link>
      ))}
    </nav>
  );
}

export type Crumb = { name: string; to: string };

export function PublicPage({ crumbs, eyebrow, title, intro, children, wide }: { crumbs: Crumb[]; eyebrow?: string; title: string; intro?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen pb-24">
      <AppHeader />
      <main className={cn("mx-auto px-4 py-8 sm:py-12", wide ? "max-w-5xl" : "max-w-3xl")}>
        <nav aria-label="Breadcrumb" className="mb-6 text-xs text-muted-foreground">
          <ol className="flex flex-wrap items-center gap-1">
            <li><Link to="/" className="hover:text-primary">Home</Link></li>
            {crumbs.map((c, i) => (
              <li key={c.to} className="flex items-center gap-1">
                <ChevronRight className="h-3 w-3" />
                {i === crumbs.length - 1 ? <span aria-current="page" className="text-foreground">{c.name}</span> : <Link to={c.to} className="hover:text-primary">{c.name}</Link>}
              </li>
            ))}
          </ol>
        </nav>
        {eyebrow && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">{eyebrow}</p>}
        <h1 className="text-4xl text-primary sm:text-5xl">{title}</h1>
        {intro && <div className="mt-4 text-muted-foreground">{intro}</div>}
        <div className="mt-8">{children}</div>
        <footer className="mt-12 space-y-4 border-t pt-6 text-muted-foreground">
          <ExploreLinks />
          <MedicalDisclaimer />
          <LegalLinks />
        </footer>
      </main>
    </div>
  );
}

/** "Start practising" call to action used at the end of public pages. */
export function StartCta({ title = "Start practising free", text = "Sign in with Google to open the free chapter samples in every subject." }: { title?: string; text?: string }) {
  return (
    <section className="mt-10 flex flex-wrap items-center justify-between gap-4 border-y py-6">
      <div>
        <h2 className="text-2xl text-primary">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link to="/">Open Elixir</Link></Button>
        <Button asChild variant="outline"><Link to="/app">Get the app</Link></Button>
      </div>
    </section>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-2xl text-primary sm:text-3xl">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}
