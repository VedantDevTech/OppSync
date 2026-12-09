import {
  BellRing,
  Bot,
  BookmarkCheck,
  Briefcase,
  CalendarDays,
  CheckSquare,
  Compass,
  FolderKanban,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Settings,
  Sparkles,
  Trophy,
  UserCircle,
  type LucideProps,
} from "lucide-react";

const ICON_MAP = {
  LayoutDashboard,
  BookmarkCheck,
  CalendarDays,
  BellRing,
  CheckSquare,
  Compass,
  Briefcase,
  Trophy,
  Sparkles,
  GraduationCap,
  FolderKanban,
  Bot,
  Settings,
  HelpCircle,
  UserCircle,
} as const;

export type ModuleIconName = keyof typeof ICON_MAP;

export function ModuleIcon({
  name,
  ...props
}: { name: ModuleIconName } & LucideProps) {
  const Icon = ICON_MAP[name];
  return <Icon {...props} />;
}
