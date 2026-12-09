import { ModuleFoundationPage } from "@/components/shared/ModuleFoundationPage";
import { PRIMARY_SIDEBAR_MODULES } from "@/lib/constants/navigation";

export const metadata = { title: "Skill Tracker" };

export default async function SkillsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  const mod = PRIMARY_SIDEBAR_MODULES.find((m) => m.id === "skills")!;
  return <ModuleFoundationPage moduleConfig={mod} activeSection={params.section ?? null} />;
}
