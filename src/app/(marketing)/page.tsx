import { MarketingNavbar } from "@/components/marketing/MarketingNavbar";
import { HeroWithPreview } from "@/components/marketing/HeroWithPreview";
import { ProblemAndSmartImport } from "@/components/marketing/ProblemAndSmartImport";
import { FeatureBentoAndInternship } from "@/components/marketing/FeatureBentoAndInternship";
import { SkillCalendarAssetsShowcase } from "@/components/marketing/SkillCalendarAssetsShowcase";
import { AIShowcaseSecurityFaqFooter } from "@/components/marketing/AIShowcaseSecurityFaqFooter";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#4F46E5] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>
      <MarketingNavbar />
      <main id="main-content">
        <HeroWithPreview />
        <ProblemAndSmartImport />
        <FeatureBentoAndInternship />
        <SkillCalendarAssetsShowcase />
        <AIShowcaseSecurityFaqFooter />
      </main>
    </div>
  );
}
