import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useStudySessions, useDeletedSessions } from '@/hooks/useStudySessions';
import { SessionCard } from '@/components/sessions/SessionCard';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { History, ArchiveRestore, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
export default function Sessions() {
 const [trash,setTrash]=useState(false),[search,setSearch]=useState('');
 const live=useStudySessions(365),deleted=useDeletedSessions(365),query=trash?deleted:live;
 const rows=(query.data || []).filter((s:any)=>`${s.subjects?.name || ''} ${s.notes || ''}`.includes(search));
 return <AppLayout><div className="app-page max-w-3xl space-y-5"><header className="flex justify-between gap-3"><div><h1 className="text-2xl font-bold">سابقه مطالعه</h1><p className="text-xs text-muted-foreground mt-1">جلسه‌های ثبت‌شده و قابل بازیابی</p></div><Button asChild variant="outline"><Link to="/planner"><Plus/>ثبت مطالعه</Link></Button></header><div className="flex gap-2"><Button variant={trash?'outline':'secondary'} onClick={()=>setTrash(false)}><History/>جلسه‌ها</Button><Button variant={trash?'secondary':'outline'} onClick={()=>setTrash(true)}><ArchiveRestore/>بازیافت</Button></div><Input aria-label="جستجوی جلسه" placeholder="درس یا یادداشت جلسه…" value={search} onChange={e=>setSearch(e.target.value)}/>{query.error?<div role="alert" className="text-sm text-destructive">جلسه‌ها دریافت نشدن.<Button variant="link" onClick={()=>query.refetch()}>تلاش دوباره</Button></div>:query.isLoading?<p className="text-sm text-muted-foreground">در حال دریافت…</p>:!rows.length?<p className="text-sm text-muted-foreground py-8">{trash?'جلسه حذف‌شده‌ای اینجا نیست.':'جلسه‌ای پیدا نشد.'}</p>:<div className="grid md:grid-cols-2 gap-3">{rows.map((s:any)=><SessionCard key={s.id} session={s} showDate/>)}</div>}</div></AppLayout>;
}
