import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarRange, ArrowLeft, RefreshCw, Target, BookOpen, Clock } from 'lucide-react';
import { useActiveExamSetup } from '@/hooks/usePlanV2';
import { useDailyV3, useWeeklyV3, useBuildPlanV3 } from '@/hooks/usePlanV3';
import { PerformancePanel } from '@/components/performance/PerformancePanel';
import { PlanPreviewDialog } from '@/components/plan/PlanPreviewDialog';
import { SmartBlockCard } from '@/components/plan/v3/SmartBlockCard';
import { studyDateKey, persianDate, blockMinutes } from '@/lib/performance';
import mentor from '@/assets/study-mentor.jpg';
export default function PlanCommand() {
 const exam=useActiveExamSetup(), daily=useDailyV3(), weekly=useWeeklyV3(), build=useBuildPlanV3();
 const blocks=daily.data?.blocks || [], next=blocks.find((b:any)=>b.status==='pending');
 const total=blocks.reduce((n:number,b:any)=>n+blockMinutes(b),0),done=blocks.reduce((n:number,b:any)=>n+(b.done_minutes || 0),0);
 const expired=exam.data?.exam_date && exam.data.exam_date<=studyDateKey();
 return <AppLayout><div className="app-page space-y-6"><header className="flex flex-wrap justify-between gap-3 items-center"><div><p className="text-xs text-muted-foreground">{persianDate(studyDateKey())}</p><h1 className="text-2xl font-bold mt-1">برنامه مطالعه‌ات</h1><p className="text-sm text-muted-foreground mt-1">{exam.data?.exam_name || 'یک هدف روشن، یک قدم قابل اجرا'}</p></div><Button variant="outline" disabled={build.isPending || build.save.isPending} onClick={()=>build.mutate({})}><RefreshCw className={build.isPending?'animate-spin':''}/>پیشنهاد تازه</Button></header>
 {(daily.error || exam.error) && <div role="alert" className="border border-destructive/30 bg-destructive/5 p-4 rounded-lg text-sm">اطلاعات برنامه دریافت نشد؛ برنامه‌ات پاک نشده.<Button variant="link" onClick={()=>{daily.refetch();exam.refetch();}}>تلاش دوباره</Button></div>}
 <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6"><section className="space-y-5"><div className="grid grid-cols-3 gap-3 border-y border-border py-5">{[{icon:Clock,label:'زمان هدف',value:`${total} دقیقه`},{icon:Target,label:'ثبت انجام',value:`${done} دقیقه`},{icon:BookOpen,label:'بخش‌ها',value:`${blocks.filter((b:any)=>b.status==='done').length} / ${blocks.length}`}].map(s=><div key={s.label}><s.icon className="h-4 w-4 text-primary mb-2"/><p className="font-mono font-semibold text-sm">{s.value}</p><p className="text-xs text-muted-foreground mt-1">{s.label}</p></div>)}</div>
 {daily.isLoading ? <p className="text-muted-foreground text-sm">در حال دریافت برنامه…</p>:next ? <><div className="flex justify-between"><h2 className="font-bold">قدم بعدی</h2><Link to="/plan/today" className="text-xs text-primary inline-flex gap-1 items-center">همه امروز<ArrowLeft className="h-3 w-3"/></Link></div><SmartBlockCard block={next}/></>:<div className="py-6 space-y-3"><h2 className="text-xl font-bold">{expired?'وقت یه هدف تازه‌ست':blocks.length?'امروز رو جمع کردی':'برنامه‌ای برای امروز نداری'}</h2><p className="text-sm text-muted-foreground leading-7">{expired?'تاریخ آزمون قبلی گذشته؛ اطلاعات هدفت رو به‌روز کن.':'وقت آزاد و درس‌ها رو مشخص کن تا پیشنهاد قابل اجرا ببینی.'}</p><Button asChild><Link to="/plan/wizard">شناخت و تنظیم هدف<ArrowLeft/></Link></Button></div>}
 <PerformancePanel/></section><aside className="space-y-5"><div className="flex items-center gap-4 border-b border-border pb-5"><img src={mentor} alt="مشاور مطالعه" className="w-20 h-20 object-cover rounded-lg shrink-0"/><div><h2 className="font-bold">با هم بررسی کنیم</h2><p className="text-xs text-muted-foreground leading-6">این هفته چی بهتر پیش رفت؟</p><Button asChild size="sm" variant="link" className="px-0"><Link to="/plan/coach">گفتگو با مشاور<ArrowLeft/></Link></Button></div></div><h2 className="font-bold">هفت روز پیش رو</h2>{weekly.data?.days?.slice(0,7).map((d:any)=><Link key={d.id} to={`/plan/today?date=${d.date}`} className="flex justify-between gap-2 border-b border-border py-3 text-sm"><span>{persianDate(d.date)}</span><span className="text-muted-foreground font-mono text-xs">{d.total_planned_minutes} دقیقه</span></Link>)}<div className="grid grid-cols-2 gap-3">{[{to:'/plan/week',label:'نمای هفته',icon:CalendarRange},{to:'/plan/month',label:'نمای ماه',icon:CalendarDays}].map(item=><Button asChild key={item.to} variant="outline"><Link to={item.to}><item.icon/>{item.label}</Link></Button>)}</div></aside></div>
 <PlanPreviewDialog build={build}/></div></AppLayout>;
}
