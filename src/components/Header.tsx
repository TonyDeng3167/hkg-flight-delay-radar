import {
  PlaneTakeoff,
  PlaneLanding,
  ArrowLeftRight,
  Search,
  BarChart3,
  ListOrdered,
  MapPin,
  Info,
  Radar,
  Globe2,
} from 'lucide-react';
import type { SummaryData, TabId, Threshold, ViewDirection } from '../types';

interface HeaderProps {
  meta: SummaryData['meta'];
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  direction: ViewDirection;
  onDirectionChange: (dir: ViewDirection) => void;
  threshold: Threshold;
  onThresholdChange: (t: Threshold) => void;
  quickQuery: string;
  onQuickQueryChange: (q: string) => void;
  onQuickSearchSubmit: () => void;
}

const TABS: { id: TabId; label: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: '数据总览', icon: BarChart3 },
  { id: 'map', label: '航线地图', icon: Globe2 },
  { id: 'flights', label: '高延误航班', icon: ListOrdered },
  { id: 'routes', label: '航线与航司', icon: MapPin },
  { id: 'about', label: '开放数据说明', icon: Info },
];

export function Header({
  meta,
  activeTab,
  onTabChange,
  direction,
  onDirectionChange,
  threshold,
  onThresholdChange,
  quickQuery,
  onQuickQueryChange,
  onQuickSearchSubmit,
}: HeaderProps) {
  return (
    <>
      {/* Top Navy Aviation Banner */}
      <header className="bg-[#0b2545] text-white aviation-grid border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            {/* Brand */}
            <div className="flex items-start gap-3.5">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300 shadow-inner">
                <Radar className="h-6 w-6" />
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0b2545]" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                    香港航班延误雷达
                  </h1>
                  <span className="inline-flex items-center rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-medium text-sky-200 border border-sky-400/25">
                    HKG · 免费开放数据项目
                  </span>
                </div>
                <p className="mt-1 text-xs sm:text-sm text-slate-300/90">
                  统计区间：
                  <span className="font-mono text-slate-100">{meta.dateStart}</span> 至{' '}
                  <span className="font-mono text-slate-100">{meta.dateEnd}</span>（共{' '}
                  <span className="font-semibold text-white tabular-nums">{meta.daysCount}</span> 天 ·{' '}
                  <span className="font-semibold text-white tabular-nums">
                    {meta.totalRecords.toLocaleString()}
                  </span>{' '}
                  架次真实客运航班）
                </p>
              </div>
            </div>

            {/* Quick Search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onQuickSearchSubmit();
              }}
              className="relative w-full md:w-72"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => onQuickQueryChange(e.target.value)}
                placeholder="搜航班号 / 城市 / 航司 (如 CX506)"
                className="w-full rounded-lg bg-white/10 border border-white/15 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:bg-white/15 transition"
              />
            </form>
          </div>

          {/* Primary Nav Tabs */}
          <nav className="mt-5 flex items-center gap-1 overflow-x-auto pb-0.5 -mx-1 px-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-white text-[#0b2545] shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Sticky Filter Control Bar (hidden on About tab) */}
      {activeTab !== 'about' && (
        <div className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/90 shadow-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {/* Direction Toggle */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 hidden sm:inline">航向</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                {(
                  [
                    { id: 'all', label: '往返 HKG', icon: ArrowLeftRight },
                    { id: 'dep', label: '香港出发', icon: PlaneTakeoff },
                    { id: 'arr', label: '抵达香港', icon: PlaneLanding },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = direction === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onDirectionChange(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-[#0b2545] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Delay Threshold Toggle */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 hidden sm:inline">延误标准</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                {([15, 30, 60] as Threshold[]).map((t) => {
                  const active = threshold === t;
                  return (
                    <button
                      key={t}
                      onClick={() => onThresholdChange(t)}
                      className={`rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition tabular-nums cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ≥ {t} 分钟
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
