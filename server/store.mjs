import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeedData } from '../data/seed.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
export const DB_PATH = path.join(DATA_DIR, 'db.json');

export function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createSeedData();
    writeDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.warungs) || !Array.isArray(parsed.visits) || !Array.isArray(parsed.activities)) {
      throw new Error('Invalid DB structure');
    }
    if (!Array.isArray(parsed.orders)) {
      parsed.orders = createSeedData().orders || [];
      writeDb(parsed);
    }
    if (!parsed.fleet || !Array.isArray(parsed.fleetCarts)) {
      const seed = createSeedData();
      parsed.fleet = seed.fleet;
      parsed.fleetCarts = seed.fleetCarts;
      writeDb(parsed);
    }
    return parsed;
  } catch {
    const initial = createSeedData();
    writeDb(initial);
    return initial;
  }
}

export function readDb() {
  return ensureDb();
}

export function writeDb(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function isSponsorshipActive(sponsorship) {
  if (!sponsorship || !sponsorship.active) return false;
  if (!sponsorship.expiresAt) return true;
  return new Date(sponsorship.expiresAt).getTime() > Date.now();
}

export function sortWarungs(warungs) {
  const statusWeight = { open: 0, low_stock: 1, closed: 2 };
  return [...warungs].sort((a, b) => {
    const aFeatured = isSponsorshipActive(a.sponsorship) ? 1 : 0;
    const bFeatured = isSponsorshipActive(b.sponsorship) ? 1 : 0;
    if (aFeatured !== bFeatured) return bFeatured - aFeatured;

    const aStatus = statusWeight[a.status] ?? 2;
    const bStatus = statusWeight[b.status] ?? 2;
    if (aStatus !== bStatus) return aStatus - bStatus;

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function computeImpact(db) {
  const visitsDirect = db.visits.reduce((sum, v) => sum + (Number(v.amount) || 0), 0);
  const warungsReceived = db.warungs.reduce((sum, w) => sum + (Number(w.stats?.totalReceived) || 0), 0);
  const totalDirectToSellers = Math.max(visitsDirect, warungsReceived);
  const totalVisitsFromWarungs = db.warungs.reduce((sum, w) => sum + (Number(w.stats?.visitsCount) || 0), 0);
  const totalVisits = Math.max(db.visits.length, totalVisitsFromWarungs);

  const totalLocalMultiplier = Math.round(totalDirectToSellers * 1.8);
  const totalOngkirSaved = totalVisits * 15000;
  const activeWarungsCount = db.warungs.filter((w) => w.status === 'open' || w.status === 'low_stock').length;
  const totalHiddenGems = db.warungs.filter((w) => (w.hiddenGemStories?.length || 0) > 0).length;
  const totalSponsored = db.warungs.filter((w) => isSponsorshipActive(w.sponsorship)).length;

  const recentActivities = [...db.activities]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 20);

  return {
    totalCommission: 0,
    totalDirectToSellers,
    totalLocalMultiplier,
    totalOngkirSaved,
    totalVisits,
    activeWarungsCount,
    totalWarungsCount: db.warungs.length,
    totalHiddenGems,
    totalSponsored,
    recentActivities,
  };
}
