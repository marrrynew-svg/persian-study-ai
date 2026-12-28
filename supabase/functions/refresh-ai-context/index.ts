import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { summarizePerformance, studyDateKey, shiftStudyDate } from '../_shared/performance.ts';
const corsHeaders={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version'};
serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:corsHeaders});
 try{
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY'),auth=req.headers.get('Authorization');
  if(!url || !key || !auth?.startsWith('Bearer '))return new Response(null,{status:401,headers:corsHeaders});
  const client=createClient(url,key,{global:{headers:{Authorization:auth}}});
  const {data:claims,error}=await client.auth.getClaims(auth.slice(7));
  if(error || !claims?.claims?.sub)return new Response(null,{status:401,headers:corsHeaders});
  const uid=String(claims.claims.sub),today=studyDateKey();
  const [sessions,days,profile]=await Promise.all([
   client.from('study_sessions').select('*,subjects(name)').eq('user_id',uid).is('deleted_at',null).gte('started_at',`${shiftStudyDate(today,-30)}T00:00:00+03:30`),
   client.from('plan_daily_v2').select('date,plan_block_v2(*)').eq('user_id',uid).gte('date',shiftStudyDate(today,-29)).lte('date',today),
   client.from('profiles').select('daily_hours,exam_date').eq('user_id',uid).maybeSingle(),
  ]);
  if([sessions,days,profile].some(r=>r.error))throw new Error('current_data_unavailable');
  const performance=summarizePerformance(sessions.data || [],days.data || []);
  const userProfile={computedAt:performance.computedAt,performance,weekStudySeconds:performance.periods[0].seconds,weekStudyDays:performance.periods[0].activeDays,
   consistencyScore:performance.periods[0].activeDays/7,recommendedDailyHours:performance.observedDailyMinutes===null?profile.data?.daily_hours || null:performance.observedDailyMinutes/60,
   focusWindow:performance.peakHour===null?'unknown':String(performance.peakHour),estimatedSuccessProbability:null,burnoutRisk:null,motivationScore:null};
  const {error:writeError}=await client.from('ai_user_memory').upsert({user_id:uid,memory_type:'mid_term',category:'performance',key:'structured_user_profile',value:JSON.stringify(userProfile),confidence:performance.enoughData?.9:.4,source:'context_engine',updated_at:performance.computedAt},{onConflict:'user_id,memory_type,key'});
  if(writeError)throw writeError;
  return new Response(JSON.stringify({userProfile}),{headers:{...corsHeaders,'Content-Type':'application/json'}});
 }catch{return new Response(JSON.stringify({error:'current_data_unavailable'}),{status:503,headers:{...corsHeaders,'Content-Type':'application/json'}});}
});
