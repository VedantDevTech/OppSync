import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HeroWithPreview } from "@/components/marketing/HeroWithPreview";
import { ProblemAndSmartImport } from "@/components/marketing/ProblemAndSmartImport";
import { SkillCalendarAssetsShowcase } from "@/components/marketing/SkillCalendarAssetsShowcase";
import { AIShowcaseSecurityFaqFooter } from "@/components/marketing/AIShowcaseSecurityFaqFooter";

describe("Landing Page Interactive Showcases", () => {
  it("renders labeled sample data and interactive product preview tabs", () => {
    render(<HeroWithPreview />);
    expect(
      screen.getByText(/Your entire career journey\./i)
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Sample Data/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: "Skill Tracker" }));
    expect(
      screen.getByText(/Data Analytics · 60-Day Sample Tracker/i)
    ).toBeInTheDocument();
  });

  it("updates Smart Import demo output when switching preset URLs", () => {
    render(<ProblemAndSmartImport />);
    fireEvent.click(screen.getByRole("button", { name: "Hackathon Portal URL" }));
    expect(
      screen.getByText(/Pune Applied AI Builders Hackathon/i)
    ).toBeInTheDocument();
  });

  it("updates Skill Tracker sample progress when toggling checkboxes", () => {
    render(<SkillCalendarAssetsShowcase />);
    expect(screen.getByText(/50% Complete \(2\/4\)/i)).toBeInTheDocument();

    const checkboxes = screen.getAllByRole("checkbox");
    fireEvent.click(checkboxes[2]!);
    expect(screen.getByText(/75% Complete \(3\/4\)/i)).toBeInTheDocument();
  });

  it("switches AI Intelligence sample prompts and renders FAQ", () => {
    render(<AIShowcaseSecurityFaqFooter />);
    fireEvent.click(
      screen.getByRole("button", { name: /Find upcoming hackathons in Pune\./i })
    );
    expect(
      screen.getByText(/Verified Pune & Maharashtra Hackathons/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/What is OppSync\?/i)).toBeInTheDocument();
  });
});
