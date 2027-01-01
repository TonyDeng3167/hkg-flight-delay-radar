export type Direction = 'dep' | 'arr';
export type ViewDirection = 'dep' | 'arr' | 'all';
export type Threshold = 15 | 30 | 60;
export type TabId = 'overview' | 'map' | 'flights' | 'routes' | 'about';

export interface StatsBucket {
  total: number;
  operated: number;
  cancelled: number;
  d15: number;
  d30: number;
  d60: number;
  d120: number;
  early5: number;
  rate15: number;
  rate30: number;
  rate60: number;
  cancelRate: number;
  avgDelay: number;
  avgPosDelay: number;
  avgLate15: number;
  maxDelay: number;
}

export interface DailyPoint extends StatsBucket {
  date: string;
  dow: number;
}

export interface HourlyPoint extends StatsBucket {
  hour: number;
}

export interface DowPoint extends StatsBucket {
  dow: number;
}

export interface RouteStat extends StatsBucket {
  code: string;
  airlineCount: number;
  flightCount: number;
}

export interface AirlineStat extends StatsBucket {
  code: string;
  routeCount: number;
  flightCount: number;
}

export interface FlightSummary extends StatsBucket {
  id: string;
  dir: Direction;
  no: string;
  airline: string;
  route: string;
  routeFull: string;
  schedTime: string;
  schedHour: number;
  term: string;
  gb: string;
  csCount: number;
  csTop: string[];
  medianDelay: number;
  p90Delay: number;
  /** [<15m, 15-29m, 30-59m, 60-119m, 120+m, cancelled] */
  buckets: [number, number, number, number, number, number];
  /** Last 30 days status strip: '.' none, '0' <15m, '1' 15-29, '2' 30-59, '3' 60-119, '4' 120+, 'C' cancelled */
  strip30: string;
}

export interface DirectionDataset {
  daily: DailyPoint[];
  hourly: HourlyPoint[];
  dow: DowPoint[];
  routes: RouteStat[];
  airlines: AirlineStat[];
  flights: FlightSummary[];
}

export interface SummaryData {
  meta: {
    source: string;
    sourceUrl: string;
    generatedAt: string;
    dateStart: string;
    dateEnd: string;
    daysCount: number;
    totalRecords: number;
    dates: string[];
    codes: {
      airports: string[];
      airlines: string[];
    };
  };
  overall: {
    all: StatsBucket;
    dep: StatsBucket;
    arr: StatsBucket;
  };
  dep: DirectionDataset;
  arr: DirectionDataset;
}

/** [dayIdx, delayMin | null, 'o' | 'c' | 'u', schedTime, routeKey] */
export type HistoryEntry = [number, number | null, 'o' | 'c' | 'u', string, string];

export interface FlightDetailRecord {
  h: HistoryEntry[];
  b: [number, number, number, number, number, number];
  cs: string[];
  terms: Record<string, number>;
  gbs: Record<string, number>;
  routes: Record<string, number>;
}

export interface FlightsDetailPayload {
  dates: string[];
  flights: Record<string, FlightDetailRecord>;
}
