import { supabase } from "@/integrations/supabase/client";

export type StudyHoursVisibility = "everyone" | "all_buddies" | "selected_buddies" | "hidden";

export type Profile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  college: string | null;
  study_year: string | null;
  avatar_url: string | null;
  streak_goal: number;
  streak_target_days: number;
  last_celebrated_streak: number;
  dob: string | null;
  target_exam: string | null;
  city: string | null;
  // Study profile & Library profile fields
  handle: string | null;
  dream_specialisation: string | null;
  todays_mood: string | null;
  daily_focus_goal_minutes: number;
  equipped_vial?: string | null;
  study_hours_visibility: StudyHoursVisibility;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (data) return data as Profile;
  const { data: created, error: e2 } = await db.from("profiles").insert({ id: userId }).select("*").single();
  if (e2) throw e2;
  return created as Profile;
}

export async function updateProfile(userId: string, patch: Partial<Profile>) {
  const { data, error } = await db.from("profiles").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", userId).select("id");
  if (error) throw error;
  // An update blocked by row security changes nothing and returns no row; say so instead of pretending it saved.
  if (!data || data.length === 0) throw new Error("Couldn't save your profile on this device. Please sign out and sign in again.");
}

export type DayRow = { day: string; questions: number; correct: number; seconds: number };
export async function fetchDaily(): Promise<DayRow[]> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const { data, error } = await db.rpc("qb_daily_counts", { _tz: tz });
  if (error) throw error;
  return (data ?? []) as DayRow[];
}

export type SubjectStat = { subject: string; total: number; attempted: number; correct: number };
export async function fetchSubjectStats(): Promise<SubjectStat[]> {
  const { data, error } = await db.rpc("qb_subject_stats");
  if (error) throw error;
  return (data ?? []) as SubjectStat[];
}

export async function resetProgress(subject: string | null) {
  const { error } = await db.rpc("qb_reset", { _subject: subject });
  if (error) throw error;
}

/** Shrinks a picked photo to a 256px square JPEG data URL. */
export function photoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error("Couldn't read this photo. Please choose a JPG or PNG image."));
    const img = new Image();
    img.onload = () => {
      const s = 256;
      const c = document.createElement("canvas");
      c.width = s;
      c.height = s;
      const ctx = c.getContext("2d")!;
      const m = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
      URL.revokeObjectURL(img.src);
      if (!img.width || !img.height) { fail(); return; }
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); fail(); };
    img.src = URL.createObjectURL(file);
  });
}

export type DayActivity = {
  questions: { first_at: string; last_at: string; subject: string; chapter: string | null; questions: number; correct: number; seconds: number }[];
  sessions: { started_at: string; ended_at: string | null; subject: string | null; mode: string | null; seconds: number | null; status: string | null; deep: boolean | null }[];
  tests: { at: string; title: string; score: number | null; correct: number | null; wrong: number | null; seconds: number | null }[];
  blitz: { at: string; score: number; seconds: number }[];
};
/** Everything the signed-in student did on one local calendar day, for the learning timeline. */
export async function fetchDayActivity(day: Date): Promise<DayActivity> {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  const { data, error } = await db.rpc("qb_day_activity", { p_start: start.toISOString(), p_end: end.toISOString() });
  if (error) throw error;
  const d = (data ?? {}) as Partial<DayActivity>;
  return { questions: d.questions ?? [], sessions: d.sessions ?? [], tests: d.tests ?? [], blitz: d.blitz ?? [] };
}
