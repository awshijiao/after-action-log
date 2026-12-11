import type { DataFile, DecisionRecord } from './types';

const TYPES = ['goal', 'delegation', 'conflict', 'performance_talk', 'project_review', 'other'];
const ATTRIBUTIONS = ['info_gap', 'timing', 'judgment_bias', 'execution', 'external', 'other'];
const CONFIDENCES = ['high', 'medium', 'low'];
const OUTCOMES = ['will_happen', 'will_not_happen'];

function oneOf<T extends string>(value: unknown, list: readonly T[]): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

export function isDecisionRecord(value: unknown): value is DecisionRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  const e = r.expectation as Record<string, unknown> | undefined;
  return (
    typeof r.id === 'string' &&
    r.schemaVersion === 1 &&
    typeof r.createdAt === 'string' &&
    typeof r.reviewAt === 'string' &&
    oneOf(r.type, TYPES) &&
    typeof r.context === 'string' &&
    typeof r.options === 'string' &&
    typeof e === 'object' &&
    e !== null &&
    typeof e.text === 'string' &&
    oneOf(e.outcome, OUTCOMES) &&
    oneOf(e.confidence, CONFIDENCES) &&
    (r.actual === null || typeof r.actual === 'string') &&
    (r.actualHappened === null || typeof r.actualHappened === 'boolean') &&
    (r.attribution === null || oneOf(r.attribution, ATTRIBUTIONS)) &&
    (r.attributionNote === null || typeof r.attributionNote === 'string') &&
    (r.reviewedAt === null || typeof r.reviewedAt === 'string')
  );
}

export function parseJsonData(text: string): DataFile {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null) throw new Error('JSON 根节点必须是对象');
  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1) throw new Error('schemaVersion 必须为 1');
  if (!Array.isArray(obj.records)) throw new Error('records 必须是数组');
  const records = obj.records as unknown[];
  records.forEach((r, i) => {
    if (!isDecisionRecord(r)) throw new Error(`第 ${i + 1} 条记录字段不合法`);
  });
  return { schemaVersion: 1, records: records as DecisionRecord[] };
}

export function mergeRecords(
  current: DecisionRecord[],
  incoming: DecisionRecord[],
): { records: DecisionRecord[]; added: number; skipped: number } {
  const byId = new Map(current.map((r) => [r.id, r]));
  let added = 0;
  let skipped = 0;
  for (const record of incoming) {
    if (byId.has(record.id)) {
      skipped += 1;
    } else {
      byId.set(record.id, record);
      added += 1;
    }
  }
  return { records: Array.from(byId.values()), added, skipped };
}

export function emptyData(): DataFile {
  return { schemaVersion: 1, records: [] };
}
