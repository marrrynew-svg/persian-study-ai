import type { AnalysisResult, StudyStyle } from '../v2/types';
import { rankSubjects } from '../v2/priorityRanker';
import { dailyCapacityMinutes } from '../v2/capacityCalculator';
import { buildDaySlots, allocateBlock, allocateBlockNearHour } from './timeSlotEngine';
import { SR_INTERVALS } from './spacedRepetition';
import { rankHoursByEnergy } from './chronotypeEngine';
import { studyDateKey, shiftStudyDate, blockMinutes, type PerformanceSummary } from '@/lib/performance';
import type { BlockType, DailyPlanV3, FullPlanV3, Phase, SmartBlock, StudyStyleExt, TimeSlot } from './types';

export interface BuildOptsV3 {
  horizonDays?: number; startDate?: Date; ext?: StudyStyleExt; performance?: PerformanceSummary;
  protectedDays?: { date: string; blocks: (SmartBlock & { id?: string; status?: string; done_minutes?: number })[] }[];
  completedBySubject?: Record<string, number>;
}
const phaseFor = (i: number, total: number): Phase => i / Math.max(1,total) < .5 ? 'foundation' : i / Math.max(1,total) < .8 ? 'mastery' : 'simulation';
const goalFor = (phase: Phase) => ({foundation:'پوشش مباحث پایه',mastery:'تثبیت یادگیری و تحلیل تست',simulation:'آزمون شبیه‌ساز و مرور نهایی'}[phase]);
const toMinutes = (t: string) => { const [h,m] = t.split(':').map(Number); return h*60+(m||0); };
const time = (m: number) => `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
function removeBusy(slots: TimeSlot[], start: number, end: number): TimeSlot[] {
  return slots.flatMap(s => {
    const a=toMinutes(s.start), b=toMinutes(s.end);
    if (end <= a || start >= b) return [s];
    return [[a,Math.min(b,start)],[Math.max(a,end),b]].filter(([x,y]) => y-x>=20).map(([x,y]) => ({start:time(x),end:time(y),minutes:y-x}));
  });
}
export function buildFullPlan(analysis: AnalysisResult, style: StudyStyle, opts: BuildOptsV3 = {}): FullPlanV3 {
  const start = studyDateKey(opts.startDate || new Date());
  const horizon = Math.max(0,Math.min(90,Math.floor(opts.horizonDays ?? 30),analysis.days_left));
  const ext=opts.ext || {}, performance=opts.performance;
  const ranked=rankSubjects(analysis.per_subject,analysis.days_left);
  const remaining: Record<string,number>={};
  for (const s of ranked) remaining[s.subject_name]=Math.max(0,s.required_minutes-(opts.completedBySubject?.[s.subject_name] || 0));
  const focus=Math.max(25,Math.min(90,Math.round(style.focus_minutes || 45)));
  const ratios=ext.study_test_review_ratio || {study:60,test:25,review:15};
  const reviews: Record<string,Set<string>>={};
  const daily: DailyPlanV3[]=[];
  const observed=performance?.observedDailyMinutes;
  // An observed baseline caps overload; it never increases beyond declared capacity.
  const adaptedCap=observed != null ? Math.max(focus,Math.round(observed*1.2)) : Infinity;
  for(let i=0;i<horizon;i++) {
    const date=shiftStudyDate(start,i), dow=new Date(`${date}T12:00:00Z`).getUTCDay();
    const weekend=dow===5 || dow===6, phase=phaseFor(i,horizon);
    const recovery=(i%7)>=7-Math.max(0,Math.min(3,ext.min_rest_days_per_week ?? 1));
    const simulation=phase!=='foundation' && !recovery && i%7===5 && (ext.simulation_days_per_week ?? 1)>0;
    let slots=buildDaySlots(style,weekend);
    for(const range of ext.dead_hours || []) { const [a,b]=range.split('-'); if(a && b) slots=removeBusy(slots,toMinutes(a),toMinutes(b)); }
    const fixed=(opts.protectedDays?.find(d=>d.date===date)?.blocks || []).map(b=>({...b}));
    // Completed and locked blocks reserve time and retain identity.
    for(const b of fixed) if(b.suggested_start_time && b.suggested_end_time) slots=removeBusy(slots,toMinutes(b.suggested_start_time)-10,toMinutes(b.suggested_end_time)+10);
    const declared=Math.max(0,dailyCapacityMinutes(style,weekend));
    const intensity=ext.plan_intensity==='relaxed'?.85:1;
    const limit=Math.floor(Math.min(declared,adaptedCap)*intensity*(recovery?.55:1));
    let capacity=Math.max(0,limit-fixed.reduce((n,b)=>n+blockMinutes(b),0));
    const blocks: SmartBlock[]=[...fixed];
    let lastSubject='';
    const used={study:0,test:0,review:0};
    const append=(name:string,type:BlockType,wanted:number,reason:string,preferred?:number) => {
      const duration=Math.min(Math.floor(wanted),capacity);
      if(duration<20) return false;
      const alloc=allocateBlockNearHour(slots,duration,preferred) || allocateBlock(slots,duration);
      if(!alloc) return false; // Never emit an unscheduled block.
      const source=ranked.find(s=>s.subject_name===name);
      blocks.push({subject_name:name,subject_input_id:source?.subject_input_id,block_type:type,
        study_minutes:type==='review'?0:duration,review_minutes:type==='review'?duration:0,recovery_minutes:0,
        pages:type==='study'||type==='deep_focus'?Math.max(1,Math.floor(duration/(style.reading_speed==='slow'?4:style.reading_speed==='fast'?1.6:2.6))):0,
        tests:type==='test'||type==='simulation'?Math.floor(duration/2):0,block_order:blocks.length,
        suggested_start_time:alloc.start,suggested_end_time:alloc.end,rationale:reason});
      capacity-=duration; lastSubject=name;
      if(type==='review') used.review+=duration; else if(type==='test'||type==='simulation') used.test+=duration; else used.study+=duration;
      if(source) remaining[name]=Math.max(0,(remaining[name]||0)-duration);
      return true;
    };
    for(const name of reviews[date] || []) append(name,'review',Math.min(25,capacity),'مرور موعددار از مطالعه قبلی');
    if(simulation) { const s=ranked.find(s=>(remaining[s.subject_name]||0)>0); if(s) append(s.subject_name,'simulation',Math.min(90,capacity),'تمرین شرایط آزمون و تحلیل پاسخ‌ها'); }
    let attempts=0;
    while(capacity>=20 && attempts++<40) {
      const available=ranked.filter(s=>(remaining[s.subject_name]||0)>=20);
      if(!available.length) break;
      const s=available.find(s=>s.subject_name!==lastSubject)||available[0];
      const total=used.study+used.test+used.review;
      let type: BlockType=blocks.length===0 && !recovery?'deep_focus':'study';
      if(total>0 && phase!=='foundation' && ratios.test-used.test/total*100>ratios.study-used.study/total*100) type='test';
      const wanted=Math.min(focus,remaining[s.subject_name],capacity);
      const preferred=type==='deep_focus'?(performance?.peakHour ?? rankHoursByEnergy(style,ext)[0]?.hour):undefined;
      const reason=type==='deep_focus'?`${s.subject_name}: اولویت بر اساس حجم باقی‌مانده، سطح درس و موعد آزمون${performance?.enoughData?'؛ ظرفیت با سابقه واقعی سنجیده شد':''}.`:type==='test'?'تست و تحلیل خطا برای تثبیت این درس.':'ادامه حجم باقی‌مانده در زمان آزاد، بدون تداخل.';
      if(!append(s.subject_name,type,wanted,reason,preferred)) break;
      if(type==='study'||type==='deep_focus') for(const off of SR_INTERVALS) { const next=shiftStudyDate(date,off); (reviews[next] ||= new Set()).add(s.subject_name); }
    }
    blocks.sort((a,b)=>(a.suggested_start_time || '').localeCompare(b.suggested_start_time || ''));
    blocks.forEach((b,j)=>b.block_order=j);
    const total=blocks.reduce((n,b)=>n+blockMinutes(b),0);
    daily.push({date,phase,heat_score:declared?Math.min(1,total/declared):0,is_recovery_day:recovery,is_simulation_day:simulation,
      day_goal:recovery?'مطالعه سبک و فرصت جبران':goalFor(phase),total_planned_minutes:total,blocks,
      rationale:`${blocks.length} بخش · ${total} دقیقه${performance?.enoughData?' · متناسب با سابقه واقعی':' · بر اساس اطلاعات ثبت‌شده در فرم'}`});
  }
  const weekly=Array.from({length:Math.ceil(daily.length/7)},(_,i)=>{
    const ds=daily.slice(i*7,i*7+7), coverage: Record<string,number>={};
    for(const d of ds) for(const b of d.blocks) coverage[b.subject_name]=(coverage[b.subject_name]||0)+blockMinutes(b);
    const phase=ds[0].phase, total=ds.reduce((n,d)=>n+d.total_planned_minutes,0);
    return {week_start:ds[0].date,week_end:ds[ds.length-1].date,week_index:i,phase,weekly_goal:`هفته ${i+1}: ${goalFor(phase)}`,target_minutes:total,coverage,
      milestones:[`${Math.round(total/60)} ساعت هدف‌گذاری`, 'مرور موعددار و تحلیل تست','حفظ استراحت و زمان خواب'],rationale:'هدف هفته از جمع برنامه روزها محاسبه شده؛ تغییر فقط با درخواست تو.'};
  });
  const heatmap: Record<string,Record<string,number>>={};
  for(const d of daily) { heatmap[d.date]={}; for(const b of d.blocks) heatmap[d.date][b.subject_name]=(heatmap[d.date][b.subject_name]||0)+blockMinutes(b); }
  const phases=(['foundation','mastery','simulation'] as Phase[]).flatMap(phase=>{const ds=daily.filter(d=>d.phase===phase);return ds.length?[{phase,start:ds[0].date,end:ds[ds.length-1].date,days:ds.length,goal:goalFor(phase)}]:[];});
  return {daily,weekly,monthly:{month_start:start,month_end:daily.at(-1)?.date || start,total_days:daily.length,phases,
    weekly_milestones:weekly.map(w=>({week_index:w.week_index,goal:w.weekly_goal,target_minutes:w.target_minutes})),heatmap,
    // Study time is not evidence of mastery: no invented readiness forecast.
    readiness_forecast:[],predicted_readiness_percent:0,rationale:'آمادگی آزمون از روی زمان مطالعه قابل تعیین نیست؛ نتیجه تست و پوشش فصل‌ها باید بررسی بشه.'}};
}
export function blockTypeColor(type: BlockType) { return type==='test'||type==='simulation'?'hsl(var(--warning))':type==='review'?'hsl(var(--success))':type==='recovery'||type==='break'?'hsl(var(--muted-foreground))':'hsl(var(--primary))'; }
export function blockTypeLabel(type: BlockType) { return {deep_focus:'تمرکز عمیق',study:'مطالعه',review:'مرور',test:'تست',simulation:'شبیه‌ساز',light:'سبک',recovery:'بازیابی',break:'استراحت'}[type] || 'مطالعه'; }
