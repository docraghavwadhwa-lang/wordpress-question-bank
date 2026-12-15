<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules
- Admin RPCs verify roles and audit edits; public flags expose known availability, not actor metadata. Flags gate features; checkout events never prove payment.
- JWT-session device registration is serialized per profile; restrictive RLS blocks removed online sessions. Approved offline devices recheck on reconnect.
- Shared image viewer preserves aspect ratio; skips require explicit submission or revisit. Checkout uses a dedicated coupon/payment page and stored offer totals.
- Website branding imports the shared full-logo asset pointer; install icons and favicon derive from its matching symbol, with versioned icon URLs to refresh cached branding.
- Subject ordering and display aliases live in the browser-safe subjects module; preserve stored deck paths so downloads and quiz history keep working.
- Home study tools reuse the study Button variant and subject-grouped selection; keep reminder behavior and offline-download activation unchanged during visual changes.
- Free access = a hash-shuffled 10% of each subject's chapter decks (decks.is_free, set by refresh_free_questions); whole-subject/section practice stays locked. Deck metadata remains public; question RLS allows free samples or active subject-scoped subscriptions, with database-verified admin RPCs for approval — client gates alone cannot protect paid content.
- Offline downloads use IndexedDB, never shared question/account caches; signed owner/session/expiry grants protect paid rows and recheck on reconnect (see src/lib/AGENTS.md).
- Original and offer prices stay separate; database totals and verified Cashfree receipts activate access, while manual references require admin approval — browser events never prove payment.
- Questions come from the Prepladder .apkg (note_id = questions.id, deck root "Prepladder" dropped, General Medicine→Medicine, OBG→"Obstetrics & Gyenacology"); images are webp in public/qimg because public storage buckets are blocked; attempts/bookmarks have no FK to questions so history survives re-imports.
- Question stems/options/explanations are trusted Anki HTML rendered with dangerouslySetInnerHTML.
- Streaks/stats come from the `attempts` table via SQL functions (qb_daily_counts, qb_subject_stats, qb_reset); reset sets `archived` instead of deleting so streak history survives resets.
- Profile photos are stored as small data URLs in profiles.avatar_url because the workspace blocks public storage buckets.
- Signed-in-only pages live under src/routes/_authenticated/; the home page shows a sign-in landing when signed out.
- Daily Blitz picks its questions deterministically from the date (same set for everyone) and ranks via the `qb_blitz_rank` security-definer RPC, which returns only the caller's own row — so ranks work without exposing other users' results.
- An in-progress practice quiz is saved to localStorage (question ids + progress) so leaving the quiz pauses it; storing ids rather than full questions keeps it under storage limits.
- Solution highlights and sticky notes live in owner-only question_notes (one row per user/question, highlights stored as plain-text offsets of the explanation), cached per user in localStorage and synced through the offline queue; the Review header always shows the notes panel. Home → Sticky notes browses all notes subject → chapter → topic, using the qb_my_note_decks RPC (own noted ids + deck path only) with a per-user deck-path cache for offline.
- Completed practice reviews use owner-scoped quiz_reviews plus a per-user local cache and the offline write queue; preserve stable bank keys and chosen answers so the latest completion can be reviewed across devices or offline.
- Group bookmarks by the root of deck_path and pass only that group's question IDs to both reading and practice modes; keep bookmark caches per user to avoid leaking saved selections between accounts.
- Daily Question-of-the-Day push is sent by pg_cron at 02:30 UTC to /api/public/push-qotd; push_log makes it once-per-day so the public route needs no secret.
- Offline: vite-plugin-pwa generateSW at /sw.js (registered only via src/lib/sw-register.ts, never in preview) runtime-caches pages, /assets, /qimg and Supabase REST GETs; writes go through writeOrQueue in src/lib/offline.ts and replay on reconnect. Firebase messaging worker uses its own scope so it doesn't collide with /sw.js.
- Android app: Capacitor shell in mobile/ loads the live site (server.url) and relies on the site's service worker for offline; GitHub Actions (.github/workflows/build-apk.yml) builds the APK so no Android SDK is needed locally.
- Android app: question images are bundled into the APK (www/qimg) and served by mobile/MainActivity.java intercepting /qimg/* (page + service worker requests) so they show offline without downloads.
- Android app: Google sign-in in the app uses redirect com.nirmayacare.elixir://auth/callback (older test builds: com.nirmayacare.medquiz://auth/callback, still accepted) (intent filter added in build-apk.yml, handled by src/lib/native-auth.ts via @capacitor/app) so login returns to the app, not Chrome.
- Android APK is published to GitHub release tag android-latest by build-apk.yml; the /app page links to its fixed download URL so the link never changes.

- Offline bank downloads use versioned IndexedDB rows in batches of 1,000 with deck/subject indexes; activate metadata only after a complete verified download, preserving the previous bank on failure and avoiding full-bank HTML reads. Old Cache API downloads require a fresh download rather than a memory-heavy migration.
- Android daily reminder uses @capacitor/local-notifications via window.Capacitor.Plugins (installed in build-apk.yml), because web push doesn't work inside the WebView.
- Bank search tokenizes the full stored deck hierarchy and display aliases without changing quiz paths, so topics and subtopics remain directly selectable offline.
- Android launch branding uses a bundled, aspect-preserving native overlay dismissed by the home page when session and deck loading finish; never add a branding timer or delay real module loading.
- Native screens omit the website logo bar; Home uses a compact personal study toolbar while website branding remains unchanged.
- First-sign-in setup is gated centrally using a persisted profile completion timestamp and a per-user offline completion flag; existing profiles are grandfathered so returning students are not interrupted.
- Onboarding college choices come from the bundled supplied directory, filtered by state; the owner-scoped invoker RPC saves profiles without contributing colleges or exposing private profiles.
