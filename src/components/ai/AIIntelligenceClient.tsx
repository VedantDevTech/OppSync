"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { SmartImportModal } from "@/components/ai/SmartImportModal";
import { SmartImportReviewPanel } from "@/components/ai/SmartImportReviewPanel";
import { SocialDiscoveryWorkspace } from "@/components/social/SocialDiscoveryWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type {
  AiImportJobRecord,
  AiUsageSummary,
  ModelCapabilities,
} from "@/types/ai";
import type { OpportunityCategory } from "@/types/opportunities";

interface AIIntelligenceClientProps {
  initialJobs: AiImportJobRecord[];
  initialUsage: AiUsageSummary;
  configured: boolean;
  aiEnabled: boolean;
  models: ModelCapabilities[];
  categories: OpportunityCategory[];
}

export function AIIntelligenceClient({
  initialJobs,
  initialUsage,
  configured,
  aiEnabled,
  models,
  categories,
}: AIIntelligenceClientProps) {
  const [jobs, setJobs] = useState(initialJobs);
  const [usage, setUsage] = useState(initialUsage);
  const [inboxFilter, setInboxFilter] = useState<string>("all");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(
    initialJobs.find((j) => j.status === "awaiting_review")?.id ??
      initialJobs[0]?.id ??
      null
  );
  const [importOpen, setImportOpen] = useState(false);

  async function refreshAll() {
    const [jobsRes, usageRes] = await Promise.all([
      fetch("/api/v1/ai/smart-import"),
      fetch("/api/v1/ai/usage"),
    ]);
    if (jobsRes.ok) {
      const j = (await jobsRes.json()) as { data?: AiImportJobRecord[] };
      if (j.data) setJobs(j.data);
    }
    if (usageRes.ok) {
      const u = (await usageRes.json()) as {
        data?: { usage: AiUsageSummary };
      };
      if (u.data?.usage) setUsage(u.data.usage);
    }
  }

  async function runJobAction(jobId: string, action: "retry" | "cancel" | "archive") {
    await fetch(`/api/v1/ai/smart-import/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    await refreshAll();
  }

  async function deleteJob(jobId: string) {
    await fetch(`/api/v1/ai/smart-import/${jobId}`, { method: "DELETE" });
    if (selectedJobId === jobId) setSelectedJobId(null);
    await refreshAll();
  }

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (inboxFilter === "all") return true;
      return j.status === inboxFilter;
    });
  }, [inboxFilter, jobs]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-[#0F172A]">
              AI Intelligence &amp; Smart Import Inbox
            </h1>
            <Badge variant={configured && aiEnabled ? "success" : "warning"}>
              {configured && aiEnabled
                ? "Gemini API Configured"
                : "Gemini API Key Pending (.env.local)"}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            Central Gemini intelligence engine for opportunity extraction, official verification, eligibility matching, and Smart Import review.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/settings">AI Usage &amp; Preferences</Link>
          </Button>
          <Button size="sm" onClick={() => setImportOpen(true)}>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            New Smart Import
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#64748B]">Ready for Review</p>
            <p className="mt-1 text-2xl font-semibold text-[#4F46E5] tabular-nums">
              {jobs.filter((j) => j.status === "awaiting_review").length}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#64748B]">Completed Imports</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums">
              {jobs.filter((j) => j.status === "completed").length}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#64748B]">AI Requests Today</p>
            <p className="mt-1 text-2xl font-semibold text-[#0F172A] tabular-nums">
              {usage.requestsToday}/{usage.dailyLimit}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#64748B]">Failed / Attention</p>
            <p className="mt-1 text-2xl font-semibold text-red-600 tabular-nums">
              {jobs.filter((j) => j.status === "failed").length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Smart Import Inbox Split Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Smart Import Inbox
              </CardTitle>
              <div className="flex flex-wrap gap-1 pt-1">
                {[
                  { id: "all", label: "All" },
                  { id: "awaiting_review", label: "Review" },
                  { id: "processing", label: "Active" },
                  { id: "failed", label: "Failed" },
                  { id: "completed", label: "Saved" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setInboxFilter(f.id)}
                    className={cn(
                      "rounded border px-2 py-0.5 text-[11px] font-medium",
                      inboxFilter === f.id
                        ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                        : "border-[#E2E8F0] text-[#64748B]"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="max-h-[520px] space-y-2 overflow-y-auto">
              {filteredJobs.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#64748B]">
                  No imports in this inbox state yet. Click &ldquo;New Smart Import&rdquo; above to analyze a URL, poster, or PDF.
                </div>
              ) : (
                filteredJobs.map((job) => (
                  <div
                    key={job.id}
                    onClick={() => setSelectedJobId(job.id)}
                    className={cn(
                      "cursor-pointer space-y-1.5 rounded-lg border p-3 text-xs transition",
                      selectedJobId === job.id
                        ? "border-[#4F46E5] bg-[#EEF2FF]/40"
                        : "border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {job.input_type}
                      </Badge>
                      <Badge
                        variant={
                          job.status === "failed"
                            ? "error"
                            : job.status === "completed"
                            ? "success"
                            : "brand"
                        }
                        className="text-[10px] capitalize"
                      >
                        {job.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="truncate font-medium text-[#0F172A]">
                      {job.items?.[0]?.title ??
                        job.source_url ??
                        job.attachment_name ??
                        "Text / Announcement Import"}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>{job.items?.length ?? 0} item(s)</span>
                      <div className="flex gap-1">
                        {job.status === "failed" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void runJobAction(job.id, "retry");
                            }}
                            className="text-[#4F46E5] hover:underline"
                          >
                            Retry
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteJob(job.id);
                          }}
                          className="text-[#94A3B8] hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Configured Gemini Models
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {models.map((m) => (
                <div
                  key={`${m.tier}-${m.id}`}
                  className="flex items-center justify-between rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5"
                >
                  <div>
                    <p className="font-medium text-[#0F172A]">{m.id}</p>
                    <p className="text-[10px] text-[#64748B] capitalize">
                      {m.tier} tier
                      {m.googleSearch ? " · Search" : ""}
                      {m.urlContext ? " · URL" : ""}
                      {m.pdfInput ? " · PDF" : ""}
                    </p>
                  </div>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Review Workspace */}
        <div className="space-y-4 lg:col-span-8">
          {!selectedJob ? (
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardContent className="py-20 text-center">
                <Bot className="mx-auto h-10 w-10 text-[#94A3B8]" />
                <p className="mt-3 text-sm font-medium text-[#0F172A]">
                  Select an import job or launch Gemini Smart Import
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Review extracted details, official verification evidence, conflicts, and downstream calendar/reminder suggestions.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#4F46E5]" />
                  <span className="font-medium text-[#0F172A]">
                    Job {selectedJob.id.slice(0, 8)} · Stage:{" "}
                    {selectedJob.current_stage.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex gap-2">
                  {selectedJob.status === "failed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => runJobAction(selectedJob.id, "retry")}
                    >
                      <RefreshCw className="mr-1 h-3.5 w-3.5" /> Retry
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => runJobAction(selectedJob.id, "archive")}
                  >
                    Archive Job
                  </Button>
                </div>
              </div>

              {selectedJob.error_message && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{selectedJob.error_message}</span>
                </div>
              )}

              {(selectedJob.items ?? []).map((item) => (
                <SmartImportReviewPanel
                  key={item.id}
                  item={item}
                  categories={categories}
                  onCompleted={() => refreshAll()}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transparent Roadmap for Future Phase 6-12 AI Subsystems */}
      <Card className="border-[#E2E8F0] bg-white shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-[#4F46E5]" />
            Upcoming AI Capabilities Built on This Shared Gemini Engine
          </CardTitle>
          <CardDescription className="text-xs">
            These capabilities reuse the centralized Phase 5 Gemini gateway in subsequent scheduled phases (never faked early).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
          {[
            { name: "Autonomous Discovery & Sources", phase: "Phases 6–8 Active" },
            { name: "YouTube & Social Discovery", phase: "Phase 9 Active" },
            { name: "AI Custom Skill Trackers", phase: "Phase 10" },
            { name: "Certificate Extractor", phase: "Phase 11" },
            { name: "AI Coach, Resume & Daily Report", phase: "Phase 12" },
          ].map((item) => (
            <div
              key={item.name}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
            >
              <Badge variant="outline">{item.phase}</Badge>
              <p className="mt-2 font-medium text-[#0F172A]">{item.name}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <SocialDiscoveryWorkspace domainFilter="all" onSaved={() => void refreshAll()} />

      <SmartImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        categories={categories}
        onSaved={() => refreshAll()}
      />
    </div>
  );
}
