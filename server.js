const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const HTML = path.join(ROOT, 'SCEL_ATC_Radar.html');
const JSON_FILE = path.join(ROOT, 'datos_offline.json');
const HOST = process.env.RADAR_HOST || '127.0.0.1';
const PORT = Number(process.env.RADAR_PORT || 8777);
const SAVE_TOKEN = process.env.RADAR_SAVE_TOKEN || '';

// Solo se sirven estos archivos. Evita exponer server.js, .bat, ZIP, PDFs,
// informes, credenciales y copias de desarrollo.
const STATIC_ALLOW = new Set([
  '/SCEL_ATC_Radar.html',
  '/coast_xy_smooth.js',
  '/border_xy.js',
  '/callsign.xml',
  '/performance.xml',
  '/normativa.xml',
  '/fraseologia_editada.json',
  '/datos_offline.json',
  '/ejercicio1_ejemplo.xml',
  '/navaids_corregidos.png',
  '/tma_scie_corregido.png',
  '/tma_scse_corregido.png',
  '/favicon.ico',
  '/robots.txt'
]);

// adsb.fi open data (pruebas locales; producción usa server.py)
const ADSBFI_TTL = 40000;
const adsbfiCache = new Map();
let adsbfiLast = 0;
let adsbfiQueue = Promise.resolve();

// adsb.lol (pruebas locales; cuota anónima ~500/día → caché 15 min)
const LOL_TTL = 900000;
const lolCache = new Map();
let lolLast = 0;
let lolQueue = Promise.resolve();
function fetchLol(lat, lon, r) {
  const key = 'lol_' + lat + '_' + lon + '_' + r;
  const hit = lolCache.get(key);
  if (hit && Date.now() - hit.ts < LOL_TTL) return Promise.resolve(hit.data);
  const task = async () => {
    const wait = 1000 - (Date.now() - lolLast);
    if (wait > 0) await sleep(wait);
    lolLast = Date.now();
    const url = 'https://api.adsb.lol/v2/point/' + lat + '/' + lon + '/' + r;
    const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' } });
    if (!resp.ok) throw new Error('adsb.lol HTTP ' + resp.status);
    const json = await resp.json();
    const data = { ac: json.ac || [], total: (json.ac || []).length, source: 'adsb.lol' };
    lolCache.set(key, { data, ts: Date.now() });
    return data;
  };
  const out = lolQueue.then(task, task);
  lolQueue = out.catch(() => {});
  return out;
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function fetchAdsbfi(lat, lon, r) {
  const key = 'adsbfi_' + lat + '_' + lon + '_' + r;
  const hit = adsbfiCache.get(key);
  if (hit && Date.now() - hit.ts < ADSBFI_TTL) return Promise.resolve(hit.data);
  const task = async () => {
    const wait = 1000 - (Date.now() - adsbfiLast);
    if (wait > 0) await sleep(wait);
    adsbfiLast = Date.now();
    const url = 'https://opendata.adsb.fi/api/v3/lat/' + lat + '/lon/' + lon + '/dist/' + r;
    const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json', 'Referer': 'https://adsb.fi/' } });
    if (!resp.ok) throw new Error('adsb.fi HTTP ' + resp.status);
    const json = await resp.json();
    const data = { ac: json.ac || [], total: (json.ac || []).length, source: 'adsb.fi' };
    adsbfiCache.set(key, { data, ts: Date.now() });
    return data;
  };
  const out = adsbfiQueue.then(task, task);
  adsbfiQueue = out.catch(() => {});
  return out;
}

function sendJson(res, obj, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', c => { raw += c; });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function js(v) {
  return JSON.stringify(String(v == null ? '' : v)).replace(/</g, '\\u003c');
}
function num(v) {
  const x = Number(v);
  if (!Number.isFinite(x)) return '0';
  const t = x.toFixed(5).replace(/0+$/, '').replace(/\.$/, '');
  return t || '0';
}
function patchSectorMin(mrvac) {
  const blob = fs.readFileSync(HTML);
  const bom = blob[0] === 0xEF && blob[1] === 0xBB && blob[2] === 0xBF;
  const text = blob.toString('utf8').replace(/^\uFEFF/, '');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = ['const SECTOR_MIN = {'];
  for (const z of mrvac) {
    const name = String(z.name || '');
    let key = name.replace(/[^A-Za-z0-9_]/g, '_');
    if (!key || /^[0-9]/.test(key)) key = 'S_' + key;
    lines.push('  ' + key + ': {');
    lines.push('    name: ' + js(name) + ',');
    lines.push('    alt: ' + js(z.alt || '') + ',');
    if (z.altEdited) lines.push('    altEdited: true,');
    lines.push('    fill: ' + js(z.fill || 'rgba(0,180,90,.02)') + ',');
    lines.push('    stroke: ' + js(z.stroke || 'rgba(0,200,100,.35)') + ',');
    lines.push('    vertices: [');
    for (const p of (z.vertices || [])) {
      if (Array.isArray(p) && p.length >= 2) lines.push('      {x: ' + num(p[0]) + ', y: ' + num(p[1]) + '},');
    }
    lines.push('    ]');
    lines.push('  },');
  }
  lines.push('};');
  const block = lines.join(eol);
  const re = /const SECTOR_MIN = \{[\s\S]*?\r?\n\};/;
  if (!re.test(text)) throw new Error('no se encontró el bloque SECTOR_MIN');
  const out = text.replace(re, () => block);
  const tmp = HTML + '.tmp';
  fs.writeFileSync(tmp, (bom ? Buffer.from([0xEF, 0xBB, 0xBF]) : Buffer.alloc(0)) + Buffer.from(out, 'utf8'));
  fs.renameSync(tmp, HTML);
  return mrvac.length;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host.toLowerCase() === (req.headers.host || '').toLowerCase();
  } catch (_) {
    return false;
  }
}

function saveAuthorized(req) {
  if (!SAVE_TOKEN) return true;
  return String(req.headers['x-radar-token'] || '') === SAVE_TOKEN;
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(self)');
  res.setHeader('Content-Security-Policy',
    "default-src 'self' https: data: blob:; " +
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; " +
    "style-src 'self' 'unsafe-inline' https:; " +
    "img-src 'self' data: blob: https:; " +
    "connect-src 'self' https:; " +
    "font-src 'self' data: https:; " +
    "media-src 'self' data: blob: https:; " +
    "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  const reqUrl = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && (reqUrl.pathname === '/save/mrvac_html' || reqUrl.pathname === '/save/datos_offline')) {
    if (!sameOrigin(req)) return sendJson(res, { ok: false, error: 'Origen no permitido' }, 403);
    if (!saveAuthorized(req)) return sendJson(res, { ok: false, error: 'No autorizado' }, 401);
  }
  if (req.method === 'GET' && reqUrl.pathname === '/live/adsbfi') {
    try {
      const lat = reqUrl.searchParams.get('lat') || '-33.45';
      const lon = reqUrl.searchParams.get('lon') || '-70.66';
      const r = Math.min(250, Math.max(1, Number(reqUrl.searchParams.get('r') || 250)));
      const data = await fetchAdsbfi(lat, lon, r);
      return sendJson(res, data);
    } catch (e) {
      return sendJson(res, { ac: [], total: 0, error: String(e && e.message || e) }, 502);
    }
  }
  if (req.method === 'GET' && reqUrl.pathname === '/live/chile') {
    try {
      const lat = reqUrl.searchParams.get('lat') || '-33.45';
      const lon = reqUrl.searchParams.get('lon') || '-70.66';
      const r = Math.max(1, Number(reqUrl.searchParams.get('r') || 750));
      const data = await fetchLol(lat, lon, r);
      return sendJson(res, data);
    } catch (e) {
      return sendJson(res, { ac: [], total: 0, error: String(e && e.message || e) }, 502);
    }
  }
  if (req.method === 'POST' && req.url === '/save/mrvac_html') {
    try {
      const data = await readBody(req);
      if (!Array.isArray(data.mrvac)) return sendJson(res, { ok: false, error: 'JSON inválido: falta "mrvac"' }, 400);
      const n = patchSectorMin(data.mrvac);
      console.log('[MRVAC] Guardado SECTOR_MIN en SCEL_ATC_Radar.html (' + n + ' sectores)');
      return sendJson(res, { ok: true, archivo: 'SCEL_ATC_Radar.html', sectores: n });
    } catch (e) {
      return sendJson(res, { ok: false, error: String(e && e.message || e) }, 500);
    }
  }
  if (req.method === 'POST' && req.url === '/save/datos_offline') {
    try {
      const data = await readBody(req);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return sendJson(res, { ok: false, error: 'JSON inválido' }, 400);
      const tmp = JSON_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, JSON_FILE);
      const total = ['mrvac', 'zonas', 'sectores', 'awy', 'rwy', 'fixes', 'star'].reduce((n, k) => n + (Array.isArray(data[k]) ? data[k].length : 0), 0);
      console.log('[OFFLINE] Guardado datos_offline.json (' + total + ' entradas)');
      return sendJson(res, { ok: true, archivo: 'datos_offline.json', entradas: total });
    } catch (e) {
      return sendJson(res, { ok: false, error: String(e && e.message || e) }, 500);
    }
  }
  let urlPath;
  try {
    urlPath = decodeURIComponent(reqUrl.pathname);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  if (urlPath === '/') urlPath = '/SCEL_ATC_Radar.html';
  if (urlPath === '/index.html') urlPath = '/SCEL_ATC_Radar.html';
  if (!STATIC_ALLOW.has(urlPath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const filePath = path.resolve(ROOT, '.' + urlPath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  const ext = path.extname(filePath);
  const contentType = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpg',
    '.svg': 'image/svg+xml'
  }[ext] || 'text/plain; charset=utf-8';
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
    res.end(content);
  });
});

server.listen(PORT, HOST, () => {
  console.log('Server running on http://localhost:' + PORT);
  if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
    console.warn('[AVISO] Escuchando en ' + HOST + ':' + PORT + '. Expuesto a la red.');
  }
});
