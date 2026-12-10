// Evergreen study articles for the public blog. No exam dates or cut-offs here: those change every year.
export type BlogSection = { heading: string; paragraphs: string[]; list?: string[] };
export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  published: string;
  updated: string;
  readMinutes: number;
  intro: string;
  sections: BlogSection[];
  related: { label: string; to: string }[];
};

export const POSTS: BlogPost[] = [
  {
    slug: "how-to-use-a-question-bank-for-neet-pg",
    title: "How to use a NEET PG question bank without wasting questions",
    description: "A practical method for using a NEET PG question bank: when to do chapter MCQs, how to read explanations, and how to turn mistakes into marks.",
    published: "2026-12-10",
    updated: "2026-12-10",
    readMinutes: 5,
    intro: "Most aspirants own a question bank. Far fewer use it well. Doing thousands of MCQs only helps if each one teaches you something, so here is a simple method that makes every question count.",
    sections: [
      { heading: "Do chapter questions right after you study the chapter", paragraphs: ["The best time to attempt a chapter's MCQs is within a day of reading it. Your memory is fresh enough to answer, but not so fresh that you are only recognising sentences you just read. Questions done this way show you what you actually understood."] },
      { heading: "Read every explanation, including for correct answers", paragraphs: ["A correct answer can be a lucky guess. Reading the explanation confirms why the right option is right and why each wrong option is wrong. Those four mini-facts are often what the next exam question tests."] },
      { heading: "Keep a mistake list and revisit it", paragraphs: ["Your wrong answers are the most valuable questions you own. Revisit them after a few days and again after a few weeks. In Elixir, wrong answers go into the Mistake Vault automatically, so you can practise only those questions by subject."] },
      { heading: "Switch from learning mode to exam mode", paragraphs: ["Early on, use a mode that shows the answer after each question. In the last months, switch to timed tests where answers stay hidden until you submit. This trains speed, stamina and the habit of moving on from a hard question."], list: ["Learning phase: Quiz mode, chapter by chapter", "Consolidation: mixed subjects and the Mistake Vault", "Final phase: timed Test mode and daily mixed practice"] },
      { heading: "Measure progress by accuracy, not volume", paragraphs: ["Track accuracy by subject. A subject where you sit at 50% needs revision before more questions; a subject at 80% needs maintenance. Elixir's Progress page shows your accuracy for every subject."] },
    ],
    related: [{ label: "NEET PG question bank", to: "/neet-pg-question-bank" }, { label: "All subjects", to: "/subjects" }],
  },
  {
    slug: "daily-mcq-target-for-neet-pg",
    title: "How many MCQs a day should you solve for NEET PG?",
    description: "Work out a realistic daily MCQ target from the questions you have left, the days until your exam and how many revision rounds you want.",
    published: "2026-12-10",
    updated: "2026-12-10",
    readMinutes: 4,
    intro: "There is no magic number. The right daily target depends on how many questions you still have to do, how many days you have and how many times you want to revise. Here is how to work it out, and why a steady number beats occasional marathons.",
    sections: [
      { heading: "Start from what is left, not from what others do", paragraphs: ["Count the questions you have not attempted yet, decide how many full rounds you want (a first pass plus revision of mistakes is common), and divide by the days you can actually study. Leave one or two rest days a week: burnout costs more days than it saves."] },
      { heading: "A worked example", paragraphs: ["Say you have 12,000 questions left, 150 days to go, and you want one full pass plus a 30% revision of mistakes. That is about 15,600 questions. Studying six days a week gives about 129 study days, so roughly 121 questions a day."] },
      { heading: "Keep the target small enough to hit every day", paragraphs: ["A streak you can keep is worth more than an ambitious number you miss. Set a daily goal you can meet even on a bad day and treat anything extra as a bonus. In Elixir you can set the number of questions a day that keeps your streak alive."] },
      { heading: "Use the calculator", paragraphs: ["Our free daily MCQ target calculator does this sum for you and updates as you change the numbers."] },
    ],
    related: [{ label: "Daily MCQ target calculator", to: "/tools/daily-mcq-target" }, { label: "NEET PG question bank", to: "/neet-pg-question-bank" }],
  },
  {
    slug: "image-based-questions-neet-pg-inicet",
    title: "How to practise image-based questions for NEET PG & INI-CET",
    description: "Clinical photographs, X-rays, specimens and instruments appear across subjects. How to practise image-based MCQs so you recognise them on exam day.",
    published: "2026-12-10",
    updated: "2026-12-10",
    readMinutes: 4,
    intro: "Image-based questions can feel unpredictable, but most come from a limited set of classic images: skin lesions, fundus photographs, X-rays, histology slides, specimens and instruments. Practising them separately makes them far less intimidating.",
    sections: [
      { heading: "Know which subjects lean on images", paragraphs: ["Dermatology, Ophthalmology, Radiology, Orthopaedics, Pathology, ENT, Anatomy and Forensic Medicine use images heavily. Surgery and Medicine use them for clinical signs, instruments and ECGs."] },
      { heading: "Practise images on their own", paragraphs: ["Mixing image questions into regular practice means you see too few of them to build pattern recognition. In Elixir, the Image-based questions option lets you choose a subject and chapter and practise only questions with images in them."] },
      { heading: "Describe before you answer", paragraphs: ["Before looking at the options, say what you see: the lesion, its distribution, the key sign. This forces you to look properly instead of letting the options steer you."] },
      { heading: "Revise images in bursts", paragraphs: ["Short, frequent sessions of image questions work better than long ones. Bookmark the images you keep missing and revisit them in the last weeks."] },
    ],
    related: [{ label: "INI-CET question bank", to: "/inicet-question-bank" }, { label: "Dermatology MCQs", to: "/subjects/dermatology" }, { label: "Radiology MCQs", to: "/subjects/radiology" }],
  },
  {
    slug: "fmge-preparation-strategy",
    title: "FMGE preparation: a simple subject-by-subject plan",
    description: "How to plan FMGE preparation across all 19 subjects with daily MCQ practice, a mistake log and offline study.",
    published: "2026-12-10",
    updated: "2026-12-10",
    readMinutes: 4,
    intro: "FMGE covers all 19 MBBS subjects, so the biggest risk is leaving gaps. A plan that touches every subject, with daily questions and regular revision, protects you against that.",
    sections: [
      { heading: "Cover every subject at least once", paragraphs: ["List all 19 subjects and plan a first pass through each. Bigger subjects such as Medicine, Surgery, OBG, Community Medicine, Pathology and Pharmacology need more days, but even short subjects carry marks you can't afford to give away."] },
      { heading: "Practise questions every day", paragraphs: ["Do the chapter MCQs as you finish each chapter, and read the explanations. A daily question goal keeps you moving even on days when reading feels slow."] },
      { heading: "Turn mistakes into a revision list", paragraphs: ["Every wrong answer is a pointer to something to revise. Elixir collects them in the Mistake Vault so you can practise only those questions by subject."] },
      { heading: "Use idle time", paragraphs: ["Commutes and waiting rooms add up. The Elixir Android app lets you download questions and practise offline."] },
      { heading: "Check the official bulletin", paragraphs: ["Pattern, pass criteria and dates are published by NBEMS. Check the latest information bulletin on natboard.edu.in before you finalise your timeline."] },
    ],
    related: [{ label: "FMGE question bank", to: "/fmge-question-bank" }, { label: "All subjects", to: "/subjects" }],
  },
];
export const postBySlug = (slug: string) => POSTS.find((p) => p.slug === slug);
