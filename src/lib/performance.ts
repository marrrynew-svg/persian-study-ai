export * from '../../supabase/functions/_shared/performance';
export const persianDate = (key: string) => new Intl.DateTimeFormat('fa-IR', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Tehran' }).format(new Date(`${key.slice(0,10)}T12:00:00Z`));
