import type { CalendarEventRecord } from "@/types/productivity";

export interface ParsedIcsEvent {
  uid: string;
  title: string;
  description: string | null;
  location: string | null;
  datePrecision: "date" | "datetime";
  startDate: string | null;
  endDate: string | null;
  startAt: string | null;
  endAt: string | null;
  timezone: string;
  rrule: string | null;
}

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const unfolded: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function unescapeIcsText(val: string): string {
  return val
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseIcsDateValue(rawKey: string, rawVal: string): {
  precision: "date" | "datetime";
  ymd: string | null;
  iso: string | null;
  tz: string;
} {
  const val = rawVal.trim();
  const tzMatch = /TZID=([^:;]+)/i.exec(rawKey);
  const tz = tzMatch?.[1] ?? (val.endsWith("Z") ? "UTC" : "UTC");

  // Date-only: YYYYMMDD
  if (/^\d{8}$/.test(val) || /VALUE=DATE/i.test(rawKey)) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(val);
    if (!m) return { precision: "date", ymd: null, iso: null, tz };
    return {
      precision: "date",
      ymd: `${m[1]}-${m[2]}-${m[3]}`,
      iso: null,
      tz,
    };
  }

  // Datetime: YYYYMMDDTHHMMSS(Z?)
  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(val);
  if (!dtMatch) {
    return { precision: "datetime", ymd: null, iso: null, tz };
  }
  const isoStr = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}T${dtMatch[4]}:${dtMatch[5]}:${dtMatch[6]}Z`;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) {
    return { precision: "datetime", ymd: null, iso: null, tz };
  }
  return {
    precision: "datetime",
    ymd: isoStr.slice(0, 10),
    iso: d.toISOString(),
    tz,
  };
}

export function parseIcsCalendar(rawIcs: string): {
  events: ParsedIcsEvent[];
  errors: string[];
} {
  if (!rawIcs || rawIcs.length > 2_000_000) {
    return { events: [], errors: ["ICS content is empty or exceeds 2 MB limit."] };
  }

  const lines = unfoldIcsLines(rawIcs);
  const events: ParsedIcsEvent[] = [];
  const errors: string[] = [];

  let current: Record<string, { key: string; value: string }> | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (trimmed === "END:VEVENT") {
      if (current) {
        const title = current.SUMMARY ? unescapeIcsText(current.SUMMARY.value) : "";
        const dtStartEntry = current.DTSTART;
        if (!title || !dtStartEntry) {
          errors.push("Skipped VEVENT missing SUMMARY or DTSTART.");
        } else {
          const start = parseIcsDateValue(dtStartEntry.key, dtStartEntry.value);
          const end = current.DTEND
            ? parseIcsDateValue(current.DTEND.key, current.DTEND.value)
            : null;
          if (!start.ymd && !start.iso) {
            errors.push(`Invalid DTSTART for "${title}".`);
          } else {
            events.push({
              uid: current.UID?.value.trim() || `${title}-${start.ymd ?? start.iso}`,
              title: title.slice(0, 200),
              description: current.DESCRIPTION
                ? unescapeIcsText(current.DESCRIPTION.value).slice(0, 4000)
                : null,
              location: current.LOCATION
                ? unescapeIcsText(current.LOCATION.value).slice(0, 200)
                : null,
              datePrecision: start.precision,
              startDate: start.ymd,
              endDate: end?.ymd ?? start.ymd,
              startAt: start.iso,
              endAt: end?.iso ?? start.iso,
              timezone: start.tz,
              rrule: current.RRULE?.value.trim() ?? null,
            });
          }
        }
      }
      current = null;
      continue;
    }

    if (current) {
      const colonIdx = line.indexOf(":");
      if (colonIdx === -1) continue;
      const rawKey = line.slice(0, colonIdx);
      const baseKey = rawKey.split(";")[0]?.toUpperCase() ?? "";
      const val = line.slice(colonIdx + 1);
      if (baseKey) {
        current[baseKey] = { key: rawKey, value: val };
      }
    }
  }

  return { events, errors };
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatUtcIcsDateTime(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export function eventsToIcsString(events: CalendarEventRecord[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OppSync//Smart Calendar//EN",
    "CALSCALE:GREGORIAN",
  ];

  for (const ev of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${ev.id}@oppsync.app`);
    lines.push(`DTSTAMP:${formatUtcIcsDateTime(ev.created_at || new Date().toISOString())}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);

    if (ev.date_precision === "date" || ev.date_precision === "all_day") {
      const startYmd = (ev.start_date ?? ev.start_at?.slice(0, 10) ?? "").replace(/-/g, "");
      const endYmd = (ev.end_date ?? ev.start_date ?? "").replace(/-/g, "");
      if (startYmd) lines.push(`DTSTART;VALUE=DATE:${startYmd}`);
      if (endYmd) lines.push(`DTEND;VALUE=DATE:${endYmd}`);
    } else if (ev.start_at) {
      lines.push(`DTSTART:${formatUtcIcsDateTime(ev.start_at)}`);
      lines.push(
        `DTEND:${formatUtcIcsDateTime(ev.end_at ?? ev.start_at)}`
      );
    }

    if (ev.rrule) {
      lines.push(`RRULE:${ev.rrule.replace(/^RRULE:/i, "")}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
