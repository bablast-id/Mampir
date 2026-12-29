import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { createSeedData, DEFAULT_CENTER } from '../data/seed.mjs';
import { readDb, writeDb, sortWarungs, computeImpact } from './store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const TUNNEL_FILE = path.join(ROOT_DIR, 'data', 'tunnel.json');
const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 2.5 * 1024 * 1024;

function getLanIp() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const list of Object.values(ifaces)) {
    for (const addr of list || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        candidates.push(addr.address);
      }
    }
  }
  const preferred =
    candidates.find((ip) => ip.startsWith('192.168.')) ||
    candidates.find((ip) => ip.startsWith('10.')) ||
    candidates.find((ip) => ip.startsWith('172.')) ||
    candidates[0] ||
    '127.0.0.1';
  return preferred;
}

function readTunnelInfo() {
  try {
    if (!fs.existsSync(TUNNEL_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(TUNNEL_FILE, 'utf8'));
    if (parsed && typeof parsed.tunnelUrl === 'string' && parsed.tunnelUrl.startsWith('https://')) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function normalizeWa(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

function formatRp(num) {
  return `Rp ${Number(num || 0).toLocaleString('id-ID')}`;
}

function haversineMetersServer(a, b) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function computeFleetOverlaps(carts) {
  const active = carts.filter((c) => c.status !== 'offline');
  const overlaps = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const dist = haversineMetersServer(active[i], active[j]);
      if (dist <= 150) {
        overlaps.push({
          cartAId: active[i].id,
          cartAName: active[i].name,
          cartBId: active[j].id,
          cartBName: active[j].name,
          distanceMeters: dist,
        });
      }
    }
  }
  return overlaps;
}

function pushActivity(db, type, message, warungId) {
  db.activities.unshift({
    id: `act-${crypto.randomUUID().slice(0, 8)}`,
    type,
    message,
    warungId,
    createdAt: new Date().toISOString(),
  });
  if (db.activities.length > 60) {
    db.activities = db.activities.slice(0, 60);
  }
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const stream = fs.createReadStream(filePath);
  res.writeHead(200, { 'Content-Type': mime });
  stream.pipe(res);
}

async function handleApi(req, res, pathname) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return true;
  }

  // GET /api/health
  if (req.method === 'GET' && pathname === '/api/health') {
    const db = readDb();
    sendJson(res, 200, { ok: true, warungsCount: db.warungs.length });
    return true;
  }

  // GET /api/mobile-info
  if (req.method === 'GET' && pathname === '/api/mobile-info') {
    const lanIp = getLanIp();
    const lanUrl = `http://${lanIp}:${PORT}`;
    const tunnel = readTunnelInfo();
    const tunnelUrl = tunnel?.tunnelUrl || null;
    const primaryUrl = tunnelUrl || lanUrl;
    const [lanQrSvg, tunnelQrSvg] = await Promise.all([
      QRCode.toString(lanUrl, { type: 'svg', margin: 1, width: 220 }),
      tunnelUrl ? QRCode.toString(tunnelUrl, { type: 'svg', margin: 1, width: 220 }) : Promise.resolve(null),
    ]);
    sendJson(res, 200, {
      lanUrl,
      tunnelUrl,
      tunnelProvider: tunnel?.provider || null,
      primaryUrl,
      lanQrSvg,
      tunnelQrSvg,
    });
    return true;
  }

  // POST /api/demo/relocate
  if (req.method === 'POST' && pathname === '/api/demo/relocate') {
    const body = await readJsonBody(req);
    const db = readDb();
    if (body.reset) {
      const seed = createSeedData();
      const seedMap = new Map(seed.warungs.map((w) => [w.id, w]));
      db.warungs = db.warungs.map((w) => {
        const orig = seedMap.get(w.id);
        return orig ? { ...w, lat: orig.lat, lng: orig.lng } : w;
      });
      writeDb(db);
      sendJson(res, 200, { warungs: sortWarungs(db.warungs), center: DEFAULT_CENTER });
      return true;
    }

    const targetLat = Number(body.lat);
    const targetLng = Number(body.lng);
    if (!Number.isFinite(targetLat) || !Number.isFinite(targetLng)) {
      sendJson(res, 400, { error: 'Koordinat lat dan lng tidak valid.' });
      return true;
    }

    const seed = createSeedData();
    const seedMap = new Map(seed.warungs.map((w) => [w.id, w]));
    db.warungs = db.warungs.map((w) => {
      const orig = seedMap.get(w.id);
      if (!orig) return w;
      const dLat = orig.lat - DEFAULT_CENTER.lat;
      const dLng = orig.lng - DEFAULT_CENTER.lng;
      return {
        ...w,
        lat: Number((targetLat + dLat).toFixed(6)),
        lng: Number((targetLng + dLng).toFixed(6)),
      };
    });
    writeDb(db);
    sendJson(res, 200, {
      warungs: sortWarungs(db.warungs),
      center: { lat: targetLat, lng: targetLng, label: 'Sekitar GPS Anda' },
    });
    return true;
  }

  // GET /api/impact
  if (req.method === 'GET' && pathname === '/api/impact') {
    const db = readDb();
    sendJson(res, 200, computeImpact(db));
    return true;
  }

  // POST /api/fleet/login — 2 login modes: 'juragan' (owner of 5 carts) or 'gerobak' (driver #1-#5)
  if (req.method === 'POST' && pathname === '/api/fleet/login') {
    const body = await readJsonBody(req);
    const role = String(body.role || '');
    const pin = String(body.pin || '').trim();
    const db = readDb();
    const fleet = db.fleet;
    const carts = db.fleetCarts || [];

    if (role === 'juragan') {
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const normPhone = normalizeWa(identifier);
      const validId =
        identifier === fleet.username.toLowerCase() ||
        normPhone === fleet.phone ||
        identifier === '081200009000';
      if (!validId || pin !== fleet.pin) {
        sendJson(res, 401, {
          error: 'Kode/HP Juragan atau PIN salah. Demo: kode "juragan", PIN "1234".',
        });
        return true;
      }
      sendJson(res, 200, {
        role: 'juragan',
        fleet,
        carts,
        overlaps: computeFleetOverlaps(carts),
      });
      return true;
    }

    if (role === 'gerobak') {
      const cartCode = String(body.cartCode || '').trim().toUpperCase();
      const cart = carts.find(
        (c) =>
          c.code.toUpperCase() === cartCode ||
          c.id === body.cartId ||
          String(c.number) === cartCode
      );
      if (!cart || (pin !== cart.pin && pin !== '1234')) {
        sendJson(res, 401, {
          error: 'Kode Gerobak atau PIN salah. Contoh: G1 PIN 1111, G2 PIN 2222 (atau 1234).',
        });
        return true;
      }
      sendJson(res, 200, {
        role: 'gerobak',
        fleet,
        cart,
      });
      return true;
    }

    sendJson(res, 400, { error: 'Pilih mode login: juragan atau gerobak.' });
    return true;
  }

  // GET /api/fleet — full fleet overview for Juragan / cart polling
  if (req.method === 'GET' && pathname === '/api/fleet') {
    const db = readDb();
    const carts = db.fleetCarts || [];
    sendJson(res, 200, {
      fleet: db.fleet,
      carts,
      overlaps: computeFleetOverlaps(carts),
    });
    return true;
  }

  // GET /api/fleet/public-carts — active roaming carts visible to buyers
  if (req.method === 'GET' && pathname === '/api/fleet/public-carts') {
    const db = readDb();
    const activeCarts = (db.fleetCarts || [])
      .filter((c) => c.status !== 'offline')
      .map((c) => ({
        id: c.id,
        fleetId: c.fleetId,
        code: c.code,
        number: c.number,
        name: c.name,
        businessName: db.fleet?.businessName || 'Gerobak Keliling',
        driverName: c.driverName,
        whatsapp: c.whatsapp,
        color: c.color,
        emoji: c.emoji,
        status: c.status,
        stockLevel: c.stockLevel,
        lat: c.lat,
        lng: c.lng,
        lastLocationLabel: c.lastLocationLabel,
        lastUpdatedAt: c.lastUpdatedAt,
        todayRoute: [],
        callRequests: [],
      }));
    sendJson(res, 200, { carts: activeCarts });
    return true;
  }

  // POST /api/fleet/carts/:id/location — live GPS ping or check-in from driver phone
  const cartLocMatch = pathname.match(/^\/api\/fleet\/carts\/([^/]+)\/location$/);
  if (req.method === 'POST' && cartLocMatch) {
    const cartId = decodeURIComponent(cartLocMatch[1]);
    const body = await readJsonBody(req);
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      sendJson(res, 400, { error: 'Koordinat GPS tidak valid.' });
      return true;
    }
    const db = readDb();
    const cart = (db.fleetCarts || []).find((c) => c.id === cartId);
    if (!cart) {
      sendJson(res, 404, { error: 'Gerobak tidak ditemukan.' });
      return true;
    }

    const nowIso = new Date().toISOString();
    const lastPt = cart.todayRoute?.[cart.todayRoute.length - 1];
    const movedMeters = lastPt ? haversineMetersServer(lastPt, { lat, lng }) : 999;

    cart.lat = Number(lat.toFixed(6));
    cart.lng = Number(lng.toFixed(6));
    cart.lastUpdatedAt = nowIso;
    if (typeof body.locationLabel === 'string' && body.locationLabel.trim()) {
      cart.lastLocationLabel = body.locationLabel.trim();
    }
    if (body.status && ['roaming', 'parked', 'low_stock', 'offline'].includes(body.status)) {
      cart.status = body.status;
    } else if (cart.status === 'offline') {
      cart.status = 'roaming';
    }
    if (body.stockLevel && ['banyak', 'setengah', 'hampir_habis'].includes(body.stockLevel)) {
      cart.stockLevel = body.stockLevel;
    }

    if (movedMeters >= 10 || body.forcePoint || (body.note && String(body.note).trim())) {
      cart.todayRoute = [
        ...(cart.todayRoute || []),
        {
          lat: cart.lat,
          lng: cart.lng,
          timestamp: nowIso,
          note: body.note ? String(body.note).trim() : undefined,
        },
      ].slice(-120);
    }

    writeDb(db);
    sendJson(res, 200, { cart, overlaps: computeFleetOverlaps(db.fleetCarts) });
    return true;
  }

  // PATCH /api/fleet/carts/:id/status — update status, stockLevel, or reset today's route
  const cartStatusMatch = pathname.match(/^\/api\/fleet\/carts\/([^/]+)\/status$/);
  if (req.method === 'PATCH' && cartStatusMatch) {
    const cartId = decodeURIComponent(cartStatusMatch[1]);
    const body = await readJsonBody(req);
    const db = readDb();
    const cart = (db.fleetCarts || []).find((c) => c.id === cartId);
    if (!cart) {
      sendJson(res, 404, { error: 'Gerobak tidak ditemukan.' });
      return true;
    }
    const nowIso = new Date().toISOString();
    if (body.status && ['roaming', 'parked', 'low_stock', 'offline'].includes(body.status)) {
      cart.status = body.status;
    }
    if (body.stockLevel && ['banyak', 'setengah', 'hampir_habis'].includes(body.stockLevel)) {
      cart.stockLevel = body.stockLevel;
      if (body.stockLevel === 'hampir_habis' && cart.status !== 'offline') {
        cart.status = 'low_stock';
      }
    }
    if (body.resetRoute) {
      cart.todayRoute = [
        { lat: cart.lat, lng: cart.lng, timestamp: nowIso, note: 'Rute baru dimulai' },
      ];
    }
    cart.lastUpdatedAt = nowIso;
    writeDb(db);
    sendJson(res, 200, { cart, overlaps: computeFleetOverlaps(db.fleetCarts) });
    return true;
  }

  // POST /api/fleet/carts/:id/call — buyer calls a nearby roaming cart
  const cartCallMatch = pathname.match(/^\/api\/fleet\/carts\/([^/]+)\/call$/);
  if (req.method === 'POST' && cartCallMatch) {
    const cartId = decodeURIComponent(cartCallMatch[1]);
    const body = await readJsonBody(req);
    const db = readDb();
    const cart = (db.fleetCarts || []).find((c) => c.id === cartId);
    if (!cart) {
      sendJson(res, 404, { error: 'Gerobak tidak ditemukan.' });
      return true;
    }
    const call = {
      id: `call-${crypto.randomUUID().slice(0, 8)}`,
      buyerName: String(body.buyerName || '').trim() || 'Warga Sekitar',
      lat: Number(body.lat) || cart.lat,
      lng: Number(body.lng) || cart.lng,
      landmark: String(body.landmark || '').trim() || 'Di sekitar posisi GPS pembeli',
      note: String(body.note || '').trim() || 'Tunggu sebentar Bang, saya mau beli!',
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };
    cart.callRequests = [call, ...(cart.callRequests || [])].slice(0, 20);
    pushActivity(
      db,
      'status',
      `${call.buyerName} memanggil ${cart.name} ke ${call.landmark} 👋`,
      cart.id
    );
    writeDb(db);
    sendJson(res, 201, { call, cart });
    return true;
  }

  // PATCH /api/fleet/carts/:id/call/:callId — driver updates buyer call status
  const cartCallUpdateMatch = pathname.match(/^\/api\/fleet\/carts\/([^/]+)\/call\/([^/]+)$/);
  if (req.method === 'PATCH' && cartCallUpdateMatch) {
    const cartId = decodeURIComponent(cartCallUpdateMatch[1]);
    const callId = decodeURIComponent(cartCallUpdateMatch[2]);
    const body = await readJsonBody(req);
    const db = readDb();
    const cart = (db.fleetCarts || []).find((c) => c.id === cartId);
    if (!cart) {
      sendJson(res, 404, { error: 'Gerobak tidak ditemukan.' });
      return true;
    }
    const call = (cart.callRequests || []).find((c) => c.id === callId);
    if (!call) {
      sendJson(res, 404, { error: 'Panggilan tidak ditemukan.' });
      return true;
    }
    if (['waiting', 'heading', 'done'].includes(body.status)) {
      call.status = body.status;
    }
    writeDb(db);
    sendJson(res, 200, { call, cart });
    return true;
  }

  // GET /api/warungs
  if (req.method === 'GET' && pathname === '/api/warungs') {
    const db = readDb();
    sendJson(res, 200, { warungs: sortWarungs(db.warungs) });
    return true;
  }

  // POST /api/warungs
  if (req.method === 'POST' && pathname === '/api/warungs') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const ownerName = String(body.ownerName || '').trim();
    const whatsapp = normalizeWa(body.whatsapp);
    const category = String(body.category || 'sarapan').trim();
    const landmark = String(body.landmark || '').trim();
    const area = String(body.area || 'Sekitar Anda').trim();
    const lat = Number(body.lat);
    const lng = Number(body.lng);

    if (!name || !ownerName || !whatsapp || !landmark || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      sendJson(res, 400, { error: 'Lengkapi nama warung, nama penjual, nomor WA, patokan lokasi, dan titik peta.' });
      return true;
    }

    const rawMenus = Array.isArray(body.menus) ? body.menus : [];
    const menus = rawMenus
      .map((item, idx) => ({
        id: `m-${Date.now()}-${idx}`,
        name: String(item.name || '').trim(),
        price: Math.max(500, Math.round(Number(item.price) || 0)),
        available: item.available !== false,
      }))
      .filter((item) => item.name.length > 0 && item.price > 0);

    if (menus.length === 0) {
      sendJson(res, 400, { error: 'Tambahkan minimal 1 menu andalan beserta harga aslinya.' });
      return true;
    }

    const db = readDb();
    const warung = {
      id: `w-${crypto.randomUUID().slice(0, 8)}`,
      name,
      ownerName,
      ownerStory: String(body.ownerStory || '').trim() || `Warung micro milik ${ownerName}. Belanja langsung tanpa ongkir dan tanpa komisi.`,
      whatsapp,
      category,
      emoji: String(body.emoji || '🍢'),
      photoDataUrl: typeof body.photoDataUrl === 'string' && body.photoDataUrl.startsWith('data:image/') ? body.photoDataUrl : null,
      lat,
      lng,
      googleMapsUrl:
        typeof body.googleMapsUrl === 'string' && body.googleMapsUrl.trim().startsWith('http')
          ? body.googleMapsUrl.trim()
          : null,
      isDummy: false,
      landmark,
      area,
      openHours: String(body.openHours || '07:00–17:00').trim(),
      status: 'open',
      paymentMethods: Array.isArray(body.paymentMethods) && body.paymentMethods.length > 0 ? body.paymentMethods : ['Tunai'],
      pin: String(body.pin || '1234').trim() || '1234',
      menus,
      hiddenGemStories: [],
      sponsorship: null,
      stats: {
        views: 1,
        waClicks: 0,
        directionClicks: 0,
        visitsCount: 0,
        totalReceived: 0,
      },
      createdAt: new Date().toISOString(),
    };

    db.warungs.unshift(warung);
    pushActivity(db, 'new_warung', `Warung baru bergabung: ${warung.name} (${warung.area}) 🍢`, warung.id);
    writeDb(db);
    sendJson(res, 201, { warung });
    return true;
  }

  // GET /api/orders
  if (req.method === 'GET' && pathname === '/api/orders') {
    const db = readDb();
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const warungId = reqUrl.searchParams.get('warungId');
    let list = [...(db.orders || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (warungId) {
      list = list.filter((o) => o.warungId === warungId);
    }
    sendJson(res, 200, { orders: list });
    return true;
  }

  // POST /api/orders
  if (req.method === 'POST' && pathname === '/api/orders') {
    const body = await readJsonBody(req);
    const warungId = String(body.warungId || '').trim();
    const buyerName = String(body.buyerName || '').trim() || 'Warga Sekitar';
    const pickupEta = String(body.pickupEta || 'Jalan kaki ±5 menit').trim();
    const paymentMethod = String(body.paymentMethod || 'Tunai di Warung').trim();
    const note = String(body.note || '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];

    const db = readDb();
    const warung = db.warungs.find((w) => w.id === warungId);
    if (!warung) {
      sendJson(res, 404, { error: 'Warung tidak ditemukan.' });
      return true;
    }

    const items = rawItems
      .map((item) => {
        const menu = warung.menus.find((m) => m.id === item.menuId);
        const qty = Math.max(0, Math.round(Number(item.qty) || 0));
        if (!menu || qty <= 0) return null;
        return {
          menuId: menu.id,
          name: menu.name,
          price: menu.price,
          qty,
        };
      })
      .filter(Boolean);

    if (items.length === 0) {
      sendJson(res, 400, { error: 'Pilih minimal 1 menu untuk dititip siapkan.' });
      return true;
    }

    const totalAmount = items.reduce((sum, x) => sum + x.price * x.qty, 0);
    const codeNumber = 101 + (db.orders?.length || 0);
    const nowIso = new Date().toISOString();
    const order = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      code: `JZ-${codeNumber}`,
      warungId: warung.id,
      warungName: warung.name,
      warungEmoji: warung.emoji || '🍢',
      warungLandmark: warung.landmark,
      ownerName: warung.ownerName,
      whatsapp: warung.whatsapp,
      buyerName,
      pickupEta,
      paymentMethod,
      note,
      items,
      totalAmount,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.orders = [order, ...(db.orders || [])];
    pushActivity(
      db,
      'visit',
      `${buyerName} titip siapkan pesanan ${formatRp(totalAmount)} di ${warung.name} (ambil jalan kaki · Rp 0 ongkir)`,
      warung.id
    );
    writeDb(db);
    sendJson(res, 201, { order });
    return true;
  }

  // PATCH /api/orders/:id/status
  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
  if (req.method === 'PATCH' && orderMatch) {
    const orderId = decodeURIComponent(orderMatch[1]);
    const body = await readJsonBody(req);
    const nextStatus = String(body.status || '');
    if (!['pending', 'ready', 'completed', 'cancelled'].includes(nextStatus)) {
      sendJson(res, 400, { error: 'Status pesanan tidak valid.' });
      return true;
    }

    const db = readDb();
    const order = (db.orders || []).find((o) => o.id === orderId);
    if (!order) {
      sendJson(res, 404, { error: 'Pesanan tidak ditemukan.' });
      return true;
    }

    const prevStatus = order.status;
    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();

    const warung = db.warungs.find((w) => w.id === order.warungId) || null;
    if (nextStatus === 'completed' && prevStatus !== 'completed' && warung) {
      const itemsSummary = order.items.map((x) => `${x.name} ×${x.qty}`).join(', ');
      warung.stats.visitsCount = (warung.stats.visitsCount || 0) + 1;
      warung.stats.totalReceived = (warung.stats.totalReceived || 0) + order.totalAmount;
      db.visits.unshift({
        id: `v-${crypto.randomUUID().slice(0, 8)}`,
        warungId: warung.id,
        warungName: warung.name,
        amount: order.totalAmount,
        itemsSummary,
        buyerLabel: order.buyerName,
        createdAt: order.updatedAt,
      });
      const multiplierAmount = Math.round(order.totalAmount * 1.8);
      pushActivity(
        db,
        'visit',
        `${order.buyerName} selesai ambil pesanan ${formatRp(order.totalAmount)} di ${warung.name} · Memutar ±${formatRp(multiplierAmount)} di ekonomi lokal`,
        warung.id
      );
    } else if (nextStatus === 'ready') {
      pushActivity(
        db,
        'status',
        `Pesanan ${order.code} di ${order.warungName} sudah SIAP DIAMBIL`,
        order.warungId
      );
    }

    writeDb(db);
    sendJson(res, 200, { order, warung, impact: computeImpact(db) });
    return true;
  }

  // POST /api/visits
  if (req.method === 'POST' && pathname === '/api/visits') {
    const body = await readJsonBody(req);
    const warungId = String(body.warungId || '').trim();
    const amount = Math.round(Number(body.amount) || 0);
    const itemsSummary = String(body.itemsSummary || 'Jajan langsung di warung').trim();
    const buyerLabel = String(body.buyerLabel || 'Warga Sekitar').trim() || 'Warga Sekitar';

    if (!warungId || amount < 1000) {
      sendJson(res, 400, { error: 'Nominal jajan minimal Rp 1.000.' });
      return true;
    }

    const db = readDb();
    const warung = db.warungs.find((w) => w.id === warungId);
    if (!warung) {
      sendJson(res, 404, { error: 'Warung tidak ditemukan.' });
      return true;
    }

    const visit = {
      id: `v-${crypto.randomUUID().slice(0, 8)}`,
      warungId: warung.id,
      warungName: warung.name,
      amount,
      itemsSummary,
      buyerLabel,
      createdAt: new Date().toISOString(),
    };

    warung.stats.visitsCount = (warung.stats.visitsCount || 0) + 1;
    warung.stats.totalReceived = (warung.stats.totalReceived || 0) + amount;
    db.visits.unshift(visit);

    const multiplierAmount = Math.round(amount * 1.8);
    const ongkirSaved = 15000;
    pushActivity(
      db,
      'visit',
      `${buyerLabel} jajan ${formatRp(amount)} di ${warung.name} · Memutar ±${formatRp(multiplierAmount)} di ekonomi kampung`,
      warung.id
    );

    writeDb(db);
    sendJson(res, 201, {
      visit,
      warung,
      directAmount: amount,
      multiplierAmount,
      ongkirSaved,
      impact: computeImpact(db),
    });
    return true;
  }

  // Routes matching /api/warungs/:id/...
  const match = pathname.match(/^\/api\/warungs\/([^/]+)(?:\/([^/]+))?$/);
  if (match) {
    const warungId = decodeURIComponent(match[1]);
    const action = match[2] || '';
    const db = readDb();
    const warung = db.warungs.find((w) => w.id === warungId);
    if (!warung) {
      sendJson(res, 404, { error: 'Warung tidak ditemukan.' });
      return true;
    }

    // GET /api/warungs/:id
    if (req.method === 'GET' && !action) {
      warung.stats.views = (warung.stats.views || 0) + 1;
      writeDb(db);
      sendJson(res, 200, { warung });
      return true;
    }

    // DELETE /api/warungs/:id
    if (req.method === 'DELETE' && !action) {
      db.warungs = db.warungs.filter((w) => w.id !== warungId);
      db.orders = (db.orders || []).filter((o) => o.warungId !== warungId);
      writeDb(db);
      sendJson(res, 200, { ok: true, deletedId: warungId });
      return true;
    }

    // PATCH /api/warungs/:id/status
    if (req.method === 'PATCH' && action === 'status') {
      const body = await readJsonBody(req);
      const nextStatus = String(body.status || '');
      if (!['open', 'low_stock', 'closed'].includes(nextStatus)) {
        sendJson(res, 400, { error: 'Status tidak valid. Gunakan open, low_stock, atau closed.' });
        return true;
      }
      warung.status = nextStatus;
      if (nextStatus === 'open') {
        pushActivity(db, 'status', `${warung.name} baru saja BUKA sekarang 🟢`, warung.id);
      } else if (nextStatus === 'low_stock') {
        pushActivity(db, 'status', `${warung.name} stoknya HAMPIR HABIS — yuk buruan mampir 🟡`, warung.id);
      }
      writeDb(db);
      sendJson(res, 200, { warung });
      return true;
    }

    // PATCH /api/warungs/:id/menus
    if (req.method === 'PATCH' && action === 'menus') {
      const body = await readJsonBody(req);
      if (Array.isArray(body.menus)) {
        const cleaned = body.menus
          .map((item, idx) => ({
            id: item.id || `m-${Date.now()}-${idx}`,
            name: String(item.name || '').trim(),
            price: Math.max(500, Math.round(Number(item.price) || 0)),
            available: item.available !== false,
          }))
          .filter((item) => item.name.length > 0);
        if (cleaned.length === 0) {
          sendJson(res, 400, { error: 'Minimal harus ada 1 menu.' });
          return true;
        }
        warung.menus = cleaned;
      }
      if (typeof body.openHours === 'string' && body.openHours.trim()) {
        warung.openHours = body.openHours.trim();
      }
      if (typeof body.landmark === 'string' && body.landmark.trim()) {
        warung.landmark = body.landmark.trim();
      }
      writeDb(db);
      sendJson(res, 200, { warung });
      return true;
    }

    // POST /api/warungs/:id/interact
    if (req.method === 'POST' && action === 'interact') {
      const body = await readJsonBody(req);
      const type = String(body.type || '');
      if (type === 'wa') {
        warung.stats.waClicks = (warung.stats.waClicks || 0) + 1;
      } else if (type === 'direction') {
        warung.stats.directionClicks = (warung.stats.directionClicks || 0) + 1;
      } else if (type === 'share') {
        warung.stats.views = (warung.stats.views || 0) + 1;
      }
      writeDb(db);
      sendJson(res, 200, { ok: true, stats: warung.stats });
      return true;
    }

    // POST /api/warungs/:id/hidden-gem
    if (req.method === 'POST' && action === 'hidden-gem') {
      const body = await readJsonBody(req);
      const authorName = String(body.authorName || '').trim() || 'Warga Sekitar';
      const authorRole = String(body.authorRole || '').trim() || 'Warga Sekitar';
      const note = String(body.note || '').trim();
      if (!note || note.length < 5) {
        sendJson(res, 400, { error: 'Tulis cerita singkat atau tips rekomendasi minimal 5 karakter.' });
        return true;
      }

      const story = {
        id: `hg-${crypto.randomUUID().slice(0, 8)}`,
        authorName,
        authorRole,
        note,
        createdAt: new Date().toISOString(),
      };
      warung.hiddenGemStories = [story, ...(warung.hiddenGemStories || [])];
      pushActivity(db, 'hidden_gem', `${authorName} menandai ${warung.name} sebagai Hidden Gem 💎`, warung.id);
      writeDb(db);
      sendJson(res, 201, { story, warung });
      return true;
    }

    // POST /api/warungs/:id/sponsor
    if (req.method === 'POST' && action === 'sponsor') {
      const body = await readJsonBody(req);
      const sponsorName = String(body.sponsorName || '').trim() || 'Tetangga Baik';
      const durationDays = Math.max(1, Math.min(30, Number(body.durationDays) || 7));
      const amount = Math.max(5000, Math.round(Number(body.amount) || 10000));
      const message = String(body.message || '').trim() || 'Semoga dagangan makin laris berkah!';

      warung.sponsorship = {
        active: true,
        sponsorName,
        message,
        amount,
        expiresAt: new Date(Date.now() + durationDays * 24 * 3600 * 1000).toISOString(),
      };
      pushActivity(db, 'sponsor', `${sponsorName} menraktir Sorotan Warga untuk ${warung.name} ✨`, warung.id);
      writeDb(db);
      sendJson(res, 200, { warung });
      return true;
    }
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    if (pathname.startsWith('/api/')) {
      const handled = await handleApi(req, res, pathname);
      if (!handled) {
        sendJson(res, 404, { error: 'Endpoint API tidak ditemukan.' });
      }
      return;
    }

    // Serve built frontend static files from dist/
    if (fs.existsSync(DIST_DIR)) {
      const cleanPath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      let targetPath = path.join(DIST_DIR, cleanPath === '/' ? 'index.html' : cleanPath);

      if (fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
        serveStaticFile(res, targetPath);
        return;
      }

      // SPA fallback
      const indexHtml = path.join(DIST_DIR, 'index.html');
      if (fs.existsSync(indexHtml)) {
        serveStaticFile(res, indexHtml);
        return;
      }
    }

    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Mampir API server berjalan. Jalankan "npm.cmd run build" untuk menyajikan frontend.');
  } catch (err) {
    if (err?.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Ukuran file/data terlalu besar (maks 2.5MB).' });
      return;
    }
    if (err?.message === 'INVALID_JSON') {
      sendJson(res, 400, { error: 'Format JSON tidak valid.' });
      return;
    }
    console.error('[Mampir Server Error]', err);
    sendJson(res, 500, { error: 'Terjadi kesalahan pada server.' });
  }
});

// Bootstrap DB on startup
readDb();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Mampir] Server aktif di http://localhost:${PORT}`);
});
