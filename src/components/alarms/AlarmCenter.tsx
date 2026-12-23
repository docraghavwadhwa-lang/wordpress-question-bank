// Rings alarm-clock alarms and to-do reminders while the app is open.
import { useEffect, useRef, useState } from "react";
import { AlarmClock, BellOff, Clock3, ListChecks } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { fetchStudyTodos, updateStudyTodo, type StudyTodo } from "@/lib/library";
import {
  MISSION_KINDS,
  cleanLabel,
  dueAlarms,
  loadAlarms,
  loadSnoozes,
  markRang,
  notify,
  saveAlarms,
  saveSnoozes,
  startRinging,
  stopRinging,
  type AlarmSound,
  type WakeMission,
} from "@/lib/alarms";
import { WakeMissionRunner } from "./WakeMissions";
import { fmtTime } from "@/components/ui/elixir-pickers";

type Ringing =
  | {
      kind: "alarm";
      id: string;
      title: string;
      time: string;
      sound: AlarmSound;
      snoozed?: boolean;
      gentle?: boolean;
      mission?: WakeMission;
    }
  | { kind: "todo"; todo: StudyTodo; title: string; time: string };

export function AlarmCenter() {
  const { user } = useAuth();
  const [ringing, setRinging] = useState<Ringing | null>(null);
  const [onMission, setOnMission] = useState(false);
  const todos = useRef<StudyTodo[]>([]);

  // Keep a fresh copy of the user's to-dos that have reminders.
  useEffect(() => {
    if (!user) return;
    let live = true;
    const load = () =>
      void fetchStudyTodos(user.id).then((l) => {
        if (live) todos.current = l.filter((t) => t.remind_at && !t.completed);
      });
    load();
    const i = window.setInterval(load, 60_000);
    window.addEventListener("elixir-todos", load);
    return () => {
      live = false;
      window.clearInterval(i);
      window.removeEventListener("elixir-todos", load);
    };
  }, [user]);

  useEffect(() => {
    const tick = () => {
      if (ringing) return;
      const now = new Date();
      const hm = (d: Date) =>
        `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      const sz = loadSnoozes();
      const due = sz.find((x) => x.at <= now.getTime());
      if (due) {
        saveSnoozes(sz.filter((x) => x.id !== due.id));
        if (now.getTime() - due.at < 3600_000) {
          const src = loadAlarms().find((x) => x.id === due.alarmId);
          startRinging(due.sound, { gentle: !!src?.gentle });
          notify(due.title, "Snoozed alarm");
          setRinging({
            kind: "alarm",
            id: due.alarmId ?? due.id,
            title: due.title,
            time: fmtTime(hm(now)),
            sound: due.sound,
            snoozed: true,
            gentle: !!src?.gentle,
            ...(src?.mission ? { mission: src.mission } : {}),
          });
          return;
        }
      }
      const a = dueAlarms(loadAlarms(), now)[0];
      if (a) {
        saveAlarms(loadAlarms().map((x) => (x.id === a.id ? markRang(x, now) : x)));
        startRinging(a.sound, { gentle: !!a.gentle });
        notify(cleanLabel(a.label) || "Elixir alarm", fmtTime(a.time));
        setRinging({
          kind: "alarm",
          id: a.id,
          title: cleanLabel(a.label) || "Alarm",
          time: fmtTime(a.time),
          sound: a.sound,
          gentle: !!a.gentle,
          ...(a.mission ? { mission: a.mission } : {}),
        });
        return;
      }
      const fired = JSON.parse(localStorage.getItem("elixir-todo-rung") ?? "{}") as Record<
        string,
        string
      >;
      const t = todos.current.find(
        (x) =>
          x.remind_at &&
          new Date(x.remind_at) <= now &&
          now.getTime() - new Date(x.remind_at).getTime() < 6 * 3600_000 &&
          fired[x.id] !== x.remind_at,
      );
      if (t) {
        fired[t.id] = t.remind_at!;
        localStorage.setItem("elixir-todo-rung", JSON.stringify(fired));
        startRinging("chime");
        const time = new Date(t.remind_at!).toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
        });
        notify("To-do reminder", t.task);
        setRinging({ kind: "todo", todo: t, title: t.task, time });
      }
    };
    tick();
    const i = window.setInterval(tick, 5000);
    return () => window.clearInterval(i);
  }, [ringing]);

  if (!ringing) return null;
  const close = () => {
    stopRinging();
    setRinging(null);
    setOnMission(false);
  };
  const mission =
    ringing.kind === "alarm" && ringing.mission && ringing.mission.kind !== "none"
      ? ringing.mission
      : null;
  const stop = () => (mission ? setOnMission(true) : close());

  if (onMission && mission)
    return (
      <div className="fixed inset-0 z-[200] grid place-items-center bg-[#041a1b]/85 p-4 backdrop-blur-md animate-in fade-in duration-300">
        <div className="relative w-full max-w-sm overflow-hidden rounded-[2rem] border border-[#5fcfcb]/40 bg-gradient-to-b from-[#0e4c4e] to-[#072a2b] p-5 text-[#f3fbfb] shadow-2xl animate-in zoom-in-95 duration-300">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-widest text-[#5fcfcb]">
              {MISSION_KINDS.find((k) => k.kind === mission.kind)?.emoji} Wake-up mission
            </p>
            <button
              type="button"
              onClick={() => setOnMission(false)}
              className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold"
            >
              Back
            </button>
          </div>
          <WakeMissionRunner mission={mission} onDone={close} />
        </div>
      </div>
    );
  const snooze = async () => {
    const at = new Date(Date.now() + 5 * 60_000);
    if (ringing.kind === "todo") {
      await updateStudyTodo(ringing.todo.id, { remind_at: at.toISOString() });
      todos.current = todos.current.map((t) =>
        t.id === ringing.todo.id ? { ...t, remind_at: at.toISOString() } : t,
      );
    } else {
      saveSnoozes([
        ...loadSnoozes().filter((x) => x.alarmId !== ringing.id),
        {
          id: crypto.randomUUID(),
          alarmId: ringing.id,
          title: cleanLabel(ringing.title),
          sound: ringing.sound,
          at: at.getTime(),
        },
      ]);
    }
    close();
  };

  return (
    <div className="fixed inset-0 z-[200] grid place-items-center bg-[#041a1b]/80 p-6 backdrop-blur-md animate-in fade-in duration-300">
      <div className="relative w-full max-w-sm overflow-hidden rounded-[2rem] border border-[#5fcfcb]/40 bg-gradient-to-b from-[#0e4c4e] to-[#072a2b] p-7 text-center text-[#f3fbfb] shadow-2xl shadow-[#5fcfcb]/30 animate-in zoom-in-90 duration-500">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="pointer-events-none absolute left-1/2 top-[68px] h-24 w-24 -translate-x-1/2 rounded-full border-2 border-[#5fcfcb]/50 motion-safe:animate-ping"
            style={{ animationDelay: `${i * 0.5}s`, animationDuration: "1.8s" }}
          />
        ))}
        <div className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#5fcfcb] text-[#072a2b] shadow-xl motion-safe:animate-[wiggle_0.5s_ease-in-out_infinite]">
          {ringing.kind === "alarm" ? (
            <AlarmClock className="h-10 w-10" />
          ) : (
            <ListChecks className="h-10 w-10" />
          )}
        </div>
        <p className="relative mt-5 text-xs font-bold uppercase tracking-widest text-[#5fcfcb]">
          {ringing.kind === "alarm"
            ? ringing.snoozed
              ? "Alarm · snoozed"
              : "Alarm"
            : "To-do reminder"}
        </p>
        <p className="relative mt-1 font-mono text-5xl font-bold tabular-nums">{ringing.time}</p>
        <p className="relative mt-2 line-clamp-3 font-display text-xl">
          {cleanLabel(ringing.title)}
        </p>
        <div className="relative mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void snooze()}
            className="flex items-center justify-center gap-1.5 rounded-full bg-[#0e4547] py-3 text-sm font-semibold transition hover:bg-[#127a7c]"
          >
            <Clock3 className="h-4 w-4" /> Snooze 5 min
          </button>
          <button
            type="button"
            onClick={stop}
            className="flex items-center justify-center gap-1.5 rounded-full bg-[#5fcfcb] py-3 text-sm font-bold text-[#072a2b] transition hover:brightness-110"
          >
            <BellOff className="h-4 w-4" />{" "}
            {ringing.kind === "todo" ? "Got it" : mission ? "Start mission" : "Stop"}
          </button>
        </div>
      </div>
    </div>
  );
}
