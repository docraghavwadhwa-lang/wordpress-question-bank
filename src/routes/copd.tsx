import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, faqPage, seoHead } from "@/lib/seo";

const PATH = "/copd";
const TITLE = "COPD: High-Yield Notes & MCQs for NEET PG";
const DESCRIPTION = "COPD for NEET PG, INI-CET and FMGE: spirometry criteria, GOLD grades and ABE groups, emphysema vs chronic bronchitis, inhaler therapy, oxygen, exacerbations and practice MCQs.";

const RECALL: [string, string][] = [
  ["Definition", "Persistent, often progressive airflow obstruction from airway (bronchitis, bronchiolitis) and/or alveolar (emphysema) abnormalities"],
  ["Diagnostic test", "Post-bronchodilator FEV1/FVC < 0.70 on spirometry in a patient with symptoms and/or risk factors"],
  ["Main risk factors", "Tobacco smoking; in India, household biomass-fuel smoke is a major cause, especially in women and non-smokers"],
  ["Chronic bronchitis", "Productive cough for at least 3 months in each of 2 consecutive years (clinical definition)"],
  ["Emphysema", "Destruction of alveolar walls distal to the terminal bronchiole without obvious fibrosis (pathological definition)"],
  ["Smoking pattern", "Centriacinar emphysema, upper lobes"],
  ["Alpha-1 antitrypsin deficiency", "Panacinar emphysema, lower lobes, young onset, may occur with liver disease"],
  ["Lung volumes", "TLC, RV and FRC increased (hyperinflation and air trapping)"],
  ["DLCO", "Reduced in emphysema; usually normal in asthma and pure chronic bronchitis"],
  ["Proven to reduce mortality", "Smoking cessation and long-term oxygen therapy for severe resting hypoxaemia"],
];

const GRADES: [string, string, string][] = [
  ["GOLD 1", "Mild", "FEV1 ≥ 80% predicted"],
  ["GOLD 2", "Moderate", "FEV1 50–79% predicted"],
  ["GOLD 3", "Severe", "FEV1 30–49% predicted"],
  ["GOLD 4", "Very severe", "FEV1 < 30% predicted"],
];

const GROUPS: [string, string, string][] = [
  ["A", "0–1 moderate exacerbations, none leading to admission; mMRC 0–1 and CAT < 10", "A bronchodilator (long-acting preferred)"],
  ["B", "0–1 moderate exacerbations, none leading to admission; mMRC ≥ 2 or CAT ≥ 10", "LABA + LAMA"],
  ["E", "≥ 2 moderate exacerbations or ≥ 1 leading to hospital admission (symptoms do not change group)", "LABA + LAMA; consider adding ICS if blood eosinophils ≥ 300/µL"],
];

const COMPARISON: [string, string, string][] = [
  ["Onset", "Usually after 40 years, with smoking or biomass exposure", "Often in childhood or young adulthood"],
  ["Airflow obstruction", "Persistent; not fully reversible", "Variable; often reverses with bronchodilator or over time"],
  ["Symptoms", "Slowly progressive breathlessness, chronic cough and sputum", "Episodic wheeze, chest tightness, night or early-morning symptoms"],
  ["Atopy and family history", "Less typical", "Common (allergic rhinitis, eczema)"],
  ["Inflammation", "Mainly neutrophils, CD8+ T cells and macrophages", "Mainly eosinophils, mast cells and CD4+ (Th2) cells"],
  ["DLCO", "Reduced in emphysema", "Normal or increased"],
  ["Response to ICS", "Limited; benefit mainly in patients with exacerbations and higher eosinophils", "Cornerstone of controller treatment"],
];

const MCQS: { q: string; options: string[]; answer: number; why: string }[] = [
  {
    q: "A 60-year-old smoker has chronic cough and exertional breathlessness. Which finding confirms COPD?",
    options: ["Hyperinflated lungs on chest X-ray", "Post-bronchodilator FEV1/FVC below 0.70", "Pre-bronchodilator FEV1 below 80% predicted", "Reduced DLCO"],
    answer: 1,
    why: "COPD requires spirometry showing persistent airflow obstruction: a post-bronchodilator FEV1/FVC below 0.70. Imaging and DLCO support the picture but do not establish the diagnosis.",
  },
  {
    q: "A 32-year-old non-smoker has progressive breathlessness. CT shows panacinar emphysema in the lower lobes. What is the most likely cause?",
    options: ["Cigarette smoking", "Alpha-1 antitrypsin deficiency", "Biomass-fuel exposure", "Cystic fibrosis"],
    answer: 1,
    why: "Young onset, lower-lobe predominance and panacinar emphysema suggest alpha-1 antitrypsin deficiency. Smoking typically causes centriacinar, upper-lobe emphysema.",
  },
  {
    q: "A COPD patient has a resting PaO2 of 52 mmHg on two stable readings three weeks apart. Which intervention improves survival?",
    options: ["Long-term oxygen therapy for at least 15 hours a day", "Oxygen only during exercise", "Inhaled corticosteroid monotherapy", "Regular oral theophylline"],
    answer: 0,
    why: "Long-term oxygen therapy improves survival when resting PaO2 is ≤ 55 mmHg (or SaO2 ≤ 88%), or 55–60 mmHg with pulmonary hypertension, peripheral oedema or polycythaemia. It is used for at least 15 hours daily.",
  },
  {
    q: "A patient with an acute COPD exacerbation receives high-flow oxygen in the ambulance and becomes drowsy. ABG: pH 7.28, PaCO2 70 mmHg. What is the most appropriate next step?",
    options: ["Increase oxygen to 100%", "Controlled oxygen targeting SpO2 88–92% and non-invasive ventilation", "Intravenous sedation", "Start oral antibiotics and observe"],
    answer: 1,
    why: "This is acute hypercapnic respiratory failure, worsened by excess oxygen. Titrate oxygen to SpO2 88–92% and start NIV when pH ≤ 7.35 with PaCO2 ≥ 45 mmHg, provided there is no contraindication.",
  },
  {
    q: "A COPD patient has had two moderate exacerbations in the past year despite LABA + LAMA. Blood eosinophils are 350/µL. What is the best next step?",
    options: ["Stop all inhalers", "Add an inhaled corticosteroid (triple therapy)", "Switch to an ICS alone", "Add long-term oral prednisolone"],
    answer: 1,
    why: "In patients with exacerbations on dual bronchodilators, blood eosinophils ≥ 300/µL predict benefit from adding ICS. ICS monotherapy and long-term oral steroids are not recommended in COPD.",
  },
  {
    q: "Which drug is a phosphodiesterase-4 inhibitor used to reduce exacerbations in COPD with chronic bronchitis and FEV1 below 50% predicted?",
    options: ["Tiotropium", "Montelukast", "Roflumilast", "Salmeterol"],
    answer: 2,
    why: "Roflumilast is an oral PDE4 inhibitor. Tiotropium is a LAMA, salmeterol a LABA, and montelukast a leukotriene-receptor antagonist used mainly in asthma.",
  },
];

const FAQS = [
  { q: "Can COPD be diagnosed without spirometry?", a: "A clinical suspicion can be raised from symptoms and exposure history, but confirmation requires spirometry showing a post-bronchodilator FEV1/FVC below 0.70. Chest X-ray and CT help exclude other conditions and assess emphysema." },
  { q: "Is COPD reversible?", a: "Airflow obstruction in COPD is persistent and is not fully reversible. Stopping smoking slows lung-function decline, and treatment reduces symptoms and exacerbations and improves quality of life." },
  { q: "Why is oxygen given carefully in COPD exacerbations?", a: "In patients at risk of hypercapnia, uncontrolled high-flow oxygen can worsen carbon dioxide retention and acidosis. Oxygen is titrated to a target saturation of about 88–92%, with blood gases checked." },
  { q: "Should every COPD patient receive inhaled steroids?", a: "No. ICS are considered mainly for patients with exacerbations, particularly with blood eosinophils of 300/µL or more, or concomitant asthma. They increase pneumonia risk and are not recommended as monotherapy." },
];

export const Route = createFileRoute("/copd")({
  head: () => seoHead({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    type: "article",
    jsonLd: [breadcrumbs([{ name: "Medicine", path: "/subjects" }, { name: "COPD", path: PATH }]), faqPage(FAQS)],
  }),
  component: CopdPage,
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

function CopdPage() {
  return (
    <PublicPage crumbs={[{ name: "Medicine", to: "/subjects" }, { name: "COPD", to: PATH }]} eyebrow="Medicine · Respiratory" title="Chronic Obstructive Pulmonary Disease (COPD)" intro={<p>COPD is a common, preventable and treatable lung disease with persistent airflow obstruction, usually caused by tobacco smoke or biomass-fuel exposure. Use these high-yield notes and original practice MCQs to revise for NEET PG, INI-CET and FMGE.</p>}>
      <p className="text-xs text-muted-foreground">Updated <time dateTime="2026-12-17">17 December 2026</time> · Educational revision notes, not individual medical advice.</p>

      <Section title="Quick recall"><Table head={["Point", "What to remember"]} rows={RECALL} /></Section>

      <Section title="Risk factors and pathogenesis">
        <p>Inhaled noxious particles trigger chronic inflammation in the airways and lung parenchyma. A protease–antiprotease and oxidant–antioxidant imbalance destroys alveolar walls, while mucus-gland hyperplasia and small-airway fibrosis narrow the airways.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Tobacco smoke:</strong> the commonest cause; risk rises with pack-years. Not every smoker develops COPD.</li>
          <li><strong>Biomass fuel and air pollution:</strong> cooking with wood, dung or crop residue is a leading cause in India, particularly among women.</li>
          <li><strong>Occupational exposure:</strong> dusts, fumes and chemicals, for example in mining and textile work.</li>
          <li><strong>Alpha-1 antitrypsin deficiency:</strong> unopposed neutrophil elastase causes early panacinar emphysema; liver disease may coexist. Testing is advised, especially in young patients or those with a family history.</li>
          <li><strong>Early-life factors:</strong> low birth weight, childhood respiratory infections, tuberculosis and asthma may reduce peak lung function.</li>
          <li><strong>Pathology:</strong> chronic bronchitis shows mucous-gland hypertrophy with a Reid index above 0.4. Emphysema is centriacinar in smokers (upper lobes) and panacinar in alpha-1 antitrypsin deficiency (lower lobes).</li>
        </ul>
      </Section>

      <Section title="Clinical features">
        <p>Patients typically present after 40 years of age with slowly progressive breathlessness on exertion, chronic cough and sputum production. Symptoms are often underreported until disease is advanced.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Signs of hyperinflation:</strong> barrel chest, reduced chest expansion, hyper-resonant percussion and reduced cardiac dullness.</li>
          <li><strong>Airflow obstruction:</strong> prolonged expiration, wheeze and pursed-lip breathing; use of accessory muscles in advanced disease.</li>
          <li><strong>Hoover sign:</strong> paradoxical inward movement of the lower ribs on inspiration due to flattened diaphragms.</li>
          <li><strong>Cor pulmonale:</strong> raised JVP, loud P2, peripheral oedema and hepatomegaly from hypoxic pulmonary vasoconstriction and pulmonary hypertension.</li>
          <li><strong>Classical phenotypes:</strong> "pink puffer" (emphysema-predominant, thin, breathless, near-normal gases early) and "blue bloater" (bronchitis-predominant, cyanosed, oedematous, hypercapnic). Most patients have features of both; treat these as exam labels, not diagnoses.</li>
          <li><strong>Clubbing is not a feature of COPD:</strong> its presence should prompt a search for lung cancer, bronchiectasis or interstitial lung disease.</li>
        </ul>
      </Section>

      <Section title="Diagnosis and investigations">
        <p>Suspect COPD in anyone with breathlessness, chronic cough or sputum and a history of exposure to risk factors. Spirometry confirms the diagnosis.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Spirometry:</strong> post-bronchodilator FEV1/FVC below 0.70 confirms persistent airflow obstruction. FEV1 % predicted grades severity.</li>
          <li><strong>Lung volumes and DLCO:</strong> increased TLC, RV and RV/TLC ratio; reduced DLCO suggests emphysema.</li>
          <li><strong>Chest X-ray:</strong> hyperinflation with flattened diaphragms, more than six anterior ribs visible above the diaphragm, a narrow "tubular" heart and bullae. Mainly used to exclude other diagnoses.</li>
          <li><strong>HRCT:</strong> characterises emphysema and bronchiectasis, and helps select patients for lung volume reduction; also used in lung cancer screening where eligible.</li>
          <li><strong>Blood tests:</strong> full blood count (polycythaemia, anaemia, eosinophil count to guide ICS) and alpha-1 antitrypsin level.</li>
          <li><strong>Arterial blood gas:</strong> when SpO2 is low or in exacerbations: hypoxaemia, with or without hypercapnia.</li>
          <li><strong>ECG and echocardiography:</strong> P pulmonale, right axis deviation and right ventricular hypertrophy suggest cor pulmonale; echocardiography estimates pulmonary pressure.</li>
        </ul>
      </Section>

      <Section title="GOLD severity grades (spirometry)">
        <p>Applies to patients with a post-bronchodilator FEV1/FVC below 0.70.</p>
        <Table head={["Grade", "Severity", "Post-bronchodilator FEV1"]} rows={GRADES} />
      </Section>

      <Section title="GOLD ABE assessment and initial treatment">
        <p>Groups combine exacerbation history with symptom burden, measured by the modified Medical Research Council (mMRC) dyspnoea scale or the COPD Assessment Test (CAT).</p>
        <Table head={["Group", "Exacerbations and symptoms", "Initial pharmacotherapy"]} rows={GROUPS} />
        <p>Single-inhaler LABA + LAMA combinations are preferred where available. ICS + LABA without a LAMA is not encouraged in COPD; if ICS is indicated, LABA + LAMA + ICS is preferred.</p>
      </Section>

      <Section title="COPD versus asthma"><Table head={["Feature", "COPD", "Asthma"]} rows={COMPARISON} /></Section>

      <Section title="Management of stable COPD">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Smoking cessation:</strong> the single most effective intervention to slow lung-function decline. Use counselling with nicotine replacement, varenicline or bupropion. Reduce biomass smoke exposure with cleaner fuels and ventilation.</li>
          <li><strong>Bronchodilators:</strong> short-acting SABA or SAMA for relief; long-acting LAMA (tiotropium, glycopyrronium) and LABA (salmeterol, formoterol, indacaterol) for maintenance. LAMA reduces exacerbations more than LABA.</li>
          <li><strong>Inhaled corticosteroids:</strong> add for exacerbations with eosinophils ≥ 300/µL (or ≥ 100/µL with frequent exacerbations), or with concomitant asthma. Weigh the risk of pneumonia, especially with eosinophils below 100/µL.</li>
          <li><strong>Other add-on treatments:</strong> roflumilast (PDE4 inhibitor) for chronic bronchitis with FEV1 below 50% predicted and exacerbations; azithromycin, preferably in former smokers; and biologics such as dupilumab for selected patients with chronic bronchitis and raised eosinophils despite triple therapy, where approved.</li>
          <li><strong>Vaccination:</strong> influenza, pneumococcal and COVID-19 vaccines; RSV and Tdap vaccines as per current recommendations.</li>
          <li><strong>Pulmonary rehabilitation:</strong> exercise training and education improve breathlessness, exercise capacity and quality of life, and should start soon after a hospital admission for an exacerbation.</li>
          <li><strong>Inhaler technique:</strong> check technique and adherence at every review before escalating therapy.</li>
          <li><strong>Advanced disease:</strong> lung volume reduction (surgical or endobronchial valves) for selected upper-lobe emphysema, bullectomy for large bullae, and lung transplantation in very severe disease. Long-term home NIV may benefit patients with persistent hypercapnia after an admission.</li>
        </ul>
      </Section>

      <Section title="Long-term oxygen therapy (LTOT)">
        <p>LTOT improves survival in stable COPD with severe chronic resting hypoxaemia, confirmed on two readings at least three weeks apart. It is given for at least 15 hours a day.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>PaO2 ≤ 55 mmHg or SaO2 ≤ 88%, with or without hypercapnia; or</li>
          <li>PaO2 55–60 mmHg or SaO2 88% with pulmonary hypertension, peripheral oedema suggesting heart failure, or polycythaemia (haematocrit above 55%).</li>
        </ul>
        <p>Patients must stop smoking before home oxygen is started because of the fire risk.</p>
      </Section>

      <Section title="Acute exacerbations: recognise the emergency">
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-foreground">
          <p><strong>Severe breathlessness at rest, confusion or drowsiness, cyanosis, or inability to speak in full sentences needs immediate emergency care.</strong> These can signal respiratory failure and should not be managed at home.</p>
        </div>
        <p>An exacerbation is worsening breathlessness and/or cough and sputum over less than 14 days, often triggered by viral or bacterial infection or air pollution. Exclude pneumonia, pneumothorax, pulmonary embolism and heart failure.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Bronchodilators:</strong> short-acting SABA with or without SAMA, by inhaler with spacer or nebuliser.</li>
          <li><strong>Systemic corticosteroids:</strong> for example prednisolone 40 mg daily for 5 days; this speeds recovery and reduces treatment failure.</li>
          <li><strong>Antibiotics:</strong> when sputum becomes purulent with increased breathlessness or sputum volume, or when ventilation is needed; usually for 5–7 days.</li>
          <li><strong>Controlled oxygen:</strong> titrate to SpO2 88–92% with Venturi masks and check arterial blood gases; uncontrolled oxygen can worsen hypercapnia.</li>
          <li><strong>Non-invasive ventilation:</strong> first-line for acute hypercapnic respiratory failure (pH ≤ 7.35 and PaCO2 ≥ 45 mmHg). Intubation is considered if NIV fails or is contraindicated.</li>
        </ul>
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
          <li><a href="https://goldcopd.org/2025-gold-report/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Global Initiative for Chronic Obstructive Lung Disease (GOLD): 2025 Report</a></li>
          <li><a href="https://www.who.int/news-room/fact-sheets/detail/chronic-obstructive-pulmonary-disease-(copd)" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">World Health Organization: COPD fact sheet</a></li>
          <li><a href="https://www.nhlbi.nih.gov/health/copd" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">NIH / NHLBI: COPD</a></li>
        </ul>
      </Section>
      <p className="mt-8 text-sm text-muted-foreground">Continue with <Link to="/myasthenia-gravis" className="text-primary hover:underline">myasthenia gravis notes</Link>, <Link to="/als" className="text-primary hover:underline">ALS revision notes</Link> or <Link to="/subjects" className="text-primary hover:underline">subject-wise practice</Link>.</p>
      <StartCta />
    </PublicPage>
  );
}
