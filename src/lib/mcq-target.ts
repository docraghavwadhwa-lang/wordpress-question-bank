/** Daily MCQ target: (questions left + revision share) spread over the days you actually study. */
export function dailyMcqTarget(o: { questions: number; days: number; revisionPercent: number; restDaysPerWeek: number }) {
  const questions = Math.max(0, Math.floor(o.questions || 0));
  const days = Math.max(0, Math.floor(o.days || 0));
  const revision = Math.min(300, Math.max(0, o.revisionPercent || 0));
  const rest = Math.min(6, Math.max(0, Math.floor(o.restDaysPerWeek || 0)));
  if (!questions || !days) return null;
  const total = Math.ceil(questions * (1 + revision / 100));
  const studyDays = Math.max(1, Math.round(days * (7 - rest) / 7));
  return { total, studyDays, perDay: Math.ceil(total / studyDays) };
}
