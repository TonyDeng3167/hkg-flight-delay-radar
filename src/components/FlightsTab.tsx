import { useMemo, useState, useEffect } from 'react';
import {
  Search,
  Download,
  PlaneTakeoff,
  PlaneLanding,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import type { FlightSummary, SummaryData, Threshold, ViewDirection } from '../types';
import { AIRPORTS, REGION_LABELS, getAirportName, type AirportInfo } from '../data/airports';
import { getAirlineName } from '../data/airlines';
import {
  exportFlightsCsv,
  formatMinutesShort,
  getDelayCount,
  getRate,
  rateTone,
  stripCellColor,
  stripCellLabel,
} from '../utils/format';

type SortKey = 'rate' | 'avgDelay' | 'rate60' | 'cancelRate' | 'operated';

interface FlightsTabProps {
  data: SummaryData;
  direction: ViewDirection;
  threshold: Threshold;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  routeFilter: string;
  onRouteFilterChange: (r: string) => void;
  airlineFilter: string;
  onAirlineFilterChange: (a: string) => void;
  onSelectFlight: (f: FlightSummary) => void;
}

const PAGE_SIZE = 25;
const MIN_SAMPLE_OPTIONS = [5, 10, 20, 30, 60];

export function FlightsTab({
  data,
  direction,
  threshold,
  searchQuery,
  onSearchQueryChange,
  routeFilter,
  onRouteFilterChange,
  airlineFilter,
  onAirlineFilterChange,
  onSelectFlight,
}: FlightsTabProps) {
  const [minOps, setMinOps] = useState(20);
  const [regionFilter, setRegionFilter] = useState<'all' | AirportInfo['region']>('all');
  const [sortBy, setSortBy] = useState<SortKey>('rate');
  const [page, setPage] = useState(1);

  // Combine flights according to active direction
  const pool = useMemo(() => {
    if (direction === 'dep') return data.dep.flights;
    if (direction === 'arr') return data.arr.flights;
    return [...data.dep.flights, ...data.arr.flights];
  }, [data, direction]);

  // Distinct airlines ordered by volume
  const airlineOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of pool) {
      counts.set(f.airline, (counts.get(f.airline) || 0) + f.operated);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code]) => ({ code, name: getAirlineName(code) }));
  }, [pool]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qNoSpace = q.replace(/\s+/g, '');

    return pool
      .filter((f) => {
        if (f.operated < minOps) return false;
        if (routeFilter && f.route !== routeFilter) return false;
        if (airlineFilter && f.airline !== airlineFilter) return false;
        if (regionFilter !== 'all' && AIRPORTS[f.route]?.region !== regionFilter) return false;

        if (q) {
          const flightNoClean = f.no.toLowerCase().replace(/\s+/g, '');
          const airlineZh = getAirlineName(f.airline).toLowerCase();
          const airportZh = getAirportName(f.route).toLowerCase();
          const airportEn = (AIRPORTS[f.route]?.en || '').toLowerCase();
          const csMatch = f.csTop.some((cs) => cs.toLowerCase().replace(/\s+/g, '').includes(qNoSpace));
          const hit =
            flightNoClean.includes(qNoSpace) ||
            f.no.toLowerCase().includes(q) ||
            f.airline.toLowerCase().includes(q) ||
            airlineZh.includes(q) ||
            f.route.toLowerCase().includes(q) ||
            airportZh.includes(q) ||
            airportEn.includes(q) ||
            csMatch;
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'avgDelay') return b.avgDelay - a.avgDelay || b.operated - a.operated;
        if (sortBy === 'rate60') return b.rate60 - a.rate60 || b.operated - a.operated;
        if (sortBy === 'cancelRate') return b.cancelRate - a.cancelRate || b.cancelled - a.cancelled;
        if (sortBy === 'operated') return b.operated - a.operated || getRate(b, threshold) - getRate(a, threshold);
        return getRate(b, threshold) - getRate(a, threshold) || b.avgDelay - a.avgDelay;
      });
  }, [pool, minOps, routeFilter, airlineFilter, regionFilter, searchQuery, sortBy, threshold]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [direction, threshold, minOps, routeFilter, airlineFilter, regionFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasActiveFilter =
    Boolean(searchQuery) || Boolean(routeFilter) || Boolean(airlineFilter) || regionFilter !== 'all' || minOps !== 20;

  const resetFilters = () => {
    onSearchQueryChange('');
    onRouteFilterChange('');
    onAirlineFilterChange('');
    setRegionFilter('all');
    setMinOps(20);
  };

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <section className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3.5">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="搜索航班号（含共享代码）、目的地城市/代码、航司..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-200 transition"
            />
          </div>

          {/* Min Sample */}
          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs font-medium text-slate-500 whitespace-nowrap">最少执飞</label>
            <select
              value={minOps}
              onChange={(e) => setMinOps(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-800 focus:bg-white focus:border-sky-400 focus:outline-none"
            >
              {MIN_SAMPLE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  ≥ {n} 班
                </option>
              ))}
            </select>
          </div>

          {/* Airline Select */}
          <select
            value={airlineFilter}
            onChange={(e) => onAirlineFilterChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-800 focus:bg-white focus:border-sky-400 focus:outline-none lg:w-44"
          >
            <option value="">全部航空公司</option>
            {airlineOptions.map((a) => (
              <option key={a.code} value={a.code}>
                {a.name} ({a.code})
              </option>
            ))}
          </select>

          {/* Region Select */}
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as 'all' | AirportInfo['region'])}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-800 focus:bg-white focus:border-sky-400 focus:outline-none lg:w-36"
          >
            <option value="all">全部区域</option>
            {(Object.entries(REGION_LABELS) as [AirportInfo['region'], string][]).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Sort Chips & Active Route Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 mr-1">
              <ArrowUpDown className="h-3.5 w-3.5" />
              排序
            </span>
            {(
              [
                { id: 'rate', label: `延误 ≥${threshold}分概率` },
                { id: 'avgDelay', label: '平均延误时长' },
                { id: 'rate60', label: '严重延误 (≥60分)' },
                { id: 'cancelRate', label: '取消率' },
                { id: 'operated', label: '执飞班次' },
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

            {routeFilter && (
              <button
                onClick={() => onRouteFilterChange('')}
                className="ml-1 inline-flex items-center gap-1 rounded-lg bg-sky-100 text-sky-800 px-2.5 py-1 text-xs font-semibold hover:bg-sky-200 cursor-pointer"
              >
                航线：{getAirportName(routeFilter)} ({routeFilter}) ×
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilter && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                重置
              </button>
            )}
            <button
              onClick={() => exportFlightsCsv(filtered, data.meta.dateStart, data.meta.dateEnd)}
              disabled={!filtered.length}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              导出 CSV ({filtered.length})
            </button>
          </div>
        </div>
      </section>

      {/* Main Ranking Table */}
      <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            共筛选出 <strong className="text-slate-900 tabular-nums">{filtered.length}</strong> 条定期航班（点击任意行查看 91 天延误日历明细）
          </span>
          <div className="hidden sm:flex items-center gap-2.5 text-[11px]">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400/90" />准点</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-amber-400" />15–29m</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-orange-500" />30–59m</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-rose-500" />60m+</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-slate-600" />取消</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 bg-white">
                <th className="py-3 pl-5 pr-2 w-12">#</th>
                <th className="py-3 px-3 min-w-[165px]">航班 / 航司</th>
                <th className="py-3 px-3 min-w-[155px]">航线</th>
                <th className="py-3 px-3 whitespace-nowrap">计划时刻</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">执飞 / 取消</th>
                <th className="py-3 px-3 min-w-[150px]">延误 ≥{threshold}分概率</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">均值 / P90</th>
                <th className="py-3 pl-3 pr-5 min-w-[175px]">近 30 天运行条</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-sm text-slate-400">
                    没有符合条件的航班，请尝试放宽“最少执飞”或清空筛选词。
                  </td>
                </tr>
              ) : (
                pageItems.map((f, idx) => {
                  const rank = (safePage - 1) * PAGE_SIZE + idx + 1;
                  const rate = getRate(f, threshold);
                  const dCount = getDelayCount(f, threshold);
                  const tone = rateTone(rate, threshold);
                  return (
                    <tr
                      key={f.id}
                      onClick={() => onSelectFlight(f)}
                      className="group hover:bg-sky-50/45 transition cursor-pointer"
                    >
                      <td className="py-3 pl-5 pr-2 text-xs font-bold text-slate-400 tabular-nums">
                        {rank}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                              f.dir === 'dep'
                                ? 'bg-sky-100 text-sky-700'
                                : 'bg-indigo-100 text-indigo-700'
                            }`}
                            title={f.dir === 'dep' ? '香港出发' : '抵达香港'}
                          >
                            {f.dir === 'dep' ? (
                              <PlaneTakeoff className="h-3 w-3" />
                            ) : (
                              <PlaneLanding className="h-3 w-3" />
                            )}
                          </span>
                          <span className="font-mono font-bold text-slate-900 group-hover:text-sky-700 transition">
                            {f.no}
                          </span>
                          {f.csCount > 0 && (
                            <span
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500"
                              title={`共享代码: ${f.csTop.join(', ')}`}
                            >
                              +{f.csCount}共享
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 pl-7 text-xs text-slate-500 truncate max-w-[190px]">
                          {getAirlineName(f.airline)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900">
                          {f.dir === 'dep' ? '→ ' : '← '}
                          {getAirportName(f.route)}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono text-slate-400">
                          {f.dir === 'dep' ? `HKG → ${f.routeFull}` : `${f.routeFull} → HKG`}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-800 tabular-nums">
                          {f.schedTime}
                        </div>
                        {(f.term || f.gb) && (
                          <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                            {[f.term, f.gb ? (f.dir === 'dep' ? `闸口 ${f.gb}` : `转盘 ${f.gb}`) : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-slate-800">{f.operated} 班</div>
                        <div className={`text-[11px] ${f.cancelled > 0 ? 'text-rose-600 font-medium' : 'text-slate-400'}`}>
                          {f.cancelled > 0 ? `取消 ${f.cancelled} (${f.cancelRate}%)` : '无取消'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}>
                            {rate}%
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {dCount}/{f.operated}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${tone.bar}`}
                            style={{ width: `${Math.min(100, rate)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className={`font-semibold ${f.avgDelay >= 15 ? 'text-orange-600' : 'text-slate-800'}`}>
                          {formatMinutesShort(f.avgDelay)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          P90 {formatMinutesShort(f.p90Delay)}
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <div className="flex items-center gap-[2px]">
                          {f.strip30.split('').map((ch, i) => (
                            <span
                              key={i}
                              title={`${data.meta.dates[data.meta.dates.length - f.strip30.length + i] || ''}: ${stripCellLabel(ch)}`}
                              className={`h-4 w-[4px] sm:w-[5px] rounded-[1px] ${stripCellColor(ch)}`}
                            />
                          ))}
                        </div>
                        <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                          <span>30天前</span>
                          <span>最近</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-slate-200/70 bg-slate-50/50 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              第 <strong>{safePage}</strong> / {totalPages} 页 · 显示{' '}
              {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} 条
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                上一页
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                下一页
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
