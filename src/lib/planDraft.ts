import { supabase } from '@/integrations/supabase/client';
import { buildFullPlan } from '@/lib/planino/v3/planEngine';
import { runAnalysis } from '@/lib/planino/v2/pressureModel';
import { summarizePerformance, studyDateKey, shiftStudyDate, blockMinutes } from '@/lib/performance';
import type { ExamSetup, StudyStyle, SubjectInput } from '@/lib/planino/v2/types';
import type { StudyStyleExt } from '@/lib/planino/v3/types';
export interface WizardInput { exam: ExamSetup; subjects: SubjectInput[]; style: StudyStyle; ext?: StudyStyleExt }
const sb = supabase as any;
export async function preparePlanDraft(userId: string, horizonDays = 30, input?: WizardInput) {
  const examRes = await sb.from('plan_exam_setup').select('*').eq('user_id',userId).eq('is_active',true).order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(examRes.error) throw examRes.error;
  const previousExam=examRes.data;
  const exam=input?.exam || previousExam;
  if(!exam) throw Object.assign(new Error('اول هدف و آزمونت رو ثبت کن.'),{code:'NO_EXAM'});
  if(exam.exam_date<=studyDateKey()) throw Object.assign(new Error('تاریخ آزمون باید بعد از امروز باشه؛ هدف رو به‌روز کن.'),{code:'EXAM_EXPIRED'});
  const [subRes,styleRes,wizardRes,sessionsRes,daysRes]=await Promise.all([
    input ? Promise.resolve({data:input.subjects,error:null}):sb.from('plan_subject_inputs').select('*').eq('user_id',userId).eq('exam_setup_id',exam.id),
    input ? Promise.resolve({data:input.style,error:null}):sb.from('plan_study_style').select('*').eq('user_id',userId).maybeSingle(),
    sb.from('plan_wizard_state').select('answers').eq('user_id',userId).maybeSingle(),
    sb.from('study_sessions').select('*,subjects(name)').eq('user_id',userId).is('deleted_at',null).gte('started_at',`${shiftStudyDate(studyDateKey(),-30)}T00:00:00+03:30`).order('started_at',{ascending:false}),
    sb.from('plan_daily_v2').select('date,plan_block_v2(*)').eq('user_id',userId).gte('date',shiftStudyDate(studyDateKey(),-30)),
  ]);
  for(const result of [subRes,styleRes,wizardRes,sessionsRes,daysRes]) if(result.error) throw result.error;
  const subjects=subRes.data || [], style=styleRes.data;
  if(!subjects.length || !style) throw Object.assign(new Error('اطلاعات درس‌ها و زمان آزادت رو کامل کن.'),{code:'INCOMPLETE_WIZARD'});
  const performance=summarizePerformance(sessionsRes.data || [],daysRes.data || []);
  const protectedDays=(daysRes.data || []).filter((d:any)=>d.date>=studyDateKey()).map((d:any)=>({date:d.date,blocks:(d.plan_block_v2 || []).filter((b:any)=>b.status==='done'||b.done_minutes>0||b.is_locked)}));
  const completedBySubject: Record<string,number>={};
  if(!input) {
    for(const session of sessionsRes.data || []) if(session.started_at >= exam.created_at && session.subjects?.name) completedBySubject[session.subjects.name]=(completedBySubject[session.subjects.name]||0)+Math.max(0,session.duration_seconds ?? (session.duration_minutes||0)*60)/60;
    const marked:Record<string,number>={};
    for(const day of daysRes.data || []) for(const b of day.plan_block_v2 || []) marked[b.subject_name]=(marked[b.subject_name]||0)+(b.done_minutes ?? (b.status==='done'?blockMinutes(b):0));
    for(const [name,minutes] of Object.entries(marked)) completedBySubject[name]=Math.max(completedBySubject[name]||0,minutes);
  }
  const analysis=runAnalysis(exam,subjects,style);
  const ext=input?.ext || wizardRes.data?.answers?.styleExt;
  const plan=buildFullPlan(analysis,style,{horizonDays,ext,performance,protectedDays,completedBySubject});
  if(!plan.daily.some(d=>d.blocks.length)) throw new Error('برای این ظرفیت و ساعت‌های آزاد برنامه قابل اجرا ساخته نشد؛ ساعت‌ها و حجم درس‌ها رو بررسی کن.');
  return {plan,analysis,performance,examId:previousExam?.id || null,revision:previousExam?.plan_revision || 0,
    wizard: input ? {exam:input.exam,subjects:input.subjects,style:input.style,styleExt:input.ext || {}}:null};
}
export type PlanDraft=Awaited<ReturnType<typeof preparePlanDraft>>;
export async function activatePlanDraft(draft:PlanDraft) {
  const {error}=await sb.rpc('activate_study_plan',{p_exam_id:draft.examId,p_expected_revision:draft.revision,p_plan:draft.plan,p_analysis:draft.analysis,p_wizard:draft.wizard});
  if(error) {
    if(error.message?.includes('PLAN_CHANGED')) throw new Error('اطلاعات بعد از پیش‌نمایش تغییر کرده؛ یک پیش‌نمایش تازه بساز.');
    if(error.code==='PGRST202') throw new Error('ذخیره امن برنامه هنوز روی ابر فعال نشده؛ برنامه قبلی بدون تغییر باقی موند.');
    throw error;
  }
}
