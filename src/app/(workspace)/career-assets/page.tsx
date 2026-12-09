import { ModuleFoundationPage } from "@/components/shared/ModuleFoundationPage";
import { PRIMARY_SIDEBAR_MODULES } from "@/lib/constants/navigation";

export const metadata = { title: "Career Assets" };

export default async function CareerAssetsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  const mod = PRIMARY_SIDEBAR_MODULES.find((m) => m.id === "career-assets")!;
  return <ModuleFoundationPage moduleConfig={mod} activeSection={params.section ?? null} />;
}
