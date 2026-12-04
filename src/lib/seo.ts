// Search-engine basics shared by public pages: canonical URL, social preview and structured data.
export const SITE_URL = "https://elixir.nirmayacare.com";
export const SITE_NAME = "Elixir by Nirmaya Care";
export const SOCIAL_IMAGE = `${SITE_URL}/icon-512.png`;

export const HOME_TITLE = "Elixir | Medical MCQ Question Bank for NEET PG, FMGE & MBBS";
export const HOME_DESCRIPTION =
  "Prepare for NEET PG, INI-CET, and FMGE with 16,000+ high-yield medical MCQs across 19 subjects. Detailed clinical explanations, timed tests, and streak tracking.";

/** Canonical link + og:url for a public page, e.g. canonical("/plans"). */
export function canonical(path: string) {
  const url = `${SITE_URL}${path === "/" ? "/" : path}`;
  return {
    meta: [{ property: "og:url", content: url }],
    links: [{ rel: "canonical", href: url }],
  };
}

/** Keep private or transactional pages out of Google. */
export const NOINDEX = { name: "robots", content: "noindex, follow" };

const SUBJECTS = [
  "Anaesthesia", "Anatomy", "Biochemistry", "Dermatology", "ENT", "Forensic Medicine (FMT)", "Medicine",
  "Microbiology", "Obstetrics & Gynaecology", "Ophthalmology", "Orthopaedics", "Pathology", "Pediatrics",
  "Pharmacology", "Physiology", "Community Medicine (PSM)", "Psychiatry", "Radiology", "Surgery",
];

export const HOME_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#org`,
      name: "Nirmaya Care",
      url: "https://nirmayacare.com",
      email: "elixir@nirmayacare.com",
      logo: SOCIAL_IMAGE,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Elixir",
      alternateName: SITE_NAME,
      url: `${SITE_URL}/`,
      inLanguage: "en-IN",
      publisher: { "@id": `${SITE_URL}/#org` },
    },
    {
      "@type": "EducationalApplication",
      "@id": `${SITE_URL}/#app`,
      name: "Elixir",
      alternateName: "Elixir Medical MCQ Question Bank",
      url: `${SITE_URL}/`,
      description: HOME_DESCRIPTION,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web, Android",
      inLanguage: "en-IN",
      image: SOCIAL_IMAGE,
      publisher: { "@id": `${SITE_URL}/#org` },
      audience: { "@type": "EducationalAudience", educationalRole: "student", audienceType: "Medical students, doctors and NEET PG / FMGE / INI-CET aspirants" },
      educationalUse: "Exam preparation",
      teaches: SUBJECTS,
      offers: { "@type": "Offer", url: `${SITE_URL}/plans`, priceCurrency: "INR", category: "Subscription" },
    },
  ],
};
