import type { DecisionRecord } from './types';
import { isDecisionRecord } from './validate';
import { newId } from './id';

export const CSV_HEADERS = [
  'id',
  'schemaVersion',
  'createdAt',
  'reviewAt',
  'type',
  'context',
  'options',
  'expectationText',
  'expectationOutcome',
  'confidence',
  'actual',
  'actualHappened',
  'attribution',
  'attributionNote',
  'reviewedAt',
] as const;

function escapeCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(records: DecisionRecord[]): string {
  const lines = records.map((r) =>
    [
      r.id,
      r.schemaVersion,
      r.createdAt,
      r.reviewAt,
      r.type,
      r.context,
      r.options,
      r.expectation.text,
      r.expectation.outcome,
      r.expectation.confidence,
      r.actual ?? '',
      r.actualHappened === null ? '' : String(r.actualHappened),
      r.attribution ?? '',
      r.attributionNote ?? '',
      r.reviewedAt ?? '',
    ]
      .map(escapeCell)
      .join(','),
  );
  return '\uFEFF' + [CSV_HEADERS.join(','), ...lines].join('\r\n') + '\r\n';
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"' && field === '') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

function nullable(value: string | undefined): string | null {
  return value && value.trim() !== '' ? value : null;
}

function parseBool(value: string | undefined): boolean | null {
  if (!value || value.trim() === '') return null;
  const v = value.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === '是') return true;
  if (v === 'false' || v === '0' || v === '否') return false;
  throw new Error(`无法识别的布尔值：${value}`);
}

export function fromCsv(text: string): DecisionRecord[] {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new Error('CSV 为空');
  const header = rows[0];
  if (header.join(',') !== CSV_HEADERS.join(',')) {
    throw new Error('CSV 表头与导出模板不一致');
  }
  return rows.slice(1).map((cells, index) => {
    const r = Object.fromEntries(header.map((h, i) => [h, cells[i]])) as Record<string, string | undefined>;
    const record: DecisionRecord = {
      id: r.id && r.id.trim() !== '' ? r.id : newId(),
      schemaVersion: 1,
      createdAt: r.createdAt ?? '',
      reviewAt: r.reviewAt ?? '',
      type: r.type as DecisionRecord['type'],
      context: r.context ?? '',
      options: r.options ?? '',
      expectation: {
        text: r.expectationText ?? '',
        outcome: r.expectationOutcome as DecisionRecord['expectation']['outcome'],
        confidence: r.confidence as DecisionRecord['expectation']['confidence'],
      },
      actual: nullable(r.actual),
      actualHappened: parseBool(r.actualHappened),
      attribution: nullable(r.attribution) as DecisionRecord['attribution'],
      attributionNote: nullable(r.attributionNote),
      reviewedAt: nullable(r.reviewedAt),
    };
    if (!isDecisionRecord(record)) throw new Error(`CSV 第 ${index + 2} 行字段不合法`);
    return record;
  });
}
