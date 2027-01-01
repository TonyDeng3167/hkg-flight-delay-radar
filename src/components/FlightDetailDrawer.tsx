import { useEffect, useMemo, useState } from 'react';
import {
  X,
  PlaneTakeoff,
  PlaneLanding,
  ArrowLeftRight,
  Calendar,
  Clock,
  Loader2,
  MapPin,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from 'recharts';
import type {
  FlightDetailRecord,
  FlightSummary,
  FlightsDetailPayload,
  SummaryData,
  Threshold,
} from '../types';
import { getAirportName } from '../data/airports';
import { getAirlineName } from '../data/airlines';
import {
  DOW_LABELS,
  delayCellColor,
  formatMinutes,
  formatMinutesShort,
  getRate,
  rateTone,
} from '../utils/format';

interface FlightDetailDrawerProps {
  flight: FlightSummary | null;
  summary: SummaryData;
  threshold: Threshold;
  detailCache: FlightsDetailPayload | null;
  detailLoading: boolean;
  onClose: () => void;
  onSelectFlight: (f: FlightSummary) => void;
}

const BUCKET_META = [
  { label: '准点', sub: '<15m', color: '#10b981' },
  { label: '轻微', sub: '15–29m', color: '#f59e0b' },
  { label: '中度', sub: '30–59m', color: '#f97316' },
  { label: '严重', sub: '60–119m', color: '#ef4444' },
  { label: '超长', sub: '≥120m', color: '#9f1239' },
  { label: '取消', sub: 'Cancel', color: '#475569' },
];

export function FlightDetailDrawer({
  flight,
  summary,
  threshold,
  detailCache,
  detailLoading,
  onClose,
  onSelectFlight,
}: FlightDetailDrawerProps) {
  const [hoveredDay, setHoveredDay] = useState<{
    date: string;
    dow: number;
    entries: FlightDetailRecord['h'];
  } | null>(null);

  useEffect(() => {
    if (!flight) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [flight, onClose]);

  useEffect(() => {
    setHoveredDay(null);
  }, [flight?.id]);

  const detail = flight && detailCache ? detailCache.flights[flight.id] : null;
  const dates = summary.meta.dates;

  // Map dayIdx -> array of history entries
  const dayMap = useMemo(() => {
    const map = new Map<number, FlightDetailRecord['h']>();
    if (!detail) return map;
    for (const h of detail.h) {
      if (!map.has(h[0])) map.set(h[0], []);
      map.get(h[0])!.push(h);
    }
    return map;
  }, [detail]);

  // Recent 18 operated/cancelled records
  const recentRecords = useMemo(() => {
    if (!detail) return [];
    return [...detail.h].sort((a, b) => b[0] - a[0]).slice(0, 18);
  }, [detail]);

  // Suggest matching opposite-direction flight from same airline & route
  const pairedFlight = useMemo(() => {
    if (!flight) return null;
    const oppositeList = flight.dir === 'dep' ? summary.arr.flights : summary.dep.flights;
    const candidates = oppositeList.filter(
      (f) => f.airline === flight.airline && f.route === flight.route && f.operated >= 10,
    );
    if (!candidates.length) return null;
    // Try numeric proximity (e.g. TG 639 <-> TG 638)
    const num = parseInt(flight.no.replace(/\D+/g, ''), 10);
    if (Number.isFinite(num)) {
      candidates.sort((a, b) => {
        const na = parseInt(a.no.replace(/\D+/g, ''), 10) || 9999;
        const nb = parseInt(b.no.replace(/\D+/g, ''), 10) || 9999;
        return Math.abs(na - num) - Math.abs(nb - num);
      });
    }
    return candidates[0];
  }, [flight, summary]);

  if (!flight) return null;

  const rate = getRate(flight, threshold);
  const tone = rateTone(rate, threshold);
  const bucketChart = flight.buckets.map((val, i) => ({
    name: BUCKET_META[i].sub,
    label: BUCKET_META[i].label,
    count: val,
    pct: flight.total ? Math.round((val / flight.total) * 1000) / 10 : 0,
    color: BUCKET_META[i].color,
  }));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative w-full max-w-2xl bg-[#f8fafc] h-full shadow-2xl border-l border-slate-200 flex flex-col animate-slide-in-right overflow-hidden">
        {/* Top Header */}
        <div className="bg-[#0b2545] text-white px-5 sm:px-6 py-4 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  flight.dir === 'dep'
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/30'
                    : 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/30'
                }`}
              >
                {flight.dir === 'dep' ? (
                  <>
                    <PlaneTakeoff className="h-3 w-3" /> 香港出发
                  </>
                ) : (
                  <>
                    <PlaneLanding className="h-3 w-3" /> 抵达香港
                  </>
                )}
              </span>
              <h2 className="font-mono text-2xl font-bold tracking-tight">{flight.no}</h2>
              <span className="text-sm text-slate-300">{getAirlineName(flight.airline)}</span>
            </div>
            <div className="mt-2 flex items-center gap-3 flex-wrap text-sm text-slate-200">
              <span className="font-medium">
                {flight.dir === 'dep'
                  ? `香港 (HKG) → ${getAirportName(flight.route)} (${flight.routeFull})`
                  : `${getAirportName(flight.route)} (${flight.routeFull}) → 香港 (HKG)`}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-300">
                <Clock className="h-3.5 w-3.5" /> 计划 {flight.schedTime}
              </span>
            </div>
            {flight.csCount > 0 && (
              <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="text-slate-400">共享代码：</span>
                {(detail?.cs || flight.csTop).map((cs) => (
                  <span
                    key={cs}
                    className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-slate-200"
                  >
                    {cs}
                  </span>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer shrink-0"
            aria-label="关闭详情"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Paired Opposite Flight Link */}
          {pairedFlight && (
            <button
              onClick={() => onSelectFlight(pairedFlight)}
              className="w-full rounded-xl bg-sky-50 border border-sky-200/80 px-4 py-2.5 flex items-center justify-between text-left hover:bg-sky-100/70 transition cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs text-sky-900">
                <ArrowLeftRight className="h-4 w-4 text-sky-600 shrink-0" />
                <span>
                  同航司同航线{flight.dir === 'dep' ? '对应进港' : '对应出港'}航班：
                  <strong className="font-mono ml-1">{pairedFlight.no}</strong>
                  <span className="ml-1.5 text-sky-700 tabular-nums">
                    ({pairedFlight.schedTime} · 延误 ≥{threshold}分 {getRate(pairedFlight, threshold)}%)
                  </span>
                </span>
              </div>
              <span className="text-xs font-semibold text-sky-700 shrink-0">查看 →</span>
            </button>
          )}

          {/* Metric Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <MetricBox
              label="延误 ≥15分概率"
              value={`${flight.rate15}%`}
              sub={`${flight.d15} / ${flight.operated} 班`}
              highlight={threshold === 15 ? tone : undefined}
            />
            <MetricBox
              label="延误 ≥30分概率"
              value={`${flight.rate30}%`}
              sub={`${flight.d30} / ${flight.operated} 班`}
              highlight={threshold === 30 ? tone : undefined}
            />
            <MetricBox
              label="延误 ≥60分概率"
              value={`${flight.rate60}%`}
              sub={`${flight.d60} / ${flight.operated} 班`}
              highlight={threshold === 60 ? tone : undefined}
            />
            <MetricBox
              label="平均延误"
              value={formatMinutesShort(flight.avgDelay)}
              sub={`中位数 ${formatMinutesShort(flight.medianDelay)}`}
            />
            <MetricBox
              label="P90 延误 (最差10%)"
              value={formatMinutesShort(flight.p90Delay)}
              sub={`最长 ${formatMinutesShort(flight.maxDelay)}`}
            />
            <MetricBox
              label="取消率"
              value={`${flight.cancelRate}%`}
              sub={`${flight.cancelled} / ${flight.total} 班`}
            />
          </div>

          {/* Distribution Histogram */}
          <div className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/80 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">延迟时长分布</h3>
            <p className="text-xs text-slate-500 mb-3">
              统计全部 {flight.total} 个计划班次（含取消）的落点区间
            </p>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bucketChart} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const p = payload[0].payload as typeof bucketChart[0];
                      return (
                        <div className="rounded-lg bg-slate-900/95 text-white px-3 py-2 text-xs shadow-lg">
                          <div className="font-semibold">
                            {p.label}（{p.name}）
                          </div>
                          <div className="tabular-nums mt-0.5">
                            {p.count} 班（占比 {p.pct}%）
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={38}>
                    {bucketChart.map((b, i) => (
                      <Cell key={i} fill={b.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 91-Day Full Calendar Heatmap */}
          <div className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  完整 {dates.length} 天每日运行热力图
                </h3>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400" />准点</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-amber-300" />15+</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-orange-400" />30+</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-rose-500" />60+</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-rose-800" />120+</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-slate-700" />取消</span>
              </div>
            </div>

            {detailLoading && !detail ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                正在加载历史明细数据...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-13 sm:grid-cols-13 gap-1.5">
                  {dates.map((dateStr, idx) => {
                    const entries = dayMap.get(idx) || [];
                    // Pick worst entry if multiple on same day
                    const primary = entries.reduce<FlightDetailRecord['h'][0] | null>((best, cur) => {
                      if (!best) return cur;
                      if (cur[2] === 'c') return cur;
                      if (best[2] === 'c') return best;
                      return (cur[1] ?? -999) > (best[1] ?? -999) ? cur : best;
                    }, null);
                    const cls = primary
                      ? delayCellColor(primary[1], primary[2])
                      : 'bg-slate-100 text-slate-300';
                    const [y, m, d] = dateStr.split('-').map(Number);
                    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onMouseEnter={() => setHoveredDay({ date: dateStr, dow, entries })}
                        onFocus={() => setHoveredDay({ date: dateStr, dow, entries })}
                        className={`h-8 rounded-md text-[10px] font-mono font-medium flex flex-col items-center justify-center transition hover:scale-110 hover:ring-2 hover:ring-sky-500/60 cursor-default ${cls}`}
                        title={`${dateStr} (${DOW_LABELS[dow]})`}
                      >
                        <span>{d}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2 text-xs min-h-[38px] flex items-center justify-between gap-2">
                  {hoveredDay ? (
                    <>
                      <span className="font-mono font-semibold text-slate-800">
                        {hoveredDay.date} {DOW_LABELS[hoveredDay.dow]}
                      </span>
                      <span className="text-slate-600 tabular-nums">
                        {hoveredDay.entries.length === 0
                          ? '当日无班次'
                          : hoveredDay.entries
                              .map((e) =>
                                e[2] === 'c'
                                  ? `${e[3]} 取消`
                                  : e[2] === 'o' && e[1] !== null
                                    ? `${e[3]} · ${e[1] >= 15 ? `延误 ${formatMinutes(e[1])}` : `准点 (${formatMinutes(e[1])})`}`
                                    : `${e[3]} 状态未知`,
                              )
                              .join(' / ')}
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-400">
                      {dates[0]} 至 {dates[dates.length - 1]} · 将鼠标悬停在任意日期方块上查看当日延误分钟数
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Gate / Baggage breakdown */}
          {detail && Object.keys(detail.gbs).length > 0 && (
            <div className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <MapPin className="h-4 w-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  常用{flight.dir === 'dep' ? '登机口' : '行李转盘'}（Top 8）
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(detail.gbs).map(([gb, cnt]) => (
                  <span
                    key={gb}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                  >
                    <strong className="font-mono text-slate-900">{gb}</strong>
                    <span className="text-slate-400 tabular-nums">{cnt}次</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Recent Records Table */}
          {recentRecords.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">最近 18 条运行记录</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="py-2 pl-4 pr-2">日期</th>
                      <th className="py-2 px-2">计划时刻</th>
                      <th className="py-2 px-2">航线</th>
                      <th className="py-2 pl-2 pr-4 text-right">实际结果</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentRecords.map((rec, i) => {
                      const dateStr = dates[rec[0]] || '';
                      const [y, m, d] = dateStr.split('-').map(Number);
                      const dow = dateStr ? new Date(Date.UTC(y, m - 1, d)).getUTCDay() : 0;
                      const delay = rec[1];
                      const kind = rec[2];
                      return (
                        <tr key={i} className="hover:bg-slate-50/70">
                          <td className="py-2 pl-4 pr-2 font-mono text-slate-700 whitespace-nowrap">
                            {dateStr}{' '}
                            <span className="text-slate-400 font-sans">{DOW_LABELS[dow]}</span>
                          </td>
                          <td className="py-2 px-2 font-mono text-slate-600">{rec[3]}</td>
                          <td className="py-2 px-2 font-mono text-slate-500">{rec[4]}</td>
                          <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                            {kind === 'c' ? (
                              <span className="inline-flex rounded px-2 py-0.5 bg-slate-700 text-white font-semibold">
                                取消
                              </span>
                            ) : kind === 'o' && delay !== null ? (
                              <span
                                className={`inline-flex rounded px-2 py-0.5 font-semibold tabular-nums ${delayCellColor(delay, 'o')}`}
                              >
                                {delay >= 15 ? `延误 ${formatMinutesShort(delay)}` : delay <= -5 ? `提前 ${Math.abs(delay)}m` : `准点 ${formatMinutesShort(delay)}`}
                              </span>
                            ) : (
                              <span className="text-slate-400">未知</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function MetricBox({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: { bg: string; text: string; border: string };
}) {
  return (
    <div
      className={`rounded-xl p-3.5 border ${
        highlight ? `${highlight.bg} ${highlight.border}` : 'bg-white border-slate-200/80'
      }`}
    >
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-bold tabular-nums ${highlight ? highlight.text : 'text-slate-900'}`}>
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">{sub}</div>
    </div>
  );
}
