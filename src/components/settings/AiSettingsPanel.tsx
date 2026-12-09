"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  FlaskConical,
  Search,
  Shield,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  AiUsageSummary,
  AiUserPreferencesRecord,
  ModelCapabilities,
} from "@/types/ai";

interface AiApiResponse {
  configured: boolean;
  aiEnabled: boolean;
  configuredModels?: {
    balanced: string;
    secondary: string;
    fast: string;
    reasoning: string;
    reasoningFallback: string;
    search: string;
  };
  models: ModelCapabilities[];
  availableModels?: ModelCapabilities[];
  preferences: AiUserPreferencesRecord;
  usage: AiUsageSummary;
}

interface DiagnosticResult {
  ok: boolean;
  action: "test_model" | "test_grounding";
  modelId?: string;
  latencyMs: number;
  tokens?: number | null;
  citationsCount?: number;
  groundingUrls?: string[];
  errorCode?: string;
  errorMessage?: string;
}

export function AiSettingsPanel() {
  const [data, setData] = useState<AiApiResponse | null>(null);
  const [prefs, setPrefs] = useState<AiUserPreferencesRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingModel, setTestingModel] = useState(false);
  const [testingGrounding, setTestingGrounding] = useState(false);
  const [diagResult, setDiagResult] = useState<DiagnosticResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshUsage = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/ai/usage");
      if (!res.ok) return;
      const json = (await res.json()) as { data?: AiApiResponse };
      if (json?.data) {
        setData(json.data);
        setPrefs(json.data.preferences);
      }
    } catch {
      // Non-blocking refresh
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/ai/usage")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: AiApiResponse } | null) => {
        if (!active || !json?.data) return;
        setData(json.data);
        setPrefs(json.data.preferences);
      })
      .catch(() => {
        // Non-blocking initial load
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveAiPrefs() {
    if (!prefs) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/ai/usage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiEnabled: prefs.ai_enabled,
          importMode: prefs.import_mode,
          autoOrganize: prefs.auto_organize,
          autoCalendar: prefs.auto_calendar,
          autoReminders: prefs.auto_reminders,
          autoBookmark: prefs.auto_bookmark,
          dailyRequestLimit: prefs.daily_request_limit,
          batchSizeLimit: prefs.batch_size_limit,
          preferredModelTier: prefs.preferred_model_tier,
          primaryModelId: prefs.primary_model_id ?? null,
          secondaryModelId: prefs.secondary_model_id ?? null,
          reasoningModelId: prefs.reasoning_model_id ?? null,
          searchModelId: prefs.search_model_id ?? null,
          searchDailyBudget: prefs.search_daily_budget ?? 20,
        }),
      });
      if (res.ok) {
        setNotice("AI preferences, hybrid model routing, and search budgets saved.");
        await refreshUsage();
      } else {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        setNotice(json?.error ?? "Failed to save AI preferences.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function runDiagnostic(action: "test_model" | "test_grounding") {
    if (action === "test_model") setTestingModel(true);
    else setTestingGrounding(true);
    setDiagResult(null);
    try {
      const res = await fetch("/api/v1/ai/diagnostics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: DiagnosticResult;
      } | null;
      if (json?.data) {
        setDiagResult(json.data);
        await refreshUsage();
      }
    } finally {
      setTestingModel(false);
      setTestingGrounding(false);
    }
  }

  if (!data || !prefs) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Bot className="h-4 w-4 text-[#4F46E5]" />
            Gemini AI Usage, Hybrid Routing &amp; Diagnostics
          </CardTitle>
          <CardDescription>Loading AI telemetry...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const catalog = data.availableModels ?? data.models;
  const selectablePrimary = catalog.filter(
    (m) => !m.quotas?.zeroFreeTierQuota && (m.quotas?.rpd ?? 0) >= 20
  );
  const selectableSearch = catalog.filter((m) => m.googleSearch);
  const perModel = data.usage.perModelUsage ?? [];
  const searchAlloc = data.usage.searchBudgetAllocation;
  const recentErrors = data.usage.recentErrors ?? [];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-4 w-4 text-[#4F46E5]" />
              Gemini AI Hybrid Routing, Quotas &amp; Diagnostics
            </CardTitle>
            <CardDescription>
              Capability-aware free-tier routing, local usage counters, shared search budget, and live connection probes.
            </CardDescription>
          </div>
          <Badge variant={data.configured ? "success" : "warning"}>
            {data.configured
              ? "GEMINI_API_KEY Active (Server-Only)"
              : "GEMINI_API_KEY Not Configured"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 text-xs">
        {/* Local vs Provider Quota Clarification */}
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#475569]">
          <strong className="text-[#0F172A]">OppSync Local Estimates vs Provider Quotas:</strong>{" "}
          {data.usage.diagnosticsNote ??
            "Counters below reflect requests logged by OppSync against configured limits. Upstream RPM/TPM/RPD enforcement is governed live by Google AI Studio."}
        </div>

        {/* Live Telemetry Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] text-[#64748B]">Requests Today</p>
            <p className="mt-1 text-lg font-semibold text-[#0F172A] tabular-nums">
              {data.usage.requestsToday}/{data.usage.dailyLimit}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] text-[#64748B]">Remaining Est. Budget</p>
            <p className="mt-1 text-lg font-semibold text-[#4F46E5] tabular-nums">
              {data.usage.remainingEstimatedBudget ??
                Math.max(0, data.usage.dailyLimit - data.usage.requestsToday)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] text-[#64748B]">Successful</p>
            <p className="mt-1 text-lg font-semibold text-emerald-600 tabular-nums">
              {data.usage.successfulRequests}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] text-[#64748B]">Failed / Quota Hits</p>
            <p className="mt-1 text-lg font-semibold text-red-600 tabular-nums">
              {data.usage.failedRequests}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] text-[#64748B]">Search Grounded</p>
            <p className="mt-1 text-lg font-semibold text-[#4F46E5] tabular-nums">
              {searchAlloc
                ? `${searchAlloc.groundingUsedToday}/${searchAlloc.totalBudget}`
                : data.usage.groundedRequests}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] text-[#64748B]">Tokens Logged</p>
            <p className="mt-1 text-lg font-semibold text-[#0F172A] tabular-nums">
              {data.usage.totalTokens.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Last Successful Activity & Diagnostic Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] p-3">
          <div className="space-y-1 text-[11px] text-[#475569]">
            <p>
              <strong className="text-[#0F172A]">Last Successful Request:</strong>{" "}
              {data.usage.lastSuccessfulRequestAt
                ? new Date(data.usage.lastSuccessfulRequestAt).toLocaleString()
                : "None logged yet"}
            </p>
            <p>
              <strong className="text-[#0F172A]">Last Successful Grounded Search:</strong>{" "}
              {data.usage.lastSuccessfulGroundingAt
                ? new Date(data.usage.lastSuccessfulGroundingAt).toLocaleString()
                : "None logged yet"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!data.configured || testingModel || testingGrounding}
              onClick={() => void runDiagnostic("test_model")}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {testingModel ? "Testing Model..." : "Test Model Connection"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!data.configured || testingModel || testingGrounding}
              onClick={() => void runDiagnostic("test_grounding")}
            >
              <Search className="h-3.5 w-3.5" />
              {testingGrounding ? "Testing Search..." : "Test Search Grounding"}
            </Button>
          </div>
        </div>

        {diagResult && (
          <div
            className={`rounded-lg border p-3 text-xs ${
              diagResult.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>
                {diagResult.action === "test_model"
                  ? "Model Connection Probe"
                  : "Google Search Grounding Probe"}
                : {diagResult.ok ? "Passed" : "Unavailable / Quota Limited"}
              </span>
              <span className="font-mono text-[11px]">{diagResult.latencyMs}ms</span>
            </div>
            {diagResult.ok ? (
              <p className="mt-1 text-[11px]">
                Model: <code className="font-mono">{diagResult.modelId}</code> · Tokens:{" "}
                {diagResult.tokens ?? "n/a"}
                {typeof diagResult.citationsCount === "number"
                  ? ` · Citations: ${diagResult.citationsCount}`
                  : ""}
              </p>
            ) : (
              <p className="mt-1 text-[11px]">
                <code className="font-mono font-semibold">{diagResult.errorCode}</code>:{" "}
                {diagResult.errorMessage}
              </p>
            )}
          </div>
        )}

        {/* Per-Model Consumption & Shared Daily Search Budget */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
            <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <Shield className="h-3.5 w-3.5 text-[#4F46E5]" />
              Active Model Quotas &amp; Consumption (Today)
            </p>
            <div className="space-y-1.5">
              {(perModel.length > 0
                ? perModel
                : data.models.map((m) => ({
                    modelId: m.id,
                    role: m.tier,
                    requestsToday: 0,
                    rpdLimit: m.quotas?.rpd ?? 20,
                    rpmLimit: m.quotas?.rpm ?? 5,
                    tpmLimit: m.quotas?.tpm ?? 250_000,
                    tokensToday: 0,
                    groundingRequestsToday: 0,
                    groundingRpdLimit: m.quotas?.googleSearchRpd ?? 0,
                  }))
              ).map((pm) => (
                <div
                  key={`${pm.role}-${pm.modelId}`}
                  className="flex items-center justify-between rounded bg-[#F8FAFC] px-2.5 py-1.5"
                >
                  <div>
                    <span className="font-medium text-[#0F172A]">{pm.modelId}</span>
                    <span className="ml-2 text-[10px] text-[#64748B]">
                      ({pm.role}) · {pm.rpmLimit} RPM
                    </span>
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#334155]">
                    {pm.requestsToday}/{pm.rpdLimit} RPD
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
            <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <Search className="h-3.5 w-3.5 text-[#4F46E5]" />
              Shared Daily Search Grounding Allocation
            </p>
            {searchAlloc ? (
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(searchAlloc.modules).map(([modName, vals]) => (
                  <div
                    key={modName}
                    className="flex items-center justify-between rounded bg-[#F8FAFC] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="capitalize text-[#475569]">{modName}</span>
                    <span className="font-mono font-medium text-[#0F172A]">
                      {vals.used}/{vals.allocated}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#64748B]">
                Shared daily search allocation tracks Internship (5), Hackathon (3), Event (3), Social (3), Manual (4), and Reserved (2).
              </p>
            )}
            <p className="text-[10px] text-[#64748B]">
              Map Grounding is disabled on the free tier. Official APIs, ATS boards, RSS/ICS feeds, and HTML JSON-LD run before invoking AI.
            </p>
          </div>
        </div>

        {/* Supported Model Capabilities */}
        <div className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
          <p className="font-semibold text-[#0F172A]">
            Available Free-Tier Models &amp; Verified Capabilities
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {catalog.map((m) => (
              <div
                key={`cat-${m.id}`}
                className="flex items-center justify-between rounded bg-[#F8FAFC] px-2.5 py-1.5"
              >
                <div>
                  <span className="font-medium text-[#0F172A]">{m.id}</span>
                  <span className="ml-2 text-[10px] text-[#64748B]">
                    JSON · Docs/Img
                    {m.googleSearch ? " · Search Candidate" : ""}
                    {m.urlContext ? " · URL Context" : ""}
                  </span>
                </div>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </div>
            ))}
          </div>
        </div>

        {/* Model Selection & Quota Controls */}
        <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-[#0F172A]">Enable AI Features</p>
              <p className="text-[11px] text-[#64748B]">
                Disable anytime to keep OppSync 100% manual without calling Gemini.
              </p>
            </div>
            <Switch
              checked={prefs.ai_enabled}
              onCheckedChange={(v) => setPrefs({ ...prefs, ai_enabled: v })}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-[11px]">Primary Analysis Model</Label>
              <select
                value={
                  prefs.primary_model_id ??
                  data.configuredModels?.balanced ??
                  "gemini-3.5-flash-lite"
                }
                onChange={(e) =>
                  setPrefs({ ...prefs, primary_model_id: e.target.value })
                }
                className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                {selectablePrimary.map((m) => (
                  <option key={`pri-${m.id}`} value={m.id}>
                    {m.id} ({m.quotas?.rpd ?? 500} RPD)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Secondary Fallback Model</Label>
              <select
                value={
                  prefs.secondary_model_id ??
                  data.configuredModels?.secondary ??
                  "gemini-3.1-flash-lite"
                }
                onChange={(e) =>
                  setPrefs({ ...prefs, secondary_model_id: e.target.value })
                }
                className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                {selectablePrimary.map((m) => (
                  <option key={`sec-${m.id}`} value={m.id}>
                    {m.id} ({m.quotas?.rpd ?? 500} RPD)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Reasoning Model</Label>
              <select
                value={
                  prefs.reasoning_model_id ??
                  data.configuredModels?.reasoning ??
                  "gemini-4-hydrogen"
                }
                onChange={(e) =>
                  setPrefs({ ...prefs, reasoning_model_id: e.target.value })
                }
                className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                {selectablePrimary.map((m) => (
                  <option key={`rea-${m.id}`} value={m.id}>
                    {m.id} ({m.quotas?.rpd ?? 20} RPD)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Search Grounding Candidate</Label>
              <select
                value={
                  prefs.search_model_id ??
                  data.configuredModels?.search ??
                  "gemini-2.5-flash-lite"
                }
                onChange={(e) =>
                  setPrefs({ ...prefs, search_model_id: e.target.value })
                }
                className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                {selectableSearch.map((m) => (
                  <option key={`srch-${m.id}`} value={m.id}>
                    {m.id} (20 RPD cap)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-[11px]">Import Approval Mode</Label>
              <select
                value={prefs.import_mode}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    import_mode: e.target.value as
                      | "review_everything"
                      | "smart_auto_save",
                  })
                }
                className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                <option value="review_everything">
                  Review Everything (Default)
                </option>
                <option value="smart_auto_save">
                  Smart Auto-Save Verified
                </option>
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Daily App Request Cap</Label>
              <Input
                type="number"
                min={1}
                max={5000}
                value={prefs.daily_request_limit}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    daily_request_limit: Math.max(1, Number(e.target.value) || 50),
                  })
                }
                className="h-8 bg-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Shared Search Daily Cap</Label>
              <Input
                type="number"
                min={1}
                max={1500}
                value={prefs.search_daily_budget ?? 20}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    search_daily_budget: Math.min(
                      1500,
                      Math.max(1, Number(e.target.value) || 20)
                    ),
                  })
                }
                className="h-8 bg-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Batch URL Limit</Label>
              <Input
                type="number"
                min={1}
                max={25}
                value={prefs.batch_size_limit}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    batch_size_limit: Math.min(
                      25,
                      Math.max(1, Number(e.target.value) || 10)
                    ),
                  })
                }
                className="h-8 bg-white text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <span>Auto-categorize &amp; tag imports</span>
              <Switch
                checked={prefs.auto_organize}
                onCheckedChange={(v) => setPrefs({ ...prefs, auto_organize: v })}
              />
            </label>
            <label className="flex items-center justify-between rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <span>Auto-create verified Calendar dates</span>
              <Switch
                checked={prefs.auto_calendar}
                onCheckedChange={(v) => setPrefs({ ...prefs, auto_calendar: v })}
              />
            </label>
            <label className="flex items-center justify-between rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <span>Auto-create Priority Reminders</span>
              <Switch
                checked={prefs.auto_reminders}
                onCheckedChange={(v) => setPrefs({ ...prefs, auto_reminders: v })}
              />
            </label>
            <label className="flex items-center justify-between rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <span>Auto-bookmark eligible matches</span>
              <Switch
                checked={prefs.auto_bookmark}
                onCheckedChange={(v) => setPrefs({ ...prefs, auto_bookmark: v })}
              />
            </label>
          </div>
        </div>

        {/* Recent Quota & Provider Errors */}
        {recentErrors.length > 0 && (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
            <p className="flex items-center gap-1.5 font-semibold text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5" />
              Recent Quota &amp; Provider Errors
            </p>
            <div className="space-y-1 text-[11px] text-amber-900">
              {recentErrors.slice(0, 5).map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2">
                  <span>
                    <code className="font-mono">{e.error_code ?? e.status}</code> ·{" "}
                    {e.feature} ({e.model_id})
                  </span>
                  <span className="text-[10px] text-amber-700">
                    {new Date(e.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {notice && (
          <p className="rounded bg-indigo-50 px-3 py-2 text-indigo-900">
            {notice}
          </p>
        )}

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <Activity className="h-3.5 w-3.5" /> Free-tier hybrid routing enabled; zero hidden billing.
          </span>
          <Button type="button" size="sm" onClick={saveAiPrefs} disabled={saving}>
            {saving ? "Saving..." : "Save AI Settings"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
