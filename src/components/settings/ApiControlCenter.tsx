"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Cpu,
  FlaskConical,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Zap,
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
import type {
  MultiApiAnalyticsBundle,
  ProviderName,
} from "@/lib/intelligence/types";

interface ApiControlCenterProps {
  initialBundle?: MultiApiAnalyticsBundle | null;
}

export function ApiControlCenter({ initialBundle = null }: ApiControlCenterProps) {
  const [bundle, setBundle] = useState<MultiApiAnalyticsBundle | null>(
    initialBundle
  );
  const [testingProvider, setTestingProvider] = useState<ProviderName | null>(
    null
  );
  const [togglingProvider, setTogglingProvider] = useState<ProviderName | null>(
    null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [benchCategory, setBenchCategory] = useState("Internships in India");
  const [benchQuery, setBenchQuery] = useState(
    "software engineering internship india 2027 official careers"
  );
  const [runningBenchmark, setRunningBenchmark] = useState(false);

  const loadBundle = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/intelligence/providers");
      if (!res.ok) return;
      const json = (await res.json()) as { data?: MultiApiAnalyticsBundle };
      if (json?.data) setBundle(json.data);
    } catch {
      // Non-blocking refresh
    }
  }, []);

  useEffect(() => {
    if (initialBundle) return;
    let active = true;
    fetch("/api/v1/intelligence/providers")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { data?: MultiApiAnalyticsBundle } | null) => {
        if (active && json?.data) setBundle(json.data);
      })
      .catch(() => {
        // Ignore silent fetch issue
      });
    return () => {
      active = false;
    };
  }, [initialBundle]);

  async function handleTestConnection(provider: ProviderName) {
    setTestingProvider(provider);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/intelligence/diagnostics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const json = (await res.json()) as {
        data?: {
          status: string;
          durationMs: number;
          modelId: string | null;
          errorCode: string | null;
          errorMessage: string | null;
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Diagnostic request failed.");
      const d = json.data;
      if (d?.status === "success") {
        setNotice(
          `${provider} connection verified in ${d.durationMs}ms${d.modelId ? ` (${d.modelId})` : ""}.`
        );
      } else {
        setErrorMsg(
          `${provider} check returned ${d?.errorCode ?? "ERROR"}: ${d?.errorMessage ?? "Check configuration."}`
        );
      }
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Test connection failed.");
    } finally {
      setTestingProvider(null);
    }
  }

  async function handleToggleProvider(provider: ProviderName, nextEnabled: boolean) {
    setTogglingProvider(provider);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/intelligence/providers/${provider}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isEnabled: nextEnabled }),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        throw new Error(j.error || "Update failed.");
      }
      setNotice(
        `${provider} ${nextEnabled ? "enabled" : "disabled"} in routing policy.`
      );
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Toggle failed.");
    } finally {
      setTogglingProvider(null);
    }
  }

  async function handleRunBenchmark(e: React.FormEvent) {
    e.preventDefault();
    setRunningBenchmark(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/intelligence/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: benchCategory,
          query: benchQuery,
          providers: ["tavily", "exa", "serper"],
        }),
      });
      const json = (await res.json()) as {
        data?: { winnerProvider: string | null; results: unknown[] };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Benchmark failed.");
      setNotice(
        `Controlled benchmark complete. Measured winner: ${json.data?.winnerProvider ?? "None (check provider errors)"}.`
      );
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Benchmark failed.");
    } finally {
      setRunningBenchmark(false);
    }
  }

  const providers = bundle?.providers ?? [];

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card className="border-[#E2E8F0] bg-white shadow-none">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-[#0F172A]">
                <Cpu className="h-4 w-4 text-[#4F46E5]" />
                Multi-API Control Center &amp; Capability Routing
              </CardTitle>
              <CardDescription className="mt-1 text-xs text-[#64748B]">
                Capability-based provider routing across Gemini, Groq, Tavily, Exa, Serper,
                Firecrawl, YouTube Data API v3, and Zyte Scrapy Cloud (Project {bundle?.scrapyProjectId ?? "888116"}).
                API keys remain strictly server-side inside <code>.env.local</code> and are never exposed here.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-700">
                Billing Policy: {bundle?.billingMode === "paid_allowed" ? "Paid Allowed" : "Free Tier Only ($0 Target)"}
              </Badge>
              <Badge variant="outline">
                Doppler: {bundle?.dopplerEnabled ? "Enabled" : "Deferred to Phase 12.5"}
              </Badge>
              <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                Zyte Scrapy Cloud:{" "}
                {bundle?.scrapyCloudDeferred === false ? "Active" : "Deferred to Phase 13"}
              </Badge>
              <Button size="sm" variant="outline" onClick={() => void loadBundle()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-0 text-xs">
          {notice ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          ) : null}
          {errorMsg ? (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {/* External Search Budget Bar */}
          {bundle ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#0F172A]">
                  Daily External Search Budget ({bundle.externalSearchBudget.usedToday} /{" "}
                  {bundle.externalSearchBudget.dailyTotalLimit} non-cached calls today)
                </span>
                <span className="text-[11px] text-[#64748B]">
                  Locally tracked estimates — cached queries consume 0 credits
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-5">
                {(
                  [
                    ["Internships", bundle.externalSearchBudget.modules.internship],
                    ["Hackathons", bundle.externalSearchBudget.modules.hackathon],
                    ["Events", bundle.externalSearchBudget.modules.event],
                    [
                      "Social",
                      bundle.externalSearchBudget.modules.social ?? { limit: 10, used: 0 },
                    ],
                    ["Manual", bundle.externalSearchBudget.modules.manual],
                  ] as const
                ).map(([label, stat]) => (
                  <div
                    key={label}
                    className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2"
                  >
                    <p className="text-[11px] text-[#64748B]">{label}</p>
                    <p className="font-semibold text-[#0F172A] tabular-nums">
                      {stat.used} / {stat.limit}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* 7 Provider Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {providers.map((p) => {
          const badgeStyle =
            p.connectionStatus === "connected"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : p.connectionStatus === "key_rotation_required"
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : p.connectionStatus === "deferred"
              ? "border-slate-200 bg-slate-100 text-slate-700"
              : p.connectionStatus === "error" || p.connectionStatus === "quota_exhausted"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-slate-200 bg-slate-50 text-slate-700";

          return (
            <Card key={p.provider} className="border-[#E2E8F0] bg-white shadow-none flex flex-col">
              <CardHeader className="pb-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm text-[#0F172A]">{p.displayName}</CardTitle>
                    <CardDescription className="text-[11px] text-[#64748B]">
                      {p.configured ? "Credentials configured" : "Credentials missing"} ·{" "}
                      {p.enabled ? "Routing active" : "Paused"}
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ${badgeStyle}`}>
                    {p.connectionStatus.replace(/_/g, " ")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex-1 space-y-2.5 text-xs">
                <div className="flex flex-wrap gap-1">
                  {p.capabilities.map((cap) => (
                    <Badge key={cap} variant="secondary" className="text-[10px]">
                      {cap.replace(/_/g, " ")}
                    </Badge>
                  ))}
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-1 text-[11px]">
                  <p className="text-[#0F172A] font-medium">Planning Allowance:</p>
                  <p className="text-[#475569]">{p.planningAllowanceLabel}</p>
                  <p className="text-[#64748B] tabular-nums">{p.remainingLabel}</p>
                  {p.lastLatencyMs !== null ? (
                    <p className="text-[#64748B] tabular-nums">
                      Latest latency: {p.lastLatencyMs}ms
                    </p>
                  ) : null}
                  {p.cooldownUntil ? (
                    <p className="text-amber-700">Cooldown until: {p.cooldownUntil}</p>
                  ) : null}
                  {p.keyRotationRequired ? (
                    <p className="flex items-center gap-1 text-amber-800 font-medium">
                      <KeyRound className="h-3 w-3 shrink-0" />
                      Rotate API key in .env.local before live Scrapy Cloud runs
                    </p>
                  ) : null}
                  {p.lastError ? (
                    <p className="text-rose-700 line-clamp-2">{p.lastError}</p>
                  ) : null}
                </div>

                {p.supportedModels.length > 0 ? (
                  <p className="text-[11px] text-[#64748B]">
                    Models: {p.supportedModels.slice(0, 4).join(", ")}
                    {p.supportedModels.length > 4
                      ? ` (+${p.supportedModels.length - 4})`
                      : ""}
                  </p>
                ) : null}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      testingProvider === p.provider ||
                      p.connectionStatus === "deferred"
                    }
                    onClick={() => void handleTestConnection(p.provider)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    {testingProvider === p.provider ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <Zap className="mr-1 h-3 w-3" />
                    )}
                    {p.connectionStatus === "deferred" ? "Deferred (Phase 13)" : "Test Connection"}
                  </Button>
                  <Button
                    size="sm"
                    variant={p.enabled ? "outline" : "default"}
                    disabled={
                      togglingProvider === p.provider ||
                      p.connectionStatus === "deferred"
                    }
                    onClick={() => void handleToggleProvider(p.provider, !p.enabled)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    {p.connectionStatus === "deferred"
                      ? "Deferred"
                      : p.enabled
                      ? "Disable"
                      : "Enable"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Analytics Summary & Controlled Search Benchmark */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
              <BarChart3 className="h-4 w-4 text-[#4F46E5]" />
              Measured 30-Day API Analytics &amp; Cache Efficiency
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Displays only recorded usage counters (`provider_usage_records`) — zero fabricated metrics.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                ["Requests (30d)", bundle?.totals.totalRequests30d ?? 0],
                [
                  "Cache Hit Rate",
                  `${bundle?.totals.cacheHitRatePct ?? 0}% (${bundle?.totals.cacheHits30d ?? 0})`,
                ],
                ["Fallback Count", bundle?.totals.fallbackCount30d ?? 0],
                ["Credits Used", bundle?.totals.totalCreditsUsed30d ?? 0],
                [
                  "Avg Latency",
                  bundle?.totals.avgLatencyMs ? `${bundle.totals.avgLatencyMs}ms` : "N/A",
                ],
                ["Verified Leads", bundle?.totals.verifiedResultsCount ?? 0],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                >
                  <p className="text-[11px] text-[#64748B]">{label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-[#0F172A] tabular-nums">
                    {val}
                  </p>
                </div>
              ))}
            </div>

            {bundle && bundle.totals.totalRequests30d === 0 ? (
              <p className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-[#64748B]">
                No provider requests recorded yet. Run a Test Connection or Discovery sweep to populate measured telemetry.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                      <th className="py-1.5">Provider</th>
                      <th className="py-1.5">Reqs</th>
                      <th className="py-1.5">Cache</th>
                      <th className="py-1.5">Credits</th>
                      <th className="py-1.5">Tokens</th>
                      <th className="py-1.5">Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(bundle?.requestsByProvider ?? []).map((row) => (
                      <tr key={row.provider} className="border-b border-[#F1F5F9]">
                        <td className="py-1.5 font-medium text-[#0F172A]">{row.provider}</td>
                        <td className="py-1.5 tabular-nums">{row.requests}</td>
                        <td className="py-1.5 tabular-nums">{row.cacheHits}</td>
                        <td className="py-1.5 tabular-nums">{row.credits}</td>
                        <td className="py-1.5 tabular-nums">{row.tokens}</td>
                        <td className="py-1.5 tabular-nums">
                          {row.avgLatencyMs !== null ? `${row.avgLatencyMs}ms` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Controlled Benchmark + Routing Audit */}
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
              <FlaskConical className="h-4 w-4 text-[#4F46E5]" />
              Controlled Provider Search Benchmark &amp; Routing Audit
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Compare Tavily, Exa, and Serper on a single controlled query (conserves free credits).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <form onSubmit={handleRunBenchmark} className="space-y-2.5">
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="bench-cat">Category</Label>
                  <Input
                    id="bench-cat"
                    value={benchCategory}
                    onChange={(e) => setBenchCategory(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bench-query">Controlled Query</Label>
                  <Input
                    id="bench-query"
                    value={benchQuery}
                    onChange={(e) => setBenchQuery(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" size="sm" disabled={runningBenchmark}>
                {runningBenchmark ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Activity className="mr-1.5 h-3.5 w-3.5" />
                )}
                Run Controlled Benchmark
              </Button>
            </form>

            {(bundle?.recentBenchmarks ?? []).length > 0 ? (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#0F172A]">Latest Benchmark Runs</p>
                {bundle?.recentBenchmarks.slice(0, 3).map((b) => (
                  <div
                    key={b.id}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F172A]">{b.benchmark_category}</span>
                      <Badge variant="outline" className="text-[10px]">
                        Winner: {b.winner_provider ?? "None"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[#64748B] truncate">{b.query_text}</p>
                  </div>
                ))}
              </div>
            ) : null}

            {(bundle?.recentRoutingLogs ?? []).length > 0 ? (
              <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3">
                <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Recent Capability Routing Decisions
                </p>
                {bundle?.recentRoutingLogs.slice(0, 4).map((log) => (
                  <div
                    key={log.id}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="font-medium text-[#0F172A]">
                      {log.operation_type} ({log.module_name}) → {log.selected_provider}
                    </span>
                    <p className="text-[#64748B]">{log.decision_reason}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
