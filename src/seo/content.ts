// Copy for Elixir's public, indexable pages (exam pages, subject pages, FAQ, about).
// Keep exam facts general and point to the official bulletin: dates and patterns change every year.
import catalog from "./subject-catalog.json";

export type CatalogChapter = { name: string; questions: number; topics: string[] };
export type CatalogSubject = { subject: string; questions: number; chapters: CatalogChapter[] };

/** Snapshot of the public deck list (subjects, chapters, topics, question counts). Refresh with scripts/refresh-subject-catalog.mjs. */
export const CATALOG = catalog as { generatedAt: string; subjects: CatalogSubject[] };
export const TOTAL_QUESTIONS = CATALOG.subjects.reduce((n, s) => n + s.questions, 0);
/** Rounded down to the nearest thousand for headlines ("16,000+"). */
export const QUESTIONS_HEADLINE = `${(Math.floor(TOTAL_QUESTIONS / 1000) * 1000).toLocaleString("en-IN")}+`;

type SubjectInfo = { slug: string; name: string; short: string; intro: string; focus: string[] };

/** Keyed by the stored deck subject name. Order follows the MBBS phases. */
export const SUBJECT_INFO: Record<string, SubjectInfo> = {
  Anatomy: { slug: "anatomy", name: "Anatomy", short: "Anatomy", intro: "Anatomy questions in NEET PG and INI-CET increasingly test applied and clinical anatomy: nerve injuries, blood supply, embryological defects and radiological landmarks, not just rote origin and insertion.", focus: ["Nerve lesions and their clinical signs", "Embryology and congenital anomalies", "Histology identification", "Applied anatomy of the limbs, thorax, abdomen and head and neck"] },
  Physiology: { slug: "physiology", name: "Physiology", short: "Physiology", intro: "Physiology rewards understanding over memory. Questions on cardiac cycles, renal handling, respiratory curves and endocrine feedback often reuse the same principles in new clinical settings.", focus: ["Cardiovascular and respiratory physiology", "Renal physiology and acid–base", "Nerve and muscle physiology", "Endocrine feedback loops"] },
  Biochemistry: { slug: "biochemistry", name: "Biochemistry", short: "Biochemistry", intro: "Biochemistry questions cluster around metabolic pathways, enzyme defects, vitamins and molecular biology. Linking each enzyme deficiency to its clinical picture is the fastest way to score.", focus: ["Inborn errors of metabolism", "Vitamins and their deficiencies", "Molecular biology and genetics techniques", "Lipid, carbohydrate and amino-acid metabolism"] },
  Pathology: { slug: "pathology", name: "Pathology", short: "Pathology", intro: "Pathology links every clinical subject. Expect image-based questions on histopathology and blood films alongside general pathology, haematology and systemic pathology.", focus: ["Cell injury, inflammation and neoplasia", "Haematology and blood banking", "Systemic pathology", "Histopathology image recognition"] },
  Pharmacology: { slug: "pharmacology", name: "Pharmacology", short: "Pharmacology", intro: "Pharmacology questions test mechanisms of action, adverse effects, drugs of choice and interactions. Newer drugs and recent approvals appear regularly.", focus: ["Autonomic and CNS pharmacology", "Antimicrobials and drug of choice", "Adverse effects and drug interactions", "Anticancer and immunomodulator drugs"] },
  Microbiology: { slug: "microbiology", name: "Microbiology", short: "Microbiology", intro: "Microbiology questions focus on identifying organisms from clinical vignettes, laboratory diagnosis, virulence factors and immunology.", focus: ["Bacteriology and laboratory diagnosis", "Virology", "Mycology and parasitology", "Immunology and hypersensitivity"] },
  FMT: { slug: "forensic-medicine", name: "Forensic Medicine & Toxicology", short: "Forensic Medicine", intro: "Forensic Medicine and Toxicology (FMT) is short but high-yield: injuries, postmortem changes, identification, medical law and common poisons are tested every year.", focus: ["Thanatology and postmortem changes", "Injuries and wound ballistics", "Medical jurisprudence and law", "Toxicology and common poisons"] },
  PSM: { slug: "community-medicine", name: "Community Medicine (PSM)", short: "Community Medicine", intro: "Community Medicine (PSM) carries a large share of marks. Epidemiology, biostatistics, national health programmes and vaccine schedules are tested in detail.", focus: ["Epidemiology and screening", "Biostatistics", "National health programmes", "Nutrition, environment and occupational health"] },
  Ophthalmology: { slug: "ophthalmology", name: "Ophthalmology", short: "Ophthalmology", intro: "Ophthalmology questions mix clinical images (fundus, slit lamp, visual field defects) with lens, glaucoma, retina and neuro-ophthalmology.", focus: ["Lens and cataract", "Glaucoma", "Retina and fundus images", "Neuro-ophthalmology and visual pathway lesions"] },
  ENT: { slug: "ent", name: "Otorhinolaryngology (ENT)", short: "ENT", intro: "ENT questions cover the ear, nose and throat with frequent clinical images, tuning-fork tests, audiometry and head and neck surgery.", focus: ["Ear anatomy, hearing tests and audiometry", "Nose and paranasal sinuses", "Larynx and pharynx", "Head and neck tumours"] },
  Medicine: { slug: "medicine", name: "General Medicine", short: "Medicine", intro: "Medicine is the largest clinical subject. Questions are long vignettes across cardiology, nephrology, endocrinology, neurology and infectious disease, often with ECGs and lab values.", focus: ["Cardiology and ECG interpretation", "Endocrinology and diabetes", "Nephrology and electrolytes", "Neurology and infectious diseases"] },
  Surgery: { slug: "surgery", name: "General Surgery", short: "Surgery", intro: "Surgery questions span trauma, GI and hepatobiliary surgery, breast, thyroid, urology and vascular surgery, with management steps tested as often as diagnosis.", focus: ["Trauma and ATLS principles", "GI and hepatobiliary surgery", "Breast, thyroid and endocrine surgery", "Urology and vascular surgery"] },
  "Obstetrics & Gyenacology": { slug: "obstetrics-gynaecology", name: "Obstetrics & Gynaecology (OBG)", short: "OBG", intro: "Obstetrics & Gynaecology (OBG) questions test normal and abnormal labour, antenatal care, high-risk pregnancy, gynaecological oncology, infertility and contraception.", focus: ["Antenatal care and high-risk pregnancy", "Labour and its complications", "Gynaecological oncology", "Infertility, menstrual disorders and contraception"] },
  Pediatrics: { slug: "paediatrics", name: "Paediatrics", short: "Paediatrics", intro: "Paediatrics questions cover growth and development milestones, neonatology, immunisation, nutrition and paediatric infections and genetic syndromes.", focus: ["Growth and developmental milestones", "Neonatology", "Immunisation schedule", "Genetic syndromes and paediatric infections"] },
  Orthopaedics: { slug: "orthopaedics", name: "Orthopaedics", short: "Orthopaedics", intro: "Orthopaedics questions focus on fractures and their complications, nerve injuries, bone tumours and paediatric orthopaedics, often with X-ray images.", focus: ["Fractures and dislocations", "Peripheral nerve injuries", "Bone tumours", "Paediatric orthopaedics"] },
  Dermatology: { slug: "dermatology", name: "Dermatology", short: "Dermatology", intro: "Dermatology is heavily image-based: recognising lesions, bullous disorders, infections, leprosy and STIs from clinical photographs.", focus: ["Papulosquamous disorders", "Vesiculobullous disorders", "Leprosy and skin infections", "Sexually transmitted infections"] },
  Psychiatry: { slug: "psychiatry", name: "Psychiatry", short: "Psychiatry", intro: "Psychiatry questions test diagnostic criteria, psychopharmacology, substance use and defence mechanisms, usually as short clinical scenarios.", focus: ["Mood and psychotic disorders", "Anxiety and personality disorders", "Psychopharmacology", "Substance use disorders"] },
  Anaesthesia: { slug: "anaesthesia", name: "Anaesthesiology", short: "Anaesthesia", intro: "Anaesthesia questions cover pre-anaesthetic evaluation, airway management, anaesthetic agents, muscle relaxants and regional anaesthesia.", focus: ["Pre-anaesthetic evaluation", "Airway equipment and management", "Inhalational and intravenous agents", "Local and regional anaesthesia"] },
  Radiology: { slug: "radiology", name: "Radiology", short: "Radiology", intro: "Radiology questions test image interpretation, choice of investigation, radiation physics and radiotherapy, with classic signs on X-ray, CT and MRI.", focus: ["Classic radiological signs", "Choice of investigation", "Radiation physics and safety", "Radiotherapy basics"] },
};

export const SUBJECTS = Object.entries(SUBJECT_INFO).map(([key, info]) => {
  const data = CATALOG.subjects.find((s) => s.subject === key);
  return { key, ...info, questions: data?.questions ?? 0, chapters: data?.chapters ?? [] };
});
export type SubjectPage = (typeof SUBJECTS)[number];
export const subjectBySlug = (slug: string) => SUBJECTS.find((s) => s.slug === slug);

export type ExamPage = {
  slug: string;
  exam: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  about: string[];
  how: string[];
  officialSite: { label: string; url: string };
  faqs: { q: string; a: string }[];
};

export const EXAMS: ExamPage[] = [
  {
    slug: "neet-pg-question-bank",
    exam: "NEET PG",
    title: `NEET PG Question Bank: ${QUESTIONS_HEADLINE} MCQs with Explanations | Elixir`,
    description: `Practise ${QUESTIONS_HEADLINE} NEET PG MCQs across all 19 subjects with detailed explanations, timed tests, image-based questions and an offline Android app. Start free.`,
    h1: "NEET PG question bank",
    intro: `Elixir is a NEET PG question bank with ${QUESTIONS_HEADLINE} MCQs across all 19 MBBS subjects, each with a detailed explanation. Practise chapter by chapter, take timed tests, revisit your mistakes and keep your streak going, on the web or in the Android app.`,
    about: [
      "NEET PG is the national entrance examination for postgraduate medical courses (MD, MS and PG diploma) in India, conducted by the National Board of Examinations in Medical Sciences (NBEMS).",
      "The paper is a computer-based test of single-best-answer MCQs drawn from all 19 MBBS subjects, with negative marking. The exact number of questions, sections, timing and marking scheme can change from year to year, so always check the latest information bulletin on the official NBEMS website.",
    ],
    how: [
      "Start with the free chapter samples in every subject to find your weak areas.",
      "Use Quiz mode while learning a chapter: you see the answer and explanation after each question.",
      "Switch to Test mode with a timer closer to the exam to practise speed and accuracy.",
      "Clear your Mistake Vault every week so wrong answers turn into right ones.",
      "Take the Daily Blitz to keep all subjects warm and compare your rank.",
    ],
    officialSite: { label: "NBEMS (natboard.edu.in)", url: "https://natboard.edu.in" },
    faqs: [
      { q: "Is Elixir enough for NEET PG preparation?", a: "Elixir is a question bank: it helps you practise, revise and find weak areas with explanations for every MCQ. Most students pair a question bank with their notes or standard textbooks." },
      { q: "Does Elixir cover all 19 NEET PG subjects?", a: "Yes. Elixir has chapter-wise question banks for all 19 subjects, from Anatomy to Radiology." },
      { q: "Can I try NEET PG questions for free?", a: "Yes. A share of the chapter banks in every subject is free after you sign in with Google, and you can request a 14-day full-access trial." },
    ],
  },
  {
    slug: "inicet-question-bank",
    exam: "INI-CET",
    title: `INI-CET Question Bank: AIIMS, JIPMER & PGIMER MCQs | Elixir`,
    description: `Prepare for INI-CET with ${QUESTIONS_HEADLINE} clinical MCQs and explanations across 19 subjects. Timed tests, image-based questions, revision tools and an offline app.`,
    h1: "INI-CET question bank",
    intro: `INI-CET questions are known for longer clinical vignettes and image-based items. Elixir gives you ${QUESTIONS_HEADLINE} MCQs with explanations, image-based practice and timed tests to build the speed and depth INI-CET needs.`,
    about: [
      "INI-CET (Institutes of National Importance Combined Entrance Test) is the entrance examination for postgraduate medical courses at institutes such as AIIMS, JIPMER, PGIMER Chandigarh and NIMHANS. It is conducted by AIIMS New Delhi.",
      "The exam is computer-based with MCQs across all MBBS subjects and is usually held more than once a year. Check the latest prospectus on the official AIIMS examinations website for dates, pattern and eligibility.",
    ],
    how: [
      "Practise image-based questions by subject to get used to clinical photographs, X-rays and specimens.",
      "Read every explanation, including for questions you got right: INI-CET often tests the next layer of detail.",
      "Use timed Test mode to practise reading long vignettes quickly.",
      "Revise bookmarked questions in the last weeks before the exam.",
    ],
    officialSite: { label: "AIIMS examinations (aiimsexams.ac.in)", url: "https://www.aiimsexams.ac.in" },
    faqs: [
      { q: "Is the same question bank useful for NEET PG and INI-CET?", a: "Yes. Both exams test the same 19 MBBS subjects. INI-CET tends to have longer clinical questions, so timed practice and image-based questions help most." },
      { q: "Does Elixir have image-based questions?", a: "Yes. You can choose a subject and chapter and practise only questions that have images in them." },
    ],
  },
  {
    slug: "fmge-question-bank",
    exam: "FMGE",
    title: `FMGE Question Bank: MCQs with Explanations | Elixir`,
    description: `Clear FMGE with ${QUESTIONS_HEADLINE} MCQs across all 19 subjects, detailed explanations, timed tests and an Android app that works offline. Start with free questions.`,
    h1: "FMGE question bank",
    intro: `Elixir helps foreign medical graduates prepare for FMGE with ${QUESTIONS_HEADLINE} MCQs across all 19 subjects, clear explanations and daily practice tools that work on the web and offline in the Android app.`,
    about: [
      "FMGE (Foreign Medical Graduate Examination) is the screening test that Indian citizens and OCIs with a primary medical qualification from outside India take to register to practise in India. It is conducted by NBEMS.",
      "The test is computer-based with MCQs across all MBBS subjects and is held more than once a year. Pass criteria, pattern and dates are published in the official information bulletin, so check the NBEMS website before you plan.",
    ],
    how: [
      "Work through every subject chapter by chapter in Quiz mode so no subject is left out.",
      "Set a daily question goal and keep your streak going: consistency matters more than marathon days.",
      "Use the Mistake Vault to revise only what you got wrong.",
      "Download your subjects in the Android app to practise offline while travelling.",
    ],
    officialSite: { label: "NBEMS (natboard.edu.in)", url: "https://natboard.edu.in" },
    faqs: [
      { q: "Is Elixir suitable for FMGE?", a: "Yes. FMGE tests all 19 MBBS subjects, which Elixir covers chapter by chapter with explanations for every question." },
      { q: "Can I study offline?", a: "Yes. In the Android app you can download free samples and your subscribed subjects and practise without internet." },
    ],
  },
];
export const examBySlug = (slug: string) => EXAMS.find((e) => e.slug === slug);

export const FAQS: { q: string; a: string }[] = [
  { q: "What is Elixir?", a: `Elixir by Nirmaya Care is a medical MCQ question bank for NEET PG, INI-CET, FMGE and MBBS students, with ${QUESTIONS_HEADLINE} questions across 19 subjects and a detailed explanation for every question.` },
  { q: "Which exams is Elixir for?", a: "NEET PG, INI-CET and FMGE, and for MBBS students revising subjects during their course. All of them test the same 19 MBBS subjects." },
  { q: "Is Elixir free?", a: "You can sign in with Google and practise a share of the chapter banks in every subject for free. Full access to a subject comes with an Elixir Pro plan, and you can request a 14-day full-access trial." },
  { q: "What do the Pro plans include?", a: "Reagent, Catalyst and Panacea plans unlock different groups of subjects for 1, 2 or 3 years. Panacea covers all 19 subjects. See the Plans page for current prices." },
  { q: "How do I pay?", a: "Plans are bought on the website through Cashfree. Confirmed payments activate your plan automatically. Plans cannot be bought inside the Android app." },
  { q: "Can I get a refund?", a: "Plans are a one-time purchase for a digital service, so refunds are given only for failed or duplicate charges, requested within 7 days. See the Refund & Cancellation policy for details." },
  { q: "Is there an app?", a: "Yes. Elixir has an Android app where you can download questions and practise offline. On iPhone you can add the website to your Home Screen." },
  { q: "On how many devices can I use one account?", a: "Two devices at a time. Signing in again on the same phone or browser reuses its slot, and you can sign out a device to free its slot." },
  { q: "What is the difference between Quiz mode and Test mode?", a: "Quiz mode shows the answer and explanation after each question. Test mode hides them until you submit, with an optional timer for the whole test." },
  { q: "What if I find a mistake in a question?", a: "Tap Report Question while studying. The Elixir team reviews every report and corrects the question." },
  { q: "Who runs Elixir?", a: "Elixir by Nirmaya Care is operated by RAGHAV TUTION CENTER. You can reach the team at elixir@nirmayacare.com." },
];
