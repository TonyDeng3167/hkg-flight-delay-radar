import { useMemo, useState } from 'react';
import { geoNaturalEarth1, geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldAtlas from 'world-atlas/countries-110m.json';
import { Globe2, Layers, ArrowRightLeft, Trophy } from 'lucide-react';
import type { StatsBucket, SummaryData, Threshold, ViewDirection } from '../types';
import { AIRPORTS, REGION_LABELS, getAirportName, type AirportInfo } from '../data/airports';
import { AIRPORT_PROFILES } from '../data/airportProfiles';
import { formatMinutesShort, getRate, mergeDailyStats, rateTone } from '../utils/format';

type PresetId = 'apac' | 'global' | 'eastasia' | 'sea';

interface MapTabProps {
  data: SummaryData;
  direction: ViewDirection;
  threshold: Threshold;
  onSelectAirport: (code: string) => void;
}

const CITY_GROUPS: { city: string; codes: [string, string]; note: string }[] = [
  { city: '上海', codes: ['PVG', 'SHA'], note: '浦东国际 vs 虹桥国际' },
  { city: '北京', codes: ['PEK', 'PKX'], note: '首都国际 vs 大兴国际' },
  { city: '东京', codes: ['HND', 'NRT'], note: '羽田国际 vs 成田国际' },
  { city: '曼谷', codes: ['BKK', 'DMK'], note: '素万那普 vs 廊曼国际' },
  { city: '成都', codes: ['TFU', 'CTU'], note: '天府国际 vs 双流国际' },
  { city: '吉隆坡', codes: ['KUL', 'SZB'], note: '吉隆坡国际 vs 梳邦机场' },
];

const WIDTH = 960;
const HEIGHT = 500;

function getColorHex(rate: number, threshold: Threshold): string {
  const high = threshold === 60 ? 25 : threshold === 30 ? 35 : 42;
  const med = threshold === 60 ? 12 : threshold === 30 ? 20 : 28;
  const mild = threshold === 60 ? 5 : threshold === 30 ? 10 : 18;
  if (rate >= high) return '#e11d48';
  if (rate >= med) return '#f97316';
  if (rate >= mild) return '#f59e0b';
  return '#10b981';
}

export function MapTab({ data, direction, threshold, onSelectAirport }: MapTabProps) {
  const [preset, setPreset] = useState<PresetId>('apac');
  const [minOps, setMinOps] = useState(20);
  const [regionFilter, setRegionFilter] = useState<'all' | AirportInfo['region']>('all');
  const [showArcs, setShowArcs] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const landFeatures = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
    return feature(topo, topo.objects.countries);
  }, []);

  // Aggregate per-airport stats for current direction
  const routeStatsMap = useMemo(() => {
    const map = new Map<string, StatsBucket & { depRate: number; arrRate: number }>();
    const depMap = new Map(data.dep.routes.map((r) => [r.code, r]));
    const arrMap = new Map(data.arr.routes.map((r) => [r.code, r]));
    const keys = new Set<string>([...depMap.keys(), ...arrMap.keys()]);

    for (const code of keys) {
      if (code === 'HKG') continue;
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
      map.set(code, {
        ...stat,
        depRate: d ? getRate(d, threshold) : 0,
        arrRate: a ? getRate(a, threshold) : 0,
      });
    }
    return map;
  }, [data, direction, threshold]);

  const airportsOnMap = useMemo(() => {
    const list = [];
    for (const [code, stat] of routeStatsMap.entries()) {
      const profile = AIRPORT_PROFILES[code];
      if (!profile) continue;
      if (stat.operated < minOps) continue;
      if (regionFilter !== 'all' && AIRPORTS[code]?.region !== regionFilter) continue;
      list.push({
        code,
        name: getAirportName(code),
        profile,
        stat,
        rate: getRate(stat, threshold),
      });
    }
    // Draw lower-volume first so high-volume sits cleanly on top
    return list.sort((a, b) => a.stat.operated - b.stat.operated);
  }, [routeStatsMap, minOps, regionFilter, threshold]);

  // Configure projection per zoom preset
  const { projection, pathGen } = useMemo(() => {
    let proj;
    if (preset === 'global') {
      proj = geoNaturalEarth1().rotate([-10, 0]).scale(170).translate([WIDTH / 2, HEIGHT / 2 + 10]);
    } else if (preset === 'eastasia') {
      proj = geoMercator().center([116, 31]).scale(760).translate([WIDTH / 2, HEIGHT / 2 + 10]);
    } else if (preset === 'sea') {
      proj = geoMercator().center([109, 12]).scale(700).translate([WIDTH / 2, HEIGHT / 2]);
    } else {
      // apac default
      proj = geoMercator().center([112, 16]).scale(300).translate([WIDTH / 2, HEIGHT / 2 + 30]);
    }
    return { projection: proj, pathGen: geoPath(proj) };
  }, [preset]);

  const hkgProfile = AIRPORT_PROFILES.HKG;
  const hkgCoord = projection([hkgProfile.lon, hkgProfile.lat]);

  const hoveredItem = useMemo(
    () => (hoveredCode ? airportsOnMap.find((a) => a.code === hoveredCode) || null : null),
    [hoveredCode, airportsOnMap],
  );

  // Label subset so map stays crisp and uncluttered
  const labeledCodes = useMemo(() => {
    const topByVol = [...airportsOnMap].sort((a, b) => b.stat.operated - a.stat.operated).slice(0, preset === 'global' ? 18 : 24);
    const set = new Set(topByVol.map((x) => x.code));
    if (hoveredCode) set.add(hoveredCode);
    return set;
  }, [airportsOnMap, preset, hoveredCode]);

  const directionText =
    direction === 'dep' ? '香港出发' : direction === 'arr' ? '抵达香港' : '往返香港';

  return (
    <div className="space-y-6">
      {/* Interactive Route Delay Map Card */}
      <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Controls Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-sky-600" />
              <h2 className="text-base font-bold text-slate-900">
                全球航线延误地图（{directionText}）
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              已标注 {airportsOnMap.length} 个通航机场（含 OurAirports 真实经纬度）· 圆点越大班次越多 · 点击任意城市查看详细机场档案
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Zoom Presets */}
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
              {(
                [
                  { id: 'apac', label: '亚太焦点' },
                  { id: 'eastasia', label: '中国及日韩' },
                  { id: 'sea', label: '东南亚' },
                  { id: 'global', label: '全球航线' },
                ] as { id: PresetId; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPreset(p.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    preset === p.id ? 'bg-[#0b2545] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Region */}
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value as 'all' | AirportInfo['region'])}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:outline-none"
            >
              <option value="all">全部区域</option>
              {(Object.entries(REGION_LABELS) as [AirportInfo['region'], string][]).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            {/* Min sample */}
            <select
              value={minOps}
              onChange={(e) => setMinOps(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:outline-none"
            >
              {[1, 20, 60, 90, 200].map((n) => (
                <option key={n} value={n}>
                  ≥{n} 班
                </option>
              ))}
            </select>

            {/* Toggles */}
            <button
              onClick={() => setShowArcs((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition ${
                showArcs
                  ? 'border-sky-300 bg-sky-50 text-sky-700'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              <Layers className="h-3 w-3" />
              航线
            </button>
            <button
              onClick={() => setShowLabels((v) => !v)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition ${
                showLabels
                  ? 'border-sky-300 bg-sky-50 text-sky-700'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              标签
            </button>
          </div>
        </div>

        {/* SVG Map Canvas */}
        <div className="relative bg-[#e8eff6] overflow-hidden">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="w-full h-auto block select-none"
            onMouseLeave={() => setHoveredCode(null)}
          >
            {/* Countries */}
            <g>
              {landFeatures.features.map((feat, i) => (
                <path
                  key={feat.id ?? i}
                  d={pathGen(feat) || ''}
                  fill="#ffffff"
                  stroke="#cbd5e1"
                  strokeWidth={0.6}
                />
              ))}
            </g>

            {/* Great-circle Route Arcs */}
            {showArcs && (
              <g>
                {airportsOnMap.map((item) => {
                  const line = {
                    type: 'LineString' as const,
                    coordinates: [
                      [hkgProfile.lon, hkgProfile.lat],
                      [item.profile.lon, item.profile.lat],
                    ],
                  };
                  const isHovered = hoveredCode === item.code;
                  const dimmed = hoveredCode !== null && !isHovered;
                  const color = getColorHex(item.rate, threshold);
                  return (
                    <path
                      key={item.code}
                      d={pathGen(line) || ''}
                      fill="none"
                      stroke={color}
                      strokeWidth={isHovered ? 2.6 : Math.min(2, 0.55 + item.stat.operated / 900)}
                      strokeOpacity={isHovered ? 0.95 : dimmed ? 0.08 : 0.38}
                      strokeLinecap="round"
                      className="transition-opacity duration-150 pointer-events-none"
                    />
                  );
                })}
              </g>
            )}

            {/* Airport Nodes */}
            <g>
              {airportsOnMap.map((item) => {
                const pt = projection([item.profile.lon, item.profile.lat]);
                if (!pt) return null;
                const [x, y] = pt;
                if (x < -20 || x > WIDTH + 20 || y < -20 || y > HEIGHT + 20) return null;
                const r = Math.min(11, Math.max(3.5, 2.5 + Math.sqrt(item.stat.operated) * 0.16));
                const color = getColorHex(item.rate, threshold);
                const isHovered = hoveredCode === item.code;
                const dimmed = hoveredCode !== null && !isHovered;
                return (
                  <g
                    key={item.code}
                    transform={`translate(${x}, ${y})`}
                    onMouseEnter={() => setHoveredCode(item.code)}
                    onClick={() => onSelectAirport(item.code)}
                    className="cursor-pointer"
                    opacity={dimmed ? 0.35 : 1}
                  >
                    {isHovered && (
                      <circle r={r + 5} fill={color} fillOpacity={0.22} />
                    )}
                    <circle
                      r={isHovered ? r + 1.5 : r}
                      fill={color}
                      stroke="#ffffff"
                      strokeWidth={isHovered ? 2 : 1.1}
                    />
                    {showLabels && labeledCodes.has(item.code) && (
                      <text
                        x={r + 4}
                        y={3.5}
                        fontSize={isHovered ? 11.5 : 9.5}
                        fontWeight={isHovered ? 700 : 600}
                        fill="#0f172a"
                        stroke="#ffffff"
                        strokeWidth={2.6}
                        paintOrder="stroke"
                        className="pointer-events-none"
                      >
                        {isHovered ? `${item.name} ${item.rate}%` : item.code}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* HKG Hub Marker */}
              {hkgCoord && (
                <g transform={`translate(${hkgCoord[0]}, ${hkgCoord[1]})`} className="pointer-events-none">
                  <circle r={11} fill="#0b2545" fillOpacity={0.2} />
                  <circle r={6} fill="#0b2545" stroke="#ffffff" strokeWidth={2} />
                  <text
                    x={-10}
                    y={-10}
                    textAnchor="end"
                    fontSize={11}
                    fontWeight={800}
                    fill="#0b2545"
                    stroke="#ffffff"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    香港 HKG
                  </text>
                </g>
              )}
            </g>
          </svg>

          {/* Hover Tooltip Overlay */}
          {hoveredItem && (
            <div className="pointer-events-none absolute top-3 right-3 w-64 rounded-xl bg-slate-900/94 text-white p-3.5 shadow-xl border border-slate-700/80 text-xs space-y-1.5 backdrop-blur-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-white">{hoveredItem.name}</div>
                  <div className="text-[11px] text-slate-300 font-mono">
                    {hoveredItem.code} / {hoveredItem.profile.icao} · {hoveredItem.profile.countryZh}
                  </div>
                </div>
                <span
                  className="rounded-md px-2 py-0.5 font-bold tabular-nums text-[11px]"
                  style={{ backgroundColor: getColorHex(hoveredItem.rate, threshold) }}
                >
                  {hoveredItem.rate}%
                </span>
              </div>
              <div className="pt-1.5 border-t border-slate-700/80 grid grid-cols-2 gap-y-1 gap-x-2 text-[11px] tabular-nums">
                <span className="text-slate-400">距离香港</span>
                <span className="text-right font-mono">{hoveredItem.profile.distKm.toLocaleString()} km</span>
                <span className="text-slate-400">执飞班次</span>
                <span className="text-right">{hoveredItem.stat.operated.toLocaleString()} 班</span>
                <span className="text-slate-400">出发 / 抵达</span>
                <span className="text-right">
                  {hoveredItem.stat.depRate}% / {hoveredItem.stat.arrRate}%
                </span>
                <span className="text-slate-400">延误均值</span>
                <span className="text-right">{formatMinutesShort(hoveredItem.stat.avgLate15)}</span>
                <span className="text-slate-400">取消率</span>
                <span className="text-right">{hoveredItem.stat.cancelRate}%</span>
              </div>
              <div className="text-[10px] text-sky-300 pt-1">点击圆点查看完整机场档案与航司对比 →</div>
            </div>
          )}

          {/* Legend */}
          <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2.5 rounded-lg bg-white/92 backdrop-blur-sm border border-slate-200/80 px-3 py-1.5 text-[11px] text-slate-600 shadow-xs">
            <span className="font-semibold text-slate-700">延误 ≥{threshold}分：</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />低</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />中</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-orange-500" />偏高</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-600" />极高</span>
          </div>
        </div>
      </section>

      {/* Multi-Airport Same-City Comparison */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-4 w-4 text-sky-600" />
          <h2 className="text-base font-bold text-slate-900">同城多机场准点率对比（{directionText}）</h2>
        </div>
        <p className="text-xs text-slate-500 -mt-1.5">
          飞同一城市有多个机场可选时，看哪座机场往返香港更准点（点击任意机场卡片打开详细档案）
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CITY_GROUPS.map((group) => {
            const [c1, c2] = group.codes;
            const s1 = routeStatsMap.get(c1);
            const s2 = routeStatsMap.get(c2);
            if (!s1 || !s2) return null;
            const r1 = getRate(s1, threshold);
            const r2 = getRate(s2, threshold);
            const winner = r1 < r2 ? c1 : r2 < r1 ? c2 : null;
            const diff = Math.round(Math.abs(r1 - r2) * 10) / 10;

            return (
              <div
                key={group.city}
                className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900">{group.city}</h3>
                    <p className="text-[11px] text-slate-500">{group.note}</p>
                  </div>
                  {winner && diff > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                      <Trophy className="h-3 w-3" />
                      {winner} 低 {diff}%
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  {[
                    { code: c1, stat: s1, rate: r1 },
                    { code: c2, stat: s2, rate: r2 },
                  ].map((entry) => {
                    const t = rateTone(entry.rate, threshold);
                    const isWin = winner === entry.code;
                    return (
                      <button
                        key={entry.code}
                        onClick={() => onSelectAirport(entry.code)}
                        className={`w-full text-left rounded-xl p-2.5 border transition cursor-pointer ${
                          isWin
                            ? 'border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50'
                            : 'border-slate-200/70 bg-slate-50/50 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              {getAirportName(entry.code)}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">{entry.code}</span>
                          </div>
                          <span className={`font-bold text-sm tabular-nums ${t.text}`}>
                            {entry.rate}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-white overflow-hidden border border-slate-200/50">
                          <div
                            className={`h-full rounded-full ${t.bar}`}
                            style={{ width: `${Math.min(100, Math.max(3, entry.rate))}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                          <span>{entry.stat.operated} 班 · 取消 {entry.stat.cancelRate}%</span>
                          <span>均晚 {formatMinutesShort(entry.stat.avgLate15)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
