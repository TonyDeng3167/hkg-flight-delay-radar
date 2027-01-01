import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

const COUNTRY_ZH = {
  AE: '阿联酋',
  AU: '澳大利亚',
  AZ: '阿塞拜疆',
  BD: '孟加拉国',
  BE: '比利时',
  BN: '文莱',
  BT: '不丹',
  CA: '加拿大',
  CH: '瑞士',
  CN: '中国内地',
  DE: '德国',
  ES: '西班牙',
  ET: '埃塞俄比亚',
  FI: '芬兰',
  FJ: '斐济',
  FR: '法国',
  GB: '英国',
  HK: '中国香港',
  ID: '印度尼西亚',
  IN: '印度',
  IT: '意大利',
  JP: '日本',
  KH: '柬埔寨',
  KR: '韩国',
  LK: '斯里兰卡',
  MN: '蒙古',
  MP: '北马里亚纳群岛',
  MY: '马来西亚',
  NL: '荷兰',
  NP: '尼泊尔',
  NZ: '新西兰',
  PG: '巴布亚新几内亚',
  PH: '菲律宾',
  PW: '帕劳',
  QA: '卡塔尔',
  RU: '俄罗斯',
  SG: '新加坡',
  TH: '泰国',
  TR: '土耳其',
  TW: '中国台湾',
  US: '美国',
  VN: '越南',
  ZA: '南非',
};

// Standard UTC offsets (non-DST base) or IANA tz strings so browser formats real local time!
const IANA_TZ = {
  ADD: 'Africa/Addis_Ababa',
  ADL: 'Australia/Adelaide',
  AKL: 'Pacific/Auckland',
  AMS: 'Europe/Amsterdam',
  AUH: 'Asia/Dubai',
  BCN: 'Europe/Madrid',
  BKI: 'Asia/Kuching',
  BKK: 'Asia/Bangkok',
  BLR: 'Asia/Kolkata',
  BNE: 'Australia/Brisbane',
  BOM: 'Asia/Kolkata',
  BOS: 'America/New_York',
  BRU: 'Europe/Brussels',
  BWN: 'Asia/Brunei',
  CCU: 'Asia/Kolkata',
  CDG: 'Europe/Paris',
  CEB: 'Asia/Manila',
  CGK: 'Asia/Jakarta',
  CHC: 'Pacific/Auckland',
  CJU: 'Asia/Seoul',
  CMB: 'Asia/Colombo',
  CNX: 'Asia/Bangkok',
  CRK: 'Asia/Manila',
  CTS: 'Asia/Tokyo',
  DAC: 'Asia/Dhaka',
  DAD: 'Asia/Ho_Chi_Minh',
  DEL: 'Asia/Kolkata',
  DFW: 'America/Chicago',
  DMK: 'Asia/Bangkok',
  DOH: 'Asia/Qatar',
  DPS: 'Asia/Makassar',
  DVO: 'Asia/Manila',
  DXB: 'Asia/Dubai',
  FCO: 'Europe/Rome',
  FRA: 'Europe/Berlin',
  FUK: 'Asia/Tokyo',
  GAU: 'Asia/Kolkata',
  GYD: 'Asia/Baku',
  HAN: 'Asia/Ho_Chi_Minh',
  HEL: 'Europe/Helsinki',
  HIJ: 'Asia/Tokyo',
  HKG: 'Asia/Hong_Kong',
  HKT: 'Asia/Bangkok',
  HND: 'Asia/Tokyo',
  HNL: 'Pacific/Honolulu',
  HYD: 'Asia/Kolkata',
  ICN: 'Asia/Seoul',
  ILO: 'Asia/Manila',
  IST: 'Europe/Istanbul',
  JFK: 'America/New_York',
  JNB: 'Africa/Johannesburg',
  KHH: 'Asia/Taipei',
  KIX: 'Asia/Tokyo',
  KMQ: 'Asia/Tokyo',
  KTI: 'Asia/Phnom_Penh',
  KTM: 'Asia/Kathmandu',
  KUL: 'Asia/Kuala_Lumpur',
  LAX: 'America/Los_Angeles',
  LHR: 'Europe/London',
  MAA: 'Asia/Kolkata',
  MAD: 'Europe/Madrid',
  MAN: 'Europe/London',
  MEL: 'Australia/Melbourne',
  MNL: 'Asia/Manila',
  MUC: 'Europe/Berlin',
  MXP: 'Europe/Rome',
  NAN: 'Pacific/Fiji',
  NGO: 'Asia/Tokyo',
  NRT: 'Asia/Tokyo',
  OKA: 'Asia/Tokyo',
  ORD: 'America/Chicago',
  PBH: 'Asia/Thimphu',
  PEN: 'Asia/Kuala_Lumpur',
  PER: 'Australia/Perth',
  POM: 'Pacific/Port_Moresby',
  PQC: 'Asia/Ho_Chi_Minh',
  PUS: 'Asia/Seoul',
  RMQ: 'Asia/Taipei',
  ROR: 'Pacific/Palau',
  SAI: 'Asia/Phnom_Penh',
  SDJ: 'Asia/Tokyo',
  SEA: 'America/Los_Angeles',
  SFO: 'America/Los_Angeles',
  SGN: 'Asia/Ho_Chi_Minh',
  SIN: 'Asia/Singapore',
  SPN: 'Pacific/Saipan',
  SUB: 'Asia/Jakarta',
  SVO: 'Europe/Moscow',
  SYD: 'Australia/Sydney',
  SZB: 'Asia/Kuala_Lumpur',
  TAE: 'Asia/Seoul',
  TAK: 'Asia/Tokyo',
  TPE: 'Asia/Taipei',
  UBN: 'Asia/Ulaanbaatar',
  USM: 'Asia/Bangkok',
  YVR: 'America/Vancouver',
  YYZ: 'America/Toronto',
  ZRH: 'Europe/Zurich',
};

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function main() {
  const summary = JSON.parse(await fs.readFile(path.join(ROOT, 'public/data/summary.json'), 'utf8'));
  const targetCodes = new Set(summary.meta.codes.airports);
  const csv = await fs.readFile(path.join(ROOT, '.cache/airports.csv'), 'utf8');
  const lines = csv.split(/\r?\n/);
  const header = parseCsvLine(lines[0]);
  const col = (name) => header.indexOf(name);

  const iIata = col('iata_code');
  const iIdent = col('ident');
  const iName = col('name');
  const iType = col('type');
  const iLat = col('latitude_deg');
  const iLon = col('longitude_deg');
  const iElev = col('elevation_ft');
  const iCountry = col('iso_country');
  const iCity = col('municipality');

  const typeRank = { large_airport: 3, medium_airport: 2, small_airport: 1 };
  const found = new Map();

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = parseCsvLine(line);
    const iata = (cols[iIata] || '').trim().toUpperCase();
    if (!iata || !targetCodes.has(iata)) continue;
    const type = cols[iType] || '';
    const rank = typeRank[type] || 0;
    const prev = found.get(iata);
    if (prev && prev.rank >= rank) continue;

    found.set(iata, {
      rank,
      icao: (cols[iIdent] || '').trim(),
      name: (cols[iName] || '').trim(),
      lat: Math.round(parseFloat(cols[iLat]) * 1000) / 1000,
      lon: Math.round(parseFloat(cols[iLon]) * 1000) / 1000,
      elevM: cols[iElev] ? Math.round(parseFloat(cols[iElev]) * 0.3048) : null,
      country: (cols[iCountry] || '').trim(),
      city: (cols[iCity] || '').trim(),
    });
  }

  // Fallback for very new airports (e.g., KTI Phnom Penh Techo opened Sep 2025) if missing
  if (!found.has('KTI')) {
    found.set('KTI', {
      icao: 'VDTI',
      name: 'Techo International Airport',
      lat: 11.351,
      lon: 104.933,
      elevM: 12,
      country: 'KH',
      city: 'Phnom Penh',
    });
  }

  const hkg = found.get('HKG');
  const missing = [...targetCodes].filter((c) => !found.has(c));
  console.log(`Matched ${found.size}/${targetCodes.size} airports. Missing:`, missing);

  const missingCountries = new Set();
  const entries = {};
  for (const code of [...targetCodes].sort()) {
    const p = found.get(code);
    if (!p) continue;
    if (!COUNTRY_ZH[p.country]) missingCountries.add(p.country);
    const tz = IANA_TZ[code] || (p.country === 'CN' ? 'Asia/Shanghai' : 'Asia/Hong_Kong');
    const distKm = code === 'HKG' ? 0 : haversineKm(hkg.lat, hkg.lon, p.lat, p.lon);
    entries[code] = {
      icao: p.icao,
      fullName: p.name,
      city: p.city,
      countryCode: p.country,
      countryZh: COUNTRY_ZH[p.country] || p.country,
      lat: p.lat,
      lon: p.lon,
      elevM: p.elevM,
      tz,
      distKm,
    };
  }
  if (missingCountries.size) {
    console.log('Missing country ZH mappings:', [...missingCountries]);
  }

  const outTs = `// Auto-generated from OurAirports (Public Domain) via scripts/generate-airport-profiles.mjs
export interface AirportProfile {
  icao: string;
  fullName: string;
  city: string;
  countryCode: string;
  countryZh: string;
  lat: number;
  lon: number;
  elevM: number | null;
  tz: string;
  distKm: number;
}

export const AIRPORT_PROFILES: Record<string, AirportProfile> = ${JSON.stringify(entries, null, 2)};

export function getAirportProfile(code: string): AirportProfile | undefined {
  return AIRPORT_PROFILES[code];
}

export function formatLocalTime(tz: string): string {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return '--:--';
  }
}

export function formatUtcOffset(tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value || tz;
  } catch {
    return tz;
  }
}
`;

  await fs.writeFile(path.join(ROOT, 'src/data/airportProfiles.ts'), outTs);
  console.log('Wrote src/data/airportProfiles.ts');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
