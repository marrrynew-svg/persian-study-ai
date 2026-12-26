import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useStudySessions } from './useStudySessions';
import { summarizePerformance, shiftStudyDate, studyDateKey, type ActivityDay } from '@/lib/performance';
export function usePerformance() {
  const { user } = useAuth();
  const sessions = useStudySessions(31);
  const days = useQuery({ queryKey: ['performance_plan_days', user?.id], enabled: !!user,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase.from('plan_daily_v2').select('date,plan_block_v2(*)').eq('user_id', user.id)
        .gte('date', shiftStudyDate(studyDateKey(), -29)).lte('date', studyDateKey());
      if (error) throw error;
      return (data || []) as ActivityDay[];
    }, staleTime: 15000 });
  return { data: summarizePerformance(sessions.data || [], days.data || []), isLoading: sessions.isLoading || days.isLoading, error: sessions.error || days.error };
}
