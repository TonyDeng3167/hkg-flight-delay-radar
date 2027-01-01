import { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  PlaneTakeoff,
  PlaneLanding,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import type { FlightSummary, SummaryData, Threshold, ViewDirection } from '../types';
import { getAirportName } from '../data/airports';
import { getAirlineName } from '../data/airlines';
import {
  DOW_SHORT,
  formatMinutesShort,
  formatShortDate,
  getDelayCount,
  getRate,
  mergeDailyStats,
  rateTone,
} from '../utils/format';

interface OverviewTabProps {
  data: SummaryData;
  direction: ViewDirection;
  threshold: Threshold;
  onSelectFlight: (flight: FlightSummary) => void;
  onViewAllFlights: (dir?: ViewDirection) => void;
  onViewRoute: (code: string) => void;
}

function getBarColor(rate: number, threshold: Threshold): string {
  const high = threshold === 60 ? 20 : threshold === 30 ? 28 : 38;
  const med = threshold === 60 ? 10 : threshold === 30 ? 18 : 25;
  const mild = threshold === 60 ? 5 : threshold === 30 ? 10 : 18;
  if (rate >= high) return '#e11d48';
  if (rate >= med) return '#f97316';
  if (rate >= mild) return '#f59e0b';
  return '#10b981';
}

export function OverviewTab({
  data,
  direction,
  threshold,
  onSelectFlight,
  onViewAllFlights,
  onViewRoute,
}: OverviewTabProps) {
  const overall = data.overall[direction];
  const currentRate = getRate(overall, threshold);
  const currentDelayCount = getDelayCount(overall, threshold);
  const onTimeRate = Math.round((100 - currentRate) * 10) / 10;

  // Merge daily / hourly / dow when viewing 'all'
  const dailyData = useMemo(() => {
    return data.meta.dates.map((date, idx) => {
      const dep = data.dep.daily[idx];
      const arr = data.arr.daily[idx];
      const stat =
        direction === 'dep' ? dep : direction === 'arr' ? arr : mergeDailyStats(dep, arr);
      return {
        date,
        label: formatShortDate(date),
        dow: dep.dow,
        rate: getRate(stat, threshold),
        depRate: getRate(dep, threshold),
        arrRate: getRate(arr, threshold),
        operated: stat.operated,
        cancelled: stat.cancelled,
        delayed: getDelayCount(stat, threshold),
        avgDelay: stat.avgDelay,
      };
    });
  }, [data, direction, threshold]);

  const peakDay = useMemo(() => {
    return dailyData.reduce((best, cur) => (cur.rate > best.rate ? cur : best), dailyData[0]);
  }, [dailyData]);

  const hourlyData = useMemo(() => {
    return Array.from({ length: 24 }, (_, h) => {
      const dep = data.dep.hourly[h];
      const arr = data.arr.hourly[h];
      const stat =
        direction === 'dep' ? dep : direction === 'arr' ? arr : mergeDailyStats(dep, arr);
      return {
        hour: `${String(h).padStart(2, '0')}:00`,
        shortHour: `${h}`,
        rate: getRate(stat, threshold),
        operated: stat.operated,
        avgLate15: stat.avgLate15,
      };
    });
  }, [data, direction, threshold]);

  const dowData = useMemo(() => {
    // Reorder Mon (1) .. Sun (0)
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order.map((dowIdx) => {
      const dep = data.dep.dow[dowIdx];
      const arr = data.arr.dow[dowIdx];
      const stat =
        direction === 'dep' ? dep : direction === 'arr' ? arr : mergeDailyStats(dep, arr);
      return {
        label: `周${DOW_SHORT[dowIdx]}`,
        rate: getRate(stat, threshold),
        operated: stat.operated,
        avgLate15: stat.avgLate15,
      };
    });
  }, [data, direction, threshold]);

  const topDepFlights = useMemo(() => {
    return [...data.dep.flights]
      .filter((f) => f.operated >= 20)
      .sort((a, b) => getRate(b, threshold) - getRate(a, threshold) || b.operated - a.operated)
      .slice(0, 6);
  }, [data.dep.flights, threshold]);

  const topArrFlights = useMemo(() => {
    return [...data.arr.flights]
      .filter((f) => f.operated >= 20)
      .sort((a, b) => getRate(b, threshold) - getRate(a, threshold) || b.operated - a.operated)
      .slice(0, 6);
  }, [data.arr.flights, threshold]);

  const topRoutes = useMemo(() => {
    const map = new Map<string, { code: string; stat: typeof data.dep.routes[0] }>();
    const push = (list: typeof data.dep.routes) => {
      for (const r of list) {
        if (!map.has(r.code)) {
          map.set(r.code, { code: r.code, stat: { ...r } });
        } else {
          const prev = map.get(r.code)!;
          prev.stat = { ...prev.stat, ...mergeDailyStats(prev.stat, r) };
        }
      }
    };
    if (direction === 'dep' || direction === 'all') push(data.dep.routes);
    if (direction === 'arr' || direction === 'all') push(data.arr.routes);
    return [...map.values()]
      .filter((x) => x.stat.operated >= 90)
      .map((x) => ({
        code: x.code,
        name: getAirportName(x.code),
        rate: getRate(x.stat, threshold),
        operated: x.stat.operated,
        avgLate15: x.stat.avgLate15,
      }))
      .sort((a, b) => b.rate - a.rate)
      .slice(0, 8);
  }, [data, direction, threshold]);

  const tone = rateTone(currentRate, threshold);
  const directionText =
    direction === 'dep' ? '香港出发' : direction === 'arr' ? '抵达香港' : '往返香港';

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Delay Rate */}
        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {directionText} · 延误 ≥{threshold}分概率
            </span>
            <span className={`inline-flex items-center justify-center rounded-lg p-2 ${tone.bg} ${tone.text}`}>
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-3xl font-bold tracking-tight tabular-nums ${tone.text}`}>
              {currentRate}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {currentDelayCount.toLocaleString()} 班
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>出发 {getRate(data.overall.dep, threshold)}%</span>
            <span className="text-slate-300">|</span>
            <span>抵达 {getRate(data.overall.arr, threshold)}%</span>
          </div>
        </div>

        {/* Card 2: OTP Rate */}
        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">准点率 (&lt;{threshold}分钟)</span>
            <span className="inline-flex items-center justify-center rounded-lg p-2 bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {onTimeRate}%
            </span>
            <span className="text-xs text-emerald-600 font-medium tabular-nums">
              提前≥5分 {Math.round((overall.early5 / (overall.operated || 1)) * 100)}%
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>有效执飞 {overall.operated.toLocaleString()} 班</span>
            <span>覆盖 {data.meta.daysCount} 天</span>
          </div>
        </div>

        {/* Card 3: Avg Delay */}
        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">延误航班平均晚点</span>
            <span className="inline-flex items-center justify-center rounded-lg p-2 bg-sky-50 text-sky-700">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {overall.avgLate15}
            </span>
            <span className="text-sm font-medium text-slate-500">分钟</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>全量均值 {overall.avgDelay >= 0 ? `+${overall.avgDelay}` : overall.avgDelay} 分</span>
            <span>最长 {formatMinutesShort(overall.maxDelay)}</span>
          </div>
        </div>

        {/* Card 4: Cancelled */}
        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">取消率与总记录</span>
            <span className="inline-flex items-center justify-center rounded-lg p-2 bg-slate-100 text-slate-700">
              <XCircle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {overall.cancelRate}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {overall.cancelled.toLocaleString()} 班取消
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>出发取消 {data.overall.dep.cancelled} 班</span>
            <span>抵达取消 {data.overall.arr.cancelled} 班</span>
          </div>
        </div>
      </section>

      {/* Top High-Delay Flights Preview (Departures & Arrivals) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <FlightPreviewCard
          title="高延误率 · 香港出发 Top 6"
          subtitle="执飞 ≥20 班，点击查看 91 天延误日历"
          icon="dep"
          flights={topDepFlights}
          threshold={threshold}
          onSelectFlight={onSelectFlight}
          onViewAll={() => onViewAllFlights('dep')}
        />
        <FlightPreviewCard
          title="高延误率 · 抵达香港 Top 6"
          subtitle="执飞 ≥20 班，点击查看 91 天延误日历"
          icon="arr"
          flights={topArrFlights}
          threshold={threshold}
          onSelectFlight={onSelectFlight}
          onViewAll={() => onViewAllFlights('arr')}
        />
      </section>

      {/* 91-Day Daily Trend */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-sky-600" />
              <h2 className="text-base font-bold text-slate-900">
                过去 3 个月每日延误频率走势（{directionText}）
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              延误标准：实际起降/到达登机口较计划延误 ≥{threshold} 分钟；虚线为区间均值 {currentRate}%
            </p>
          </div>
          {peakDay && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-medium text-rose-700 self-start sm:self-auto tabular-nums">
              <span>峰值日：{peakDay.date}</span>
              <span className="font-bold">{peakDay.rate}%</span>
            </div>
          )}
        </div>
        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="delayGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
                interval={Math.max(4, Math.floor(dailyData.length / 10))}
              />
              <YAxis
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
                domain={[0, (max: number) => Math.max(30, Math.ceil(max / 10) * 10)]}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as typeof dailyData[0];
                  return (
                    <div className="rounded-xl bg-slate-900/95 text-white px-3.5 py-2.5 text-xs shadow-xl border border-slate-700/80 space-y-1">
                      <div className="font-semibold text-slate-100">
                        {p.date}（周{DOW_SHORT[p.dow]}）
                      </div>
                      <div className="flex justify-between gap-4 tabular-nums">
                        <span className="text-slate-300">延误 ≥{threshold}分概率</span>
                        <span className="font-bold text-sky-300">{p.rate}%</span>
                      </div>
                      <div className="flex justify-between gap-4 tabular-nums">
                        <span className="text-slate-300">延误 / 执飞</span>
                        <span>
                          {p.delayed} / {p.operated} 班
                        </span>
                      </div>
                      {direction === 'all' && (
                        <div className="flex justify-between gap-4 tabular-nums text-[11px] text-slate-400">
                          <span>出发 {p.depRate}%</span>
                          <span>抵达 {p.arrRate}%</span>
                        </div>
                      )}
                      {p.cancelled > 0 && (
                        <div className="flex justify-between gap-4 tabular-nums text-rose-300">
                          <span>取消班次</span>
                          <span>{p.cancelled} 班</span>
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <ReferenceLine
                y={currentRate}
                stroke="#f97316"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              <Area
                type="monotone"
                dataKey="rate"
                stroke="#0284c7"
                strokeWidth={2}
                fill="url(#delayGrad)"
                activeDot={{ r: 5, fill: '#0284c7', stroke: '#fff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Hourly + Day-of-Week Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">24 小时时段延误频率</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            按香港时间计划时刻统计，颜色越深表示该时段延误概率越高
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyData} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="shortHour"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.14)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as typeof hourlyData[0];
                    return (
                      <div className="rounded-xl bg-slate-900/95 text-white px-3 py-2 text-xs shadow-lg space-y-1">
                        <div className="font-semibold">{p.hour} 时段</div>
                        <div className="tabular-nums">延误概率：<span className="font-bold text-amber-300">{p.rate}%</span></div>
                        <div className="tabular-nums text-slate-300">执飞样本：{p.operated.toLocaleString()} 班</div>
                        <div className="tabular-nums text-slate-300">延误均值：{p.avgLate15} 分钟</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="rate" radius={[4, 4, 0, 0]} maxBarSize={26}>
                  {hourlyData.map((entry, idx) => (
                    <Cell key={idx} fill={getBarColor(entry.rate, threshold)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">星期延误规律</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">对比周一至周日的平均延误概率</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dowData} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.14)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as typeof dowData[0];
                    return (
                      <div className="rounded-xl bg-slate-900/95 text-white px-3 py-2 text-xs shadow-lg space-y-1">
                        <div className="font-semibold">{p.label}</div>
                        <div className="tabular-nums">延误概率：<span className="font-bold text-sky-300">{p.rate}%</span></div>
                        <div className="tabular-nums text-slate-300">执飞样本：{p.operated.toLocaleString()} 班</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="rate" radius={[5, 5, 0, 0]} maxBarSize={32} fill="#0b2545">
                  {dowData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.rate >= currentRate + 1.5 ? '#e11d48' : entry.rate >= currentRate ? '#0284c7' : '#0f766e'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Top Delayed Routes Card */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {directionText}延误率最高的航线（执飞 ≥90 班）
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">点击任意航线卡片，查看该机场档案、航司对比与航班明细</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {topRoutes.map((r, i) => {
            const rt = rateTone(r.rate, threshold);
            return (
              <button
                key={r.code}
                onClick={() => onViewRoute(r.code)}
                className="group text-left rounded-xl border border-slate-200/80 p-3.5 hover:border-sky-300 hover:bg-sky-50/40 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400 tabular-nums">#{i + 1}</span>
                  <span className={`text-sm font-bold tabular-nums ${rt.text}`}>{r.rate}%</span>
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-semibold text-sm text-slate-900 group-hover:text-sky-700 transition">
                    {r.name}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">{r.code}</span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${rt.bar}`}
                    style={{ width: `${Math.min(100, r.rate)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{r.operated} 班</span>
                  <span>延误均 {r.avgLate15}m</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function FlightPreviewCard({
  title,
  subtitle,
  icon,
  flights,
  threshold,
  onSelectFlight,
  onViewAll,
}: {
  title: string;
  subtitle: string;
  icon: 'dep' | 'arr';
  flights: FlightSummary[];
  threshold: Threshold;
  onSelectFlight: (f: FlightSummary) => void;
  onViewAll: () => void;
}) {
  const Icon = icon === 'dep' ? PlaneTakeoff : PlaneLanding;
  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${icon === 'dep' ? 'bg-sky-50 text-sky-700' : 'bg-indigo-50 text-indigo-700'}`}>
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            <p className="text-[11px] text-slate-500">{subtitle}</p>
          </div>
        </div>
        <button
          onClick={onViewAll}
          className="inline-flex items-center gap-0.5 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer shrink-0"
        >
          查看全部
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="divide-y divide-slate-100">
        {flights.map((f, idx) => {
          const r = getRate(f, threshold);
          const cnt = getDelayCount(f, threshold);
          const t = rateTone(r, threshold);
          return (
            <button
              key={f.id}
              onClick={() => onSelectFlight(f)}
              className="w-full px-5 py-3 flex items-center gap-3 text-left hover:bg-slate-50/90 transition cursor-pointer"
            >
              <span className="w-5 text-xs font-bold text-slate-400 tabular-nums">{idx + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-semibold text-sm text-slate-900">{f.no}</span>
                  <span className="text-xs text-slate-600 truncate">
                    {icon === 'dep' ? '→' : '←'} {getAirportName(f.route)}
                    <span className="ml-1 font-mono text-[11px] text-slate-400">{f.route}</span>
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                  <span>{getAirlineName(f.airline)}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono tabular-nums">{f.schedTime}</span>
                  <span className="text-slate-300">·</span>
                  <span className="tabular-nums">
                    {cnt}/{f.operated} 班
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums border ${t.bg} ${t.text} ${t.border}`}>
                  {r}%
                </span>
                <div className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                  均 {f.avgDelay >= 0 ? `+${f.avgDelay}` : f.avgDelay}m
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
