import { AppLayout } from '@/components/layout/AppLayout';
import { COLOR_THEMES, useTheme } from '@/contexts/ThemeContext';
import { Button } from '@/components/ui/button';
import { Check, Palette, UserRound, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
export default function SettingsPage() {
 const {colorTheme,setColorTheme}=useTheme();
 return <AppLayout><div className="app-page max-w-3xl space-y-6"><header><h1 className="text-2xl font-bold">تنظیمات</h1></header><section className="space-y-4 border-y border-border py-5"><h2 className="flex gap-2 items-center font-bold"><Palette className="h-4 w-4 text-primary"/>ظاهر اپ</h2><div className="grid grid-cols-2 md:grid-cols-3 gap-3">{COLOR_THEMES.map(t=><Button key={t.id} variant={colorTheme===t.id?'secondary':'outline'} className="justify-between h-12" onClick={()=>setColorTheme(t.id)}><span>{t.emoji} {t.label}</span>{colorTheme===t.id && <Check className="h-4 w-4 text-primary"/>}</Button>)}</div></section><section className="space-y-3"><h2 className="font-bold flex gap-2"><ShieldCheck className="h-4 w-4 text-primary"/>برنامه و اطلاعات شخصی</h2><p className="text-sm text-muted-foreground leading-7">برنامه فقط وقتی درخواست بدی و پیش‌نمایش رو تأیید کنی تغییر می‌کنه.</p><Button asChild variant="outline"><Link to="/profile"><UserRound/>حساب و هدف‌ها</Link></Button></section></div></AppLayout>;
}
