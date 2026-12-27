import { PlanPreviewDialog } from "@/components/plan/PlanPreviewDialog";
import { PerformancePanel } from "@/components/performance/PerformancePanel";
import { persianDate, studyDateKey } from "@/lib/performance";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useMonthlyV3, useBuildPlanV3 } from "@/hooks/usePlanV3";
import { ReadinessChart } from "@/components/plan/v3/ReadinessChart";
import { HeatmapCoverage } from "@/components/plan/v3/HeatmapCoverage";

const PHASE_COLORS: Record<string, string> = {
  foundation: "hsl(var(--primary))",
  mastery: "hsl(var(--success))",
  simulation: "hsl(var(--warning))",
};
const PHASE_LABEL: Record<string, string> = {
  foundation: "پایه",
  mastery: "تسلط",
  simulation: "شبیه‌ساز",
};

export default function SmartMonth() {
  const { data: monthly, isLoading } = useMonthlyV3();
  const build = useBuildPlanV3();

  if (!isLoading && !monthly) {
    return (
      <AppLayout>
        <PlanPreviewDialog build={build} />
      <div className="px-4 pt-10 max-w-md mx-auto text-center space-y-4">
          <Sparkles className="w-12 h-12 mx-auto text-primary" />
          <h2 className="text-xl font-bold">هنوز برنامه ماهانه ساخته نشده</h2>
          <Button className="w-full" onClick={() => build.mutate({ horizonDays: 30 })}>
            <RefreshCw className="w-4 h-4 ml-1" /> ساخت برنامه ۳۰ روزه
          </Button>
        </div>
      </AppLayout>
    );
  }
  if (!monthly) return <AppLayout><div className="p-6 text-center text-sm">در حال بارگذاری…</div></AppLayout>;

  const phases = (monthly.phases || []) as any[];
  const totalDays = monthly.total_days || 1;

  return (
    <AppLayout>
      <PlanPreviewDialog build={build} />
      <div className="px-4 pt-5 pb-8 max-w-5xl mx-auto space-y-4">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">برنامه ماهانه</h1>
            <p className="text-xs text-muted-foreground">{persianDate(monthly.month_start)} – {persianDate(monthly.month_end)}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => build.mutate({ horizonDays: 30 })} disabled={build.isPending}>
            <RefreshCw className={`w-4 h-4 ml-1 ${build.isPending ? "animate-spin" : ""}`} /> بازسازی
          </Button>
        </header>
        <PerformancePanel />

        <Card className="p-3 rounded-2xl bg-primary/5 border-primary/20">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground">وضعیت آمادگی آزمون</div>
              <div className="text-3xl font-bold gradient-primary bg-clip-text text-transparent">
                نیاز به نتیجه تست
              </div>
            </div>
            <TrendingUp className="w-10 h-10 text-primary/60" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">{monthly.rationale}</p>
        </Card>

        <Card className="p-3 rounded-2xl">
          <div className="text-xs font-bold mb-2">مراحل برنامه</div>
          <div className="flex h-5 rounded-full overflow-hidden">
            {phases.map((p: any, i: number) => {
              const w = ((p.days || 0) / totalDays) * 100;
              return (
                <div
                  key={i}
                  className="flex items-center justify-center text-[9px] text-primary-foreground font-bold"
                  style={{ width: `${w}%`, background: PHASE_COLORS[p.phase] || "hsl(var(--muted))" }}
                  title={p.goal}
                >
                  {PHASE_LABEL[p.phase]} ({p.days}د)
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {phases.map((p: any, i: number) => (
              <div key={i} className="text-[10px] p-2 rounded-lg bg-muted/40">
                <div className="font-bold" style={{ color: PHASE_COLORS[p.phase] }}>
                  {PHASE_LABEL[p.phase]}
                </div>
                <div className="text-muted-foreground">{p.start?.slice(5)} – {p.end?.slice(5)}</div>
                <div className="mt-1">{p.goal}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-3 rounded-2xl">
          <div className="text-xs font-bold mb-2">روند برنامه</div>
          <p className="text-sm text-muted-foreground leading-7">زمان مطالعه به‌تنهایی میزان تسلط رو مشخص نمی‌کنه؛ نتیجه آزمون و فصل‌های تکمیل‌شده رو با مشاور بررسی کن.</p>
        </Card>

        <Card className="p-3 rounded-2xl">
          <div className="text-xs font-bold mb-2">پوشش دروس در روزها</div>
          <HeatmapCoverage heatmap={monthly.heatmap || {}} />
        </Card>

        <Card className="p-3 rounded-2xl">
          <div className="text-xs font-bold mb-2">هدف‌های هفتگی</div>
          <div className="space-y-2">
            {(monthly.weekly_milestones || []).map((m: any) => (
              <div key={m.week_index} className="flex justify-between text-xs p-2 rounded-lg bg-muted/40">
                <span>هفته {m.week_index + 1}: {m.goal}</span>
                <span className="text-muted-foreground font-mono">{Math.round(m.target_minutes / 60)}س</span>
              </div>
            ))}
          </div>
        </Card>

        <Link to="/plan/coach">
          <Button className="w-full gradient-primary text-primary-foreground">
            <Sparkles className="w-4 h-4 ml-1" /> پرسیدن از مشاور AI درباره برنامه
          </Button>
        </Link>
      </div>
    </AppLayout>
  );
}
