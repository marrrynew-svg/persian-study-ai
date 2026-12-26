import { useState } from 'react';
import { BarChart3, ArrowLeft, Clock, CalendarCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePerformance } from '@/hooks/usePerformance';
import { Link } from 'react-router-dom';
export function PerformancePanel() {
  const [range, setRange] = useState(7);
  const { data, error, isLoading } = usePerformance();
  const period = data.periods.find(p => p.length === range) || data.periods[0];
  return <section className="border-y border-border py-5 space-y-4" aria-label="عملکرد واقعی">
    <div className="flex items-center justify-between gap-2"><h2 className="font-bold flex gap-2 items-center"><BarChart3 className="h-4 w-4 text-primary"/>عملکرد واقعی</h2><div className="flex gap-1 bg-muted p-1 rounded-lg">{[7,14,30].map(n => <Button key={n} variant={range === n ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-xs" onClick={() => setRange(n)}>{n} روز</Button>)}</div></div>
    {error ? <p role="alert" className="text-sm text-destructive">اطلاعات عملکرد دریافت نشد؛ دوباره تلاش کن.</p> : isLoading ? <p className="text-sm text-muted-foreground">در حال دریافت عملکرد…</p> : <>
    <div className="grid grid-cols-2 gap-4"><div><Clock className="h-4 w-4 text-primary mb-2"/><strong className="font-mono text-2xl">{(period.seconds / 3600).toFixed(1)}</strong><span className="text-xs text-muted-foreground mr-2">ساعت واقعی</span></div><div><CalendarCheck className="h-4 w-4 text-accent mb-2"/><strong className="font-mono text-2xl">{period.activeDays}</strong><span className="text-xs text-muted-foreground mr-2">روز مطالعه</span></div></div>
    <div className="space-y-3">{Object.entries(period.subjects).sort((a,b) => b[1].seconds-a[1].seconds).slice(0,4).map(([name,s]) => <div key={name}><div className="flex justify-between text-xs gap-2 mb-1"><span>{name}</span><span className="text-muted-foreground font-mono">{Math.round(s.seconds/60)} دقیقه</span></div><div className="h-1.5 bg-muted rounded-full overflow-hidden"><div className="h-full bg-primary rounded-full" style={{width:`${period.seconds ? s.seconds/period.seconds*100 : 0}%`}}/></div></div>)}</div>
    <p className="text-xs text-muted-foreground leading-6">{period.sampleCount} جلسه ثبت‌شده · {data.enoughData ? 'برنامه پیشنهادی با این سابقه سنجیده می‌شه.' : 'برای شناخت روندت هنوز داده کمه.'}</p>
    </>}
    <Link to="/analytics" className="inline-flex items-center gap-2 text-xs text-primary">گزارش کامل<ArrowLeft className="h-3 w-3"/></Link>
  </section>;
}
