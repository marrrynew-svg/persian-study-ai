/** Pure source-derived facts, shared by the app and AI functions. */
export interface ActivitySession {
  id?: string; client_session_id?: string | null; subject_id?: string | null;
  started_at: string; duration_seconds?: number | null; duration_minutes?: number | null;
  deleted_at?: string | null; subjects?: { name?: string } | null;
}
export interface ActivityDay { date: string; plan_block_v2?: ActivityBlock[] }
export interface ActivityBlock {
  subject_name: string; status?: string; study_minutes?: number; review_minutes?: number;
  recovery_minutes?: number; done_minutes?: number;
}
export const studyDateKey = (value: Date | string = new Date()): string => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (type: string) => parts.find(p => p.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
};
export const shiftStudyDate = (key: string, days: number) => new Date(new Date(`${key}T12:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
export const sessionSeconds = (s: ActivitySession) => Math.max(0, Number(s.duration_seconds ?? (s.duration_minutes || 0) * 60) || 0);
export const blockMinutes = (b: ActivityBlock) => Math.max(0, (b.study_minutes || 0) + (b.review_minutes || 0) + (b.recovery_minutes || 0));
export function summarizePerformance(sessions: ActivitySession[], days: ActivityDay[] = [], now = new Date()) {
  const today = studyDateKey(now);
  const seen = new Set<string>();
  const live = sessions.filter(s => {
    const key = s.client_session_id || s.id;
    if (s.deleted_at || new Date(s.started_at).getTime() > now.getTime() || !studyDateKey(s.started_at) || (key && seen.has(key))) return false;
    if (key) seen.add(key);
    return true;
  });
  const periods = ([7, 14, 30] as const).map(length => {
    const from = shiftStudyDate(today, 1 - length);
    const rows = live.filter(s => studyDateKey(s.started_at) >= from && studyDateKey(s.started_at) <= today);
    const plan = days.filter(d => d.date >= from && d.date <= today).flatMap(d => d.plan_block_v2 || []);
    const seconds = rows.reduce((n, s) => n + sessionSeconds(s), 0);
    const planned = plan.reduce((n, b) => n + blockMinutes(b), 0);
    const markedDone = plan.reduce((n, b) => n + Math.max(0, b.done_minutes ?? (b.status === 'done' ? blockMinutes(b) : 0)), 0);
    const subjects: Record<string, { seconds: number; sessions: number; plannedMinutes: number; markedDoneMinutes: number }> = {};
    for (const s of rows) {
      const name = s.subjects?.name || 'بدون درس';
      const bucket = subjects[name] ||= { seconds: 0, sessions: 0, plannedMinutes: 0, markedDoneMinutes: 0 };
      bucket.seconds += sessionSeconds(s); bucket.sessions++;
    }
    for (const b of plan) {
      const bucket = subjects[b.subject_name] ||= { seconds: 0, sessions: 0, plannedMinutes: 0, markedDoneMinutes: 0 };
      bucket.plannedMinutes += blockMinutes(b);
      bucket.markedDoneMinutes += Math.max(0, b.done_minutes ?? (b.status === 'done' ? blockMinutes(b) : 0));
    }
    return { length, from, seconds, sampleCount: rows.length, activeDays: new Set(rows.map(s => studyDateKey(s.started_at))).size,
      plannedMinutes: planned, markedDoneMinutes: markedDone, adherencePercent: planned ? Math.min(100, Math.round(markedDone / planned * 100)) : null, subjects };
  });
  const week = periods[0];
  const previous = live.filter(s => studyDateKey(s.started_at) >= shiftStudyDate(today, -13) && studyDateKey(s.started_at) < shiftStudyDate(today, -6));
  const previousSeconds = previous.reduce((n, s) => n + sessionSeconds(s), 0);
  const hourly = Array.from({ length: 24 }, () => 0);
  for (const s of live.filter(s => studyDateKey(s.started_at) >= shiftStudyDate(today, -13))) {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', hour: '2-digit', hourCycle: 'h23' }).format(new Date(s.started_at)));
    hourly[hour] += sessionSeconds(s);
  }
  const enoughData = periods[1].sampleCount >= 5 && periods[1].activeDays >= 3;
  return { computedAt: now.toISOString(), today, periods, enoughData,
    latestSessionAt: live.map(s => s.started_at).sort().at(-1) || null,
    todaySeconds: live.filter(s => studyDateKey(s.started_at) === today).reduce((n, s) => n + sessionSeconds(s), 0),
    trendPercent: previousSeconds ? Math.round((week.seconds - previousSeconds) / previousSeconds * 100) : null,
    peakHour: enoughData && hourly.some(Boolean) ? hourly.indexOf(Math.max(...hourly)) : null,
    // This is an observed activity baseline, never a diagnosis or mastery score.
    observedDailyMinutes: enoughData ? Math.round(periods[1].seconds / 60 / 14) : null,
  };
}
export type PerformanceSummary = ReturnType<typeof summarizePerformance>;
