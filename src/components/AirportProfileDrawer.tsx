import { useEffect, useMemo } from 'react';
import {
  X,
  Compass,
  Clock,
  Mountain,
  PlaneTakeoff,
  PlaneLanding,
  ArrowRight,
  Building2,
  MapPin,
} from 'lucide-react';
import type { FlightSummary, SummaryData, Threshold, ViewDirection } from '../types';
import { getAirportName, getAirportRegion } from '../data/airports';
import { formatLocalTime, formatUtcOffset, getAirportProfile } from '../data/airportProfiles';
import { getAirlineName } from '../data/airlines';
import { formatMinutesShort, getRate, mergeDailyStats, rateTone } from '../utils/format';

interface AirportProfileDrawerProps {
  airportCode: string | null;
  summary: SummaryData;
  direction: ViewDirection;
  threshold: Threshold;
  onClose: () => void;
  onSelectFlight: (flight: FlightSummary) => void;
  onViewAllRouteFlights: (code: string) => void;
}

export function AirportProfileDrawer({
  airportCode,
  summary,
  direction,
  threshold,
  onClose,
  onSelectFlight,
  onViewAllRouteFlights,
}: AirportProfileDrawerProps) {
  useEffect(() => {
    if (!airportCode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [airportCode, onClose]);

  const data = useMemo(() => {
    if (!airportCode) return null;
    const profile = getAirportProfile(airportCode);
    const depStat = summary.dep.routes.find((r) => r.code === airportCode);
    const arrStat = summary.arr.routes.find((r) => r.code === airportCode);
    const activeStat =
      direction === 'dep'
        ? depStat
        : direction === 'arr'
          ? arrStat
          : depStat && arrStat
            ? mergeDailyStats(depStat, arrStat)
            : depStat || arrStat;

    const depFlights = summary.dep.flights.filter((f) => f.route === airportCode);
    const arrFlights = summary.arr.flights.filter((f) => f.route === airportCode);
    const routeFlights =
      direction === 'dep'
        ? depFlights
        : direction === 'arr'
          ? arrFlights
          : [...depFlights, ...arrFlights];

    // Airline comparison on this route
    const airlineMap = new Map<
      string,
      { code: string; operated: number; cancelled: number; d15: number; d30: number; d60: number; sumDelay: number; flightCount: number }
    >();
    for (const f of routeFlights) {
      if (!airlineMap.has(f.airline)) {
        airlineMap.set(f.airline, {
          code: f.airline,
          operated: 0,
          cancelled: 0,
          d15: 0,
          d30: 0,
          d60: 0,
          sumDelay: 0,
          flightCount: 0,
        });
      }
      const a = airlineMap.get(f.airline)!;
      a.operated += f.operated;
      a.cancelled += f.cancelled;
      a.d15 += f.d15;
      a.d30 += f.d30;
      a.d60 += f.d60;
      a.sumDelay += f.avgDelay * f.operated;
      a.flightCount++;
    }

    const airlines = [...airlineMap.values()]
      .filter((a) => a.operated >= 5)
      .map((a) => {
        const denom = a.operated || 1;
        const rate15 = Math.round((a.d15 / denom) * 1000) / 10;
        const rate30 = Math.round((a.d30 / denom) * 1000) / 10;
        const rate60 = Math.round((a.d60 / denom) * 1000) / 10;
        return {
          ...a,
          rate15,
          rate30,
          rate60,
          rate: threshold === 60 ? rate60 : threshold === 30 ? rate30 : rate15,
          avgDelay: Math.round((a.sumDelay / denom) * 10) / 10,
        };
      })
      .sort((a, b) => a.rate - b.rate || b.operated - a.operated);

    // Best vs worst flight (operated >= 10)
    const reliable = routeFlights.filter((f) => f.operated >= 10);
    const flightsSorted = [...routeFlights].sort(
      (a, b) => getRate(b, threshold) - getRate(a, threshold) || b.operated - a.operated,
    );
    const bestFlight = reliable.length
      ? [...reliable].sort((a, b) => getRate(a, threshold) - getRate(b, threshold) || a.avgDelay - b.avgDelay)[0]
      : null;

    return {
      profile,
      depStat,
      arrStat,
      activeStat,
      airlines,
      flightsSorted,
      bestFlight,
    };
  }, [airportCode, summary, direction, threshold]);

  if (!airportCode || !data) return null;

  const { profile, depStat, arrStat, activeStat, airlines, flightsSorted, bestFlight } = data;
  const activeRate = activeStat ? getRate(activeStat, threshold) : 0;
  const tone = rateTone(activeRate, threshold);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <aside className="relative w-full max-w-2xl bg-[#f8fafc] h-full shadow-2xl border-l border-slate-200 flex flex-col animate-slide-in-right overflow-hidden">
        {/* Header */}
        <div className="bg-[#0b2545] text-white px-5 sm:px-6 py-4 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/25 border border-sky-400/30 px-2 py-0.5 font-mono text-xs font-bold text-sky-200">
                {airportCode}
                {profile?.icao && <span className="text-sky-300/80">/ {profile.icao}</span>}
              </span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-slate-200">
                {profile?.countryZh || getAirportRegion(airportCode)}
              </span>
              {profile?.city && (
                <span className="text-xs text-slate-300">{profile.city}</span>
              )}
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
              {getAirportName(airportCode)}
            </h2>
            {profile?.fullName && (
              <p className="mt-0.5 text-xs text-slate-300 truncate">{profile.fullName}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer shrink-0"
            aria-label="关闭机场档案"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Airport Archive Facts */}
          {profile && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FactCard
                icon={Compass}
                label="距香港直线距离"
                value={profile.distKm > 0 ? `${profile.distKm.toLocaleString()} km` : '本场'}
                sub={`${profile.lat.toFixed(2)}°, ${profile.lon.toFixed(2)}°`}
              />
              <FactCard
                icon={Clock}
                label="当地时间"
                value={formatLocalTime(profile.tz)}
                sub={formatUtcOffset(profile.tz)}
              />
              <FactCard
                icon={Mountain}
                label="机场海拔"
                value={profile.elevM !== null ? `${profile.elevM} m` : '未知'}
                sub="MSL 平均海平面"
              />
              <FactCard
                icon={MapPin}
                label="所属区域"
                value={getAirportRegion(airportCode)}
                sub={profile.countryZh}
              />
            </div>
          )}

          {/* Route Delay Summary (DEP vs ARR) */}
          {activeStat && (
            <div className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-900">
                  香港 ↔ {getAirportName(airportCode)} 延误统计
                </h3>
                <span className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-bold tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}>
                  当前视图 ≥{threshold}分：{activeRate}%
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DirectionCard
                  title="香港出发 → 该机场"
                  icon="dep"
                  stat={depStat}
                  threshold={threshold}
                />
                <DirectionCard
                  title="该机场 → 抵达香港"
                  icon="arr"
                  stat={arrStat}
                  threshold={threshold}
                />
              </div>
              {bestFlight && (
                <button
                  onClick={() => onSelectFlight(bestFlight)}
                  className="mt-3 w-full rounded-xl bg-emerald-50 border border-emerald-200/80 px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-emerald-100/60 transition cursor-pointer"
                >
                  <div className="text-xs text-emerald-900">
                    <span className="font-semibold">最准点推荐（执飞 ≥10 班）：</span>
                    <strong className="font-mono ml-1">{bestFlight.no}</strong>
                    <span className="ml-1.5 text-emerald-700 tabular-nums">
                      ({getAirlineName(bestFlight.airline)} · 计划 {bestFlight.schedTime} · 延误 ≥{threshold}分 {getRate(bestFlight, threshold)}%)
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700 shrink-0 ml-2">详情 →</span>
                </button>
              )}
            </div>
          )}

          {/* Airline Comparison on this Route */}
          {airlines.length > 0 && (
            <div className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <Building2 className="h-4 w-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  该航线航司准点对比（从准点率高到低）
                </h3>
              </div>
              <div className="space-y-2.5">
                {airlines.map((a) => {
                  const t = rateTone(a.rate, threshold);
                  return (
                    <div key={a.code} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-slate-800 truncate">
                            {getAirlineName(a.code)}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">{a.code}</span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {a.operated} 班
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="text-[11px] text-slate-500">
                            均 {formatMinutesShort(a.avgDelay)}
                          </span>
                          <span className={`font-bold ${t.text}`}>{a.rate}%</span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${t.bar}`}
                          style={{ width: `${Math.min(100, Math.max(2, a.rate))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Flights List */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                航线航班明细（共 {flightsSorted.length} 条）
              </h3>
              <button
                onClick={() => onViewAllRouteFlights(airportCode)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                在排行榜筛选
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {flightsSorted.slice(0, 20).map((f) => {
                const r = getRate(f, threshold);
                const t = rateTone(r, threshold);
                return (
                  <button
                    key={f.id}
                    onClick={() => onSelectFlight(f)}
                    className="w-full px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/90 transition cursor-pointer"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded ${
                          f.dir === 'dep' ? 'bg-sky-100 text-sky-700' : 'bg-indigo-100 text-indigo-700'
                        }`}
                      >
                        {f.dir === 'dep' ? (
                          <PlaneTakeoff className="h-3 w-3" />
                        ) : (
                          <PlaneLanding className="h-3 w-3" />
                        )}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">{f.no}</span>
                          <span className="text-xs text-slate-500">{getAirlineName(f.airline)}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          计划 {f.schedTime} · 执飞 {f.operated} 班
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-bold border ${t.bg} ${t.text} ${t.border}`}>
                        {r}%
                      </span>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        均 {formatMinutesShort(f.avgDelay)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function FactCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: typeof Compass;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-xl bg-white border border-slate-200/80 p-3 shadow-xs">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <Icon className="h-3.5 w-3.5 text-sky-600 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1.5 font-mono text-sm sm:text-base font-bold text-slate-900 tabular-nums truncate">
        {value}
      </div>
      <div className="mt-0.5 text-[10px] text-slate-400 font-mono truncate">{sub}</div>
    </div>
  );
}

function DirectionCard({
  title,
  icon,
  stat,
  threshold,
}: {
  title: string;
  icon: 'dep' | 'arr';
  stat: SummaryData['dep']['routes'][0] | undefined;
  threshold: Threshold;
}) {
  const Icon = icon === 'dep' ? PlaneTakeoff : PlaneLanding;
  if (!stat) {
    return (
      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 text-xs text-slate-400">
        <div className="flex items-center gap-1.5 font-medium">
          <Icon className="h-3.5 w-3.5" />
          {title}
        </div>
        <div className="mt-2">区间内暂无该方向航班</div>
      </div>
    );
  }
  const rate = getRate(stat, threshold);
  const t = rateTone(rate, threshold);
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
          <Icon className={`h-3.5 w-3.5 ${icon === 'dep' ? 'text-sky-600' : 'text-indigo-600'}`} />
          {title}
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-2 tabular-nums">
        <span className={`text-2xl font-bold ${t.text}`}>{rate}%</span>
        <span className="text-[11px] text-slate-500">延误 ≥{threshold}分</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
        <span>{stat.operated} 班</span>
        <span>≥60分 {stat.rate60}%</span>
        <span>取消 {stat.cancelRate}%</span>
        <span>均晚 {formatMinutesShort(stat.avgLate15)}</span>
      </div>
    </div>
  );
}
