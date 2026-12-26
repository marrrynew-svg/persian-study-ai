import { ReactNode } from "react";
import { BottomNav } from "./BottomNav";
import { SectionTabs } from "./SectionTabs";

export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background overflow-hidden">
      <SectionTabs />
      <main className="safe-bottom pb-20 relative z-0">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
