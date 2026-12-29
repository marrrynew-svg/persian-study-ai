import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { PlanDraft } from '@/lib/planDraft';
import { persianDate } from '@/lib/performance';
export function PlanPreviewDialog({build}:{build:{draft:PlanDraft|null;cancelDraft:()=>void;save:{isPending:boolean;error:Error|null;mutate:()=>unknown}}}) {
 const draft=build.draft;
 return <Dialog open={!!draft} onOpenChange={open=>{if(!open && !build.save.isPending) build.cancelDraft();}}><DialogContent className="max-w-xl max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>پیش‌نمایش برنامه تازه</DialogTitle><DialogDescription>تا تأیید نکنی، برنامه فعلی تغییر نمی‌کنه.</DialogDescription></DialogHeader>{draft && <>
 <div className="grid grid-cols-3 gap-3 border-y border-border py-4 text-center"><div><strong>{draft.plan.daily.length}</strong><p className="text-xs text-muted-foreground">روز</p></div><div><strong>{Math.round(draft.plan.daily.reduce((n,d)=>n+d.total_planned_minutes,0)/60)}</strong><p className="text-xs text-muted-foreground">ساعت هدف</p></div><div><strong>{draft.performance.periods[1].sampleCount}</strong><p className="text-xs text-muted-foreground">جلسه مبنا</p></div></div>
 <p className="text-sm leading-7">{draft.performance.enoughData?'ظرفیت با عملکرد ثبت‌شده‌ات سنجیده شد.':'سابقه کافی نیست؛ برنامه با اطلاعات فرم ساخته شده.'} بخش‌های انجام‌شده و قفل‌شده حفظ می‌شن.</p>
 <div className="space-y-3">{draft.plan.daily.slice(0,7).map(day=><div key={day.date} className="border-b border-border pb-3"><div className="flex justify-between gap-2 text-sm font-semibold"><span>{persianDate(day.date)}</span><span>{day.total_planned_minutes} دقیقه</span></div><p className="text-xs text-muted-foreground mt-1">{day.day_goal}</p><div className="mt-2 space-y-1">{day.blocks.map((b,i)=><p key={b.id || i} className="text-xs flex justify-between gap-2"><span>{b.subject_name}{b.id?' · حفظ‌شده':''}</span><span className="font-mono">{b.suggested_start_time}–{b.suggested_end_time}</span></p>)}</div></div>)}</div>
 {build.save.error && <p role="alert" className="text-destructive text-sm">{build.save.error.message}</p>}
 <div className="flex gap-2"><Button className="flex-1" disabled={build.save.isPending} onClick={()=>build.save.mutate()}>{build.save.isPending?'در حال ذخیره…':'تأیید و ذخیره برنامه'}</Button><Button variant="outline" disabled={build.save.isPending} onClick={build.cancelDraft}>انصراف</Button></div>
 </>}</DialogContent></Dialog>;
}
