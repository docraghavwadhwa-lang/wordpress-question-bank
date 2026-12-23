import { breadcrumbs, seoHead } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BookOpen,
  ClipboardList,
  ClipboardCheck,
  Bookmark,
  CircleAlert,
  Zap,
  Flame,
  Download,
  Crown,
  Eye,
  Trees,
  ListTodo,
  Headphones,
  Users,
  MessagesSquare,
  Trophy,
  Lock,
  Sparkles,
  Flag,
  Bell,
  Smartphone,
  StickyNote,
  AlarmClock,
  Droplet,
  NotebookPen,
} from "lucide-react";
import { AppHeader } from "@/components/qbank/AppHeader";
import { Button } from "@/components/ui/button";
import { useNativeApp } from "@/lib/store-mode";
import { LegalLinks, MedicalDisclaimer } from "@/components/legal/Legal";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
const sections = [
  {
    title: "Find your quiz",
    icon: BookOpen,
    text: "Open Quizzes in the bottom bar, choose a subject, then select a chapter bank. Search stays within the subject you are viewing. Free labels identify available samples; a Pro lock means you need access to that subject. Image-based questions lets you choose a subject and chapter to practise only questions with images in their stems. Subject-wise previous year papers lists past AIIMS, INI-CET and NEET PG papers by subject; any Pro plan opens all of them. Under each explanation, tap Listen to explanation to hear it read aloud. It starts almost at once, and you can pause, stop or choose 0.75×, 1×, 1.25×, 1.5× or 2× speed.",
  },
  {
    title: "Quiz mode and Test mode",
    icon: ClipboardCheck,
    text: "Quiz mode reveals the correct answer and explanation after each question. Test mode keeps them hidden until submission and lets you change answers or use the question palette. Choose a timer before starting; in Test mode it runs for the whole test. Quiz mode can pause and resume from Home; an unfinished test is not saved.",
  },
  {
    title: "Skipped questions and reviews",
    icon: Eye,
    text: "At the end, submit your bank. After submitting, Review attempts shows your saved answers for that bank. Previous attempts also appears when you open the same bank again. Reviews are available for 72 hours.",
  },
  {
    title: "Bookmarks",
    icon: Bookmark,
    text: "Tap the bookmark symbol while studying to save a question. On Home, open Bookmarks, choose a subject, then attempt those questions or read their solutions. Your saved selections belong only to your account.",
  },
  {
    title: "Highlights and sticky notes",
    icon: StickyNote,
    text: "While reading a solution, select text to highlight it in yellow, pink, green or blue, or tap Add note to pin a sticky note. In Review, the Sticky notes button lists every note in that quiz. On Home, open Sticky notes, choose a subject, then a chapter to read all your notes there, grouped under their topic names. Only you can see them.",
  },
  {
    title: "Mistake Vault",
    icon: CircleAlert,
    text: "Wrong answers go into your Mistake Vault. Open it on Home and select a subject to practise again. There is no 72-hour limit on these questions.",
  },
  {
    title: "Beat the Clock and Question of the Day",
    icon: Zap,
    text: "Take Beat the Clock from Home for a fresh daily challenge. Your result includes your rank. Question of the Day is a separate daily revision question and does not count towards your streak. In the Android app, enable Daily reminders to receive five study prompts through the day.",
  },
  {
    title: "Tests",
    icon: ClipboardList,
    text: "Open Tests in the bottom bar for timed Grand Tests, Mini Tests and Subject Tests. Grand Tests are listed in number order, followed by INI-CET pattern tests and Recalls. Switch to By subject to see mini and subject tests grouped under each subject, with how many you have attempted. After a test, Mistake notebook gathers every wrong answer by test and builds a Graphite notebook you can annotate and export as a PDF. Tests are in preview and will open for everyone soon. The timer keeps running if you leave and the test submits itself when time is up. Marking is +4 for correct and −1 for wrong. After submitting you see your score and can review every question with its explanation.",
  },
  {
    title: "Progress and streaks",
    icon: Flame,
    text: "Open Progress in the bottom bar for your streak flame, today's goal ring, Drops level, learning timeline, streak tracker, accuracy and subject statistics. Shortcuts there open To-do, Alarms, Mistake notebook, Mistake vault, Graphite and Beat the Clock. Under Your streak goals, choose how many questions a day keep your streak alive and set a streak target in days, then tap Save. Meet your daily question goal to keep the streak going.",
  },
  {
    title: "Focus sessions and your daily study goal",
    icon: Trees,
    text: "The Apothecary card on Home shows today's focus hours against your goal. Tap Enter Apothecary, pick a focus subject, add an optional session title and goal, then start a focus session. The timer keeps counting if you switch screens, and a small timer stays on screen. Set your daily focus goal in hours in Profile, or change Today's Target inside the Apothecary. From a session you can share a study card with your focus time and MCQs solved.",
  },
  {
    title: "To-do and suggestions",
    icon: ListTodo,
    text: "Tap the Tasks pill on Home to open To-do. Use My day, Important, Planned, All and Completed. Type a task and add words like tomorrow or in 3 days to set a date, or ! to mark it important. Open a task to set a date with Elixir's calendar, a priority, notes and an alarm. Suggestions come only from your own history in quizzes, tests, mistakes, bookmarks, Apothecary and Graphite. You can add or dismiss each one.",
  },
  {
    title: "Alarms and alarm clock",
    icon: AlarmClock,
    text: "In a task, choose In 30 min, In 1 hour, This evening, Tomorrow 8 AM, or set your own time. The alarm rings with a full-screen card, and you can snooze it for 5 minutes. Open Alarm clock from To-do to set repeating study alarms with a label, the days and a sound. Alarms ring while Elixir is open on your device, and your browser shows a notification if you allow it.",
  },
  {
    title: "Apothecary, Drops and rewards",
    icon: Droplet,
    text: "In the Apothecary, start a focus session and watch your vial fill. You can pause twice per session or give up, which cracks the vial. A completed session seals its vial on its own. You earn Drops: 1 for every 15 minutes of focus, 10 per sealed vial and 1 per correct quiz answer. Drops raise your level and unlock badges, and you can spend them on premium vials in the cabinet. Four vial shapes are free. Pro plans add a golden cork. Open the sidebar to see your Rack and Drops pages, and turn sound effects on or off there.",
  },
  {
    title: "Graphite notebooks and books",
    icon: NotebookPen,
    text: "Graphite is your notebook app. Create notebooks, flashcards, or tap Import books to bring in PDFs and textbooks; they appear under Books. In a notebook, swipe in Page by page mode to turn pages smoothly. Under Settings, Apple Pencil precision sets stroke smoothing, pressure (soft, normal or firm), hover preview on iPads that support Pencil hover, and tilt to shade. Turn off Draw with finger so only the Pencil writes and fingers scroll.",
  },
  {
    title: "Ambient sounds",
    icon: Headphones,
    text: "Tap Ambient Sounds next to your name on Home and choose Monsoon Rain, Quiet Library, Cozy Cafe, Lofi Beats or White Noise. Sounds loop without gaps for as long as you study. Use the volume slider to make them louder or softer; sliding it all the way down mutes them. While a sound plays, a small headphone button stays above the bottom bar so you can change or stop it from any page.",
  },
  {
    title: "Friends",
    icon: Users,
    text: "Open Friends from the Friends live pill on Home. Search for students by @handle, name or medical college and send a friend request; they appear as Pending until accepted. Your friends list shows who is online and who is studying now, with today's focus. Send a quick cheer (coffee, fire or strength) to motivate them, or unfriend someone from the list. The Friends live pill on Home shows how many friends are online.",
  },
  {
    title: "Study Rooms and chat",
    icon: MessagesSquare,
    text: "Tap Study Together on Home, or open Friends and choose Study Rooms. Create a room with a name, an optional description and a daily goal in hours per member, then share its 6-character invite code with batchmates. To join, enter a code under Join a Room with Code. Inside a room you can see each member's progress for today, cheer them and send live messages. If someone in the chat bothers you, open the menu next to their message to Report or Block them. Blocking hides their messages straight away and can be undone.",
  },
  {
    title: "Leaderboards",
    icon: Trophy,
    text: "Open Friends and choose Leaderboards to compare logged focus time and see your current rank.",
  },
  {
    title: "Study privacy",
    icon: Lock,
    text: "In Profile, under Study profile & Privacy, choose who sees your study hours: Everyone (public boards), All Buddies, or Hidden (private). Your study handle is what other students search for. Year of study and college are locked after setup.",
  },
  {
    title: "Elixir AI (Beta)",
    icon: Sparkles,
    text: "Tap Elixir AI (Beta) on Home to ask a study doubt. Pick a subject or keep All Subjects, then type your question. Answers are for learning support only; always check important clinical information against standard textbooks. You can clear the chat history at any time.",
  },
  {
    title: "Report a question",
    icon: Flag,
    text: "Found an error in a question, its answer or its explanation? Tap Report Question while studying, choose what's wrong and send it. The Elixir team reviews every report and corrects the question.",
  },
  {
    title: "Notifications and reminders",
    icon: Bell,
    text: "Tap the bell at the top to see announcements from the Elixir team. In the Android app, turn on Daily reminders to get study prompts at 8 AM, 12 PM, 4 PM, 8 PM and 9 PM.",
  },
  {
    title: "Your devices",
    icon: Smartphone,
    text: "One account can be used on two devices at a time. Signing in again on the same phone or browser keeps using the same slot. If both slots are taken, Elixir lists your devices with when each was last used; choose one to sign out and continue on the new one. Signing out from the menu frees that device's slot, and a device you haven't used for 30 days is freed automatically.",
  },
  {
    title: "Offline practice",
    icon: Download,
    text: "While connected, tap Download on Home and wait until your questions are saved. Free samples and all subjects included in your active subscription can be saved. Trial users cannot download. Paid offline access stays tied to your account, sign-in session and subscription expiry, and rechecks when you reconnect. Downloaded images are available in the Android app; on the website, images must have been loaded online first.",
  },
  {
    title: "Pro plans and free trials",
    icon: Crown,
    text: "Choose Reagent, Catalyst or Panacea for the subjects you need. AIR-PG is already included in the displayed offer; another valid coupon reduces the offer price. Cashfree-confirmed payments activate your plan automatically. Request a 14-day full-access trial from Plans or a locked bank; approval may take up to 24 hours and the team can adjust the duration. Your gold crown shows your active Pro plan details.",
  },
] as const;
const NATIVE_PRO_TEXT =
  "Reagent, Catalyst and Panacea plans unlock the subjects you need. Plans can't be bought in the Android app: to upgrade or renew your plan, please visit elixir.nirmayacare.com from your browser, then sign in here with the same account. Request a 14-day full-access trial from a locked bank; approval may take up to 24 hours and the team can adjust the duration. Your gold crown shows your active Pro plan details.";
export const Route = createFileRoute("/guide")({
  head: () =>
    seoHead({
      title: "How to Use Elixir | Medical MCQ Study Guide",
      description:
        "A guide to Elixir Quizzes, Quiz and Test modes, reviews, Graphite notebooks, alarms, Apothecary Drops, focus sessions, Study Rooms, friends, ambient sounds, trials and offline study.",
      path: "/guide",
      type: "article",
      jsonLd: [
        breadcrumbs([{ name: "How to use Elixir", path: "/guide" }]),
        {
          "@type": "HowTo",
          name: "How to use Elixir",
          step: sections.map((s, i) => ({
            "@type": "HowToStep",
            position: i + 1,
            name: s.title,
            text: s.text,
          })),
        },
      ],
    }),
  component: Guide,
});
function Guide() {
  const native = useNativeApp();
  return (
    <div className="min-h-screen pb-24">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <img
          src="/icon-192.png"
          alt="Elixir by Nirmaya Care"
          className="mb-6 h-14 w-14 rounded-lg"
        />
        <h1 className="text-4xl text-primary">How to use Elixir</h1>
        <p className="mt-3 mb-8 text-muted-foreground">
          Your study companion, from your first question to your next revision.
        </p>
        <Accordion type="multiple" defaultValue={["Find your quiz"]}>
          {sections.map((s) => (
            <AccordionItem key={s.title} value={s.title}>
              <AccordionTrigger className="text-left text-base">
                <span className="flex items-center gap-3">
                  <s.icon className="h-5 w-5 shrink-0 text-accent" />
                  {s.title}
                </span>
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                {native && s.title === "Pro plans and free trials" ? NATIVE_PRO_TEXT : s.text}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/" hash="qbanks">
              Open Quizzes
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/app">Add Elixir to your phone</Link>
          </Button>
        </div>
        <div className="mt-12 space-y-4 border-t pt-6 text-muted-foreground">
          <MedicalDisclaimer />
          <LegalLinks />
        </div>
      </main>
    </div>
  );
}
