import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, faqPage, seoHead } from "@/lib/seo";

const PATH = "/myasthenia-gravis";
const TITLE = "Myasthenia Gravis: High-Yield Notes & MCQs for NEET PG";
const DESCRIPTION = "Myasthenia gravis for NEET PG, INI-CET and FMGE: fatigable weakness, AChR and MuSK antibodies, diagnosis, thymectomy, myasthenic crisis and practice MCQs.";

const RECALL: [string, string][] = [
  ["Site of disease", "Postsynaptic neuromuscular junction"],
  ["Hallmark", "Fluctuating, fatigable skeletal-muscle weakness: worse with repeated activity, better after rest"],
  ["Common presentation", "Ptosis and diplopia; ocular symptoms may precede generalised weakness"],
  ["Usually preserved", "Sensation, pupils and tendon reflexes"],
  ["Antibodies", "Acetylcholine receptor (AChR) most commonly; MuSK and, in selected cases, LRP4"],
  ["Electrophysiology", "Decrement on low-frequency repetitive nerve stimulation; increased jitter on single-fibre EMG"],
  ["Thymus", "Thymic hyperplasia or thymoma may be associated; assess with chest imaging"],
  ["Symptomatic treatment", "Pyridostigmine, an acetylcholinesterase inhibitor"],
  ["Emergency", "Myasthenic crisis: respiratory or severe bulbar weakness requiring urgent hospital care"],
];

const COMPARISON: [string, string, string][] = [
  ["Site", "Postsynaptic", "Presynaptic"],
  ["Target", "AChR or related proteins such as MuSK", "P/Q-type voltage-gated calcium channels"],
  ["Weakness", "Ocular/bulbar symptoms often prominent", "Proximal leg weakness often prominent"],
  ["Reflexes", "Usually preserved", "Reduced; may improve briefly after exercise"],
  ["Autonomic features", "Not typical", "Dry mouth and other autonomic symptoms common"],
  ["Repeated activity", "Fatigability", "Brief facilitation may occur"],
  ["Association", "Thymic disease", "Small-cell lung cancer in a subset of patients"],
];

const MCQS: { q: string; options: string[]; answer: number; why: string }[] = [
  {
    q: "A woman has intermittent diplopia and ptosis that worsen late in the day. Pupillary responses and sensation are normal. The most likely site of dysfunction is:",
    options: ["Presynaptic calcium channels", "Postsynaptic neuromuscular junction", "Dorsal columns", "Upper motor neurons"],
    answer: 1,
    why: "Fatigable ocular weakness with normal pupils and sensation suggests myasthenia gravis, a postsynaptic neuromuscular-junction disorder.",
  },
  {
    q: "Which antibody is most commonly associated with autoimmune myasthenia gravis?",
    options: ["Anti-GM1", "Anti-acetylcholine receptor", "Anti-aquaporin-4", "Anti-voltage-gated calcium channel"],
    answer: 1,
    why: "AChR antibodies are the commonest. MuSK antibodies occur in a subgroup, while P/Q-type calcium-channel antibodies suggest Lambert–Eaton syndrome.",
  },
  {
    q: "A patient has suspected myasthenia gravis despite negative initial antibody tests. Which electrophysiological test is the most sensitive for impaired neuromuscular transmission?",
    options: ["Routine sensory nerve conduction", "Single-fibre electromyography", "Electroencephalography", "Visual evoked potentials"],
    answer: 1,
    why: "Single-fibre EMG detects increased jitter and is highly sensitive, although it is not specific for MG. Negative antibody tests do not exclude the diagnosis.",
  },
  {
    q: "Which drug improves myasthenic weakness by inhibiting acetylcholinesterase?",
    options: ["Pyridostigmine", "Riluzole", "Baclofen", "Levodopa"],
    answer: 0,
    why: "Pyridostigmine slows acetylcholine breakdown at the neuromuscular junction. It improves symptoms but does not treat the underlying autoimmunity.",
  },
  {
    q: "A patient with MG develops worsening dysphagia, a weak cough and breathlessness during an infection. What is the best immediate approach?",
    options: ["Wait for the antibody report", "Increase oral medication at home", "Urgent hospital assessment of airway and ventilation", "Arrange a routine outpatient thymectomy"],
    answer: 2,
    why: "This may be an impending myasthenic crisis. Airway protection and respiratory assessment come first; IVIG or plasma exchange and treatment of the trigger are hospital-based measures.",
  },
  {
    q: "Proximal leg weakness, dry mouth and reduced reflexes that briefly improve after exercise favour which diagnosis?",
    options: ["Myasthenia gravis", "Lambert–Eaton myasthenic syndrome", "Amyotrophic lateral sclerosis", "Multiple sclerosis"],
    answer: 1,
    why: "Autonomic symptoms, reduced reflexes and post-exercise facilitation point to Lambert–Eaton syndrome, a presynaptic calcium-channel disorder.",
  },
];

const FAQS = [
  { q: "Can myasthenia gravis occur with negative antibodies?", a: "Yes. Negative AChR and MuSK tests do not exclude MG. Specialist assessment, additional antibody testing where appropriate, and electrophysiology may be needed." },
  { q: "Does every patient need thymectomy?", a: "No. Thymoma generally requires surgical evaluation when feasible. Without thymoma, thymectomy is considered for selected patients, especially those with AChR-antibody-positive generalised MG; it is not routine for every subtype." },
  { q: "Is myasthenia gravis curable?", a: "There is no established cure, but treatment can control symptoms and some patients achieve remission. Most people have a normal life expectancy with appropriate care." },
  { q: "When is myasthenia gravis an emergency?", a: "New or worsening breathing difficulty, choking, inability to swallow or clear secretions, or a markedly weak cough requires immediate emergency medical assessment." },
];

export const Route = createFileRoute("/myasthenia-gravis")({
  head: () => seoHead({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    type: "article",
    jsonLd: [breadcrumbs([{ name: "Medicine", path: "/subjects" }, { name: "Myasthenia gravis", path: PATH }]), faqPage(FAQS)],
  }),
  component: MyastheniaGravisPage,
});

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-foreground"><tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-t align-top">{r.map((c, i) => i === 0 ? <th key={i} scope="row" className="px-3 py-2 font-medium text-foreground">{c}</th> : <td key={i} className="px-3 py-2">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function MyastheniaGravisPage() {
  return (
    <PublicPage crumbs={[{ name: "Medicine", to: "/subjects" }, { name: "Myasthenia gravis", to: PATH }]} eyebrow="Medicine · Neurology" title="Myasthenia Gravis" intro={<p>Myasthenia gravis (MG) is an autoimmune disorder of neuromuscular transmission that causes fluctuating, fatigable weakness. Use these high-yield notes and original practice MCQs to revise for NEET PG, INI-CET and FMGE.</p>}>
      <p className="text-xs text-muted-foreground">Updated <time dateTime="2026-12-17">17 December 2026</time> · Educational revision notes, not individual medical advice.</p>

      <Section title="Quick recall"><Table head={["Point", "What to remember"]} rows={RECALL} /></Section>

      <Section title="Pathophysiology and antibodies">
        <p>Normally, acetylcholine released from the motor nerve binds receptors on the muscle end plate. In MG, autoantibodies impair postsynaptic transmission, reducing its safety margin. Repeated activity can then produce failure of muscle activation.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>AChR antibodies:</strong> receptor loss, functional blockade and complement-mediated end-plate damage.</li>
          <li><strong>MuSK antibodies:</strong> disrupt the organisation of AChR clusters; bulbar, neck and respiratory weakness may be prominent. Response to pyridostigmine can be limited or poorly tolerated.</li>
          <li><strong>Seronegative MG:</strong> routine antibody tests may be negative. Further testing, including LRP4 or specialist assays, can be considered in the right clinical setting.</li>
          <li><strong>Thymus:</strong> thymic hyperplasia and thymoma are important associations, not findings present in every patient.</li>
        </ul>
      </Section>

      <Section title="Clinical features">
        <p>The key pattern is weakness that fluctuates and worsens with sustained or repeated use, often improving with rest. Ocular MG is limited to eye muscles; generalised MG involves other skeletal muscles as well.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Ocular:</strong> variable ptosis and diplopia; pupils are usually unaffected.</li>
          <li><strong>Bulbar:</strong> fatigable chewing, nasal or slurred speech, dysphagia and choking.</li>
          <li><strong>Limb and axial:</strong> proximal weakness and neck weakness, sometimes causing head drop.</li>
          <li><strong>Respiratory:</strong> weak cough or breathlessness may signal serious deterioration.</li>
          <li><strong>Usually preserved:</strong> sensation and deep tendon reflexes. Prominent sensory loss, autonomic symptoms or upper motor neuron signs should prompt consideration of another diagnosis.</li>
        </ul>
      </Section>

      <Section title="Diagnosis">
        <p>Diagnosis combines the clinical pattern with antibody testing and electrophysiology. No single negative result reliably excludes all forms of MG.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Bedside fatigability:</strong> sustained upgaze may worsen ptosis. An ice-pack test can support the diagnosis in a patient with ptosis, but is not definitive alone.</li>
          <li><strong>Blood tests:</strong> AChR antibodies, followed by MuSK testing when appropriate; further specialist assays may help in seronegative cases.</li>
          <li><strong>Repetitive nerve stimulation:</strong> a decrement in compound muscle action potential amplitude with low-frequency stimulation supports impaired transmission.</li>
          <li><strong>Single-fibre EMG:</strong> increased jitter, sometimes with blocking. It is the most sensitive electrophysiological test but is not specific for MG.</li>
          <li><strong>Chest CT or MRI:</strong> assess for thymoma once MG is suspected or confirmed.</li>
          <li><strong>Respiratory assessment:</strong> clinical examination, serial vital capacity and inspiratory-strength measurements when bulbar or breathing symptoms are present. Normal oxygen saturation does not rule out early ventilatory weakness.</li>
          <li><strong>Edrophonium:</strong> a historical diagnostic test, not a routine first-line approach; availability and safety concerns limit its use.</li>
        </ul>
      </Section>

      <Section title="MG versus Lambert–Eaton syndrome"><Table head={["Feature", "Myasthenia gravis", "Lambert–Eaton syndrome"]} rows={COMPARISON} /></Section>

      <Section title="Management">
        <p>Treatment is individualised by a neurologist according to severity, antibody subtype, comorbidities and thymic findings.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Symptomatic:</strong> pyridostigmine improves neuromuscular transmission. It does not suppress the autoimmune process.</li>
          <li><strong>Immune treatment:</strong> corticosteroids and steroid-sparing medicines such as azathioprine or mycophenolate may be used with monitoring. Steroids can transiently worsen weakness when started, especially in severe disease.</li>
          <li><strong>Rapid, short-term treatment:</strong> intravenous immunoglobulin (IVIG) or plasma exchange for significant exacerbations or crisis, and sometimes around surgery.</li>
          <li><strong>Thymectomy:</strong> evaluate thymoma for surgery when feasible. In non-thymomatous disease, consider selected patients with AChR-positive generalised MG; it is not routinely recommended for MuSK MG.</li>
          <li><strong>Targeted therapies:</strong> complement inhibitors and FcRn-directed treatments are options for selected generalised MG patients. Eligibility, antibody requirements and availability depend on the medicine and local approval.</li>
          <li><strong>Supportive care:</strong> treat infections promptly, assess swallowing and nutrition, plan activity with rest, and review medicines that may worsen weakness.</li>
        </ul>
      </Section>

      <Section title="Myasthenic crisis: recognise the emergency">
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-foreground">
          <p><strong>Breathing difficulty, inability to swallow or handle secretions, choking or a very weak cough needs immediate emergency care.</strong> Do not wait for a diagnostic test or try to manage these symptoms by changing medication at home.</p>
        </div>
        <p>A myasthenic crisis is severe respiratory weakness requiring ventilatory support. Infection, surgery and medicines can precipitate it. Hospital management prioritises airway protection and ventilation, treats the trigger, and uses IVIG or plasma exchange as appropriate.</p>
        <p><strong>Exam distinction:</strong> cholinergic crisis from excess acetylcholinesterase inhibition is rare and can also cause weakness, with muscarinic features such as diarrhoea, sweating, salivation, miosis or bradycardia. Both require urgent assessment; do not use an unsupervised drug challenge to distinguish them.</p>
      </Section>

      <Section title="Medicines and situations that can worsen MG">
        <p>Examples include aminoglycosides, fluoroquinolones, some macrolides, magnesium (particularly intravenous magnesium), beta-blockers and certain anaesthetic or neuromuscular-blocking drugs. Risk varies with the medicine and clinical context. Tell the treating team about MG before new prescriptions, surgery or pregnancy planning; do not stop prescribed treatment without medical advice.</p>
      </Section>

      <Section title="Practice MCQs">
        <p>These are original educational questions, not recalled questions from a particular examination.</p>
        <ol className="space-y-6">{MCQS.map((m, i) => <li key={m.q} className="rounded-lg border p-4">
          <p className="font-medium text-foreground">{i + 1}. {m.q}</p>
          <ol className="mt-2 space-y-1 pl-1">{m.options.map((o, j) => <li key={o}>{String.fromCharCode(65 + j)}. {o}</li>)}</ol>
          <details className="mt-3"><summary className="cursor-pointer text-primary">Show answer</summary><p className="mt-2"><strong className="text-foreground">Answer: {String.fromCharCode(65 + m.answer)}. {m.options[m.answer]}</strong></p><p className="mt-1">{m.why}</p></details>
        </li>)}</ol>
      </Section>

      <Section title="Frequently asked questions"><dl className="space-y-4">{FAQS.map((f) => <div key={f.q}><dt className="font-medium text-foreground">{f.q}</dt><dd className="mt-1">{f.a}</dd></div>)}</dl></Section>

      <Section title="Sources and further reading">
        <p>Clinical overview and treatment principles are based on the resources below. These notes have not undergone independent clinical review; consult current specialist guidance for patient care.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><a href="https://www.ninds.nih.gov/health-information/disorders/myasthenia-gravis" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">NIH / NINDS: Myasthenia Gravis</a></li>
          <li><a href="https://myasthenia.org/understanding-mg/overview-mg/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Myasthenia Gravis Foundation of America: Overview of MG</a></li>
          <li><a href="https://myasthenia.org/living-with-mg/mg-emergency-preparedness/cautionary-drugs/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Myasthenia Gravis Foundation of America: Cautionary Drugs</a></li>
        </ul>
      </Section>
      <p className="mt-8 text-sm text-muted-foreground">Continue with <Link to="/als" className="text-primary hover:underline">ALS revision notes</Link> or <Link to="/subjects" className="text-primary hover:underline">subject-wise practice</Link>.</p>
      <StartCta />
    </PublicPage>
  );
}
