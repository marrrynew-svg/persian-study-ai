import { useEffect, useRef, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation';
import { Message, MessageContent, MessageResponse, MessageActions, MessageAction } from '@/components/ai-elements/message';
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit } from '@/components/ai-elements/prompt-input';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { useAIConversations, useAIMemory } from '@/hooks/useAdvisor';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { useBuildPlanV3 } from '@/hooks/usePlanV3';
import { PlanPreviewDialog } from '@/components/plan/PlanPreviewDialog';
import { CalendarRange, BarChart3, Target, RotateCcw, Copy, Trash2, Brain, RefreshCw } from 'lucide-react';
import mentor from '@/assets/study-mentor.jpg';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
type ChatMessage={id:string;role:'user'|'assistant';content:string};
const actions=[{icon:BarChart3,label:'عملکرد این هفته',text:'با داده‌های واقعی ثبت‌شده، عملکرد ۷ روز اخیرم رو بررسی کن؛ زمان واقعی و برنامه رو جدا بگو و سه اقدام مشخص پیشنهاد بده.',mode:'insight'},
 {icon:Target,label:'درس‌های نیازمند توجه',text:'از نتیجه تست و سابقه واقعی بگو کدوم درس نیاز به توجه داره؛ زمان کم رو معادل ضعف فرض نکن و اگر نتیجه تست نداری ازم بپرس.',mode:'strategy'},
 {icon:CalendarRange,label:'بررسی برنامه',text:'برنامه فعال من چقدر با عملکرد و وقت آزادم سازگاره؟ تغییر پیشنهادی و دلیلش رو بگو ولی چیزی رو تغییر نده.',mode:'weekly'}];
export function StudyCoach({planning=false}:{planning?:boolean}) {
 const {user}=useAuth(),qc=useQueryClient(),history=useAIConversations(100),memory=useAIMemory(),build=useBuildPlanV3();
 const [local,setLocal]=useState<ChatMessage[]>([]),[input,setInput]=useState(''),[status,setStatus]=useState<'ready'|'submitted'|'streaming'|'error'>('ready');
 const [error,setError]=useState(''),[last,setLast]=useState(''),[clear,setClear]=useState(false),[showMemory,setShowMemory]=useState(false);
 const abort=useRef<AbortController|null>(null),busy=useRef(false);
 const messages=[...(history.data || []).filter((m:any)=>m.role==='user'||m.role==='assistant').map((m:any)=>({id:m.id,role:m.role,content:m.content})),...local];
 useEffect(()=>()=>abort.current?.abort(),[]);
 async function send(text:string,mode=planning?'plan_coach':'chat') {
  const value=text.trim(); if(!value || busy.current || !user) return;
  busy.current=true;setLast(value);setInput('');setError('');setStatus('submitted');
  const uid=crypto.randomUUID(),aid=crypto.randomUUID();setLocal([{id:uid,role:'user',content:value},{id:aid,role:'assistant',content:''}]);
  let complete=false;
  try {
   const {data,error:authError}=await supabase.auth.getSession(); if(authError || !data.session) throw new Error('برای گفتگو دوباره وارد شو.');
   const controller=new AbortController();abort.current=controller;
   const response=await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/study-advisor`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({message:value,mode}),signal:controller.signal});
   if(!response.ok || !response.body) throw new Error(response.status===429?'درخواست‌ها زیاد شده؛ کمی بعد تلاش کن.':response.status===402?'اعتبار مشاور کافی نیست.':'ارتباط با مشاور برقرار نشد؛ پیامت اینجا محفوظ مونده.');
   setStatus('streaming');const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',full='';
   while(true) {const chunk=await reader.read();if(chunk.done) break;buffer+=decoder.decode(chunk.value,{stream:true});let newline;
    while((newline=buffer.indexOf('\n'))>=0) {const line=buffer.slice(0,newline).trim();buffer=buffer.slice(newline+1);if(!line.startsWith('data:'))continue;const payload=line.slice(5).trim();if(payload==='[DONE]'){complete=true;continue;}
      let parsed;try{parsed=JSON.parse(payload);}catch{continue;}
      if(parsed.error) throw new Error('پاسخ مشاور کامل نشد؛ بخش دریافت‌شده حفظ شده.');
      const delta=parsed.choices?.[0]?.delta?.content;if(delta){full+=delta;setLocal(prev=>prev.map(m=>m.id===aid?{...m,content:full}:m));}
      if(parsed.choices?.[0]?.finish_reason==='stop') complete=true;
    }
   }
   if(!full) throw new Error('پاسخی دریافت نشد؛ دوباره تلاش کن.');
   if(!complete) throw new Error('پاسخ نیمه‌کاره موند؛ بخش دریافت‌شده حفظ شده.');
   await qc.invalidateQueries({queryKey:['ai_conversations']});
   setLocal([]);setStatus('ready');
  } catch(e) {if(e instanceof Error && e.name==='AbortError'){setStatus('ready');}else{setError(e instanceof Error?e.message:'پاسخ دریافت نشد.');setStatus('error');setInput(value);}}
  finally {busy.current=false;abort.current=null;}
 }
 async function clearHistory() {if(!user)return;const {error}=await supabase.from('ai_conversations' as any).delete().eq('user_id',user.id);if(error){toast.error('گفتگو پاک نشد.');return;}setLocal([]);await qc.invalidateQueries({queryKey:['ai_conversations']});setClear(false);}
 async function forget(id:string) {if(!user)return;const {error}=await supabase.from('ai_user_memory' as any).delete().eq('id',id).eq('user_id',user.id);if(error)toast.error('اطلاعات پاک نشد.');else qc.invalidateQueries({queryKey:['ai_user_memory']});}
 return <AppLayout><div className="mx-auto max-w-4xl flex flex-col h-[calc(100dvh-130px)] min-h-[440px]"><header className="px-4 py-4 border-b border-border flex items-center gap-3"><img src={mentor} alt="مشاور مطالعه" className="w-12 h-12 rounded-lg object-cover"/><div className="flex-1 min-w-0"><h1 className="font-bold text-lg">{planning?'مشاور برنامه‌ات':'مشاور مطالعه‌ات'}</h1><p className="text-xs text-muted-foreground">{status==='submitted'?'در حال بررسی…':status==='streaming'?'در حال پاسخ…':'یه قدم روشن‌تر برای امروز'}</p></div><Button variant="ghost" size="icon" title="اطلاعات به‌یادسپرده‌شده" onClick={()=>setShowMemory(!showMemory)}><Brain/></Button><Button variant="ghost" size="icon" title="پاک‌کردن گفتگو" disabled={busy.current} onClick={()=>setClear(true)}><Trash2/></Button></header>
 {showMemory && <div className="p-4 max-h-48 overflow-y-auto border-b border-border"><h2 className="font-bold text-sm mb-3">اطلاعات به‌یادسپرده‌شده</h2>{memory.error?<p className="text-xs text-destructive">اطلاعات دریافت نشد.</p>:memory.data?.length?memory.data.map((m:any)=><div key={m.id} className="flex items-center gap-2 border-b border-border py-2"><p className="text-xs flex-1 break-words">{m.value}</p><Button variant="ghost" size="icon-sm" title="فراموش کردن" onClick={()=>forget(m.id)}><Trash2/></Button></div>):<p className="text-xs text-muted-foreground">هنوز چیزی ذخیره نشده.</p>}</div>}
 <Conversation className="min-h-0"><ConversationContent className="gap-5">{history.error && <p role="alert" className="text-sm text-destructive">تاریخچه دریافت نشد؛ پیام تازه رو می‌تونی دوباره بفرستی.</p>}{messages.length===0 && <section className="py-4 space-y-5"><div className="flex gap-4 items-center"><img src={mentor} alt="" className="w-24 h-24 object-cover rounded-lg"/><div><h2 className="font-bold text-xl">امروز از کجا شروع کنیم؟</h2><p className="text-sm text-muted-foreground mt-2">سوالت رو بپرس؛ با هم بررسی می‌کنیم.</p></div></div><div className="grid sm:grid-cols-3 gap-2">{actions.map(a=><Button key={a.label} variant="outline" className="h-auto py-3 justify-start whitespace-normal text-right" onClick={()=>send(a.text,a.mode)}><a.icon className="shrink-0"/>{a.label}</Button>)}</div></section>}{messages.map((m:ChatMessage)=><Message key={m.id} from={m.role}><MessageContent>{m.content?<MessageResponse isAnimating={status==='streaming' && m.id===local.at(-1)?.id}>{m.content}</MessageResponse>:status==='submitted'?<Shimmer>در حال بررسی مطالعه‌ات…</Shimmer>:null}</MessageContent>{m.role==='assistant' && m.content && <MessageActions><MessageAction tooltip="کپی پاسخ" onClick={()=>navigator.clipboard.writeText(m.content)}><Copy/></MessageAction></MessageActions>}</Message>)}<ConversationScrollButton aria-label="آخرین پیام"/></ConversationContent></Conversation>
 <footer className="px-4 pt-3 pb-2 border-t border-border bg-background space-y-2">{error && <div role="alert" className="flex flex-wrap gap-2 items-center text-xs text-destructive"><span>{error}</span><Button variant="ghost" size="sm" onClick={()=>send(last)}><RotateCcw/>تلاش دوباره</Button></div>}{planning && <Button variant="link" size="sm" className="px-0" disabled={busy.current || build.isPending} onClick={()=>build.mutate({})}><RefreshCw/>پیش‌نمایش برنامه تازه</Button>}<PromptInput onSubmit={({text})=>send(text)}><PromptInputTextarea aria-label="پیام به مشاور" placeholder="سوال یا نتیجه مطالعه‌ات…" value={input} onChange={e=>setInput(e.target.value)} className="w-full min-h-16"/><PromptInputFooter className="justify-end"><PromptInputSubmit status={status} aria-label={busy.current?'توقف پاسخ':'ارسال پیام'} disabled={!busy.current && !input.trim()} onStop={()=>abort.current?.abort()}/></PromptInputFooter></PromptInput></footer>
 <PlanPreviewDialog build={build}/><AlertDialog open={clear} onOpenChange={setClear}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>گفتگو پاک بشه؟</AlertDialogTitle><AlertDialogDescription>تاریخچه گفتگو پاک می‌شه؛ جلسات مطالعه و برنامه‌ات حفظ می‌شن.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>انصراف</AlertDialogCancel><AlertDialogAction onClick={clearHistory}>پاک‌کردن</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></AppLayout>;
}
