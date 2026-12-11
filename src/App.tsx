import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  ATTRIBUTION_KEYS,
  ATTRIBUTION_LABELS,
  CONFIDENCE_LABELS,
  OUTCOME_LABELS,
  TYPE_KEYS,
  TYPE_LABELS,
  type Attribution,
  type Confidence,
  type DecisionRecord,
  type DecisionType,
  type ExpectedOutcome,
} from './types';
import { addDays, daysUntil, formatDateTime, localDate, nowIso } from './date';
import { newId } from './id';
import { toCsv, fromCsv } from './csv';
import { computeStats } from './stats';
import { mergeRecords, parseJsonData } from './validate';
import {
  hasPermission,
  pickDirectory,
  readRecords,
  requestPermission,
  supportsFileAccess,
  writeRecords,
  type RootHandle,
} from './storage';
import { getHandle, saveHandle } from './idb';

type Mode = 'loading' | 'setup' | 'file' | 'limited';
type Tab = 'records' | 'due' | 'stats' | 'data';

function download(name: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function Setup(props: {
  stored: RootHandle | null;
  supported: boolean;
  onPick: () => void;
  onRestore: () => void;
  onLimited: () => void;
}): JSX.Element {
  return (
    <div className="setup-wrap">
      <div className="setup-card">
        <div className="brand-mark">回看</div>
        <h1>管理决策回看本</h1>
        <p className="tagline">记下每次管理决策的依据，九十天后看自己判得准不准。</p>
        <div className="notice">
          本工具不提供投资、法律或人事决策建议，记录仅供自我回顾。
        </div>
        {props.supported ? (
          <>
            <button className="btn primary" onClick={props.onPick}>选择本地文件夹，开始记录</button>
            {props.stored && (
              <button className="btn ghost" onClick={props.onRestore}>恢复上次的文件夹授权</button>
            )}
            <p className="hint">数据只写入你授权的本地文件夹，不上传，不联网。</p>
          </>
        ) : (
          <>
            <button className="btn primary" onClick={props.onLimited}>以有限模式开始</button>
            <p className="hint">
              当前浏览器不支持本地文件系统访问接口。有限模式可查看、导入、导出，离开页面前请手动导出，不承诺自动保存。
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function RecordForm(props: { onSave: (record: DecisionRecord) => void; onCancel: () => void }): JSX.Element {
  const [type, setType] = useState<DecisionType>('goal');
  const [context, setContext] = useState('');
  const [options, setOptions] = useState('');
  const [expectation, setExpectation] = useState('');
  const [outcome, setOutcome] = useState<ExpectedOutcome>('will_happen');
  const [confidence, setConfidence] = useState<Confidence>('medium');
  const [reviewAt, setReviewAt] = useState(localDate(addDays(new Date(), 90)));

  function submit(e: FormEvent) {
    e.preventDefault();
    const record: DecisionRecord = {
      id: newId(),
      schemaVersion: 1,
      createdAt: nowIso(),
      reviewAt,
      type,
      context: context.trim(),
      options: options.trim(),
      expectation: { text: expectation.trim(), outcome, confidence },
      actual: null,
      actualHappened: null,
      attribution: null,
      attributionNote: null,
      reviewedAt: null,
    };
    props.onSave(record);
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <form className="panel form-panel" onSubmit={submit}>
        <div className="panel-head">
          <h2>记一条决策</h2>
          <button type="button" className="icon-btn" onClick={props.onCancel} aria-label="关闭">×</button>
        </div>
        <label>决策类型
          <select value={type} onChange={(e) => setType(e.target.value as DecisionType)}>
            {TYPE_KEYS.map((key) => <option key={key} value={key}>{TYPE_LABELS[key]}</option>)}
          </select>
        </label>
        <label>背景
          <textarea rows={3} value={context} onChange={(e) => setContext(e.target.value)} placeholder="当时要解决什么问题？" required />
        </label>
        <label>选项
          <textarea rows={3} value={options} onChange={(e) => setOptions(e.target.value)} placeholder="有哪几个候选方案？为什么选这个？" required />
        </label>
        <label>预期
          <textarea rows={3} value={expectation} onChange={(e) => setExpectation(e.target.value)} placeholder="我判断 X 会在 90 天内发生 / 不发生。理由是什么？" required />
        </label>
        <div className="row">
          <label className="grow">预期结果
            <select value={outcome} onChange={(e) => setOutcome(e.target.value as ExpectedOutcome)}>
              <option value="will_happen">会发生</option>
              <option value="will_not_happen">不会发生</option>
            </select>
          </label>
          <label className="grow">把握
            <select value={confidence} onChange={(e) => setConfidence(e.target.value as Confidence)}>
              {(Object.keys(CONFIDENCE_LABELS) as Confidence[]).map((key) => (
                <option key={key} value={key}>{CONFIDENCE_LABELS[key]}</option>
              ))}
            </select>
          </label>
        </div>
        <label>复查日期
          <div className="row">
            <input type="date" value={reviewAt} onChange={(e) => setReviewAt(e.target.value)} required />
            <button type="button" className="btn tiny" onClick={() => setReviewAt(localDate(addDays(new Date(), 90)))}>90 天</button>
            <button type="button" className="btn tiny" onClick={() => setReviewAt(localDate(addDays(new Date(), 30)))}>30 天</button>
            <button type="button" className="btn tiny" onClick={() => setReviewAt(localDate(addDays(new Date(), 180)))}>180 天</button>
          </div>
        </label>
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={props.onCancel}>取消</button>
          <button type="submit" className="btn primary">保存到本地</button>
        </div>
      </form>
    </div>
  );
}

function DecisionCard(props: { record: DecisionRecord; onOpen: () => void }): JSX.Element {
  const r = props.record;
  const left = daysUntil(r.reviewAt);
  const reviewed = r.reviewedAt !== null;
  const state = reviewed ? '已回看' : left <= 0 ? `已到期 ${-left} 天` : `还有 ${left} 天`;
  return (
    <button className="card" onClick={props.onOpen}>
      <div className="card-top">
        <span className="badge">{TYPE_LABELS[r.type]}</span>
        <span className={reviewed ? 'state done' : left <= 0 ? 'state due' : 'state'}>{state}</span>
      </div>
      <div className="card-title">{r.context || '（无背景）'}</div>
      <div className="card-meta">
        记录于 {formatDateTime(r.createdAt)} · 复查 {r.reviewAt} · 把握 {CONFIDENCE_LABELS[r.expectation.confidence]}
      </div>
    </button>
  );
}

function ReviewPanel(props: {
  record: DecisionRecord;
  onSave: (actual: string, happened: boolean | null, attribution: Attribution | null, note: string | null) => void;
  onCancel: () => void;
}): JSX.Element {
  const r = props.record;
  const [actual, setActual] = useState(r.actual ?? '');
  const [happened, setHappened] = useState<boolean | null>(r.actualHappened);
  const [attribution, setAttribution] = useState<Attribution | null>(r.attribution);
  const [note, setNote] = useState(r.attributionNote ?? '');

  function submit(e: FormEvent) {
    e.preventDefault();
    props.onSave(actual.trim(), happened, attribution, note.trim() === '' ? null : note.trim());
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <form className="panel review-panel" onSubmit={submit}>
        <div className="panel-head">
          <h2>回看这条决策</h2>
          <button type="button" className="icon-btn" onClick={props.onCancel} aria-label="关闭">×</button>
        </div>
        <section className="readonly">
          <h3>当时的判断（只读）</h3>
          <p><b>背景</b>：{r.context}</p>
          <p><b>选项</b>：{r.options}</p>
          <p><b>预期</b>：{r.expectation.text}（{OUTCOME_LABELS[r.expectation.outcome]}，把握 {CONFIDENCE_LABELS[r.expectation.confidence]}）</p>
        </section>
        <label>实际结果
          <textarea rows={4} value={actual} onChange={(e) => setActual(e.target.value)} placeholder="90 天后实际发生了什么？" required />
        </label>
        <fieldset>
          <legend>预期是否发生</legend>
          <label className="inline"><input type="radio" checked={happened === true} onChange={() => setHappened(true)} /> 发生了</label>
          <label className="inline"><input type="radio" checked={happened === false} onChange={() => setHappened(false)} /> 没发生</label>
          <button type="button" className="link-btn" onClick={() => setHappened(null)}>不确定，不计入命中率</button>
        </fieldset>
        <label>偏差归因
          <select value={attribution ?? ''} onChange={(e) => setAttribution(e.target.value === '' ? null : (e.target.value as Attribution))}>
            <option value="">不选择</option>
            {ATTRIBUTION_KEYS.map((key) => <option key={key} value={key}>{ATTRIBUTION_LABELS[key]}</option>)}
          </select>
        </label>
        <label>归因备注
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="可选" />
        </label>
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={props.onCancel}>取消</button>
          <button type="submit" className="btn primary" disabled={actual.trim() === ''}>保存回看</button>
        </div>
      </form>
    </div>
  );
}

function StatsPanel({ records }: { records: DecisionRecord[] }): JSX.Element {
  const stats = useMemo(() => computeStats(records, daysUntil), [records]);
  return (
    <div className="stats-grid">
      <div className="stat-card"><span>总记录</span><strong>{stats.total}</strong></div>
      <div className="stat-card"><span>已到期未回看</span><strong>{stats.due}</strong></div>
      <div className="stat-card"><span>已回看</span><strong>{stats.reviewed}</strong></div>
      <div className="stat-card">
        <span>预期命中率</span>
        {stats.hitRate === null ? <strong className="muted">样本不足</strong> : <strong>{stats.hitRate}%</strong>}
      </div>
      <p className="hint full">
        命中率口径：预期「会发生/不会发生」与实际是否发生一致的比例，仅在已回看且标明是否发生的记录上计算，少于 5 条不显示。
      </p>
      <div className="panel full">
        <h3>偏差归因分布</h3>
        {stats.reviewed === 0 ? <p className="muted">暂无已回看记录。</p> : (
          <ul className="bars">
            {stats.attribution.map((item) => (
              <li key={item.key}>
                <span>{ATTRIBUTION_LABELS[item.key]}</span>
                <div className="bar"><i style={{ width: `${item.percent}%` }} /></div>
                <span>{item.count} · {item.percent}%</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="panel full">
        <h3>回看趋势</h3>
        {stats.showTrend ? (
          <table className="table">
            <thead><tr><th>月份</th><th>可判定条数</th><th>命中率</th></tr></thead>
            <tbody>
              {stats.trend.map((t) => <tr key={t.month}><td>{t.month}</td><td>{t.count}</td><td>{t.hitRate}%</td></tr>)}
            </tbody>
          </table>
        ) : (
          <p className="muted">累计已回看满 20 条后显示趋势，避免小样本假精确。</p>
        )}
      </div>
      <div className="notice full">统计是自我回顾，不是绩效评估或能力评级。</div>
    </div>
  );
}

function DataPanel(props: {
  count: number;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImport: (file: File) => void;
}): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) props.onImport(file);
    e.target.value = '';
  }
  return (
    <div className="panel data-panel">
      <h2>数据与备份</h2>
      <p>当前共 {props.count} 条记录。主存储为 decisions.json，CSV 是扁平视图。</p>
      <div className="button-row">
        <button className="btn primary" onClick={props.onExportJson}>导出 JSON（无损）</button>
        <button className="btn" onClick={props.onExportCsv}>导出 CSV（扁平）</button>
        <button className="btn" onClick={() => inputRef.current?.click()}>导入 JSON / CSV</button>
        <input ref={inputRef} type="file" accept=".json,.csv" hidden onChange={pick} />
      </div>
      <p className="hint">导入按 id 合并，重复 id 跳过。CSV 不保留富文本样式，导入时会按纯文本处理。</p>
    </div>
  );
}

export default function App(): JSX.Element {
  const [mode, setMode] = useState<Mode>('loading');
  const [handle, setHandle] = useState<RootHandle | null>(null);
  const [stored, setStored] = useState<RootHandle | null>(null);
  const [records, setRecords] = useState<DecisionRecord[]>([]);
  const [tab, setTab] = useState<Tab>('records');
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = await getHandle<RootHandle>();
        if (!alive) return;
        setStored(saved);
        if (saved && supportsFileAccess() && await hasPermission(saved)) {
          const loaded = await readRecords(saved);
          if (!alive) return;
          setHandle(saved);
          setRecords(loaded);
          setMode('file');
        } else {
          setMode('setup');
        }
      } catch {
        if (alive) { setMode('setup'); setMessage('读取上次的文件夹失败，请重新选择。'); }
      }
    })();
    return () => { alive = false; };
  }, []);

  async function persist(next: DecisionRecord[]): Promise<void> {
    setRecords(next);
    if (mode === 'file' && handle) await writeRecords(handle, next);
  }

  async function onPick(): Promise<void> {
    try {
      setBusy(true);
      const picked = await pickDirectory();
      await saveHandle(picked);
      const loaded = await readRecords(picked);
      setHandle(picked);
      setStored(picked);
      setRecords(loaded);
      setMode('file');
      setMessage(`已连接本地文件夹：${picked.name}`);
    } catch (error) {
      setMessage(`授权失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function onRestore(): Promise<void> {
    if (!stored) return;
    try {
      setBusy(true);
      const ok = await requestPermission(stored);
      if (!ok) { setMessage('未获得写入权限，请重新选择文件夹。'); return; }
      const loaded = await readRecords(stored);
      setHandle(stored);
      setRecords(loaded);
      setMode('file');
      setMessage(`已恢复文件夹：${stored.name}`);
    } catch (error) {
      setMessage(`恢复失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function onSaveRecord(record: DecisionRecord): Promise<void> {
    try {
      setBusy(true);
      await persist([...records, record]);
      setShowForm(false);
      setMessage('已保存到本地。');
    } catch (error) {
      setMessage(`保存失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function onSaveReview(
    id: string,
    actual: string,
    happened: boolean | null,
    attribution: Attribution | null,
    note: string | null,
  ): Promise<void> {
    try {
      setBusy(true);
      const next = records.map((r) =>
        r.id === id ? { ...r, actual, actualHappened: happened, attribution, attributionNote: note, reviewedAt: nowIso() } : r,
      );
      await persist(next);
      setSelectedId(null);
      setMessage('回看已保存。');
    } catch (error) {
      setMessage(`保存失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function onImport(file: File): Promise<void> {
    try {
      setBusy(true);
      const text = await file.text();
      const incoming = file.name.toLowerCase().endsWith('.csv') ? fromCsv(text) : parseJsonData(text).records;
      const merged = mergeRecords(records, incoming);
      await persist(merged.records);
      setMessage(`导入完成：新增 ${merged.added} 条，跳过重复 ${merged.skipped} 条。`);
    } catch (error) {
      setMessage(`导入失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const selected = records.find((r) => r.id === selectedId) ?? null;
  const sorted = [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const dueList = records
    .filter((r) => r.reviewedAt === null)
    .sort((a, b) => a.reviewAt.localeCompare(b.reviewAt));

  if (mode === 'loading') return <div className="loading">正在读取本地账本…</div>;

  if (mode === 'setup') {
    return (
      <Setup
        stored={stored}
        supported={supportsFileAccess()}
        onPick={onPick}
        onRestore={onRestore}
        onLimited={() => { setMode('limited'); setMessage('有限模式：离开页面前请导出 JSON 备份。'); }}
      />
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark small">回看</span>
          <div>
            <strong>管理决策回看本</strong>
            <span className="sub">决策留痕与回看工具</span>
          </div>
        </div>
        <div className="mode">
          {mode === 'file' ? `本地文件夹：${handle?.name ?? ''}` : '有限模式（不承诺自动保存）'}
        </div>
      </header>

      <nav className="tabs">
        <button className={tab === 'records' ? 'active' : ''} onClick={() => setTab('records')}>全部记录</button>
        <button className={tab === 'due' ? 'active' : ''} onClick={() => setTab('due')}>待回看 ({dueList.length})</button>
        <button className={tab === 'stats' ? 'active' : ''} onClick={() => setTab('stats')}>回看统计</button>
        <button className={tab === 'data' ? 'active' : ''} onClick={() => setTab('data')}>数据</button>
      </nav>

      {message && (
        <div className="toast">
          <span>{message}</span>
          <button className="icon-btn" onClick={() => setMessage('')} aria-label="关闭提示">×</button>
        </div>
      )}

      <main>
        {tab === 'records' && (
          <section>
            <div className="section-head">
              <h2>全部记录（{sorted.length}）</h2>
              <button className="btn primary" onClick={() => setShowForm(true)} disabled={busy}>+ 记一条决策</button>
            </div>
            {sorted.length === 0 ? <Empty onAdd={() => setShowForm(true)} /> : (
              <div className="grid">{sorted.map((r) => <DecisionCard key={r.id} record={r} onOpen={() => setSelectedId(r.id)} />)}</div>
            )}
          </section>
        )}

        {tab === 'due' && (
          <section>
            <div className="section-head"><h2>待回看（{dueList.length}）</h2></div>
            {dueList.length === 0 ? <p className="empty">没有待回看记录。</p> : (
              <div className="grid">{dueList.map((r) => <DecisionCard key={r.id} record={r} onOpen={() => setSelectedId(r.id)} />)}</div>
            )}
          </section>
        )}

        {tab === 'stats' && <StatsPanel records={records} />}

        {tab === 'data' && (
          <DataPanel
            count={records.length}
            onExportJson={() => download('decisions.json', JSON.stringify({ schemaVersion: 1, records }, null, 2), 'application/json')}
            onExportCsv={() => download('decisions.csv', toCsv(records), 'text/csv;charset=utf-8')}
            onImport={onImport}
          />
        )}
      </main>

      <footer>本工具不提供投资、法律或人事决策建议，记录仅供自我回顾。</footer>

      {showForm && <RecordForm onSave={onSaveRecord} onCancel={() => setShowForm(false)} />}
      {selected && (
        <ReviewPanel
          record={selected}
          onSave={(actual, happened, attribution, note) => onSaveReview(selected.id, actual, happened, attribution, note)}
          onCancel={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}

function Empty({ onAdd }: { onAdd: () => void }): JSX.Element {
  return (
    <div className="empty">
      <div className="empty-mark">记下第一条</div>
      <p>写下背景、选项、预期，90 天后再填实际结果与偏差归因。</p>
      <button className="btn primary" onClick={onAdd}>开始记录</button>
    </div>
  );
}
