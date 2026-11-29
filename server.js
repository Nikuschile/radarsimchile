const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const HTML = path.join(ROOT, 'SCEL_ATC_Radar.html');
const JSON_FILE = path.join(ROOT, 'datos_offline.json');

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

const server = http.createServer(async (req, res) => {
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
  let filePath = '.' + decodeURIComponent(req.url.split('?')[0]);
  if (filePath === './') filePath = './SCEL_ATC_Radar.html';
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
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

server.listen(8777, '0.0.0.0', () => console.log('Server running on http://localhost:8777'));
