import {
  Home, Calendar, BookOpen, Brain, Map, User, Target,
  CalendarDays, CalendarRange, Repeat, ListChecks, Clock,
  Timer, Layers, Sparkles, ScanLine, History,
  MessageSquare, BarChart3, TrendingUp, Lightbulb, AlertTriangle, CalendarClock, Zap, GraduationCap,
  Trophy, Award, Milestone,
  UserCircle2, FileBarChart, Heart, Mail, NotebookPen, Settings,
  type LucideIcon,
} from "lucide-react";

export type SectionKey = "home" | "plan" | "study" | "coach" | "journey" | "me";

export interface SubRoute {
  path: string;
  label: string;
  icon: LucideIcon;
}

export interface Section {
  key: SectionKey;
  path: string; // default landing
  label: string;
  icon: LucideIcon;
  subs: SubRoute[];
}

export const SECTIONS: Section[] = [
  {
    key: "home",
    path: "/",
    label: "خانه",
    icon: Home,
    subs: [{ path: "/", label: "داشبورد", icon: Home }],
  },
  {
    key: "plan",
    path: "/plan",
    label: "برنامه",
    icon: Calendar,
    subs: [
      { path: "/plan/command", label: "خلاصه", icon: Target },
      { path: "/plan/today", label: "امروز", icon: CalendarDays },
      { path: "/plan/week", label: "هفته", icon: CalendarRange },
      { path: "/plan/month", label: "ماه", icon: CalendarRange },
      { path: "/plan/wizard", label: "شناخت و هدف", icon: GraduationCap },
      { path: "/planner", label: "کلاسیک", icon: CalendarRange },
      { path: "/exams", label: "آزمون‌ها", icon: GraduationCap },
      { path: "/tasks", label: "کارها", icon: ListChecks },
    ],
  },
  {
    key: "study",
    path: "/study",
    label: "مطالعه",
    icon: BookOpen,
    subs: [
      { path: "/timer", label: "تایمر", icon: Timer },
      { path: "/focus", label: "فوکوس", icon: Zap },
      { path: "/sessions", label: "جلسات", icon: History },
      { path: "/subjects", label: "درس‌ها", icon: BookOpen },
    ],
  },
  {
    key: "coach",
    path: "/coach",
    label: "مشاور",
    icon: Brain,
    subs: [
      { path: "/advisor", label: "گفت‌وگو", icon: MessageSquare },
      { path: "/plan/coach", label: "مشاور برنامه", icon: Calendar },
    ],
  },
  {
    key: "journey",
    path: "/roadmap",
    label: "سفر",
    icon: Map,
    subs: [
      { path: "/roadmap", label: "نقشه راه", icon: Map },
    ],
  },
  {
    key: "me",
    path: "/profile",
    label: "من",
    icon: User,
    subs: [
      { path: "/profile", label: "پروفایل", icon: UserCircle2 },
      { path: "/analytics", label: "گزارش‌ها", icon: FileBarChart },
      { path: "/notes", label: "یادداشت‌ها", icon: NotebookPen },
      { path: "/groups", label: "گروه‌ها", icon: User },
      { path: "/settings", label: "تنظیمات", icon: Settings },
    ],
  },
];

export function getActiveSection(pathname: string): Section {
  // Match by sub path
  for (const s of SECTIONS) {
    if (s.subs.some(sub => sub.path === pathname)) return s;
  }
  // Match by section path prefix
  for (const s of SECTIONS) {
    if (s.key !== "home" && pathname.startsWith(s.path)) return s;
  }
  return SECTIONS[0];
}