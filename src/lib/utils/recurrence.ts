import { RRule, Weekday } from "rrule";

export type RecurrenceFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export interface BuildRRuleOptions {
  freq: RecurrenceFrequency;
  interval?: number;
  byWeekDays?: Array<"MO" | "TU" | "WE" | "TH" | "FR" | "SA" | "SU">;
  untilDate?: string | null; // YYYY-MM-DD
  count?: number | null;
}

const WEEKDAY_MAP: Record<string, Weekday> = {
  MO: RRule.MO,
  TU: RRule.TU,
  WE: RRule.WE,
  TH: RRule.TH,
  FR: RRule.FR,
  SA: RRule.SA,
  SU: RRule.SU,
};

export function buildRRuleString(opts: BuildRRuleOptions): string {
  const freqMap: Record<RecurrenceFrequency, number> = {
    DAILY: RRule.DAILY,
    WEEKLY: RRule.WEEKLY,
    MONTHLY: RRule.MONTHLY,
    YEARLY: RRule.YEARLY,
  };

  const ruleOpts: {
    freq: number;
    interval: number;
    byweekday?: Weekday[];
    until?: Date;
    count?: number;
  } = {
    freq: freqMap[opts.freq],
    interval: Math.max(1, opts.interval ?? 1),
  };

  if (opts.byWeekDays && opts.byWeekDays.length > 0) {
    ruleOpts.byweekday = opts.byWeekDays
      .map((d) => WEEKDAY_MAP[d])
      .filter((w): w is Weekday => Boolean(w));
  }

  if (opts.untilDate) {
    ruleOpts.until = new Date(`${opts.untilDate}T23:59:59Z`);
  } else if (opts.count && opts.count > 0) {
    ruleOpts.count = Math.min(365, opts.count);
  }

  const rule = new RRule(ruleOpts);
  return rule.toString().replace(/^RRULE:/i, "");
}

/**
 * Safely expand an RRULE inside a bounded window [rangeStart, rangeEnd].
 * Prevents infinite loops or uncontrolled record generation (max 180 instances).
 */
export function expandRRuleOccurrences(params: {
  rruleStr: string;
  dtStartIso: string;
  rangeStart: Date;
  rangeEnd: Date;
  maxInstances?: number;
}): Date[] {
  try {
    const dtstart = new Date(params.dtStartIso);
    if (Number.isNaN(dtstart.getTime())) return [];

    const cleanRule = params.rruleStr.replace(/^RRULE:/i, "").trim();
    if (!cleanRule) return [];

    const options = RRule.parseString(cleanRule);
    options.dtstart = dtstart;
    const rule = new RRule(options);

    const limit = Math.min(180, params.maxInstances ?? 120);
    const dates = rule.between(params.rangeStart, params.rangeEnd, true);
    return dates.slice(0, limit);
  } catch {
    return [];
  }
}

export function describeRRule(rruleStr: string | null | undefined): string {
  if (!rruleStr) return "Does not repeat";
  try {
    const rule = RRule.fromString(rruleStr);
    return rule.toText();
  } catch {
    return rruleStr;
  }
}
