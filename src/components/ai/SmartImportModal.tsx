"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { SmartImportReviewPanel } from "@/components/ai/SmartImportReviewPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { AiImportJobRecord } from "@/types/ai";
import type { OpportunityCategory } from "@/types/opportunities";

interface SmartImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialUrl?: string;
  categories?: OpportunityCategory[];
  defaultSaveImportant?: boolean;
  onSaved?: () => void;
}

const PROCESSING_STAGES = [
  { id: "validating_source", label: "Validating URL / Input" },
  { id: "analyzing_content", label: "Analyzing Source Content" },
  { id: "extracting_details", label: "Extracting Structured Details" },
  { id: "checking_official_info", label: "Checking Official Information" },
  { id: "analyzing_eligibility", label: "Evaluating Eligibility & Skills" },
  { id: "detecting_duplicates", label: "Detecting Duplicates" },
  { id: "preparing_schedule", label: "Preparing Calendar & Reminders" },
  { id: "ready_for_review", label: "Ready for Review" },
] as const;

export function SmartImportModal({
  open,
  onOpenChange,
  initialUrl = "",
  categories = [],
  defaultSaveImportant = false,
  onSaved,
}: SmartImportModalProps) {
  const modalKey = `${initialUrl}_${open}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto bg-white">
        <SmartImportModalBody
          key={modalKey}
          initialUrl={initialUrl}
          categories={categories}
          defaultSaveImportant={defaultSaveImportant}
          onSaved={onSaved}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function SmartImportModalBody({
  initialUrl,
  categories,
  defaultSaveImportant,
  onSaved,
  onClose,
}: {
  initialUrl: string;
  categories: OpportunityCategory[];
  defaultSaveImportant: boolean;
  onSaved?: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"url" | "batch_url" | "text" | "image" | "pdf">(
    "url"
  );
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [batchText, setBatchText] = useState("");
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [fileBase64, setFileBase64] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<AiImportJobRecord | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 10 * 1024 * 1024) {
      setError("File exceeds the 10 MB security limit.");
      return;
    }
    setFileName(file.name);
    setMimeType(file.type || (tab === "pdf" ? "application/pdf" : "image/png"));

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]!);
    }
    setFileBase64(btoa(binary));
  }

  async function runImport(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload: Record<string, unknown> = { inputType: tab };
      if (tab === "url") payload.url = urlInput.trim();
      if (tab === "batch_url") {
        payload.urls = batchText
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
      }
      if (tab === "text") payload.text = rawText.trim();
      if (tab === "image" || tab === "pdf") {
        payload.fileName = fileName;
        payload.mimeType = mimeType;
        payload.fileBase64 = fileBase64;
      }

      const res = await fetch("/api/v1/ai/smart-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = (await res.json()) as {
        data?: AiImportJobRecord;
        error?: string;
      };
      if (!res.ok || !json.data) {
        setError(json.error ?? "Smart Import request failed.");
        return;
      }

      setActiveJob(json.data);
    } catch {
      setError("Network error while running Gemini Smart Import.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJobAction(action: "cancel" | "retry") {
    if (!activeJob) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/ai/smart-import/${activeJob.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as {
        data?: AiImportJobRecord;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? `Unable to ${action} import.`);
      } else if (json.data) {
        setActiveJob(json.data);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const currentStageIdx = activeJob
    ? PROCESSING_STAGES.findIndex((s) => s.id === activeJob.current_stage)
    : -1;

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
          <Sparkles className="h-4 w-4 text-[#4F46E5]" />
          Gemini Smart Import &amp; Official Verification
        </DialogTitle>
        <DialogDescription className="text-xs text-[#64748B]">
          Extract structured opportunity details from URLs, pasted messages,
          posters, or PDFs with SSRF safety, Google Search verification, and
          profile eligibility analysis.
        </DialogDescription>
      </DialogHeader>

      {!activeJob && (
        <form onSubmit={runImport} className="space-y-4">
          <div className="flex flex-wrap gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
            {[
              { id: "url", label: "Single URL", icon: Link2 },
              { id: "batch_url", label: "Batch URLs", icon: Link2 },
              { id: "text", label: "Paste Text / Message", icon: FileText },
              { id: "image", label: "Poster / Screenshot", icon: ImageIcon },
              { id: "pdf", label: "PDF Rulebook", icon: Upload },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id as typeof tab);
                    setError(null);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition",
                    tab === t.id
                      ? "bg-white text-[#4F46E5] shadow-xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tab === "url" && (
            <div className="space-y-1.5">
              <Label htmlFor="si-url">Public Opportunity URL</Label>
              <Input
                id="si-url"
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://careers.example.com/internships/swe-2027"
              />
              <p className="text-[11px] text-[#64748B]">
                Checked for SSRF/redirects, analyzed via accessible URL content,
                and corroborated against official sources.
              </p>
            </div>
          )}

          {tab === "batch_url" && (
            <div className="space-y-1.5">
              <Label htmlFor="si-batch">
                Paste One Public URL Per Line (Up to Batch Limit)
              </Label>
              <textarea
                id="si-batch"
                rows={5}
                required
                value={batchText}
                onChange={(e) => setBatchText(e.target.value)}
                placeholder={"https://...\nhttps://..."}
                className="w-full rounded-md border border-[#E2E8F0] p-2.5 font-mono text-xs focus:border-[#4F46E5] focus:outline-none"
              />
            </div>
          )}

          {tab === "text" && (
            <div className="space-y-1.5">
              <Label htmlFor="si-text">
                Paste Email, Telegram / WhatsApp Announcement, or Multi-Opportunity List
              </Label>
              <textarea
                id="si-text"
                rows={7}
                required
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste copied internship/hackathon/voucher announcement text..."
                className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs focus:border-[#4F46E5] focus:outline-none"
              />
            </div>
          )}

          {(tab === "image" || tab === "pdf") && (
            <div className="space-y-2 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center">
              <Upload className="mx-auto h-7 w-7 text-[#4F46E5]" />
              <p className="text-xs font-medium text-[#0F172A]">
                {tab === "image"
                  ? "Upload Hackathon / Event Poster or Screenshot (PNG, JPEG, WebP · max 10 MB)"
                  : "Upload Official Brochure, Rulebook, or Opportunity PDF (PDF · max 10 MB)"}
              </p>
              <input
                type="file"
                accept={
                  tab === "image"
                    ? "image/png,image/jpeg,image/webp"
                    : "application/pdf"
                }
                onChange={handleFileChange}
                className="mx-auto block text-xs text-[#64748B]"
              />
              {fileName && (
                <Badge variant="info">
                  Selected: {fileName} ({mimeType})
                </Badge>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                submitting ||
                ((tab === "image" || tab === "pdf") && !fileBase64)
              }
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Running Gemini Pipeline...
                </>
              ) : (
                <>
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  Analyze with Gemini
                </>
              )}
            </Button>
          </div>
        </form>
      )}

      {activeJob && (
        <div className="space-y-4">
          {/* Job Progress Strip */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    activeJob.status === "failed"
                      ? "error"
                      : activeJob.status === "awaiting_review" ||
                        activeJob.status === "completed"
                      ? "success"
                      : "brand"
                  }
                  className="capitalize"
                >
                  {activeJob.status.replace(/_/g, " ")}
                </Badge>
                {activeJob.model_used && (
                  <Badge variant="outline">Model: {activeJob.model_used}</Badge>
                )}
                {activeJob.url_retrieval_status &&
                  activeJob.url_retrieval_status !== "not_applicable" && (
                    <Badge variant="outline">
                      Source: {activeJob.url_retrieval_status.replace(/_/g, " ")}
                    </Badge>
                  )}
              </div>
              <div className="flex gap-1.5">
                {activeJob.status === "processing" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleJobAction("cancel")}
                  >
                    <XCircle className="mr-1 h-3.5 w-3.5" /> Cancel
                  </Button>
                )}
                {(activeJob.status === "failed" ||
                  activeJob.status === "cancelled") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => handleJobAction("retry")}
                  >
                    <RefreshCw className="mr-1 h-3.5 w-3.5" /> Retry Stage
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setActiveJob(null)}
                >
                  New Import
                </Button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {PROCESSING_STAGES.map((st, idx) => {
                const done =
                  activeJob.current_stage === "saved" ||
                  (currentStageIdx >= 0 && idx <= currentStageIdx);
                return (
                  <div
                    key={st.id}
                    className={cn(
                      "flex items-center gap-1.5 rounded border px-2 py-1 text-[11px]",
                      done
                        ? "border-emerald-200 bg-white text-emerald-800"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8]"
                    )}
                  >
                    <CheckCircle2
                      className={cn(
                        "h-3 w-3 shrink-0",
                        done ? "text-emerald-600" : "text-[#CBD5E1]"
                      )}
                    />
                    <span className="truncate">{st.label}</span>
                  </div>
                );
              })}
            </div>

            {activeJob.error_message && (
              <div className="mt-3 rounded border border-red-200 bg-red-50 p-2.5 text-red-800">
                <p className="font-semibold">
                  Import Error ({activeJob.error_code ?? "ERROR"})
                </p>
                <p className="mt-0.5">{activeJob.error_message}</p>
              </div>
            )}
          </div>

          {/* Multi-Opportunity Candidate Review Cards */}
          {(activeJob.items ?? []).length > 0 && (
            <div className="space-y-4">
              <p className="text-xs font-semibold text-[#0F172A]">
                Extracted Opportunities ({activeJob.items!.length}) — Review &amp;
                Approve Before Persistence
              </p>
              {activeJob.items!.map((item) => (
                <SmartImportReviewPanel
                  key={item.id}
                  item={item}
                  categories={categories}
                  defaultSaveImportant={defaultSaveImportant}
                  onCompleted={() => {
                    onSaved?.();
                    void fetch(`/api/v1/ai/smart-import/${activeJob.id}`)
                      .then((r) => (r.ok ? r.json() : null))
                      .then((j: { data?: AiImportJobRecord } | null) => {
                        if (j?.data) setActiveJob(j.data);
                      });
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
