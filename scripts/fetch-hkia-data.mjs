import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'data');
const RAW_CACHE_DIR = path.join(ROOT, '.cache', 'hkia');

const BASE_URL = 'https://www.hongkongairport.com/flightinfo-rest/rest/flights/past';
const MAX_LOOKBACK_DAYS = 95;
const CONCURRENCY = 6;
const MIN_FLIGHTS_FOR_COMPLETE_DAY = 50;

function formatDateHK(date) {
  // Format YYYY-MM-DD in Asia/Hong_Kong (UTC+8)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  const d = parts.find((p) => p.type === 'day').value;
  return `${y}-${m}-${d}`;
}

function getDateList(maxLookbackDays) {
  const now = new Date();
  const dates = [];
  // Start from 1 day ago (today is incomplete) down to maxLookbackDays ago
  for (let i = maxLookbackDays; i >= 1; i--) {
    const dt = new Date(now.getTime() - i * 86400_000);
    dates.push(formatDateHK(dt));
  }
  return dates;
}

function parseYMDToUTCMinutes(ymd, hhmm) {
  const [y, m, d] = ymd.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d, hh, mm) / 60000);
}

function parseActualStatus(status, scheduledDateYMD, scheduledTime) {
  const s = (status || '').trim();
  if (!s) return { kind: 'unknown', delayMin: null, raw: s };

  if (/^cancel/i.test(s)) {
    return { kind: 'cancelled', delayMin: null, raw: s };
  }

  // Match "Dep 00:04", "Dep 00:04 (31/12/2026)", "At gate 23:42 (29/12/2026)"
  const m = s.match(/^(?:Dep|At gate)\s+(\d{2}:\d{2})(?:\s*\((\d{2})\/(\d{2})\/(\d{4})\))?/i);
  if (!m) {
    return { kind: 'other', delayMin: null, raw: s };
  }

  const actualTime = m[1];
  let actualDateYMD = scheduledDateYMD;
  if (m[2] && m[3] && m[4]) {
    actualDateYMD = `${m[4]}-${m[3]}-${m[2]}`;
  }

  const schedMin = parseYMDToUTCMinutes(scheduledDateYMD, scheduledTime);
  const actualMin = parseYMDToUTCMinutes(actualDateYMD, actualTime);
  let delayMin = actualMin - schedMin;

  // Guard only when API omitted explicit date near midnight
  if (!m[2]) {
    if (delayMin < -720) delayMin += 1440;
    else if (delayMin > 720) delayMin -= 1440;
  }

  // Sanity cap for obvious upstream anomalies (> 3 days or < -1 day)
  if (delayMin > 4320 || delayMin < -1440) {
    return { kind: 'other', delayMin: null, raw: s };
  }

  return { kind: 'operated', delayMin, actualTime, actualDate: actualDateYMD, raw: s };
}

function percentile(sortedArr, p) {
  if (!sortedArr.length) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.max(0, Math.floor(sortedArr.length * p)));
  return sortedArr[idx];
}

function mostFrequentKey(map) {
  let best = '';
  let bestCount = -1;
  for (const [k, v] of map.entries()) {
    if (v > bestCount) {
      best = k;
      bestCount = v;
    }
  }
  return best;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

async function fetchDayWithCache(dateStr, arrival, forceRefresh = false) {
  const dirLabel = arrival ? 'arr' : 'dep';
  const cacheFile = path.join(RAW_CACHE_DIR, `${dateStr}-${dirLabel}.json`);

  // Skip cache for last 3 days (still updating upstream)
  const ageMs = Date.now() - Date.parse(`${dateStr}T23:59:59+08:00`);
  const useCache = !forceRefresh && ageMs > 3 * 86400_000;

  if (useCache) {
    try {
      const cached = await fs.readFile(cacheFile, 'utf8');
      return { dateStr, arrival, list: JSON.parse(cached), fromCache: true };
    } catch {
      // Cache miss, continue to network fetch
    }
  }

  const url = `${BASE_URL}?date=${dateStr}&lang=en&cargo=false&arrival=${arrival}`;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'HKG-Delay-OpenData-Project/1.0 (personal non-commercial)' },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 400 || res.status === 404) {
        return { dateStr, arrival, list: null, httpStatus: res.status };
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      const dayBlock = Array.isArray(json)
        ? json.find((x) => x.date === dateStr) || json[0]
        : null;
      const list = dayBlock && Array.isArray(dayBlock.list) ? dayBlock.list : [];

      if (list.length >= MIN_FLIGHTS_FOR_COMPLETE_DAY) {
        await fs.mkdir(RAW_CACHE_DIR, { recursive: true });
        await fs.writeFile(cacheFile, JSON.stringify(list));
      }
      return { dateStr, arrival, list, httpStatus: res.status };
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }
  console.warn(`Failed ${dateStr} ${dirLabel}: ${lastErr?.message}`);
  return { dateStr, arrival, list: null, error: lastErr?.message };
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) break;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

function emptyStatsBucket() {
  return {
    total: 0,
    operated: 0,
    cancelled: 0,
    other: 0,
    d15: 0,
    d30: 0,
    d60: 0,
    d120: 0,
    early5: 0,
    sumDelay: 0,
    sumLate15: 0,
    sumPosDelay: 0,
    maxDelay: -9999,
  };
}

function recordBucket(b, parsed) {
  b.total++;
  if (parsed.kind === 'cancelled') {
    b.cancelled++;
    return;
  }
  if (parsed.kind !== 'operated') {
    b.other++;
    return;
  }
  const d = parsed.delayMin;
  b.operated++;
  b.sumDelay += d;
  if (d > 0) b.sumPosDelay += d;
  if (d > b.maxDelay) b.maxDelay = d;
  if (d <= -5) b.early5++;
  if (d >= 15) {
    b.d15++;
    b.sumLate15 += d;
  }
  if (d >= 30) b.d30++;
  if (d >= 60) b.d60++;
  if (d >= 120) b.d120++;
}

function finalizeBucket(b) {
  const denom = b.operated || 1;
  return {
    total: b.total,
    operated: b.operated,
    cancelled: b.cancelled,
    d15: b.d15,
    d30: b.d30,
    d60: b.d60,
    d120: b.d120,
    early5: b.early5,
    rate15: round1((b.d15 / denom) * 100),
    rate30: round1((b.d30 / denom) * 100),
    rate60: round1((b.d60 / denom) * 100),
    cancelRate: round1((b.cancelled / (b.total || 1)) * 100),
    avgDelay: b.operated ? round1(b.sumDelay / b.operated) : 0,
    avgPosDelay: b.operated ? round1(b.sumPosDelay / b.operated) : 0,
    avgLate15: b.d15 ? round1(b.sumLate15 / b.d15) : 0,
    maxDelay: b.maxDelay === -9999 ? 0 : b.maxDelay,
  };
}

function createDirAgg() {
  return {
    overall: emptyStatsBucket(),
    byDay: new Map(), // dateStr -> bucket
    byHour: Array.from({ length: 24 }, (_, h) => ({ hour: h, ...emptyStatsBucket() })),
    byDow: Array.from({ length: 7 }, (_, d) => ({ dow: d, ...emptyStatsBucket() })), // 0=Sun..6=Sat
    byRoute: new Map(), // iata -> bucket + airlines set + flight count set
    byAirline: new Map(), // icao -> bucket + routes set + flight count set
    byFlight: new Map(), // flightKey -> flight accumulator
  };
}

function getDayOfWeekHK(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

async function main() {
  const forceRefresh = process.argv.includes('--refresh');
  const candidateDates = getDateList(MAX_LOOKBACK_DAYS);
  const jobs = [];
  for (const d of candidateDates) {
    jobs.push({ dateStr: d, arrival: false });
    jobs.push({ dateStr: d, arrival: true });
  }

  console.log(`Fetching HKIA passenger flights for ${candidateDates.length} candidate days (${jobs.length} endpoints)...`);
  const t0 = Date.now();
  let completed = 0;
  const results = await runPool(jobs, CONCURRENCY, async (job) => {
    const r = await fetchDayWithCache(job.dateStr, job.arrival, forceRefresh);
    completed++;
    if (completed % 20 === 0 || completed === jobs.length) {
      console.log(`  Progress: ${completed}/${jobs.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
    return r;
  });

  // Organize valid complete days (both dep and arr have >= MIN_FLIGHTS_FOR_COMPLETE_DAY)
  const byDateRaw = new Map();
  for (const r of results) {
    if (!r.list || r.list.length < MIN_FLIGHTS_FOR_COMPLETE_DAY) continue;
    if (!byDateRaw.has(r.dateStr)) byDateRaw.set(r.dateStr, {});
    byDateRaw.get(r.dateStr)[r.arrival ? 'arr' : 'dep'] = r.list;
  }

  const dates = [...byDateRaw.keys()]
    .filter((d) => byDateRaw.get(d).dep && byDateRaw.get(d).arr)
    .sort();

  if (!dates.length) {
    throw new Error('No complete flight days fetched from HKIA API.');
  }
  const dateIndex = new Map(dates.map((d, i) => [d, i]));
  console.log(`Complete days with both DEP & ARR: ${dates.length} (${dates[0]} to ${dates[dates.length - 1]})`);

  const aggs = { dep: createDirAgg(), arr: createDirAgg() };
  const unexpectedStatuses = new Map();
  const codeshareIndex = {}; // codeshareNo -> [operatingFlightId]
  const allAirports = new Set();
  const allAirlines = new Set();

  for (const dateStr of dates) {
    const dayIdx = dateIndex.get(dateStr);
    const dow = getDayOfWeekHK(dateStr);
    const dayData = byDateRaw.get(dateStr);

    for (const dir of ['dep', 'arr']) {
      const agg = aggs[dir];
      if (!agg.byDay.has(dateStr)) agg.byDay.set(dateStr, emptyStatsBucket());
      const dayBucket = agg.byDay.get(dateStr);

      for (const item of dayData[dir]) {
        const flights = Array.isArray(item.flight) ? item.flight : [];
        if (!flights.length) continue;

        const op = flights[0];
        const flightNo = (op.no || '').trim().replace(/\s+/g, ' ');
        const airline = (op.airline || '').trim();
        if (!flightNo || !airline) continue;

        const schedTime = (item.time || '').trim();
        if (!/^\d{2}:\d{2}$/.test(schedTime)) continue;
        const schedHour = parseInt(schedTime.slice(0, 2), 10);

        const routeArr = dir === 'dep' ? item.destination : item.origin;
        const routes = Array.isArray(routeArr) ? routeArr.filter(Boolean) : [];
        if (!routes.length) continue;
        const primaryRoute = routes[0];
        const fullRouteKey = routes.join('-');

        const parsed = parseActualStatus(item.status, dateStr, schedTime);
        if (parsed.kind === 'other' || parsed.kind === 'unknown') {
          const pattern = (parsed.raw || '<empty>').replace(/\d{2}:\d{2}/g, 'HH:MM').replace(/\d{2}\/\d{2}\/\d{4}/g, 'DD/MM/YYYY');
          unexpectedStatuses.set(pattern, (unexpectedStatuses.get(pattern) || 0) + 1);
        }

        allAirlines.add(airline);
        routes.forEach((rt) => allAirports.add(rt));

        // Aggregate overall / day / hour / dow
        recordBucket(agg.overall, parsed);
        recordBucket(dayBucket, parsed);
        recordBucket(agg.byHour[schedHour], parsed);
        recordBucket(agg.byDow[dow], parsed);

        // Route (primary destination / origin airport)
        if (!agg.byRoute.has(primaryRoute)) {
          agg.byRoute.set(primaryRoute, {
            code: primaryRoute,
            ...emptyStatsBucket(),
            airlines: new Set(),
            flights: new Set(),
          });
        }
        const rAcc = agg.byRoute.get(primaryRoute);
        recordBucket(rAcc, parsed);
        rAcc.airlines.add(airline);
        rAcc.flights.add(flightNo);

        // Airline
        if (!agg.byAirline.has(airline)) {
          agg.byAirline.set(airline, {
            code: airline,
            ...emptyStatsBucket(),
            routes: new Set(),
            flights: new Set(),
          });
        }
        const aAcc = agg.byAirline.get(airline);
        recordBucket(aAcc, parsed);
        aAcc.routes.add(primaryRoute);
        aAcc.flights.add(flightNo);

        // Per operating flight (group by dir + flightNo + primaryRoute? Usually 1-to-1; keep flightNo)
        const fKey = `${dir}:${flightNo}`;
        if (!agg.byFlight.has(fKey)) {
          agg.byFlight.set(fKey, {
            id: fKey,
            dir,
            no: flightNo,
            airline,
            ...emptyStatsBucket(),
            delays: [],
            buckets: [0, 0, 0, 0, 0, 0], // [<15, 15-29, 30-59, 60-119, 120+, cancelled]
            routeCounts: new Map(),
            timeCounts: new Map(),
            termCounts: new Map(),
            gateCounts: new Map(), // gate for dep, baggage for arr
            codeshares: new Set(),
            history: [], // [dayIdx, delayMin|null, statusChar, schedTime, route]
          });
        }
        const fAcc = agg.byFlight.get(fKey);
        recordBucket(fAcc, parsed);
        fAcc.routeCounts.set(fullRouteKey, (fAcc.routeCounts.get(fullRouteKey) || 0) + 1);
        fAcc.timeCounts.set(schedTime, (fAcc.timeCounts.get(schedTime) || 0) + 1);
        if (item.terminal) fAcc.termCounts.set(item.terminal, (fAcc.termCounts.get(item.terminal) || 0) + 1);
        const gb = dir === 'dep' ? item.gate : item.baggage;
        if (gb) fAcc.gateCounts.set(gb, (fAcc.gateCounts.get(gb) || 0) + 1);

        for (let ci = 1; ci < flights.length; ci++) {
          const csNo = (flights[ci].no || '').trim().replace(/\s+/g, ' ');
          if (csNo && csNo !== flightNo) {
            fAcc.codeshares.add(csNo);
            if (!codeshareIndex[csNo]) codeshareIndex[csNo] = fKey;
          }
        }

        if (parsed.kind === 'cancelled') {
          fAcc.buckets[5]++;
          fAcc.history.push([dayIdx, null, 'c', schedTime, fullRouteKey]);
        } else if (parsed.kind === 'operated') {
          const d = parsed.delayMin;
          fAcc.delays.push(d);
          if (d < 15) fAcc.buckets[0]++;
          else if (d < 30) fAcc.buckets[1]++;
          else if (d < 60) fAcc.buckets[2]++;
          else if (d < 120) fAcc.buckets[3]++;
          else fAcc.buckets[4]++;
          fAcc.history.push([dayIdx, d, 'o', schedTime, fullRouteKey]);
        } else {
          fAcc.history.push([dayIdx, null, 'u', schedTime, fullRouteKey]);
        }
      }
    }
  }

  if (unexpectedStatuses.size) {
    console.log('Unexpected status patterns:', Object.fromEntries(unexpectedStatuses));
  }

  // Build finalized output
  const flightsDetail = {};

  function finalizeDir(dir) {
    const agg = aggs[dir];
    const daily = dates.map((d) => ({
      date: d,
      dow: getDayOfWeekHK(d),
      ...finalizeBucket(agg.byDay.get(d) || emptyStatsBucket()),
    }));

    const hourly = agg.byHour.map((h) => ({ hour: h.hour, ...finalizeBucket(h) }));
    const dow = agg.byDow.map((d) => ({ dow: d.dow, ...finalizeBucket(d) }));

    const routes = [...agg.byRoute.values()]
      .map((r) => ({
        code: r.code,
        airlineCount: r.airlines.size,
        flightCount: r.flights.size,
        ...finalizeBucket(r),
      }))
      .sort((a, b) => b.total - a.total);

    const airlines = [...agg.byAirline.values()]
      .map((a) => ({
        code: a.code,
        routeCount: a.routes.size,
        flightCount: a.flights.size,
        ...finalizeBucket(a),
      }))
      .sort((a, b) => b.total - a.total);

    const flights = [...agg.byFlight.values()]
      .map((f) => {
        const sortedDelays = [...f.delays].sort((a, b) => a - b);
        const primaryRouteKey = mostFrequentKey(f.routeCounts);
        const routeParts = primaryRouteKey.split('-');
        const schedTime = mostFrequentKey(f.timeCounts);
        const schedHour = parseInt(schedTime.slice(0, 2), 10);

        // Compact 30-day trailing strip aligned to last 30 dates
        const last30Start = Math.max(0, dates.length - 30);
        const dayStatusMap = new Map();
        for (const h of f.history) {
          // If same flight appears twice on one day, keep worst
          const prev = dayStatusMap.get(h[0]);
          if (h[2] === 'c') {
            dayStatusMap.set(h[0], 'C');
          } else if (h[2] === 'o' && prev !== 'C') {
            const d = h[1];
            const ch = d >= 120 ? '4' : d >= 60 ? '3' : d >= 30 ? '2' : d >= 15 ? '1' : '0';
            if (!prev || ch > prev) dayStatusMap.set(h[0], ch);
          }
        }
        let strip30 = '';
        for (let i = last30Start; i < dates.length; i++) {
          strip30 += dayStatusMap.get(i) || '.';
        }

        // Keep detail record separately
        flightsDetail[f.id] = {
          h: f.history, // [[dayIdx, delayMin|null, 'o'|'c'|'u', schedTime, routeKey], ...]
          b: f.buckets,
          cs: [...f.codeshares].slice(0, 20),
          terms: Object.fromEntries(f.termCounts),
          gbs: Object.fromEntries([...f.gateCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)),
          routes: Object.fromEntries(f.routeCounts),
        };

        return {
          id: f.id,
          dir: f.dir,
          no: f.no,
          airline: f.airline,
          route: routeParts[0],
          routeFull: primaryRouteKey,
          schedTime,
          schedHour,
          term: mostFrequentKey(f.termCounts),
          gb: mostFrequentKey(f.gateCounts),
          csCount: f.codeshares.size,
          csTop: [...f.codeshares].slice(0, 6),
          medianDelay: percentile(sortedDelays, 0.5),
          p90Delay: percentile(sortedDelays, 0.9),
          buckets: f.buckets,
          strip30,
          ...finalizeBucket(f),
        };
      })
      .sort((a, b) => b.rate15 - a.rate15 || b.operated - a.operated);

    return {
      overall: finalizeBucket(agg.overall),
      daily,
      hourly,
      dow,
      routes,
      airlines,
      flights,
    };
  }

  const dep = finalizeDir('dep');
  const arr = finalizeDir('arr');

  // Combined overall for round-trip view
  const combinedOverallBucket = emptyStatsBucket();
  for (const key of Object.keys(combinedOverallBucket)) {
    if (key === 'maxDelay') {
      combinedOverallBucket[key] = Math.max(aggs.dep.overall.maxDelay, aggs.arr.overall.maxDelay);
    } else {
      combinedOverallBucket[key] = aggs.dep.overall[key] + aggs.arr.overall[key];
    }
  }

  const summary = {
    meta: {
      source: 'Hong Kong International Airport Open Data API (DATA.GOV.HK)',
      sourceUrl: BASE_URL,
      generatedAt: new Date().toISOString(),
      dateStart: dates[0],
      dateEnd: dates[dates.length - 1],
      daysCount: dates.length,
      totalRecords: dep.overall.total + arr.overall.total,
      dates,
      codes: {
        airports: [...allAirports].sort(),
        airlines: [...allAirlines].sort(),
      },
    },
    overall: {
      all: finalizeBucket(combinedOverallBucket),
      dep: dep.overall,
      arr: arr.overall,
    },
    dep: {
      daily: dep.daily,
      hourly: dep.hourly,
      dow: dep.dow,
      routes: dep.routes,
      airlines: dep.airlines,
      flights: dep.flights,
    },
    arr: {
      daily: arr.daily,
      hourly: arr.hourly,
      dow: arr.dow,
      routes: arr.routes,
      airlines: arr.airlines,
      flights: arr.flights,
    },
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  const summaryPath = path.join(OUT_DIR, 'summary.json');
  const detailPath = path.join(OUT_DIR, 'flights-detail.json');

  await fs.writeFile(summaryPath, JSON.stringify(summary));
  await fs.writeFile(detailPath, JSON.stringify({ dates, flights: flightsDetail }));

  const sSize = (await fs.stat(summaryPath)).size;
  const dSize = (await fs.stat(detailPath)).size;
  console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(1)}s!`);
  console.log(`  Total records: ${summary.meta.totalRecords.toLocaleString()} (DEP ${dep.overall.total.toLocaleString()}, ARR ${arr.overall.total.toLocaleString()})`);
  console.log(`  Unique operating flights: DEP ${dep.flights.length}, ARR ${arr.flights.length}`);
  console.log(`  Airports: ${allAirports.size}, Airlines: ${allAirlines.size}`);
  console.log(`  DEP >=15m delay rate: ${dep.overall.rate15}% | ARR >=15m delay rate: ${arr.overall.rate15}%`);
  console.log(`  summary.json: ${(sSize / 1024).toFixed(1)} KB | flights-detail.json: ${(dSize / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
