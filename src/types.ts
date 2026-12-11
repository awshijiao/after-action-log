export type DecisionType =
  | 'goal'
  | 'delegation'
  | 'conflict'
  | 'performance_talk'
  | 'project_review'
  | 'other';

export type Attribution =
  | 'info_gap'
  | 'timing'
  | 'judgment_bias'
  | 'execution'
  | 'external'
  | 'other';

export type Confidence = 'high' | 'medium' | 'low';
export type ExpectedOutcome = 'will_happen' | 'will_not_happen';

export interface DecisionRecord {
  id: string;
  schemaVersion: 1;
  createdAt: string;
  reviewAt: string;
  type: DecisionType;
  context: string;
  options: string;
  expectation: {
    text: string;
    outcome: ExpectedOutcome;
    confidence: Confidence;
  };
  actual: string | null;
  actualHappened: boolean | null;
  attribution: Attribution | null;
  attributionNote: string | null;
  reviewedAt: string | null;
}

export interface DataFile {
  schemaVersion: 1;
  records: DecisionRecord[];
}

export const TYPE_LABELS: Record<DecisionType, string> = {
  goal: '定目标',
  delegation: '分配任务',
  conflict: '处理冲突',
  performance_talk: '绩效面谈',
  project_review: '项目复盘',
  other: '其它',
};

export const ATTRIBUTION_LABELS: Record<Attribution, string> = {
  info_gap: '信息不足',
  timing: '时机误判',
  judgment_bias: '判断偏差',
  execution: '执行不到位',
  external: '外部环境变化',
  other: '其它',
};

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

export const OUTCOME_LABELS: Record<ExpectedOutcome, string> = {
  will_happen: '会发生',
  will_not_happen: '不会发生',
};

export const ATTRIBUTION_KEYS = Object.keys(ATTRIBUTION_LABELS) as Attribution[];
export const TYPE_KEYS = Object.keys(TYPE_LABELS) as DecisionType[];
