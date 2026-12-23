import { LegalLinks, MedicalDisclaimer } from "@/components/legal/Legal";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Camera, Shield, Sparkles, AlertTriangle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppHeader, UserAvatar } from "@/components/qbank/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { fetchProfile, photoToDataUrl, updateProfile, type Profile } from "@/lib/profile";
import { SubscriptionStatus } from "@/components/qbank/SubscriptionStatus";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your profile | Elixir" },
      {
        name: "description",
        content: "Manage your photo, personal details and Elixir subscription.",
      },
      { property: "og:title", content: "Your profile | Elixir by Nirmaya Care" },
      {
        property: "og:description",
        content: "Manage your photo, personal details and Elixir subscription.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const profile = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => (user ? fetchProfile(user.id) : Promise.resolve(null)),
    enabled: !!user,
  });
  const [form, setForm] = useState<Partial<Profile>>({});
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [goalHoursInput, setGoalHoursInput] = useState<string>("");
  const [goalError, setGoalError] = useState<string | null>(null);

  const validateGoal = (input: string): { valid: boolean; error?: string; minutes?: number } => {
    const trimmed = input.trim();
    if (!trimmed) {
      return { valid: false, error: "Daily focus goal is required." };
    }
    const val = parseFloat(trimmed);
    if (isNaN(val) || val <= 0 || val > 20) {
      return {
        valid: false,
        error: "Daily focus goal must be greater than 0 and up to 20 hours (0, 20].",
      };
    }
    return { valid: true, minutes: Math.round(val * 60) };
  };

  async function handleDeleteAccount() {
    if (deleteConfirmationText.trim() !== "DELETE") {
      toast.error("Please type DELETE to confirm account deletion.");
      return;
    }
    setDeletingAccount(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-account");
      if (error) {
        throw new Error(error.message || "Failed to delete account");
      }

      toast.success("Your account has been deleted permanently.");
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {
        /* ignore */
      }

      await supabase.auth.signOut({ scope: "local" });
      void navigate({ to: "/", replace: true });
    } catch (err: any) {
      toast.error(err.message || "Could not delete account. Please try again.");
    } finally {
      setDeletingAccount(false);
      setDeleteDialogOpen(false);
    }
  }
  const file = useRef<HTMLInputElement>(null);

  // Fill the form once when the profile loads; later background refreshes must not wipe edits in progress.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (profile.data && loadedFor.current !== profile.data.id) {
      loadedFor.current = profile.data.id;
      setForm(profile.data);
      setGoalHoursInput(
        profile.data.daily_focus_goal_minutes
          ? (profile.data.daily_focus_goal_minutes / 60).toString()
          : "4",
      );
      setGoalError(null);
    }
  }, [profile.data]);

  const googlePhoto = (user?.user_metadata?.["avatar_url"] || user?.user_metadata?.["picture"]) as
    string | undefined;
  const set = (k: keyof Profile, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const [photoSaving, setPhotoSaving] = useState(false);
  /** Saves a new photo straight away, so it shows everywhere without pressing Save. */
  async function savePhoto(next: string | null) {
    if (!user) return;
    const before = form.avatar_url ?? null;
    set("avatar_url", next);
    setPhotoSaving(true);
    try {
      await updateProfile(user.id, { avatar_url: next });
      qc.setQueryData<Profile | null>(["profile", user.id], (old) =>
        old ? { ...old, avatar_url: next } : old,
      );
      await qc.invalidateQueries({ queryKey: ["home_profile", user.id] });
      toast.success(next ? "Profile photo updated" : "Profile photo removed");
    } catch (err) {
      set("avatar_url", before);
      toast.error((err as Error).message || "Couldn't save your photo. Please try again.");
    } finally {
      setPhotoSaving(false);
    }
  }

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const f = input.files?.[0];
    input.value = ""; // picking the same file again still fires a change
    if (!f) return;
    if (f.type && !f.type.startsWith("image/")) {
      toast.error("Please choose an image file.");
      return;
    }
    try {
      await savePhoto(await photoToDataUrl(f));
    } catch (err) {
      toast.error((err as Error).message || "Couldn't read this photo.");
    }
  }

  async function save() {
    if (!user) return;
    const check = validateGoal(goalHoursInput);
    if (!check.valid) {
      setGoalError(check.error || "Daily focus goal must be greater than 0 and up to 20 hours.");
      toast.error(check.error || "Daily focus goal must be greater than 0 and up to 20 hours.");
      return;
    }
    setGoalError(null);
    setSaving(true);
    try {
      const patch: Partial<Profile> = {
        full_name: form.full_name?.trim().slice(0, 100) || null,
        phone: form.phone?.trim().slice(0, 20) || null,
        handle: form.handle
          ? form.handle
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9_]/g, "")
              .slice(0, 30)
          : null,
        dream_specialisation: form.dream_specialisation?.trim().slice(0, 80) || null,
        todays_mood: form.todays_mood?.trim().slice(0, 50) || null,
        daily_focus_goal_minutes: check.minutes ?? 240,
        study_hours_visibility: form.study_hours_visibility || "all_buddies",
      };
      await updateProfile(user.id, patch);
      await qc.invalidateQueries({ queryKey: ["profile", user.id] });
      await qc.invalidateQueries({ queryKey: ["home_profile", user.id] });
      toast.success("Profile saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen pb-20">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">Account</p>
        <h1 className="text-5xl text-primary">
          Your <em>profile</em>
        </h1>
        <SubscriptionStatus />

        <section className="mt-8 rounded-2xl border bg-card p-6">
          <div className="flex flex-wrap items-center gap-5">
            <div className="relative">
              <UserAvatar src={form.avatar_url} name={form.full_name || user?.email} size={88} />
              <button
                type="button"
                onClick={() => file.current?.click()}
                aria-label="Change photo"
                className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-accent text-accent-foreground shadow"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input ref={file} type="file" accept="image/*" hidden onChange={pickPhoto} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={photoSaving}
                onClick={() => file.current?.click()}
              >
                {photoSaving ? "Saving photo…" : "Upload photo"}
              </Button>
              {googlePhoto && form.avatar_url !== googlePhoto && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={photoSaving}
                  onClick={() => void savePhoto(googlePhoto)}
                >
                  Use Google photo
                </Button>
              )}
              {form.avatar_url && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={photoSaving}
                  onClick={() => void savePhoto(null)}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="Full name" value={form.full_name} onChange={(v) => set("full_name", v)} />
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={user?.email ?? ""} disabled />
            </div>
            <Field label="Phone" value={form.phone} onChange={(v) => set("phone", v)} type="tel" />
            <div className="space-y-1.5">
              <Label>Year of study</Label>
              <Input value={form.study_year ?? ""} disabled />
            </div>
            <div className="sm:col-span-2">
              <div className="space-y-1.5">
                <Label>College</Label>
                <Input value={form.college ?? ""} disabled />
                <p className="text-xs text-muted-foreground">
                  Year of study and college are locked after setup and can't be changed.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Study Profile & Privacy Section */}
        <section className="mt-6 rounded-2xl border bg-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="h-4 w-4 text-accent" />
            <h2 className="text-xl font-display font-semibold text-foreground">
              Study profile & Privacy
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Study Handle</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground">
                  @
                </span>
                <Input
                  className="pl-7 font-mono text-xs"
                  placeholder="e.g. raghav_mbbs"
                  value={form.handle ?? ""}
                  onChange={(e) => set("handle", e.target.value)}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Used for study buddy searches and group chambers.
              </p>
            </div>

            <Field
              label="Dream Specialisation"
              placeholder="e.g. General Surgery, Radiology, Pediatrics"
              value={form.dream_specialisation}
              onChange={(v) => set("dream_specialisation", v)}
            />

            <Field
              label="Today's Study Mood"
              placeholder="e.g. Locked in 🔥, Revising Anatomy"
              value={form.todays_mood}
              onChange={(v) => set("todays_mood", v)}
            />

            <div className="space-y-1.5">
              <Label htmlFor="daily-focus-goal-field">Daily Focus Goal (Hours)</Label>
              <Input
                id="daily-focus-goal-field"
                type="number"
                step="0.5"
                min="0.1"
                max="20"
                value={goalHoursInput}
                onChange={(e) => {
                  setGoalHoursInput(e.target.value);
                  if (goalError) setGoalError(null);
                }}
                onBlur={() => {
                  const check = validateGoal(goalHoursInput);
                  if (!check.valid) {
                    setGoalError(
                      check.error || "Daily focus goal must be greater than 0 and up to 20 hours.",
                    );
                  } else {
                    setGoalError(null);
                    set("daily_focus_goal_minutes", check.minutes);
                  }
                }}
                placeholder="e.g. 4 or 6.5"
                className={`font-mono ${goalError ? "border-destructive focus-visible:ring-destructive" : ""}`}
              />
              {goalError ? (
                <p className="text-xs font-medium text-destructive mt-1">{goalError}</p>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  Type any manual value greater than 0 and up to 20 hours (decimals supported, e.g.
                  4.5).
                </p>
              )}
            </div>

            <div className="sm:col-span-2 space-y-2 pt-2 border-t">
              <Label className="flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-primary" /> Study-Hours Visibility
              </Label>
              <div className="grid gap-2 sm:grid-cols-3 text-xs">
                {[
                  { id: "everyone", label: "Everyone (Public boards)" },
                  { id: "all_buddies", label: "All Buddies" },
                  { id: "hidden", label: "Hidden (Private)" },
                ].map((opt) => (
                  <label
                    key={opt.id}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-border/50 hover:bg-muted/40 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name="study_hours_visibility"
                      value={opt.id}
                      checked={(form.study_hours_visibility || "all_buddies") === opt.id}
                      onChange={() => set("study_hours_visibility", opt.id)}
                    />
                    <span className="font-medium text-foreground">{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="mt-6 flex justify-end">
          <Button size="lg" onClick={save} disabled={saving || !profile.data}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>

        {/* About Elixir: medical disclaimer and legal pages (Google Play) */}
        <section className="mt-10 rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-display font-semibold text-foreground">About Elixir</h2>
          <MedicalDisclaimer className="mt-3" />
          <LegalLinks className="mt-4 text-muted-foreground" />
        </section>

        {/* Danger Zone: Delete Account */}
        <section className="mt-10 rounded-2xl border border-destructive/40 bg-destructive/5 p-6">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <h2 className="text-lg font-display font-semibold text-destructive">Danger Zone</h2>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
            Permanently delete your account, clinical progress, mistake vault, daily study streaks,
            focus sessions, and active subscriptions. This cannot be undone.
          </p>

          <div className="mt-4">
            <AlertDialog
              open={deleteDialogOpen}
              onOpenChange={(open) => {
                setDeleteDialogOpen(open);
                if (!open) setDeleteConfirmationText("");
              }}
            >
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" className="gap-1.5">
                  <Trash2 className="h-4 w-4" /> Delete Account
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-card border-border text-foreground max-w-md p-6">
                <AlertDialogHeader className="text-left">
                  <AlertDialogTitle className="text-destructive font-display text-xl flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5" /> Permanently Delete Account?
                  </AlertDialogTitle>
                  <AlertDialogDescription className="text-xs text-muted-foreground pt-1 leading-relaxed">
                    All your quiz attempts, mistake reviews, study streak history, saved bookmarks,
                    Apothecary vials, and active subscription access will be completely wiped from
                    Elixir servers.
                  </AlertDialogDescription>
                </AlertDialogHeader>

                <div className="my-4 space-y-2">
                  <Label className="text-xs font-semibold text-foreground">
                    Type <span className="font-mono font-bold text-destructive">DELETE</span> to
                    confirm:
                  </Label>
                  <Input
                    value={deleteConfirmationText}
                    onChange={(e) => setDeleteConfirmationText(e.target.value)}
                    placeholder="DELETE"
                    className="font-mono text-sm tracking-widest text-destructive border-destructive/40 bg-background"
                    autoCapitalize="characters"
                  />
                </div>

                <AlertDialogFooter className="gap-2">
                  <AlertDialogCancel disabled={deletingAccount} className="text-xs">
                    Cancel
                  </AlertDialogCancel>
                  <Button
                    variant="destructive"
                    disabled={deleteConfirmationText.trim() !== "DELETE" || deletingAccount}
                    onClick={handleDeleteAccount}
                    className="text-xs font-semibold"
                  >
                    {deletingAccount ? "Deleting..." : "Permanently Delete My Account"}
                  </Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </section>
      </main>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value?: string | null | undefined;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
