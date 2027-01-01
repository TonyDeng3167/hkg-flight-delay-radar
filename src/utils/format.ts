import type { FlightSummary, StatsBucket, Threshold } from '../types';
import { getAirportName } from '../data/airports';
import { getAirlineName } from '../data/airlines';

export const DOW_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export const DOW_SHORT = ['日', '一', '二', '三', '四', '五', '六'];

export function getRate(b: StatsBucket, threshold: Threshold): number {
  if (threshold === 60) return b.rate60;
  if (threshold === 30) return b.rate30;
  return b.rate15;
}

export function getDelayCount(b: StatsBucket, threshold: Threshold): number {
  if (threshold === 60) return b.d60;
  if (threshold === 30) return b.d30;
  return b.d15;
}

export function formatMinutes(min: number): string {
  const abs = Math.abs(Math.round(min));
  const sign = min < 0 ? '-' : min > 0 ? '+' : '';
  if (abs < 60) return `${sign}${abs} 分`;
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `${sign}${h} 小时` : `${sign}${h} 小时 ${m} 分`;
}

export function formatMinutesShort(min: number): string {
  const abs = Math.abs(Math.round(min));
  const sign = min < 0 ? '-' : min > 0 ? '+' : '';
  if (abs < 60) return `${sign}${abs}m`;
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h${m}m`;
}

export function formatShortDate(ymd: string): string {
  const [, m, d] = ymd.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export function rateTone(rate: number, threshold: Threshold): {
  text: string;
  bg: string;
  bar: string;
  border: string;
  label: string;
} {
  // Scale severity slightly based on threshold
  const high = threshold === 60 ? 25 : threshold === 30 ? 35 : 50;
  const med = threshold === 60 ? 12 : threshold === 30 ? 20 : 30;
  const mild = threshold === 60 ? 5 : threshold === 30 ? 10 : 18;

  if (rate >= high) {
    return {
      text: 'text-rose-700',
      bg: 'bg-rose-50',
      bar: 'bg-rose-500',
      border: 'border-rose-200',
      label: '极高',
    };
  }
  if (rate >= med) {
    return {
      text: 'text-orange-700',
      bg: 'bg-orange-50',
      bar: 'bg-orange-500',
      border: 'border-orange-200',
      label: '偏高',
    };
  }
  if (rate >= mild) {
    return {
      text: 'text-amber-700',
      bg: 'bg-amber-50',
      bar: 'bg-amber-500',
      border: 'border-amber-200',
      label: '中等',
    };
  }
  return {
    text: 'text-emerald-700',
    bg: 'bg-emerald-50',
    bar: 'bg-emerald-500',
    border: 'border-emerald-200',
    label: '准点',
  };
}

export function stripCellColor(ch: string): string {
  switch (ch) {
    case '0':
      return 'bg-emerald-400/90';
    case '1':
      return 'bg-amber-400';
    case '2':
      return 'bg-orange-500';
    case '3':
      return 'bg-rose-500';
    case '4':
      return 'bg-rose-800';
    case 'C':
      return 'bg-slate-600';
    default:
      return 'bg-slate-200/70';
  }
}

export function stripCellLabel(ch: string): string {
  switch (ch) {
    case '0':
      return '准点 (<15分)';
    case '1':
      return '轻微延误 (15–29分)';
    case '2':
      return '中度延误 (30–59分)';
    case '3':
      return '严重延误 (60–119分)';
    case '4':
      return '超长延误 (≥120分)';
    case 'C':
      return '取消';
    default:
      return '当日无班次';
  }
}

export function delayCellColor(delayMin: number | null, kind: 'o' | 'c' | 'u'): string {
  if (kind === 'c') return 'bg-slate-700 text-white';
  if (kind === 'u' || delayMin === null) return 'bg-slate-200 text-slate-500';
  if (delayMin < 15) return 'bg-emerald-400/85 text-emerald-950';
  if (delayMin < 30) return 'bg-amber-300 text-amber-950';
  if (delayMin < 60) return 'bg-orange-400 text-white';
  if (delayMin < 120) return 'bg-rose-500 text-white';
  return 'bg-rose-800 text-white';
}

export function mergeDailyStats(a: StatsBucket, b: StatsBucket): StatsBucket {
  const total = a.total + b.total;
  const operated = a.operated + b.operated;
  const cancelled = a.cancelled + b.cancelled;
  const d15 = a.d15 + b.d15;
  const d30 = a.d30 + b.d30;
  const d60 = a.d60 + b.d60;
  const d120 = a.d120 + b.d120;
  const early5 = a.early5 + b.early5;
  const denom = operated || 1;
  const avgDelay = operated ? Math.round(((a.avgDelay * a.operated + b.avgDelay * b.operated) / operated) * 10) / 10 : 0;
  const avgPosDelay = operated ? Math.round(((a.avgPosDelay * a.operated + b.avgPosDelay * b.operated) / operated) * 10) / 10 : 0;
  const avgLate15 = d15 ? Math.round(((a.avgLate15 * a.d15 + b.avgLate15 * b.d15) / d15) * 10) / 10 : 0;
  return {
    total,
    operated,
    cancelled,
    d15,
    d30,
    d60,
    d120,
    early5,
    rate15: Math.round((d15 / denom) * 1000) / 10,
    rate30: Math.round((d30 / denom) * 1000) / 10,
    rate60: Math.round((d60 / denom) * 1000) / 10,
    cancelRate: Math.round((cancelled / (total || 1)) * 1000) / 10,
    avgDelay,
    avgPosDelay,
    avgLate15,
    maxDelay: Math.max(a.maxDelay, b.maxDelay),
  };
}

export function exportFlightsCsv(flights: FlightSummary[], dateStart: string, dateEnd: string): void {
  const headers = [
    '方向',
    '航班号',
    '航司',
    '航司代码',
    '航线',
    '目的地/出发地代码',
    '计划时刻',
    '执飞班次',
    '取消班次',
    '延误≥15分概率(%)',
    '延误≥30分概率(%)',
    '延误≥60分概率(%)',
    '取消率(%)',
    '平均延误(分)',
    '中位延误(分)',
    'P90延误(分)',
    '最大延误(分)',
  ];
  const rows = flights.map((f) => [
    f.dir === 'dep' ? '出发' : '抵达',
    f.no,
    getAirlineName(f.airline),
    f.airline,
    f.dir === 'dep' ? `HKG→${getAirportName(f.route)}` : `${getAirportName(f.route)}→HKG`,
    f.route,
    f.schedTime,
    f.operated,
    f.cancelled,
    f.rate15,
    f.rate30,
    f.rate60,
    f.cancelRate,
    f.avgDelay,
    f.medianDelay,
    f.p90Delay,
    f.maxDelay,
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hkg-flight-delays-${dateStart}_to_${dateEnd}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
