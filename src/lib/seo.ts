// Search-engine basics shared by public pages: canonical URL, social preview and structured data.
export const SITE_URL = "https://elixir.nirmayacare.com";
export const SITE_NAME = "Elixir by Nirmaya Care";
export const SOCIAL_IMAGE = `${SITE_URL}/og-image.png`;
export const LOGO_IMAGE = `${SITE_URL}/icon-512.png`;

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
      name: "Elixir",
      alternateName: [SITE_NAME, "Elixir NEET PG"],
      legalName: "RAGHAV TUTION CENTER",
      url: `${SITE_URL}/`,
      email: "elixir@nirmayacare.com",
      telephone: "+91-9108630772",
      logo: LOGO_IMAGE,
      parentOrganization: { "@type": "Organization", name: "Nirmaya Care", url: "https://nirmayacare.com" },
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
      image: LOGO_IMAGE,
      publisher: { "@id": `${SITE_URL}/#org` },
      audience: { "@type": "EducationalAudience", educationalRole: "student", audienceType: "Medical students, doctors and NEET PG / FMGE / INI-CET aspirants" },
      educationalUse: "Exam preparation",
      teaches: SUBJECTS,
      offers: { "@type": "Offer", url: `${SITE_URL}/plans`, priceCurrency: "INR", category: "Subscription" },
    },
  ],
};

type Crumb = { name: string; path: string };

/** BreadcrumbList structured data, e.g. breadcrumbs([{ name: "Subjects", path: "/subjects" }]). Home is added first. */
export function breadcrumbs(items: Crumb[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...items].map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.path}`,
    })),
  };
}

/** FAQPage structured data. Only use for questions that are visible on the page. */
export function faqPage(items: readonly { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

/** Full head for a public page: title, description, canonical, Open Graph, Twitter and optional JSON-LD. */
export function seoHead(o: {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  jsonLd?: object[];
  noindex?: boolean;
  image?: string;
}) {
  const c = canonical(o.path);
  const image = o.image ?? SOCIAL_IMAGE;
  return {
    meta: [
      { title: o.title },
      { name: "description", content: o.description },
      { property: "og:title", content: o.title },
      { property: "og:description", content: o.description },
      { property: "og:type", content: o.type ?? "website" },
      { property: "og:image", content: image },
      { name: "twitter:title", content: o.title },
      { name: "twitter:description", content: o.description },
      ...(o.noindex ? [NOINDEX] : []),
      ...c.meta,
    ],
    links: c.links,
    scripts: o.jsonLd?.length
      ? [{ type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", "@graph": o.jsonLd }) }]
      : [],
  };
}
