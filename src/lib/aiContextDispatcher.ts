import { supabase } from '@/integrations/supabase/client';
import type { PerformanceSummary } from '@/lib/performance';
export type StructuredUserProfile={computedAt:string;performance:PerformanceSummary;weekStudySeconds:number;weekStudyDays:number;consistencyScore:number;recommendedDailyHours:number|null;focusWindow:string;estimatedSuccessProbability:null;burnoutRisk:null;motivationScore:null};
let pending:ReturnType<typeof setTimeout>|null=null,lastRunAt=0,currentOwner:string|null=null,cached:StructuredUserProfile|null=null;
const listeners=new Set<(p:StructuredUserProfile|null)=>void>();
export function subscribeUserProfile(fn:(p:StructuredUserProfile|null)=>void){listeners.add(fn);fn(cached);return()=>{listeners.delete(fn);};}
export function getCachedUserProfile(){return cached;}
export function clearAIContextCache(){if(pending)clearTimeout(pending);pending=null;currentOwner=null;cached=null;localStorage.removeItem('ai-user-profile-cache');listeners.forEach(fn=>fn(null));}
async function runRefresh(){
 pending=null;lastRunAt=Date.now();
 const {data:auth}=await supabase.auth.getSession();const owner=auth.session?.user.id;
 if(!owner){clearAIContextCache();return;}
 if(currentOwner!==owner){cached=null;currentOwner=owner;}
 try{const {data,error}=await supabase.functions.invoke('refresh-ai-context');if(error)throw error;
 const {data:after}=await supabase.auth.getSession();if(after.session?.user.id!==owner)return;
 if(data?.userProfile){cached=data.userProfile;listeners.forEach(fn=>fn(cached));}}
 catch{cached=null;listeners.forEach(fn=>fn(null));}
}
export function dispatchAIContextRefresh(_reason='event'){if(typeof window==='undefined')return;if(pending)clearTimeout(pending);pending=setTimeout(runRefresh,Math.max(1500,8000-(Date.now()-lastRunAt)));}
export function forceAIContextRefresh(){if(pending)clearTimeout(pending);return runRefresh();}
