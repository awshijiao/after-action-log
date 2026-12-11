import { describe, expect, it } from 'vitest';
import { fromCsv, toCsv } from '../src/csv';
import { computeStats } from '../src/stats';
import { parseJsonData } from '../src/validate';
import { newId } from '../src/id';
import type { DecisionRecord } from '../src/types';

function baseRecord(overrides: Partial<DecisionRecord> = {}): DecisionRecord {
  return {
    id: newId(),
    schemaVersion: 1,
    createdAt: '2026-01-01T09:00:00.000Z',
    reviewAt: '2026-04-01',
    type: 'goal',
    context: '背景，含逗号',
    options: '选项 A\n选项 B',
    expectation: { text: '我判断"会"发生', outcome: 'will_happen', confidence: 'high' },
    actual: null,
    actualHappened: null,
    attribution: null,
    attributionNote: null,
    reviewedAt: null,
    ...overrides,
  };
}

describe('CSV', () => {
  it('导出后重新导入字段无损', () => {
    const records = [baseRecord()];
    const restored = fromCsv(toCsv(records));
    expect(restored).toEqual(records);
  });

  it('拒绝错误表头', () => {
    expect(() => fromCsv('a,b,c\n1,2,3')).toThrow('表头');
  });
});

describe('JSON 校验', () => {
  it('拒绝错误 schemaVersion', () => {
    expect(() => parseJsonData('{"schemaVersion":2,"records":[]}')).toThrow('schemaVersion');
  });
});

describe('回看统计', () => {
  it('少于 5 条可判定记录不显示命中率', () => {
    const records = Array.from({ length: 4 }, () => baseRecord({
      reviewedAt: '2026-04-02T10:00:00.000Z',
      actual: '发生了',
      actualHappened: true,
      attribution: 'timing',
    }));
    const stats = computeStats(records, () => 0);
    expect(stats.hitRate).toBeNull();
    expect(stats.reviewed).toBe(4);
  });

  it('满 5 条按一致率计算命中率', () => {
    const records = Array.from({ length: 5 }, (_, i) => baseRecord({
      reviewedAt: '2026-04-02T10:00:00.000Z',
      actual: '结果',
      actualHappened: i < 3,
      attribution: 'info_gap',
    }));
    const stats = computeStats(records, () => 0);
    expect(stats.hitRate).toBe(60);
  });
});
