import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, faqPage, seoHead } from "@/lib/seo";

const PATH = "/als";
const TITLE = "Amyotrophic Lateral Sclerosis (ALS): High-Yield Notes for NEET PG";
const DESCRIPTION =
  "ALS (motor neurone disease) for NEET PG, INI-CET and FMGE: UMN + LMN signs, genetics (C9orf72, SOD1, TDP-43), variants, EMG, El Escorial criteria, riluzole, edaravone, tofersen, and practice MCQs.";

const QUICK_RECALL: [string, string][] = [
  ["Also called", "Motor neurone disease (MND), Lou Gehrig disease, Charcot disease"],
  ["Lesion", "Upper motor neuron (Betz cells, corticospinal tract) + lower motor neuron (anterior horn cells, motor cranial nerve nuclei)"],
  ["Hallmark", "UMN and LMN signs together in the same region, with no sensory loss"],
  ["Peak onset", "55–65 years; men slightly more than women"],
  ["Sporadic vs familial", "90–95% sporadic, 5–10% familial (mostly autosomal dominant)"],
  ["Commonest gene", "C9orf72 hexanucleotide (GGGGCC) repeat expansion"],
  ["First gene found", "SOD1 (superoxide dismutase 1), chromosome 21"],
  ["Key inclusion", "TDP-43 aggregates (about 97% of cases); Bunina bodies in surviving motor neurons"],
  ["Spared", "Eye movements (III, IV, VI), bladder and bowel (Onuf nucleus), sensation"],
  ["Drug that prolongs survival", "Riluzole (anti-glutamate)"],
  ["Gene therapy", "Tofersen, intrathecal antisense oligonucleotide for SOD1-ALS"],
  ["Cause of death", "Respiratory failure, median 3–5 years after onset"],
];

const SIGNS: { umn: string; lmn: string }[] = [
  { umn: "Spasticity (clasp-knife)", lmn: "Flaccid weakness" },
  { umn: "Brisk reflexes, clonus", lmn: "Reduced or absent reflexes" },
  { umn: "Extensor plantar (Babinski)", lmn: "Muscle wasting" },
  { umn: "Brisk jaw jerk", lmn: "Fasciculations, including the tongue" },
  { umn: "Pseudobulbar affect (inappropriate laughing or crying)", lmn: "Cramps" },
  { umn: "Spastic, slow tongue (pseudobulbar palsy)", lmn: "Wasted, fasciculating tongue (bulbar palsy)" },
];

const VARIANTS: [string, string, string][] = [
  ["Classic ALS (Charcot type)", "UMN + LMN", "Asymmetric limb onset, about two thirds of cases"],
  ["Progressive bulbar palsy", "LMN, bulbar", "Dysarthria, dysphagia, tongue wasting; commoner in older women; worse prognosis"],
  ["Pseudobulbar palsy", "UMN, bulbar", "Spastic dysarthria, brisk jaw jerk, emotional lability"],
  ["Progressive muscular atrophy", "LMN only", "Wasting and fasciculations without UMN signs; slower course"],
  ["Primary lateral sclerosis", "UMN only", "Slowly progressive spastic paraparesis; best prognosis"],
  ["Flail arm (Vulpian–Bernhardt)", "Mostly LMN", "Proximal, symmetric arm weakness; legs spared for years"],
  ["Flail leg", "Mostly LMN", "Distal leg weakness, pseudo-polyneuritic"],
  ["ALS–FTD", "UMN + LMN + cortex", "Behavioural frontotemporal dementia; strongly linked to C9orf72"],
];

const MIMICS: [string, string][] = [
  ["Cervical spondylotic myelopathy", "LMN signs in arms + UMN signs in legs, but neck pain, sensory level and sphincter symptoms; MRI cervical spine"],
  ["Multifocal motor neuropathy", "Pure LMN, asymmetric, conduction block on nerve conduction, anti-GM1 antibodies; responds to IVIG"],
  ["Kennedy disease (SBMA)", "X-linked CAG repeat in the androgen receptor gene; bulbar + limb LMN, gynaecomastia, sensory neuropathy"],
  ["Hirayama disease (monomelic amyotrophy)", "Young men, one forearm and hand (C7–T1), stops progressing after a few years"],
  ["Madras motor neurone disease", "South India, young onset, LMN weakness with sensorineural deafness and bulbar palsy"],
  ["Others to exclude", "Hyperthyroidism, B12 deficiency, lead poisoning, inclusion body myositis, myasthenia gravis"],
];

const MCQS: { q: string; options: string[]; answer: number; why: string }[] = [
  {
    q: "A 58-year-old man has wasting of the hand muscles with fasciculations, brisk biceps reflexes and an extensor plantar response. Sensation is normal. What is the most likely diagnosis?",
    options: ["Syringomyelia", "Amyotrophic lateral sclerosis", "Guillain–Barré syndrome", "Subacute combined degeneration"],
    answer: 1,
    why: "LMN signs (wasting, fasciculations) and UMN signs (brisk reflexes, Babinski) in the same patient, with normal sensation, are the hallmark of ALS. Syringomyelia and subacute combined degeneration cause sensory loss; GBS gives areflexia.",
  },
  {
    q: "Which of the following is characteristically spared in ALS?",
    options: ["Tongue movements", "Swallowing", "Extraocular movements", "Respiratory muscles"],
    answer: 2,
    why: "The oculomotor, trochlear and abducens nuclei are spared, so eye movements stay normal until very late. Bladder and bowel (Onuf nucleus) and sensation are also spared.",
  },
  {
    q: "The most common genetic cause of familial ALS is:",
    options: ["SOD1 mutation", "C9orf72 repeat expansion", "FUS mutation", "SMN1 deletion"],
    answer: 1,
    why: "The C9orf72 GGGGCC hexanucleotide expansion is the commonest cause of familial ALS and of familial ALS–FTD. SOD1 was the first gene described. SMN1 deletion causes spinal muscular atrophy.",
  },
  {
    q: "Riluzole acts in ALS by:",
    options: ["Scavenging free radicals", "Inhibiting glutamate release", "Blocking acetylcholinesterase", "Reducing SOD1 protein synthesis"],
    answer: 1,
    why: "Riluzole reduces glutamate excitotoxicity (it inhibits glutamate release and blocks sodium channels). It prolongs survival by about 2–3 months; monitor liver enzymes. Edaravone is the free-radical scavenger; tofersen lowers SOD1 protein.",
  },
  {
    q: "Eosinophilic intracytoplasmic inclusions in the surviving motor neurons of ALS patients are called:",
    options: ["Lewy bodies", "Pick bodies", "Bunina bodies", "Hirano bodies"],
    answer: 2,
    why: "Bunina bodies are small eosinophilic inclusions typical of ALS. Lewy bodies: Parkinson disease. Pick bodies: Pick disease (FTD). Hirano bodies: Alzheimer disease.",
  },
  {
    q: "A man with progressive wasting of both arms and legs shows conduction block on nerve conduction studies and high anti-GM1 antibodies. The best treatment is:",
    options: ["Riluzole", "IVIG", "Edaravone", "Oral corticosteroids"],
    answer: 1,
    why: "This is multifocal motor neuropathy, the key treatable ALS mimic. It responds to intravenous immunoglobulin, while steroids can make it worse. Always look for conduction block before labelling a pure LMN picture as ALS.",
  },
];

const FAQS = [
  { q: "Is ALS an upper or lower motor neuron disease?", a: "Both. ALS damages upper motor neurons in the motor cortex and corticospinal tracts and lower motor neurons in the brainstem and anterior horn of the spinal cord, so a patient shows spasticity and brisk reflexes alongside wasting and fasciculations." },
  { q: "Why is it called amyotrophic lateral sclerosis?", a: "Amyotrophic means muscle wasting from loss of lower motor neurons. Lateral sclerosis refers to the hardening (gliosis) of the lateral columns of the spinal cord, where the corticospinal tracts degenerate." },
  { q: "Which drugs are used for ALS?", a: "Riluzole is the standard drug and modestly prolongs survival. Edaravone can slow functional decline in selected patients. Tofersen is an intrathecal antisense drug for patients with SOD1 mutations. Non-invasive ventilation and PEG feeding also improve survival and quality of life." },
  { q: "How is ALS diagnosed?", a: "Diagnosis is clinical, supported by EMG showing active and chronic denervation in several regions with normal sensory nerve studies. MRI and blood tests are done to exclude mimics. The El Escorial, Awaji and Gold Coast criteria are used to classify certainty." },
];

export const Route = createFileRoute("/als")({
  head: () =>
    seoHead({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      type: "article",
      jsonLd: [breadcrumbs([{ name: "Medicine", path: "/subjects" }, { name: "ALS", path: PATH }]), faqPage(FAQS)],
    }),
  component: AlsPage,
});

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-foreground">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.join("|")} className="border-t align-top">
              {r.map((c, i) => <td key={i} className={i === 0 ? "px-3 py-2 font-medium text-foreground" : "px-3 py-2"}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AlsPage() {
  return (
    <PublicPage
      crumbs={[{ name: "Medicine", to: "/subjects" }, { name: "ALS", to: PATH }]}
      eyebrow="Medicine · Neurology"
      title="Amyotrophic Lateral Sclerosis (ALS)"
      intro={
        <p>
          ALS is a progressive, fatal neurodegenerative disease of both upper and lower motor neurons and the most common
          motor neurone disease in adults. It is a favourite of NEET PG, INI-CET and FMGE examiners because one clinical
          picture tests neuroanatomy, pathology, genetics and pharmacology at once. These are the high-yield points, with
          practice MCQs at the end.
        </p>
      }
    >
      <Section title="Quick recall">
        <Table head={["Point", "What to remember"]} rows={QUICK_RECALL} />
      </Section>

      <Section title="Pathology and genetics">
        <p>
          The disease destroys the large pyramidal (Betz) cells of the motor cortex, the corticospinal tracts, the motor
          nuclei of the brainstem and the anterior horn cells of the spinal cord. Gliosis of the lateral columns gives the
          name "lateral sclerosis"; denervation atrophy of muscle gives "amyotrophic".
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>TDP-43</strong> ubiquitinated inclusions are found in about 97% of cases (except SOD1 and FUS cases).</li>
          <li><strong>Bunina bodies</strong>: small eosinophilic inclusions in surviving motor neurons. Skein-like inclusions are also seen.</li>
          <li><strong>Mechanisms</strong>: glutamate excitotoxicity, oxidative stress, protein aggregation and abnormal RNA processing.</li>
          <li><strong>Genes</strong>: C9orf72 (commonest, also linked to FTD), SOD1 (first described, chromosome 21), TARDBP (codes TDP-43) and FUS.</li>
        </ul>
      </Section>

      <Section title="Clinical features">
        <p>
          The typical patient is in their late 50s with painless, asymmetric weakness that spreads from one region to the next.
          About two thirds start in a limb, often the hand, with wasting of the thenar eminence and first dorsal interosseous
          while the hypothenar muscles are relatively spared (the <strong>split-hand sign</strong>). About a quarter start
          with bulbar symptoms: slurred speech, difficulty swallowing and choking. Rarely the first symptom is breathlessness
          from diaphragm weakness.
        </p>
        <Table head={["Upper motor neuron signs", "Lower motor neuron signs"]} rows={SIGNS.map((s) => [s.umn, s.lmn])} />
        <p>
          <strong>Spared</strong>: sensation, eye movements, bladder and bowel control, and usually cognition. Up to half of
          patients have some cognitive or behavioural change, and about 15% meet criteria for frontotemporal dementia.
        </p>
      </Section>

      <Section title="Variants of motor neurone disease">
        <Table head={["Variant", "Neurons involved", "Key features"]} rows={VARIANTS} />
      </Section>

      <Section title="Diagnosis">
        <p>ALS is a clinical diagnosis; there is no single test. Investigations confirm the pattern and exclude treatable mimics.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>EMG</strong>: active denervation (fibrillations, positive sharp waves, fasciculation potentials) plus chronic reinnervation (large, long-duration motor unit potentials) in several regions.</li>
          <li><strong>Nerve conduction</strong>: sensory studies normal; no conduction block (conduction block suggests multifocal motor neuropathy).</li>
          <li><strong>MRI brain and cervical spine</strong>: to exclude compressive myelopathy; may show corticospinal tract hyperintensity.</li>
          <li><strong>Bloods</strong>: CK may be mildly raised; check thyroid function, B12, calcium, serum protein electrophoresis.</li>
          <li><strong>Criteria</strong>: revised El Escorial and Awaji criteria grade certainty by the number of regions (bulbar, cervical, thoracic, lumbosacral) with UMN and LMN signs. The simpler Gold Coast criteria (2020) need progressive motor impairment, UMN + LMN signs in one region or LMN signs in two regions, and exclusion of other causes.</li>
        </ul>
      </Section>

      <Section title="Differential diagnosis (ALS mimics)">
        <Table head={["Condition", "Clue"]} rows={MIMICS} />
      </Section>

      <Section title="Management">
        <p><strong>Disease-modifying drugs</strong></p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Riluzole</strong> 50 mg twice daily: reduces glutamate release; prolongs survival by about 2–3 months. Monitor liver enzymes and blood counts.</li>
          <li><strong>Edaravone</strong> (IV or oral): free-radical scavenger; slows functional decline in selected early patients.</li>
          <li><strong>Tofersen</strong> (intrathecal): antisense oligonucleotide that lowers SOD1 protein, for SOD1-mutation ALS.</li>
        </ul>
        <p><strong>Supportive care (multidisciplinary)</strong></p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Breathing</strong>: non-invasive ventilation (BiPAP) improves survival and quality of life; start with symptoms of hypoventilation or a falling FVC (below about 50%).</li>
          <li><strong>Nutrition</strong>: PEG or RIG tube when weight loss exceeds 10% or swallowing is unsafe, ideally before FVC falls below 50%.</li>
          <li><strong>Sialorrhoea</strong>: glycopyrrolate, amitriptyline, atropine drops or botulinum toxin to salivary glands.</li>
          <li><strong>Spasticity</strong>: baclofen or tizanidine. <strong>Cramps</strong>: mexiletine. <strong>Pseudobulbar affect</strong>: dextromethorphan–quinidine.</li>
          <li>Speech therapy, communication aids, physiotherapy, and early discussion of advance care plans.</li>
        </ul>
      </Section>

      <Section title="Prognosis">
        <p>
          Median survival is 3–5 years from symptom onset, and about 10% live beyond 10 years. Death is usually from
          respiratory failure or aspiration pneumonia. Bulbar onset, older age, rapid early progression, low FVC and
          cognitive impairment predict a shorter course; primary lateral sclerosis and progressive muscular atrophy run
          slower.
        </p>
      </Section>

      <Section title="Practice MCQs">
        <ol className="space-y-6">
          {MCQS.map((m, i) => (
            <li key={m.q} className="rounded-lg border p-4">
              <p className="font-medium text-foreground">{i + 1}. {m.q}</p>
              <ol className="mt-2 space-y-1 pl-1">
                {m.options.map((o, j) => <li key={o}>{String.fromCharCode(65 + j)}. {o}</li>)}
              </ol>
              <details className="mt-3">
                <summary className="cursor-pointer text-primary">Show answer</summary>
                <p className="mt-2"><strong className="text-foreground">Answer: {String.fromCharCode(65 + m.answer)}. {m.options[m.answer]}</strong></p>
                <p className="mt-1">{m.why}</p>
              </details>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Frequently asked questions">
        <dl className="space-y-4">
          {FAQS.map((f) => (
            <div key={f.q}>
              <dt className="font-medium text-foreground">{f.q}</dt>
              <dd className="mt-1">{f.a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <p className="mt-8 text-sm text-muted-foreground">
        Practise more neurology questions in{" "}
        <Link to="/subjects" className="text-primary underline-offset-4 hover:underline">Elixir's subject-wise question bank</Link>.
      </p>
      <StartCta />
    </PublicPage>
  );
}
