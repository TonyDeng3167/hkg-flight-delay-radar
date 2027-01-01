import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { Search, MapPin, Building2, ArrowUpDown, ChevronRight } from 'lucide-react';
import type { StatsBucket, SummaryData, Threshold, ViewDirection } from '../types';
import { AIRPORTS, REGION_LABELS, getAirportName, getAirportRegion, type AirportInfo } from '../data/airports';
import { getAirlineIata, getAirlineName } from '../data/airlines';
import { formatMinutesShort, getRate, mergeDailyStats, rateTone } from '../utils/format';

type Mode = 'routes' | 'airlines';
type SortKey = 'rate' | 'avgLate15' | 'rate60' | 'cancelRate' | 'operated';

interface CombinedRow extends StatsBucket {
  code: string;
  label: string;
  subLabel: string;
  depRate: number;
  arrRate: number;
  hasDep: boolean;
  hasArr: boolean;
  region?: AirportInfo['region'];
  extraCount: number;
}

interface RoutesTabProps {
  data: SummaryData;
  direction: ViewDirection;
  threshold: Threshold;
  onJumpToRoute: (code: string) => void;
  onJumpToAirline: (code: string) => void;
}

export function RoutesTab({
  data,
  direction,
  threshold,
  onJumpToRoute,
  onJumpToAirline,
}: RoutesTabProps) {
  const [mode, setMode] = useState<Mode>('routes');
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<'all' | AirportInfo['region']>('all');
  const [minOps, setMinOps] = useState(90);
  const [sortBy, setSortBy] = useState<SortKey>('rate');

  const rows = useMemo<CombinedRow[]>(() => {
    const depMap = new Map<string, StatsBucket & { extraCount: number }>();
    const arrMap = new Map<string, StatsBucket & { extraCount: number }>();

    if (mode === 'routes') {
      data.dep.routes.forEach((r) => depMap.set(r.code, { ...r, extraCount: r.flightCount }));
      data.arr.routes.forEach((r) => arrMap.set(r.code, { ...r, extraCount: r.flightCount }));
    } else {
      data.dep.airlines.forEach((a) => depMap.set(a.code, { ...a, extraCount: a.routeCount }));
      data.arr.airlines.forEach((a) => arrMap.set(a.code, { ...a, extraCount: a.routeCount }));
    }

    const keys = new Set<string>();
    if (direction === 'dep' || direction === 'all') depMap.forEach((_, k) => keys.add(k));
    if (direction === 'arr' || direction === 'all') arrMap.forEach((_, k) => keys.add(k));

    const result: CombinedRow[] = [];
    for (const code of keys) {
      const d = depMap.get(code);
      const a = arrMap.get(code);
      const stat =
        direction === 'dep'
          ? d
          : direction === 'arr'
            ? a
            : d && a
              ? mergeDailyStats(d, a)
              : d || a;
      if (!stat) continue;

      const label = mode === 'routes' ? getAirportName(code) : getAirlineName(code);
      const subLabel =
        mode === 'routes'
          ? `${code} · ${getAirportRegion(code)}`
          : `${getAirlineIata(code) ? `${getAirlineIata(code)} / ` : ''}${code}`;

      result.push({
        code,
        label,
        subLabel,
        region: mode === 'routes' ? AIRPORTS[code]?.region : undefined,
        depRate: d ? getRate(d, threshold) : 0,
        arrRate: a ? getRate(a, threshold) : 0,
        hasDep: Boolean(d),
        hasArr: Boolean(a),
        extraCount: Math.max(d?.extraCount || 0, a?.extraCount || 0),
        ...stat,
      });
    }
    return result;
  }, [data, mode, direction, threshold]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (r.operated < minOps) return false;
        if (mode === 'routes' && regionFilter !== 'all' && r.region !== regionFilter) return false;
        if (q) {
          const hit =
            r.code.toLowerCase().includes(q) ||
            r.label.toLowerCase().includes(q) ||
            r.subLabel.toLowerCase().includes(q) ||
            (mode === 'routes' && (AIRPORTS[r.code]?.en || '').toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'avgLate15') return b.avgLate15 - a.avgLate15;
        if (sortBy === 'rate60') return b.rate60 - a.rate60;
        if (sortBy === 'cancelRate') return b.cancelRate - a.cancelRate;
        if (sortBy === 'operated') return b.operated - a.operated;
        return getRate(b, threshold) - getRate(a, threshold) || b.operated - a.operated;
      });
  }, [rows, minOps, mode, regionFilter, search, sortBy, threshold]);

  const chartData = useMemo(() => {
    return filtered.slice(0, 15).map((r) => ({
      name: `${r.label} (${r.code})`,
      shortName: r.label.length > 6 ? r.label.slice(0, 6) + '…' : r.label,
      code: r.code,
      rate: getRate(r, threshold),
      operated: r.operated,
      avgLate15: r.avgLate15,
    }));
  }, [filtered, threshold]);

  const directionText =
    direction === 'dep' ? '香港出发' : direction === 'arr' ? '抵达香港' : '往返香港';

  return (
    <div className="space-y-5">
      {/* Mode + Filter Bar */}
      <section className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Sub-mode switcher */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80 self-start">
            <button
              onClick={() => {
                setMode('routes');
                setMinOps(90);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-semibold transition cursor-pointer ${
                mode === 'routes' ? 'bg-white text-[#0b2545] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="h-4 w-4" />
              按航线 / 机场
            </button>
            <button
              onClick={() => {
                setMode('airlines');
                setMinOps(60);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-semibold transition cursor-pointer ${
                mode === 'airlines' ? 'bg-white text-[#0b2545] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-4 w-4" />
              按航空公司
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={mode === 'routes' ? '搜索城市或机场码...' : '搜索航司名称或代码...'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-1.5 text-sm focus:bg-white focus:border-sky-400 focus:outline-none"
              />
            </div>

            {mode === 'routes' && (
              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value as 'all' | AirportInfo['region'])}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm focus:bg-white focus:border-sky-400 focus:outline-none"
              >
                <option value="all">全部区域</option>
                {(Object.entries(REGION_LABELS) as [AirportInfo['region'], string][]).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={minOps}
              onChange={(e) => setMinOps(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm focus:bg-white focus:border-sky-400 focus:outline-none"
            >
              {[20, 60, 90, 150, 300, 600].map((n) => (
                <option key={n} value={n}>
                  最少 {n} 班
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 mr-1">
            <ArrowUpDown className="h-3.5 w-3.5" />
            排序
          </span>
          {(
            [
              { id: 'rate', label: `延误 ≥${threshold}分概率` },
              { id: 'avgLate15', label: '延误均值最长' },
              { id: 'rate60', label: '严重延误 (≥60分)' },
              { id: 'cancelRate', label: '取消率' },
              { id: 'operated', label: '总执飞量' },
            ] as { id: SortKey; label: string }[]
          ).map((s) => (
            <button
              key={s.id}
              onClick={() => setSortBy(s.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                sortBy === s.id
                  ? 'bg-[#0b2545] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {/* Top 15 Horizontal Bar Chart */}
      {chartData.length > 0 && (
        <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            {directionText} · 延误 ≥{threshold}分 Top {chartData.length}{' '}
            {mode === 'routes' ? '航线' : '航空公司'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            样本门槛：≥{minOps} 班次，悬停查看详情
          </p>
          <div className="h-[380px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 28, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  width={90}
                  tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as typeof chartData[0];
                    return (
                      <div className="rounded-xl bg-slate-900/95 text-white px-3.5 py-2.5 text-xs shadow-xl space-y-1">
                        <div className="font-semibold">{p.name}</div>
                        <div className="tabular-nums">
                          延误 ≥{threshold}分：<span className="font-bold text-amber-300">{p.rate}%</span>
                        </div>
                        <div className="tabular-nums text-slate-300">执飞样本：{p.operated.toLocaleString()} 班</div>
                        <div className="tabular-nums text-slate-300">延误均值：{p.avgLate15} 分钟</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="rate" radius={[0, 5, 5, 0]} maxBarSize={20}>
                  {chartData.map((entry, idx) => {
                    const barColor =
                      entry.rate >= (threshold === 60 ? 25 : threshold === 30 ? 35 : 45)
                        ? '#e11d48'
                        : entry.rate >= (threshold === 60 ? 12 : threshold === 30 ? 20 : 30)
                          ? '#f97316'
                          : '#0284c7';
                    return <Cell key={idx} fill={barColor} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Full Comparison Table */}
      <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200/70 text-xs text-slate-500">
          共 <strong className="text-slate-900 tabular-nums">{filtered.length}</strong> 条记录 · 点击任意{mode === 'routes' ? '机场查看详细档案与航司对比' : '航司查看对应航班明细'}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 pl-5 pr-2 w-12">#</th>
                <th className="py-3 px-3 min-w-[180px]">{mode === 'routes' ? '城市 / 机场' : '航空公司'}</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">执飞班次</th>
                <th className="py-3 px-3 min-w-[140px]">延误 ≥{threshold}分</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">出发 / 抵达</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">≥60分延误</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">延误均值</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">取消率</th>
                <th className="py-3 pl-2 pr-4 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r, idx) => {
                const rate = getRate(r, threshold);
                const t = rateTone(rate, threshold);
                return (
                  <tr
                    key={r.code}
                    onClick={() => (mode === 'routes' ? onJumpToRoute(r.code) : onJumpToAirline(r.code))}
                    className="group hover:bg-sky-50/45 transition cursor-pointer"
                  >
                    <td className="py-3 pl-5 pr-2 text-xs font-bold text-slate-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 group-hover:text-sky-700 transition">
                        {r.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 font-mono">{r.subLabel}</div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div className="font-semibold text-slate-800">{r.operated.toLocaleString()}</div>
                      <div className="text-[11px] text-slate-400">
                        {mode === 'routes' ? `${r.extraCount} 条航班` : `${r.extraCount} 条航线`}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums border ${t.bg} ${t.text} ${t.border}`}>
                          {rate}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${t.bar}`} style={{ width: `${Math.min(100, rate)}%` }} />
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-xs text-slate-600">
                      <span className={r.hasDep ? 'font-medium text-sky-700' : 'text-slate-300'}>
                        {r.hasDep ? `${r.depRate}%` : '—'}
                      </span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className={r.hasArr ? 'font-medium text-indigo-700' : 'text-slate-300'}>
                        {r.hasArr ? `${r.arrRate}%` : '—'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-xs font-semibold text-slate-700">
                      {r.rate60}%
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-xs text-slate-700">
                      {formatMinutesShort(r.avgLate15)}
                    </td>
                    <td className={`py-3 px-3 text-right whitespace-nowrap tabular-nums text-xs ${r.cancelRate >= 2 ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                      {r.cancelRate}%
                    </td>
                    <td className="py-3 pl-2 pr-4 text-slate-300 group-hover:text-sky-600 transition">
                      <ChevronRight className="h-4 w-4" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
