"use client";

import * as React from "react";
import { Bot, Download, FileSpreadsheet, Loader2, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getSampleOpportunityCsvTemplate,
  parseCsvMatrix,
} from "@/lib/utils/csv";

const TARGET_FIELDS = [
  { key: "title", label: "Title *" },
  { key: "organization", label: "Organization" },
  { key: "category", label: "Category Name" },
  { key: "priority", label: "Priority" },
  { key: "application_status", label: "Application Status" },
  { key: "deadline_date", label: "Deadline Date (YYYY-MM-DD)" },
  { key: "participation_mode", label: "Mode (online/offline/hybrid)" },
  { key: "location_text", label: "Location" },
  { key: "application_url", label: "Application URL" },
  { key: "source_url", label: "Source URL" },
  { key: "stipend_text", label: "Stipend" },
  { key: "prize_text", label: "Prize" },
  { key: "required_skills", label: "Required Skills" },
  { key: "short_description", label: "Short Description" },
] as const;

export function ImportOpportunitiesModal({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const [format, setFormat] = React.useState<"csv" | "json">("csv");
  const [rawText, setRawText] = React.useState("");
  const [csvHeaders, setCsvHeaders] = React.useState<string[]>([]);
  const [csvRows, setCsvRows] = React.useState<string[][]>([]);
  const [columnMap, setColumnMap] = React.useState<Record<string, string>>({});
  const [skipDuplicates, setSkipDuplicates] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [report, setReport] = React.useState<{
    importedCount: number;
    duplicates: Array<{ row: number; title: string; reason: string }>;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  const loadCsvText = (text: string) => {
    setRawText(text);
    setReport(null);
    setErr(null);
    const matrix = parseCsvMatrix(text);
    if (matrix.length < 2) {
      setCsvHeaders([]);
      setCsvRows([]);
      return;
    }
    const headers = matrix[0]!;
    setCsvHeaders(headers);
    setCsvRows(matrix.slice(1));
    const autoMap: Record<string, string> = {};
    for (const h of headers) {
      const normalized = h.toLowerCase().trim();
      const match = TARGET_FIELDS.find((tf) => tf.key === normalized);
      if (match) autoMap[h] = match.key;
    }
    setColumnMap(autoMap);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (file.name.endsWith(".json") || format === "json") {
      setFormat("json");
      setRawText(text);
      setReport(null);
    } else {
      setFormat("csv");
      loadCsvText(text);
    }
  };

  const downloadSampleTemplate = () => {
    const csv = getSampleOpportunityCsvTemplate();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "oppsync-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const mappedItemsPreview = React.useMemo(() => {
    if (format === "json") {
      try {
        const parsed = JSON.parse(rawText);
        return Array.isArray(parsed)
          ? (parsed as Array<Record<string, unknown>>)
          : [];
      } catch {
        return [];
      }
    }
    return csvRows.map((row) => {
      const obj: Record<string, unknown> = {};
      csvHeaders.forEach((header, idx) => {
        const target = columnMap[header];
        if (target && row[idx] !== undefined && row[idx] !== "") {
          obj[target] = row[idx];
        }
      });
      return obj;
    });
  }, [format, rawText, csvRows, csvHeaders, columnMap]);

  const runImport = async () => {
    if (mappedItemsPreview.length === 0) {
      setErr("No valid rows found to import.");
      return;
    }
    setBusy(true);
    setErr(null);
    setReport(null);
    try {
      const res = await fetch("/api/v1/opportunities/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          skipDuplicates,
          items: mappedItemsPreview,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: {
          importedCount: number;
          duplicates: Array<{ row: number; title: string; reason: string }>;
          errors: Array<{ row: number; message: string }>;
        };
        error?: string;
      } | null;
      if (!res.ok || !json?.data) {
        throw new Error(json?.error || "Import failed.");
      }
      setReport(json.data);
      if (json.data.importedCount > 0) {
        onImported();
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#4F46E5]" />
            Import Opportunities (CSV / JSON)
          </DialogTitle>
          <DialogDescription>
            Validate rows, map columns, and detect duplicates before adding
            records to your canonical Opportunity Tracker.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={format}
          onValueChange={(v) => setFormat(v as "csv" | "json")}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="csv">CSV Import</TabsTrigger>
              <TabsTrigger value="json">JSON Import</TabsTrigger>
            </TabsList>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={downloadSampleTemplate}
            >
              <Download className="h-3.5 w-3.5" />
              Sample CSV Template
            </Button>
          </div>

          <TabsContent value="csv" className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]">
                <Upload className="h-3.5 w-3.5" />
                Upload CSV File
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={handleFile}
                />
              </label>
              <span className="text-xs text-[#64748B]">
                or paste CSV text below
              </span>
            </div>

            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => loadCsvText(e.target.value)}
              placeholder="title,organization,category,priority,deadline_date..."
              className="w-full rounded-md border border-[#E2E8F0] bg-white p-2.5 font-mono text-xs"
            />

            {csvHeaders.length > 0 && (
              <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <Label>Column Mapping</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {csvHeaders.map((h) => (
                    <div key={h} className="flex items-center gap-2 text-xs">
                      <span className="w-32 truncate font-mono text-[#475569]">
                        {h}
                      </span>
                      <select
                        value={columnMap[h] ?? ""}
                        onChange={(e) =>
                          setColumnMap((p) => ({ ...p, [h]: e.target.value }))
                        }
                        className="h-8 flex-1 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                      >
                        <option value="">Skip column</option>
                        {TARGET_FIELDS.map((tf) => (
                          <option key={tf.key} value={tf.key}>
                            {tf.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="json" className="space-y-3 pt-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]">
              <Upload className="h-3.5 w-3.5" />
              Upload JSON Array
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={handleFile}
              />
            </label>
            <textarea
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder='[{"title": "SWE Intern", "organization": "Example Corp", "deadline_date": "2027-01-15"}]'
              className="w-full rounded-md border border-[#E2E8F0] bg-white p-2.5 font-mono text-xs"
            />
          </TabsContent>
        </Tabs>

        {mappedItemsPreview.length > 0 && (
          <div className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0F172A]">
                Preview ({mappedItemsPreview.length} rows ready)
              </span>
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={skipDuplicates}
                  onCheckedChange={(v) => setSkipDuplicates(Boolean(v))}
                />
                <span>Skip potential duplicates</span>
              </label>
            </div>
            <div className="mt-2 max-h-32 overflow-y-auto space-y-1 text-[11px] text-[#475569]">
              {mappedItemsPreview.slice(0, 5).map((item, idx) => (
                <div key={idx} className="truncate rounded bg-[#F8FAFC] px-2 py-1">
                  #{idx + 1}: {String(item.title ?? "(Missing title)")} ·{" "}
                  {String(item.organization ?? "No org")} ·{" "}
                  {String(item.deadline_date ?? "No date")}
                </div>
              ))}
            </div>
          </div>
        )}

        {err && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
            {err}
          </div>
        )}

        {report && (
          <div className="space-y-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#166534]">
            <div className="font-semibold">
              Import finished: {report.importedCount} imported ·{" "}
              {report.duplicates.length} duplicate(s) skipped ·{" "}
              {report.errors.length} error(s)
            </div>
            {report.errors.slice(0, 5).map((e) => (
              <div key={e.row} className="text-[#DC2626]">
                Row {e.row}: {e.message}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={runImport} disabled={busy || mappedItemsPreview.length === 0}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirm Import
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SmartImportReadinessModal({
  open,
  onOpenChange,
  onSwitchToQuickSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSwitchToQuickSave: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[#4F46E5]" />
            Gemini Smart Import
          </DialogTitle>
          <DialogDescription>
            Automated AI URL, PDF, and poster extraction is available via AI
            Intelligence &amp; Smart Import.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/50 p-4 text-xs text-[#312E81]">
          <div className="flex items-center gap-2 font-semibold">
            <Sparkles className="h-4 w-4 text-[#4F46E5]" />
            Smart Import &amp; Manual Capture Options
          </div>
          <p className="leading-relaxed">
            Use <strong>Smart Import</strong> on{" "}
            <code className="font-mono">/ai-intelligence</code> for Gemini
            extraction and official verification, save any opportunity link
            immediately via <strong>Quick Save URL</strong> (marked{" "}
            <code className="font-mono">pending_enrichment</code> until AI
            reanalysis), or import structured CSV/JSON batches.
          </p>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            onClick={() => {
              onOpenChange(false);
              onSwitchToQuickSave();
            }}
          >
            Use Quick Save URL Instead
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
