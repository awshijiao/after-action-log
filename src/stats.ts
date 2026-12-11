import { ATTRIBUTION_KEYS, type Attribution, type DecisionRecord } from './types';

export interface AttributionStat {
  key: Attribution;
  count: number;
  percent: number;
}

export interface TrendStat {
  month: string;
  count: number;
  hitRate: number;
}

export interface Stats {
  total: number;
  due: number;
  reviewed: number;
  decidable: number;
  hits: number;
  hitRate: number | null;
  attribution: AttributionStat[];
  trend: TrendStat[];
  showTrend: boolean;
}

export function isHit(record: DecisionRecord): boolean {
  if (record.actualHappened === null) return false;
  return record.actualHappened === (record.expectation.outcome === 'will_happen');
}

export function computeStats(records: DecisionRecord[], daysUntilFn: (date: string) => number): Stats {
  const reviewed = records.filter((r) => r.reviewedAt !== null);
  const due = records.filter((r) => r.reviewedAt === null && daysUntilFn(r.reviewAt) <= 0);
  const decidable = reviewed.filter((r) => r.actualHappened !== null);
  const hits = decidable.filter(isHit).length;
  const attribution = ATTRIBUTION_KEYS.map((key) => {
    const count = reviewed.filter((r) => r.attribution === key).length;
    return { key, count, percent: reviewed.length === 0 ? 0 : Math.round((count / reviewed.length) * 100) };
  });
  const months = Array.from(new Set(reviewed.map((r) => (r.reviewedAt ?? '').slice(0, 7)))).sort();
  const trend: TrendStat[] = months.map((month) => {
    const group = decidable.filter((r) => (r.reviewedAt ?? '').startsWith(month));
    return {
      month,
      count: group.length,
      hitRate: group.length === 0 ? 0 : Math.round((group.filter(isHit).length / group.length) * 100),
    };
  });
  return {
    total: records.length,
    due: due.length,
    reviewed: reviewed.length,
    decidable: decidable.length,
    hits,
    hitRate: decidable.length >= 5 ? Math.round((hits / decidable.length) * 100) : null,
    attribution,
    trend,
    showTrend: reviewed.length >= 20,
  };
}
