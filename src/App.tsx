import { useEffect, useState, useCallback, useRef } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import type {
  FlightSummary,
  FlightsDetailPayload,
  SummaryData,
  TabId,
  Threshold,
  ViewDirection,
} from './types';
import { Header } from './components/Header';
import { OverviewTab } from './components/OverviewTab';
import { MapTab } from './components/MapTab';
import { FlightsTab } from './components/FlightsTab';
import { RoutesTab } from './components/RoutesTab';
import { AboutTab } from './components/AboutTab';
import { FlightDetailDrawer } from './components/FlightDetailDrawer';
import { AirportProfileDrawer } from './components/AirportProfileDrawer';

export default function App() {
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [direction, setDirection] = useState<ViewDirection>('all');
  const [threshold, setThreshold] = useState<Threshold>(15);

  // Shared filters for Flights tab
  const [searchQuery, setSearchQuery] = useState('');
  const [routeFilter, setRouteFilter] = useState('');
  const [airlineFilter, setAirlineFilter] = useState('');

  // Drawer + lazy-loaded detail cache
  const [selectedFlight, setSelectedFlight] = useState<FlightSummary | null>(null);
  const [selectedAirport, setSelectedAirport] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<FlightsDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestedRef = useRef(false);

  useEffect(() => {
    fetch('./data/summary.json')
      .then((res) => {
        if (!res.ok) throw new Error(`加载汇总数据失败 (HTTP ${res.status})`);
        return res.json() as Promise<SummaryData>;
      })
      .then((json) => setSummary(json))
      .catch((err: Error) => setError(err.message));
  }, []);

  const ensureDetailLoaded = useCallback(() => {
    if (detailCache || detailRequestedRef.current) return;
    detailRequestedRef.current = true;
    setDetailLoading(true);
    fetch('./data/flights-detail.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<FlightsDetailPayload>;
      })
      .then((json) => setDetailCache(json))
      .catch(() => {
        detailRequestedRef.current = false;
      })
      .finally(() => setDetailLoading(false));
  }, [detailCache]);

  const handleSelectFlight = useCallback(
    (flight: FlightSummary) => {
      setSelectedAirport(null);
      setSelectedFlight(flight);
      ensureDetailLoaded();
    },
    [ensureDetailLoaded],
  );

  const handleSelectAirport = useCallback((code: string) => {
    setSelectedFlight(null);
    setSelectedAirport(code);
  }, []);

  const handleViewAllFlights = useCallback((dir?: ViewDirection) => {
    if (dir) setDirection(dir);
    setRouteFilter('');
    setAirlineFilter('');
    setActiveTab('flights');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleJumpToRoute = useCallback((code: string) => {
    setSelectedAirport(null);
    setRouteFilter(code);
    setAirlineFilter('');
    setSearchQuery('');
    setActiveTab('flights');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleJumpToAirline = useCallback((code: string) => {
    setAirlineFilter(code);
    setRouteFilter('');
    setSearchQuery('');
    setActiveTab('flights');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleQuickSearchSubmit = useCallback(() => {
    setRouteFilter('');
    setAirlineFilter('');
    setActiveTab('flights');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f4f6f9]">
        <div className="max-w-md w-full rounded-2xl bg-white p-6 border border-rose-200 shadow-sm text-center">
          <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">未能加载航班数据</h1>
          <p className="mt-1.5 text-sm text-slate-600">{error}</p>
          <p className="mt-3 text-xs text-slate-400">
            请先运行 <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">npm run fetch-data</code> 生成数据快照。
          </p>
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#f4f6f9] text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
        <p className="text-sm font-medium">正在加载香港国际机场 91 天开放数据...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9]">
      <Header
        meta={summary.meta}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        direction={direction}
        onDirectionChange={setDirection}
        threshold={threshold}
        onThresholdChange={setThreshold}
        quickQuery={searchQuery}
        onQuickQueryChange={setSearchQuery}
        onQuickSearchSubmit={handleQuickSearchSubmit}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'overview' && (
          <OverviewTab
            data={summary}
            direction={direction}
            threshold={threshold}
            onSelectFlight={handleSelectFlight}
            onViewAllFlights={handleViewAllFlights}
            onViewRoute={handleSelectAirport}
          />
        )}
        {activeTab === 'map' && (
          <MapTab
            data={summary}
            direction={direction}
            threshold={threshold}
            onSelectAirport={handleSelectAirport}
          />
        )}
        {activeTab === 'flights' && (
          <FlightsTab
            data={summary}
            direction={direction}
            threshold={threshold}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            routeFilter={routeFilter}
            onRouteFilterChange={setRouteFilter}
            airlineFilter={airlineFilter}
            onAirlineFilterChange={setAirlineFilter}
            onSelectFlight={handleSelectFlight}
          />
        )}
        {activeTab === 'routes' && (
          <RoutesTab
            data={summary}
            direction={direction}
            threshold={threshold}
            onJumpToRoute={handleSelectAirport}
            onJumpToAirline={handleJumpToAirline}
          />
        )}
        {activeTab === 'about' && <AboutTab meta={summary.meta} />}
      </main>

      <footer className="border-t border-slate-200/80 bg-white mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            数据来源：香港国际机场开放数据 API（DATA.GOV.HK） · {summary.meta.dateStart} ~ {summary.meta.dateEnd}
          </div>
          <div>
            个人免费开源项目 · 仅供参考，实时状态请以航司通知为准
          </div>
        </div>
      </footer>

      <FlightDetailDrawer
        flight={selectedFlight}
        summary={summary}
        threshold={threshold}
        detailCache={detailCache}
        detailLoading={detailLoading}
        onClose={() => setSelectedFlight(null)}
        onSelectFlight={handleSelectFlight}
      />

      <AirportProfileDrawer
        airportCode={selectedAirport}
        summary={summary}
        direction={direction}
        threshold={threshold}
        onClose={() => setSelectedAirport(null)}
        onSelectFlight={handleSelectFlight}
        onViewAllRouteFlights={handleJumpToRoute}
      />
    </div>
  );
}
