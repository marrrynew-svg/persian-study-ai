import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { ExamSetup, SubjectInput, StudyStyle, AnalysisResult } from "@/lib/planino/v2/types";
import { runAnalysis } from "@/lib/planino/v2/pressureModel";
import { preparePlanDraft, activatePlanDraft } from "@/lib/planDraft";
import { studyDateKey } from "@/lib/performance";
import { dispatchAIContextRefresh } from "@/lib/aiContextDispatcher";
import { buildFullPlan } from "@/lib/planino/v3/planEngine";
import type { StudyStyleExt } from "@/lib/planino/v3/types";
import { toast } from "sonner";

const sb: any = supabase;

const ymd = studyDateKey;

function isPastExam(date?: string | null) {
  return !!date && date < ymd(new Date());
}

/* ---------------- Wizard state ---------------- */
export function useWizardState() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_wizard_state", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const { data, error } = await sb.from("plan_wizard_state").select("*").eq("user_id", user.id).maybeSingle();
      if(error) throw error;
      return data || null;
    },
  });
}

export function useSaveWizardState() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { current_step: number; answers: any; completed?: boolean }) => {
      if (!user) throw new Error("no auth");
      const { error } = await sb.from("plan_wizard_state").upsert(
        { user_id: user.id, ...payload },
        { onConflict: "user_id" },
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan_wizard_state"] }),
  });
}

/* ---------------- Active exam ---------------- */
export function useActiveExamSetup() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_exam_setup_active", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const { data, error } = await sb
        .from("plan_exam_setup")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if(error) throw error;
      return data || null;
    },
  });
}

export function useSubjectInputs(examId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_subject_inputs", user?.id, examId],
    enabled: !!user && !!examId,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const { data, error } = await sb.from("plan_subject_inputs").select("*")
        .eq("user_id", user.id).eq("exam_setup_id", examId).order("order_index");
      if(error) throw error;
      return data || [];
    },
  });
}

export function useStudyStyle() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_study_style", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const { data, error } = await sb.from("plan_study_style").select("*").eq("user_id", user.id).maybeSingle();
      if(error) throw error;
      return data || null;
    },
  });
}

/* ---------------- Save full wizard ---------------- */
export function useFinalizeWizard() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { exam: ExamSetup; subjects: SubjectInput[]; style: StudyStyle; ext?: StudyStyleExt }) => {
      if (!user) throw new Error("no auth");
      if (isPastExam(input.exam.exam_date)) throw new Error("تاریخ آزمون گذشته؛ لطفاً تاریخ هدف جدید وارد کن");
      const validSubjects = input.subjects.filter((s) => s.subject_name.trim());
      if (!validSubjects.length) throw new Error("حداقل یک درس معتبر وارد کن");
      const draft = await preparePlanDraft(user.id, 30, { ...input, subjects: validSubjects });
      await activatePlanDraft(draft);
      dispatchAIContextRefresh('wizard_plan_activated');
      return { analysis: draft.analysis, days: draft.plan.daily.length };
    },
    onSuccess: (r) => {
      qc.invalidateQueries();
      toast.success(`برنامه ساخته شد · ${r.days} روز`);
    },
    onError: (e: any) => toast.error(e?.message || "خطا در ساخت برنامه"),
  });
}

/* ---------------- Today / Week ---------------- */
export function useTodaySmartPlan() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_today_v2", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const today = new Date().toISOString().slice(0, 10);
      const { data: day } = await sb
        .from("plan_daily_v2")
        .select("*")
        .eq("user_id", user.id)
        .eq("date", today)
        .maybeSingle();
      if (!day) return { day: null, blocks: [] as any[] };
      const { data: blocks } = await sb
        .from("plan_block_v2")
        .select("*")
        .eq("daily_id", day.id)
        .order("block_order");
      return { day, blocks: blocks || [] };
    },
    refetchInterval: 60000,
  });
}

export function useWeekSmartPlan() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_week_v2", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const today = new Date().toISOString().slice(0, 10);
      const end = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const { data: days } = await sb
        .from("plan_daily_v2")
        .select("*, plan_block_v2(*)")
        .eq("user_id", user.id)
        .gte("date", today)
        .lte("date", end)
        .order("date");
      return days || [];
    },
  });
}

export function useLatestAnalysis() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_analysis_latest", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const { data, error } = await sb
        .from("plan_analysis")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if(error) throw error;
      return data || null;
    },
  });
}

/* ---------------- Block actions ---------------- */
export function useUpdateBlockStatus() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { blockId: string; status: "pending" | "done" | "skipped" | "postponed"; doneMinutes?: number }) => {
      if (!user) throw new Error("لطفاً وارد شو");
      const patch: any = { status: input.status, done_minutes: input.status === "pending" ? 0 : input.doneMinutes ?? 0 };
      if (typeof input.doneMinutes === "number") patch.done_minutes = input.doneMinutes;
      const { error } = await sb.from("plan_block_v2").update(patch).eq("id", input.blockId).eq("user_id",user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries();
      dispatchAIContextRefresh("plan_block_status");
      qc.invalidateQueries({ queryKey: ["plan_today_v2"] });
      qc.invalidateQueries({ queryKey: ["plan_week_v2"] });
    },
  });
}

/* Deprecated replan delegates to the preview-only canonical planner. */
export { useBuildPlanV3 as useReplan } from './usePlanV3';
