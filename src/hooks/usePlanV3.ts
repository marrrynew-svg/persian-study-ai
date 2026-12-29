import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { preparePlanDraft, activatePlanDraft, type PlanDraft } from '@/lib/planDraft';
import { studyDateKey } from '@/lib/performance';
import { dispatchAIContextRefresh } from '@/lib/aiContextDispatcher';
import { toast } from 'sonner';
const sb:any=supabase;
const ymd=studyDateKey;
export function useBuildPlanV3() {
  const {user}=useAuth(); const qc=useQueryClient();
  const [draft,setDraft]=useState<PlanDraft|null>(null);
  const build=useMutation({mutationFn:async(opts:{horizonDays?:number}={})=>{
    if(!user) throw new Error('لطفاً وارد شو');
    return preparePlanDraft(user.id,opts.horizonDays ?? 30);
  },onSuccess:setDraft,onError:(e:Error)=>toast.error(e.message)});
  const save=useMutation({mutationFn:async()=>{if(!draft) throw new Error('پیش‌نمایشی وجود نداره'); await activatePlanDraft(draft);},
    onSuccess:()=>{setDraft(null);qc.invalidateQueries();dispatchAIContextRefresh('plan_activated');toast.success('برنامه با تأیید تو ذخیره شد');},
    onError:(e:Error)=>toast.error(e.message)});
  return {...build,draft,save,cancelDraft:()=>setDraft(null)};
}

export function useDailyV3(date?: string) {
  const { user } = useAuth();
  const d = date ?? ymd(new Date());
  return useQuery({
    queryKey: ["plan_daily_v3", user?.id, d],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const { data: day, error: dayError } = await sb
        .from("plan_daily_v2")
        .select("*")
        .eq("user_id", user.id)
        .eq("date", d)
        .maybeSingle();
      if(dayError) throw dayError;
      if (!day) return { day: null, blocks: [] as any[] };
      const { data: blocks, error: blocksError } = await sb
        .from("plan_block_v2")
        .select("*")
        .eq("daily_id", day.id)
        .order("block_order");
      if(blocksError) throw blocksError;
      return { day, blocks: blocks || [] };
    },
    refetchInterval: 60000,
  });
}

export function useWeeklyV3() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_weekly_v3", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const today = ymd(new Date());
      const [weekResult, dayResult] = await Promise.all([
        sb.from("plan_weekly_v2").select("*").eq("user_id", user.id).gte("week_end", today).order("week_start"),
        sb.from("plan_daily_v2").select("*, plan_block_v2(*)").eq("user_id", user.id)
          .gte("date", today).lte("date", ymd(new Date(Date.now() + 30 * 86400000))).order("date"),
      ]);
      if(weekResult.error) throw weekResult.error;
      if(dayResult.error) throw dayResult.error;
      return { weeks: weekResult.data || [], days: dayResult.data || [] };
    },
  });
}

export function useMonthlyV3() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["plan_monthly_v3", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("لطفاً وارد شو");
      const { data, error } = await sb
        .from("plan_monthly_v2")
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

export function useApplyPlanChange() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { blockId: string; patch: Record<string, any>; expectedUpdatedAt?: string }) => {
      if(!user) throw new Error("لطفاً وارد شو");
      let query=sb.from("plan_block_v2").update(input.patch).eq("id", input.blockId).eq("user_id", user.id);
      if(input.expectedUpdatedAt)query=query.eq("updated_at",input.expectedUpdatedAt);
      const {data,error}=await query.select("id").maybeSingle();
      if(error)throw new Error(error.message?.includes("TIME_CONFLICT")?"این زمان با بخش دیگری تداخل داره.":error.message);
      if(!data)throw new Error("این بخش تغییر کرده؛ اطلاعات رو تازه کن.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["plan_daily_v3"] });
      qc.invalidateQueries({ queryKey: ["plan_weekly_v3"] });
      qc.invalidateQueries({queryKey:["performance_plan_days"]});
      dispatchAIContextRefresh("plan_block_changed");
      toast.success("تغییر اعمال شد");
    },
    onError: (e: any) => toast.error(e?.message || "خطا"),
  });
}