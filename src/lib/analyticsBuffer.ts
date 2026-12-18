import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { siteVisits, siteVisitStats } from '../db/schema.ts';

interface BufferedVisit {
  date: string;
  path: string;
  visitorId: string;
  userEmail: string | null;
}

// High-scale in-memory buffer so bursts of concurrent traffic never block on DB writes
const MAX_BUFFER_SIZE = 5000;
const visitQueue: BufferedVisit[] = [];
const seenDailyVisitors = new Map<string, number>(); // key = `${date}|${path}|${visitorId}`
let flushTimer: ReturnType<typeof setInterval> | null = null;
let flushing = false;

// Simple TTL micro-cache for public read-heavy endpoints (e.g. /api/plans)
const cacheStore = new Map<string, { value: unknown; expiresAt: number }>();

export function getCached<T>(key: string): T | null {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheStore.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs = 30_000): void {
  if (cacheStore.size > 200) {
    cacheStore.clear();
  }
  cacheStore.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    cacheStore.clear();
    return;
  }
  for (const key of cacheStore.keys()) {
    if (key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
}

export function normalizeVisitPath(rawPath: string): string {
  const trimmed = (rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!trimmed.startsWith('/')) return '/';
  if (trimmed.length > 80) return trimmed.slice(0, 80);
  return trimmed.replace(/\/+$/, '') || '/';
}

export function enqueueVisit(
  rawPath: string,
  visitorId: string,
  userEmail?: string | null,
): void {
  if (visitQueue.length >= MAX_BUFFER_SIZE) {
    // Drop oldest sample under extreme burst to protect server memory
    visitQueue.shift();
  }
  const today = new Date().toISOString().slice(0, 10);
  const path = normalizeVisitPath(rawPath);
  const cleanVisitor = (visitorId || 'anon').slice(0, 64);
  visitQueue.push({
    date: today,
    path,
    visitorId: cleanVisitor,
    userEmail: userEmail ? userEmail.toLowerCase().slice(0, 120) : null,
  });
}

export async function flushVisitBuffer(): Promise<void> {
  if (flushing || visitQueue.length === 0) return;
  flushing = true;
  const batch = visitQueue.splice(0, 400);
  try {
    // Keep seenDailyVisitors bounded
    if (seenDailyVisitors.size > 20_000) {
      seenDailyVisitors.clear();
    }

    const grouped = new Map<
      string,
      { date: string; path: string; visits: number; uniques: number }
    >();
    const rawInserts: Array<{
      date: string;
      path: string;
      visitorId: string;
      userEmail: string | null;
    }> = [];

    for (const v of batch) {
      const groupKey = `${v.date}|${v.path}`;
      const existing = grouped.get(groupKey) ?? {
        date: v.date,
        path: v.path,
        visits: 0,
        uniques: 0,
      };
      existing.visits += 1;

      const visitorKey = `${v.date}|${v.path}|${v.visitorId}`;
      if (!seenDailyVisitors.has(visitorKey)) {
        seenDailyVisitors.set(visitorKey, Date.now());
        existing.uniques += 1;
        rawInserts.push({
          date: v.date,
          path: v.path,
          visitorId: v.visitorId,
          userEmail: v.userEmail,
        });
      }
      grouped.set(groupKey, existing);
    }

    for (const stat of grouped.values()) {
      const rows = await db
        .select()
        .from(siteVisitStats)
        .where(
          and(eq(siteVisitStats.date, stat.date), eq(siteVisitStats.path, stat.path)),
        )
        .limit(1);

      if (rows[0]) {
        await db
          .update(siteVisitStats)
          .set({
            visits: sql`${siteVisitStats.visits} + ${stat.visits}`,
            uniqueVisitors: sql`${siteVisitStats.uniqueVisitors} + ${stat.uniques}`,
            updatedAt: new Date(),
          })
          .where(eq(siteVisitStats.id, rows[0].id));
      } else {
        await db.insert(siteVisitStats).values({
          date: stat.date,
          path: stat.path,
          visits: stat.visits,
          uniqueVisitors: stat.uniques,
          updatedAt: new Date(),
        });
      }
    }

    if (rawInserts.length > 0) {
      await db.insert(siteVisits).values(rawInserts.slice(0, 200));
    }
  } catch (error) {
    console.error('Analytics buffer flush error:', error);
  } finally {
    flushing = false;
  }
}

export function startAnalyticsFlusher(): void {
  if (flushTimer) return;
  flushTimer = setInterval(() => {
    void flushVisitBuffer();
  }, 4000);
}

export async function getVisitorAnalyticsSummary() {
  await flushVisitBuffer();
  const today = new Date().toISOString().slice(0, 10);

  const [statsRows, recentVisitorRows] = await Promise.all([
    db.select().from(siteVisitStats).orderBy(desc(siteVisitStats.date)).limit(500),
    db.select().from(siteVisits).orderBy(desc(siteVisits.visitedAt)).limit(50),
  ]);

  let totalVisits = 0;
  let todayVisits = 0;
  let totalUnique = 0;
  let todayUnique = 0;
  const pageTotals = new Map<string, { path: string; visits: number; uniqueVisitors: number }>();
  const dailyTotals = new Map<string, { date: string; visits: number; uniqueVisitors: number }>();

  for (const row of statsRows) {
    totalVisits += row.visits;
    totalUnique += row.uniqueVisitors;
    if (row.date === today) {
      todayVisits += row.visits;
      todayUnique += row.uniqueVisitors;
    }

    const pageEntry = pageTotals.get(row.path) ?? {
      path: row.path,
      visits: 0,
      uniqueVisitors: 0,
    };
    pageEntry.visits += row.visits;
    pageEntry.uniqueVisitors += row.uniqueVisitors;
    pageTotals.set(row.path, pageEntry);

    const dayEntry = dailyTotals.get(row.date) ?? {
      date: row.date,
      visits: 0,
      uniqueVisitors: 0,
    };
    dayEntry.visits += row.visits;
    dayEntry.uniqueVisitors += row.uniqueVisitors;
    dailyTotals.set(row.date, dayEntry);
  }

  return {
    totalVisits,
    uniqueVisitors: totalUnique,
    todayVisits,
    todayUnique,
    topPages: Array.from(pageTotals.values())
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 10),
    dailyTrend: Array.from(dailyTotals.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14),
    recentVisits: recentVisitorRows.slice(0, 20),
    bufferedPending: visitQueue.length,
  };
}
