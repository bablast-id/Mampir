import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { bin as cloudflaredBin, install as installCloudflared } from 'cloudflared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const TUNNEL_FILE = path.join(DATA_DIR, 'tunnel.json');
const PREFERRED_PORT = Number(process.env.PORT || 3000);

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => {
      srv.close(() => resolve(true));
    });
    srv.listen(port, '0.0.0.0');
  });
}

async function findFreePort(startPort) {
  const candidates = [startPort, 3005, 3006, 3007, 3008, 3010];
  for (const p of candidates) {
    if (await isPortAvailable(p)) return p;
  }
  return startPort + 20;
}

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
  return (
    candidates.find((ip) => ip.startsWith('192.168.')) ||
    candidates.find((ip) => ip.startsWith('10.')) ||
    candidates.find((ip) => ip.startsWith('172.')) ||
    candidates[0] ||
    '127.0.0.1'
  );
}

function clearTunnelFile() {
  try {
    if (fs.existsSync(TUNNEL_FILE)) fs.unlinkSync(TUNNEL_FILE);
  } catch {
    // ignore
  }
}

function saveTunnelInfo(tunnelUrl, provider) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    TUNNEL_FILE,
    JSON.stringify({ tunnelUrl, provider, updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );
}

async function printBanner(port, tunnelUrl, provider) {
  const lanUrl = `http://${getLanIp()}:${port}`;
  console.log('\n======================================================');
  console.log('  MAMPIR MVP — SIAP DITES DI HP (PWA + GPS + HTTPS)');
  console.log('======================================================');
  if (tunnelUrl) {
    console.log(`  HTTPS Publik (${provider}) : ${tunnelUrl}`);
  }
  console.log(`  Wi-Fi Lokal             : ${lanUrl}`);
  console.log(`  Browser Laptop          : http://localhost:${port}`);
  console.log('======================================================\n');
  const qrTarget = tunnelUrl || lanUrl;
  try {
    const ascii = await QRCode.toString(qrTarget, { type: 'terminal', small: true });
    console.log(`Scan QR berikut dengan kamera HP Anda (${qrTarget}):\n`);
    console.log(ascii);
  } catch {
    // ignore
  }
}

function startCloudflareTunnel(port) {
  return new Promise(async (resolve, reject) => {
    try {
      if (!fs.existsSync(cloudflaredBin)) {
        console.log('[Mampir Mobile] Mengunduh binary cloudflared...');
        await installCloudflared(cloudflaredBin);
      }
    } catch (err) {
      reject(err);
      return;
    }

    const proc = spawn(
      cloudflaredBin,
      ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        proc.kill();
        reject(new Error('Cloudflared timeout'));
      }
    }, 18000);

    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (match && !resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve({ url: match[0], proc, provider: 'Cloudflare' });
      }
    };

    proc.stdout.on('data', handleChunk);
    proc.stderr.on('data', handleChunk);
    proc.on('error', (err) => {
      if (!resolved) {
        clearTimeout(timeout);
        reject(err);
      }
    });
    proc.on('exit', (code) => {
      if (!resolved) {
        clearTimeout(timeout);
        reject(new Error(`Cloudflared exited with code ${code}`));
      }
    });
  });
}

function startLocalhostRunTunnel(port) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'ssh',
      [
        '-o',
        'StrictHostKeyChecking=no',
        '-o',
        'ServerAliveInterval=30',
        '-R',
        `80:127.0.0.1:${port}`,
        'nokey@localhost.run',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        proc.kill();
        reject(new Error('localhost.run timeout'));
      }
    }, 18000);

    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      const match = text.match(/https:\/\/[a-z0-9-]+\.lhr\.life/i);
      if (match && !resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve({ url: match[0], proc, provider: 'localhost.run' });
      }
    };

    proc.stdout.on('data', handleChunk);
    proc.stderr.on('data', handleChunk);
    proc.on('error', (err) => {
      if (!resolved) {
        clearTimeout(timeout);
        reject(err);
      }
    });
    proc.on('exit', (code) => {
      if (!resolved) {
        clearTimeout(timeout);
        reject(new Error(`ssh tunnel exited with code ${code}`));
      }
    });
  });
}

async function main() {
  clearTunnelFile();

  const activePort = await findFreePort(PREFERRED_PORT);
  if (activePort !== PREFERRED_PORT) {
    console.log(`[Mampir Mobile] Port ${PREFERRED_PORT} sedang terpakai, otomatis memakai port ${activePort}.`);
  }

  const serverProc = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'index.mjs')], {
    env: { ...process.env, PORT: String(activePort) },
    stdio: 'inherit',
  });

  let tunnelProc = null;

  const cleanup = () => {
    clearTunnelFile();
    if (tunnelProc && !tunnelProc.killed) tunnelProc.kill();
    if (serverProc && !serverProc.killed) serverProc.kill();
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  // Give local HTTP server 1s to bind
  await new Promise((r) => setTimeout(r, 1000));

  try {
    console.log('[Mampir Mobile] Membuat link HTTPS publik untuk HP Anda...');
    const cf = await startCloudflareTunnel(activePort);
    tunnelProc = cf.proc;
    saveTunnelInfo(cf.url, cf.provider);
    await printBanner(activePort, cf.url, cf.provider);
  } catch (err) {
    console.log(`[Mampir Mobile] Cloudflared tidak tersedia (${err.message}), mencoba fallback HTTPS...`);
    try {
      const lhr = await startLocalhostRunTunnel(activePort);
      tunnelProc = lhr.proc;
      saveTunnelInfo(lhr.url, lhr.provider);
      await printBanner(activePort, lhr.url, lhr.provider);
    } catch (err2) {
      console.log(`[Mampir Mobile] Tunnel publik gagal (${err2.message}). Menggunakan mode Wi-Fi Lokal.`);
      await printBanner(activePort, null, null);
    }
  }
}

main();
