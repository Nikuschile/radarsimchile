#!/usr/bin/env python3
"""SCEL ATC Radar — local HTTP server + ADS-B proxy.

Endpoints:
  POST /api/login                — autenticación (cookie HttpOnly)
  GET  /api/session              — estado de la sesión
  POST /api/logout               — cierra sesión
  GET /live/fr24                — Flightradar24 scraper (primary ~50-100 aircraft)
  GET /live/chile?lat=X&lon=Y  — adsb.lol fallback
  GET /live/adsbfi?lat=X&lon=Y&r=250 — adsb.fi point/radius complement
  GET /proxy/<encoded-url>       — proxy con allowlist (requiere sesión)
  POST /save/datos_offline       — guarda datos_offline.json (requiere sesión)
  POST /save/mrvac_html          — graba SECTOR_MIN en SCEL_ATC_Radar.html (requiere sesión)

Usage:
  python server.py
  → http://localhost:8000/SCEL_ATC_Radar.html
"""
import http.server, socketserver, urllib.request, urllib.error, urllib.parse
import json, os, sys, time, threading, re
import http.cookiejar
import base64, hashlib, hmac, ipaddress, secrets

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
PRIVATE_DIR = os.path.join(ROOT_DIR, 'private')
USERS_FILE = os.path.join(PRIVATE_DIR, 'users.json')
HOST = os.environ.get('RADAR_HOST', '127.0.0.1')
PORT = int(os.environ.get('RADAR_PORT', '8000'))
SESSION_COOKIE = 'radar_session'
SESSION_TTL = 8 * 3600
SESSIONS = {}
SESSIONS_LOCK = threading.Lock()
RATE_BUCKETS = {}
RATE_LOCK = threading.Lock()

# Solo estos archivos se sirven por HTTP. El resto (código fuente, .bat,
# credenciales, informes, ZIP, PDF, etc.) queda fuera del servidor web.
STATIC_ALLOW = {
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
    '/robots.txt',
}

# Dominios que el proxy puede consultar. Evita SSRF hacia localhost, LAN,
# metadatos cloud y cualquier URL arbitraria.
PROXY_ALLOW_HOSTS = {
    'api.adsb.lol',
    'opendata.adsb.fi',
    'opensky-network.org',
    'auth.opensky-network.org',
    'api.freeflightmap.com',
    'es.airnavradar.com',
    'live.airnavradar.com',
    'api.mapbox.com',
}

PROXY_PREFIX = '/proxy/'
LIVE_PREFIX = '/live/chile'
ADSBFI_PREFIX = '/live/adsbfi'
FR24_PREFIX = '/live/fr24'
OSKY_PREFIX = '/live/opensky'
AIRNAV_PREFIX = '/live/airnav'
FFM_PREFIX = '/live/ffm'
FFM_BASE = 'https://api.freeflightmap.com'
FFM_API_KEY = os.environ.get('FFM_API_KEY', '')
FFM_TTL = 30  # seconds, aligns with FreeFlightMap free-key refresh every 30 s

# Chile bounding box (approx)
CL_LAT_MIN, CL_LAT_MAX = -56.0, -17.0
CL_LON_MIN, CL_LON_MAX = -76.0, -64.0

# OpenSky: caja 250 NM N/S de SCEL (~24 sq° = 1 crédito anónimo).
# Se refresca cada 10 min para no agotar los 400 créditos/día.
OSKY_LAT_MIN, OSKY_LAT_MAX = -37.5, -29.4
OSKY_LON_MIN, OSKY_LON_MAX = -72.0, -69.0
OSKY_TTL = 600  # seconds

# Optional OpenSky OAuth2 (4,000 credits/day instead of 400)
OPENSKY_CLIENT_ID = os.environ.get('OPENSKY_CLIENT_ID', '')
OPENSKY_CLIENT_SECRET = os.environ.get('OPENSKY_CLIENT_SECRET', '')
OPENSKY_TOKEN_URL = 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token'
_osky_token = None
_osky_token_exp = 0.0
_osky_lock = threading.Lock()

# Cache
_cache = {}
_cache_lock = threading.Lock()
CACHE_TTL = 40  # seconds

# Upstream timeout — MUST stay below the frontend fetch abort (15 s),
# otherwise the client closes the connection and the server throws
# ConnectionAbortedError when writing the response.
UPSTREAM_TIMEOUT = 12  # seconds

# adsb.lol free API (500/day anonymous; optional key raises quota)
ADSB_LOL_BASE = 'https://api.adsb.lol/v2/point'
ADSB_LOL_KEY = os.environ.get('ADSB_LOL_API_KEY', '')
LOL_TTL = 300 if ADSB_LOL_KEY else 900  # 4 pts: 1,152/day with key, 384/day without

# adsb.fi open data (cobertura complementaria; ~1 req/s público)
ADSBFI_BASE = 'https://opendata.adsb.fi/api/v3/lat'
_adsbfi_lock = threading.Lock()
_adsbfi_last = 0.0

# ── FlightRadar24 (lazy init, never blocks server startup) ──
_fr_api = None
_fr_lock = threading.Lock()
def _get_fr():
    global _fr_api
    with _fr_lock:
        if _fr_api is None:
            try:
                from FlightRadarAPI import FlightRadar24API
                _fr_api = FlightRadar24API()
                print('[FR24] FlightRadarAPI loaded OK')
            except ImportError:
                print('[FR24] FlightRadarAPI not installed — pip install FlightRadarAPI')
                return None
            except Exception as e:
                print(f'[FR24] Init error: {e}')
                return None
    return _fr_api

def _filter_chile(flights):
    """Filter Flight objects to Chile bounding box, return adsb.lol-compatible dicts."""
    ac_list = []
    for f in flights:
        lat = f.latitude
        lon = f.longitude
        if lat is None or lon is None:
            continue
        if not (CL_LAT_MIN <= lat <= CL_LAT_MAX and CL_LON_MIN <= lon <= CL_LON_MAX):
            continue
        ac = {
            'hex': (f.icao_24bit or '').lower(),
            'flight': (f.callsign or '').strip(),
            'lat': lat, 'lon': lon,
            'alt_baro': f.altitude or 0, 'gs': f.ground_speed or 0,
            'track': f.heading or 0, 't': f.aircraft_code or '',
            'r': f.registration or '', 'squawk': f.squawk or '',
            'category': f.airline_icao or '', 'dbFlags': 0,
            'ownOp': f.airline_iata or '',
            'origin': f.origin_airport_iata or '',
            'destination': f.destination_airport_iata or '',
            'vs': f.vertical_speed or 0,
        }
        ac_list.append(ac)
    return ac_list

def _do_fr24_fetch():
    """Single FR24 fetch attempt. Returns (ac_list, error_str)."""
    fr = _get_fr()
    if fr is None:
        return [], 'FlightRadarAPI not available'
    try:
        flights = fr.get_flights()
        ac_list = _filter_chile(flights)
        return ac_list, None
    except Exception as e:
        return [], str(e)


# ── AirNav RadarBox live feed (gRPC-web GetFlights) ──
# The map widget on es.airnavradar.com calls live.airnavradar.com/Flights/GetFlights
# (protobuf over gRPC-web). A valid rb_token (parsed from the homepage <meta name="token">)
# must be sent in the auth field, otherwise the server answers grpc-status 13 (empty).
AIRNAV_HOME = 'https://es.airnavradar.com/'
AIRNAV_RPC = 'https://live.airnavradar.com/Flights/GetFlights'
AIRNAV_UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
             '(KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36')
# Same source whitelist as the map (flight-2viILNQN.js)
AIRNAV_SOURCES = ['adsb', 'adsbsat', 'asdi', 'ocea', 'mlat', 'sate',
                  'uat', 'hfdl', 'esti', 'asdex', 'flarm', 'aust']
# Bounds format = [maxLat, maxLng, minLat, minLng] (the map's getBounds output)
AIRNAV_FILTERS = {'bounds': f'{CL_LAT_MAX},{CL_LON_MAX},{CL_LAT_MIN},{CL_LON_MIN}',
                  'zoom': '8', 'designator': 'iata', 'tz': 'local',
                  'os': 'web', 'projType': 'webmercator'}
AIRNAV_OPTIONS = ['showLastTrails', 'vehicles', 'ground', 'onair']
AIRNAV_SESSION_TTL = 600  # refresh homepage token+cookies every 10 min

_airnav_lock = threading.Lock()
_airnav_cj = http.cookiejar.CookieJar()
_airnav_token = None
_airnav_session_ts = 0

# ── minimal protobuf writers/readers ──
def _pb_varint(n):
    out = b''
    while n > 0x7F:
        out += bytes([(n & 0x7F) | 0x80]); n >>= 7
    return out + bytes([n])

def _pb_fld_str(tag, s):
    b = s.encode()
    return _pb_varint(tag << 3 | 2) + _pb_varint(len(b)) + b

def _pb_fld_bytes(tag, b):
    return _pb_varint(tag << 3 | 2) + _pb_varint(len(b)) + b

def _pb_kv(k, v):
    return _pb_fld_bytes(2, _pb_fld_str(1, k) + _pb_fld_str(2, v))

def _pb_rd_varint(buf, pos):
    result = 0; shift = 0
    while True:
        b = buf[pos]; pos += 1
        result |= (b & 0x7F) << shift
        if not (b & 0x80):
            return result, pos
        shift += 7

def _pb_rd_bytes(buf, pos):
    ln, pos = _pb_rd_varint(buf, pos)
    return buf[pos:pos + ln], pos + ln

def _airnav_build_query(token):
    """FlightsQuery message → gRPC-web frame (0x00 + uint32 BE len + message)."""
    body = b''
    for s in AIRNAV_SOURCES:
        body += _pb_fld_str(1, s)
    for k, v in AIRNAV_FILTERS.items():
        body += _pb_kv(k, v)
    for o in AIRNAV_OPTIONS:
        body += _pb_fld_str(3, o)
    if token:
        body += _pb_fld_bytes(4, _pb_fld_str(1, 'rb_token') + _pb_fld_str(2, token))
    return b'\x00' + len(body).to_bytes(4, 'big') + body

def _airnav_decode_flight(b):
    """Decode one LiveFlight message → dict with named fields (see buffer bundle proto)."""
    f = {}
    pos = 0; end = len(b)
    while pos < end:
        tag, pos = _pb_rd_varint(b, pos)
        field = tag >> 3; wire = tag & 7
        if wire == 2:
            s, pos = _pb_rd_bytes(b, pos)
            name = {2: 'fn', 7: 'act', 11: 'so', 12: 'acr', 13: 'ms', 14: 'org',
                    15: 'dst', 16: 'al', 20: 'sn', 21: 'th1', 23: 'arrIn', 24: 'fir',
                    25: 'tkot', 26: 'eta', 27: 'depa', 30: 'apprcint', 31: 'fplacint',
                    32: 'curint', 33: 'cs', 34: 'st', 36: 'estiso', 39: 'orgAlt',
                    40: 'dstAlt', 41: 'aporgci', 42: 'apdstci', 43: 'deprel',
                    44: 'arrrel', 45: 'div', 46: 'arra', 47: 'lngt', 48: 'atgate'}.get(field)
            if name:
                f[name] = s.decode('utf-8', 'replace')
        elif wire == 0:
            v, pos = _pb_rd_varint(b, pos)
            name = {1: 'fid', 5: 't', 6: 'alt', 8: 'gs', 9: 'hd', 10: 'estihd',
                    17: 'vs', 19: 'sq', 22: 'dist', 29: 'arrau', 35: 'pr'}.get(field)
            if name:
                if v > 0x7FFFFFFFFFFFFFFF:  # signed 64 (int64 fields)
                    v -= 1 << 64
                elif v > 0x7FFFFFFF:        # signed 32 (int32 fields, negative 64-bit varint)
                    v -= 1 << 64
                f[name] = v
        elif wire == 5:
            import struct
            v = struct.unpack('<f', b[pos:pos + 4])[0]; pos += 4
            name = {3: 'la', 4: 'lo', 37: 'nextposla', 38: 'nextposlo'}.get(field)
            if name:
                f[name] = v
        elif wire == 1:
            pos += 8
        else:
            break
    return f

def _airnav_parse(raw):
    """Parse gRPC-web response → (payload, trailer_dict)."""
    payload = b''; trailer = {}
    pos = 0
    while pos + 5 <= len(raw):
        flag = raw[pos]
        ln = int.from_bytes(raw[pos + 1:pos + 5], 'big')
        frame = raw[pos + 5:pos + 5 + ln]
        if flag & 0x80:
            p2 = 0
            while p2 < len(frame):
                t2, p2 = _pb_rd_varint(frame, p2)
                if (t2 >> 3) == 1:
                    kv, p2 = _pb_rd_bytes(frame, p2)
                    k, pk = _pb_rd_bytes(kv, 0)
                    v, _ = _pb_rd_bytes(kv, pk)
                    trailer[k.decode()] = v.decode('utf-8', 'replace')
                else:
                    break
        else:
            payload += frame
        pos += 5 + ln
    return payload, trailer

def _airnav_fetch():
    """Fetch AirNav live flights for Chile. Returns (ac_list, error_str)."""
    global _airnav_token, _airnav_session_ts
    now = time.time()
    try:
        with _airnav_lock:
            token = _airnav_token
            need_session = not token or now - _airnav_session_ts >= AIRNAV_SESSION_TTL
            if need_session:
                req = urllib.request.Request(AIRNAV_HOME, headers={'User-Agent': AIRNAV_UA})
                opener = urllib.request.build_opener(
                    urllib.request.HTTPCookieProcessor(_airnav_cj))
                with opener.open(req, timeout=UPSTREAM_TIMEOUT) as resp:
                    html = resp.read().decode('utf-8', 'replace')
                m = re.search(r'<meta name="token" content="([^"]+)"', html)
                token = m.group(1) if m else None
                if token:
                    _airnav_token = token
                    _airnav_session_ts = now
            body = _airnav_build_query(token)
            req = urllib.request.Request(AIRNAV_RPC, data=body, method='POST', headers={
                'User-Agent': AIRNAV_UA,
                'Content-Type': 'application/grpc-web+proto',
                'X-Grpc-Web': '1',
                'Referer': AIRNAV_HOME,
            })
            opener = urllib.request.build_opener(
                urllib.request.HTTPCookieProcessor(_airnav_cj))
            with opener.open(req, timeout=UPSTREAM_TIMEOUT) as resp:
                raw = resp.read()
    except urllib.error.HTTPError as e:
        return [], f'http {e.code}'
    except Exception as e:
        return [], str(e)
    payload, trailer = _airnav_parse(raw)
    if trailer.get('grpc-status', '0') != '0':
        return [], f"grpc {trailer.get('grpc-status')} {trailer.get('grpc-message', '')}"
    # decode flights
    flights = []
    pos = 0
    while pos < len(payload):
        tag, pos = _pb_rd_varint(payload, pos)
        if (tag >> 3) == 1 and (tag & 7) == 2:
            inner, pos = _pb_rd_bytes(payload, pos)
            flights.append(_airnav_decode_flight(inner))
        elif (tag & 7) == 2:
            _, pos = _pb_rd_bytes(payload, pos)
        elif (tag & 7) == 0:
            _, pos = _pb_rd_varint(payload, pos)
        else:
            break
    ac_list = []
    for f in flights:
        la, lo = f.get('la'), f.get('lo')
        if la is None or lo is None:
            continue
        if not (CL_LAT_MIN <= la <= CL_LAT_MAX and CL_LON_MIN <= lo <= CL_LON_MAX):
            continue
        ac_list.append({
            'hex': (f.get('ms') or '').lower(),
            'flight': (f.get('fn') or f.get('cs') or '').strip(),
            'lat': la, 'lon': lo,
            'alt_baro': f.get('alt') or 0,
            'gs': f.get('gs') or 0,
            'track': f.get('hd') or 0,
            'squawk': str(f.get('sq') or ''),
            'r': f.get('acr') or '',
            't': f.get('act') or '',
            'category': f.get('al') or '',
            'vs': f.get('vs') or 0,
            'origin': f.get('org') or '',
            'destination': f.get('dst') or '',
            'ownOp': '', 'dbFlags': 0,
        })
    return ac_list, None


def _opensky_headers():
    """Return OAuth2 Bearer headers when credentials are configured, else {}."""
    global _osky_token, _osky_token_exp
    if not OPENSKY_CLIENT_ID or not OPENSKY_CLIENT_SECRET:
        return {}
    with _osky_lock:
        if _osky_token and time.time() < _osky_token_exp - 30:
            return {'Authorization': 'Bearer ' + _osky_token}
        body = urllib.parse.urlencode({
            'grant_type': 'client_credentials',
            'client_id': OPENSKY_CLIENT_ID,
            'client_secret': OPENSKY_CLIENT_SECRET,
        }).encode()
        req = urllib.request.Request(OPENSKY_TOKEN_URL, data=body, method='POST', headers={
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json',
        })
        with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as resp:
            data = json.loads(resp.read())
        _osky_token = data.get('access_token')
        _osky_token_exp = time.time() + int(data.get('expires_in', 1800))
        return {'Authorization': 'Bearer ' + _osky_token}


def _fetch_adsbfi(lat, lon, r):
    """Fetch adsb.fi with a global 1 req/s guard (public endpoint limit)."""
    global _adsbfi_last
    url = f'{ADSBFI_BASE}/{lat}/lon/{lon}/dist/{r}'
    with _adsbfi_lock:
        wait = 1.0 - (time.time() - _adsbfi_last)
        if wait > 0:
            time.sleep(wait)
        _adsbfi_last = time.time()
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'application/json',
            'Referer': 'https://adsb.fi/',
        })
        with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as resp:
            raw = resp.read()
    raw_json = json.loads(raw)
    return raw_json.get('ac', [])


# ── Seguridad: usuarios, sesiones, CSRF, rate limit y proxy allowlist ──
def _load_users():
    try:
        with open(USERS_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
        users = data.get('users') if isinstance(data, dict) else None
        return users if isinstance(users, dict) else {}
    except Exception:
        return {}


def _verify_password(user, password):
    users = _load_users()
    rec = users.get(user)
    if not isinstance(rec, dict):
        return False
    try:
        salt = base64.b64decode(rec['salt'])
        expected = base64.b64decode(rec['hash'])
        iterations = int(rec.get('iterations', 240000))
        actual = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, iterations)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _new_session():
    token = secrets.token_urlsafe(32)
    with SESSIONS_LOCK:
        SESSIONS[token] = time.time() + SESSION_TTL
    return token


def _session_valid(token):
    if not token:
        return False
    now = time.time()
    with SESSIONS_LOCK:
        exp = SESSIONS.get(token)
        if not exp:
            return False
        if exp < now:
            SESSIONS.pop(token, None)
            return False
        return True


def _cookie_token(handler):
    raw = handler.headers.get('Cookie', '')
    for part in raw.split(';'):
        key, _, value = part.strip().partition('=')
        if key == SESSION_COOKIE:
            return urllib.parse.unquote(value)
    return None


def _is_authenticated(handler):
    return _session_valid(_cookie_token(handler))


def _same_origin(handler):
    """Bloquea CSRF de otros sitios. Los clientes sin Origin (curl) siguen
    necesitando sesión válida para los endpoints protegidos."""
    origin = handler.headers.get('Origin')
    if not origin:
        return True
    try:
        parsed = urllib.parse.urlsplit(origin)
        return parsed.netloc.lower() == handler.headers.get('Host', '').lower()
    except Exception:
        return False


def _client_ip(handler):
    return handler.client_address[0] if handler.client_address else 'unknown'


def _rate_limit(handler, bucket, limit, window):
    key = (_client_ip(handler), bucket)
    now = time.time()
    with RATE_LOCK:
        count, start = RATE_BUCKETS.get(key, (0, now))
        if now - start > window:
            count, start = 0, now
        count += 1
        RATE_BUCKETS[key] = (count, start)
        return count <= limit


def _proxy_url_allowed(url):
    try:
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme != 'https':
            return False
        host = (parsed.hostname or '').lower()
        if host not in PROXY_ALLOW_HOSTS:
            return False
        try:
            ip = ipaddress.ip_address(host)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                return False
        except ValueError:
            pass
        return True
    except Exception:
        return False


# ── HTTP Handler ──
class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('X-Robots-Tag', 'noindex, nofollow, noarchive')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Permissions-Policy', 'geolocation=(), camera=(), microphone=(self)')
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header(
            'Content-Security-Policy',
            "default-src 'self' https: data: blob:; "
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; "
            "style-src 'self' 'unsafe-inline' https:; "
            "img-src 'self' data: blob: https:; "
            "connect-src 'self' https:; "
            "font-src 'self' data: https:; "
            "media-src 'self' data: blob: https:; "
            "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
        )
        super().end_headers()

    def send_head(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == '/index.html':
            self.path = '/SCEL_ATC_Radar.html'
            path = '/SCEL_ATC_Radar.html'
        if path not in STATIC_ALLOW:
            self.send_error(404, 'Not found')
            return None
        return super().send_head()

    def _send_json(self, data, cache_status='OK', status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Cache', cache_status)
        self.end_headers()
        self._safe_write(data)

    def _send_auth_error(self):
        self._send_json(json.dumps({'ok': False, 'error': 'No autenticado'}).encode(), 'AUTH', 401)

    def _send_rate_error(self):
        self._send_json(json.dumps({'ok': False, 'error': 'Demasiadas solicitudes'}).encode(), 'RATE', 429)

    def _handle_session(self):
        self._send_json(json.dumps({'ok': True, 'authenticated': _is_authenticated(self)}).encode(), 'OK')

    def _handle_logout(self):
        token = _cookie_token(self)
        if token:
            with SESSIONS_LOCK:
                SESSIONS.pop(token, None)
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Set-Cookie', f'{SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
        self.end_headers()
        self._safe_write(json.dumps({'ok': True}).encode())

    def _handle_login(self):
        if not _same_origin(self):
            return self._send_json(json.dumps({'ok': False, 'error': 'Origen no permitido'}).encode(), 'ORIGIN', 403)
        if not _rate_limit(self, 'login', 5, 60):
            return self._send_rate_error()
        try:
            length = int(self.headers.get('Content-Length') or 0)
            if length > 4096:
                raise ValueError('payload demasiado grande')
            raw = self.rfile.read(length) if length > 0 else b''
            data = json.loads(raw.decode('utf-8'))
            user = str(data.get('user', '')).strip()
            password = str(data.get('password', ''))
        except Exception:
            return self._send_json(json.dumps({'ok': False, 'error': 'Solicitud inválida'}).encode(), 'ERR', 400)
        if not user or not password:
            return self._send_json(json.dumps({'ok': False, 'error': 'Usuario y contraseña requeridos'}).encode(), 'ERR', 400)
        if not _verify_password(user, password):
            return self._send_json(json.dumps({'ok': False, 'error': 'Usuario o contraseña incorrectos'}).encode(), 'ERR', 401)
        token = _new_session()
        secure = '; Secure' if (self.headers.get('X-Forwarded-Proto') or '').lower() == 'https' else ''
        cookie = (f'{SESSION_COOKIE}={urllib.parse.quote(token)}; HttpOnly; SameSite=Strict; '
                  f'Path=/; Max-Age={SESSION_TTL}{secure}')
        body = json.dumps({'ok': True, 'user': user}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self._safe_write(body)

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == '/':
            self.send_response(302)
            self.send_header('Location', '/SCEL_ATC_Radar.html')
            self.end_headers()
            return
        if path == '/api/session':
            return self._handle_session()
        if path == '/api/logout':
            return self._handle_logout()
        if path.startswith('/live/') or path.startswith(PROXY_PREFIX):
            if not _is_authenticated(self):
                return self._send_auth_error()
            if not _rate_limit(self, 'live', 120, 60):
                return self._send_rate_error()
        if path.startswith(FR24_PREFIX):
            return self._handle_fr24()
        if path.startswith(OSKY_PREFIX):
            return self._handle_opensky()
        if path.startswith(AIRNAV_PREFIX):
            return self._handle_airnav()
        if path.startswith(ADSBFI_PREFIX):
            return self._handle_adsbfi()
        if path.startswith(LIVE_PREFIX):
            return self._handle_live_chile()
        if path.startswith(FFM_PREFIX):
            return self._handle_ffm()
        if path.startswith(PROXY_PREFIX):
            return self._handle_proxy()
        return super().do_GET()

    def do_POST(self):
        """Guarda fraseologia_editada.json (panel FRASES) y datos_offline.json (sección OFFLINE)."""
        path = urllib.parse.urlsplit(self.path).path
        if path == '/api/login':
            return self._handle_login()
        if path == '/api/logout':
            return self._handle_logout()
        if not _same_origin(self):
            return self._send_json(json.dumps({'ok': False, 'error': 'Origen no permitido'}).encode(), 'ORIGIN', 403)
        if not _is_authenticated(self):
            return self._send_auth_error()
        if not _rate_limit(self, 'save', 30, 60):
            return self._send_rate_error()
        if path == '/save/fraseologia':
            try:
                ln = int(self.headers.get('Content-Length') or 0)
                raw = self.rfile.read(ln) if ln > 0 else b''
                data = json.loads(raw.decode('utf-8'))
                if not isinstance(data, dict) or 'readbacks' not in data:
                    self._send_json(json.dumps({'ok': False, 'error': 'JSON inválido: falta "readbacks"'}).encode(), 'ERR')
                    return
                target = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fraseologia_editada.json')
                tmp = target + '.tmp'
                with open(tmp, 'w', encoding='utf-8') as f:
                    json.dump(data, f, ensure_ascii=False, indent=2)
                os.replace(tmp, target)
                self._send_json(json.dumps({'ok': True, 'archivo': 'fraseologia_editada.json',
                                            'readbacks': len(data.get('readbacks', []))}).encode(), 'OK')
                print(f'[FRASES] Guardado fraseologia_editada.json ({len(data.get("readbacks", []))} readbacks)')
            except Exception as e:
                self._send_json(json.dumps({'ok': False, 'error': str(e)}).encode(), 'ERR')
            return
        if self.path == '/save/datos_offline':
            try:
                ln = int(self.headers.get('Content-Length') or 0)
                raw = self.rfile.read(ln) if ln > 0 else b''
                data = json.loads(raw.decode('utf-8'))
                if not isinstance(data, dict):
                    self._send_json(json.dumps({'ok': False, 'error': 'JSON inválido'}).encode(), 'ERR')
                    return
                target = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'datos_offline.json')
                tmp = target + '.tmp'
                with open(tmp, 'w', encoding='utf-8') as f:
                    json.dump(data, f, ensure_ascii=False, indent=2)
                os.replace(tmp, target)
                total = sum(len(data.get(k, [])) for k in ('mrvac', 'zonas', 'sectores', 'awy', 'rwy', 'fixes', 'star'))
                self._send_json(json.dumps({'ok': True, 'archivo': 'datos_offline.json',
                                            'entradas': total}).encode(), 'OK')
                print(f'[OFFLINE] Guardado datos_offline.json ({total} entradas)')
            except Exception as e:
                self._send_json(json.dumps({'ok': False, 'error': str(e)}).encode(), 'ERR')
            return
        if self.path == '/save/mrvac_html':
            """Reescribe el bloque SECTOR_MIN en SCEL_ATC_Radar.html y main_cur.js (edici?n directa)."""
            try:
                ln = int(self.headers.get('Content-Length') or 0)
                raw = self.rfile.read(ln) if ln > 0 else b''
                data = json.loads(raw.decode('utf-8'))
                mrvac = data.get('mrvac')
                if not isinstance(mrvac, list):
                    self._send_json(json.dumps({'ok': False, 'error': 'JSON invalido: falta "mrvac"'}).encode(), 'ERR')
                    return

                def js(v):
                    return json.dumps(str(v), ensure_ascii=False).replace('<', '\\u003c')

                def num(v):
                    try:
                        x = float(v)
                    except (TypeError, ValueError):
                        x = 0.0
                    t = ('%.5f' % x).rstrip('0').rstrip('.')
                    return t if t else '0'

                def build_block(eol):
                    lines = ['const SECTOR_MIN = {']
                    for z in mrvac:
                        name = str(z.get('name') or '')
                        key = re.sub(r'[^A-Za-z0-9_]', '_', name)
                        if not key or key[0].isdigit():
                            key = 'S_' + key
                        lines.append('  %s: {' % key)
                        lines.append('    name: %s,' % js(name))
                        lines.append('    alt: %s,' % js(z.get('alt') or ''))
                        if z.get('altEdited'):
                            lines.append('    altEdited: true,')
                        lines.append('    fill: %s,' % js(z.get('fill') or 'rgba(0,180,90,.02)'))
                        lines.append('    stroke: %s,' % js(z.get('stroke') or 'rgba(0,200,100,.35)'))
                        lines.append('    vertices: [')
                        for p in (z.get('vertices') or []):
                            if isinstance(p, (list, tuple)) and len(p) >= 2:
                                lines.append('      {x: %s, y: %s},' % (num(p[0]), num(p[1])))
                        lines.append('    ]')
                        lines.append('  },')
                    lines.append('};')
                    return eol.join(lines)

                def replace_in_file(target):
                    with open(target, 'rb') as f:
                        blob = f.read()
                    bom = blob.startswith(b'\xef\xbb\xbf')
                    text = blob.decode('utf-8-sig')
                    eol = '\r\n' if '\r\n' in text else '\n'
                    new_block = build_block(eol)
                    pat = re.compile(r'const SECTOR_MIN = \{.*?\n\};', re.S)
                    if not pat.search(text):
                        return False, 'no se encontro SECTOR_MIN en ' + os.path.basename(target)
                    text2, n = pat.subn(lambda m: new_block, text, count=1)
                    if n != 1:
                        return False, 'SECTOR_MIN ambiguo en ' + os.path.basename(target)
                    tmp = target + '.tmp'
                    with open(tmp, 'wb') as f:
                        f.write((b'\xef\xbb\xbf' if bom else b'') + text2.encode('utf-8'))
                    os.replace(tmp, target)
                    return True, os.path.basename(target)

                base = os.path.dirname(os.path.abspath(__file__))
                targets = [os.path.join(base, 'SCEL_ATC_Radar.html'), os.path.join(base, 'main_cur.js')]
                updated = []
                errors = []
                for t in targets:
                    if not os.path.exists(t):
                        continue
                    ok, msg = replace_in_file(t)
                    (updated if ok else errors).append(msg)
                if not updated:
                    raise Exception('; '.join(errors) or 'no se actualizo ningun archivo')
                self._send_json(json.dumps({'ok': True, 'archivo': ' + '.join(updated),
                                            'sectores': len(mrvac), 'errors': errors}).encode(), 'OK')
                print('[MRVAC] Guardado SECTOR_MIN en %s (%d sectores)' % (', '.join(updated), len(mrvac)))
            except Exception as e:
                self._send_json(json.dumps({'ok': False, 'error': str(e)}).encode(), 'ERR')
            return
        self._send_json(json.dumps({'ok': False, 'error': 'endpoint desconocido: ' + self.path}).encode(), 'ERR')

    def _handle_fr24(self):
        """Flightradar24 scraper — returns empty [] if rate-limited or still warming."""
        cache_key = 'fr24_chile'
        now = time.time()
        with _cache_lock:
            cached = _cache.get(cache_key)
            if cached and now - cached[1] < CACHE_TTL:
                self._send_json(cached[0], 'HIT')
                return
        # Fetch fresh (lazy init — first request triggers FR24 loading)
        ac_list, err = _do_fr24_fetch()
        if ac_list:
            result = json.dumps({'ac': ac_list, 'total': len(ac_list), 'source': 'flightradar24'}).encode()
            with _cache_lock:
                _cache[cache_key] = (result, now)
            self._send_json(result, 'MISS')
            print(f'[FR24] Served {len(ac_list)} Chile aircraft')
            return
        # Serve stale cache or empty
        with _cache_lock:
            stale = _cache.get(cache_key)
        if stale:
            self._send_json(stale[0], 'STALE')
        else:
            self._send_json(json.dumps({'ac': [], 'note': err or 'no_data', 'source': 'flightradar24'}).encode(), 'MISS')

    def _handle_live_chile(self):
        """adsb.lol endpoint — fast, reliable, no auth needed."""
        params = {}
        if '?' in self.path:
            qs = self.path.split('?', 1)[1]
            for kv in qs.split('&'):
                k, v = kv.split('=', 1) if '=' in kv else (kv, '')
                params[k] = v
        lat = float(params.get('lat', '-33.45'))
        lon = float(params.get('lon', '-70.66'))
        r = int(params.get('r', '750'))
        cache_key = f'adsb_{lat}_{lon}_{r}'
        now = time.time()
        with _cache_lock:
            c = _cache.get(cache_key)
            if c and now - c[1] < LOL_TTL:
                self._send_json(c[0], 'HIT')
                return
        try:
            url = f'{ADSB_LOL_BASE}/{lat}/{lon}/{r}'
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json',
            }
            if ADSB_LOL_KEY:
                headers['x-api-key'] = ADSB_LOL_KEY
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as resp:
                raw = resp.read()
            raw_json = json.loads(raw)
            aircraft = raw_json.get('ac', [])
            # Return ALL aircraft in radius (no Chile filter — client filters by viewport)
            result = json.dumps({
                'ac': aircraft, 'total': len(aircraft), 'source': 'adsb.lol'
            }).encode()
            with _cache_lock:
                _cache[cache_key] = (result, now)
            self._send_json(result, 'MISS')
        except urllib.error.HTTPError as e:
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], 'STALE')
            else:
                self.send_response(e.code)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e)}).encode())
        except Exception as e:
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], 'STALE')
            else:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e)}).encode())

    def _handle_adsbfi(self):
        """adsb.fi open data — point/radius up to 250 NM, no key, 1 req/s."""
        params = {}
        if '?' in self.path:
            qs = self.path.split('?', 1)[1]
            for kv in qs.split('&'):
                k, v = kv.split('=', 1) if '=' in kv else (kv, '')
                params[k] = v
        lat = float(params.get('lat', '-33.45'))
        lon = float(params.get('lon', '-70.66'))
        r = min(250, max(1, int(float(params.get('r', '250')))))
        cache_key = f'adsbfi_{lat}_{lon}_{r}'
        now = time.time()
        with _cache_lock:
            c = _cache.get(cache_key)
            if c and now - c[1] < CACHE_TTL:
                self._send_json(c[0], 'HIT')
                return
        try:
            aircraft = _fetch_adsbfi(lat, lon, r)
            result = json.dumps({
                'ac': aircraft, 'total': len(aircraft), 'source': 'adsb.fi'
            }).encode()
            with _cache_lock:
                _cache[cache_key] = (result, now)
            self._send_json(result, 'MISS')
        except urllib.error.HTTPError as e:
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], 'STALE')
            else:
                self.send_response(e.code)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e)}).encode())
        except Exception as e:
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], 'STALE')
            else:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e)}).encode())

    def _handle_ffm(self):
        """FreeFlightMap 250 NM area (free key; aggregates adsb.lol/adsb.fi)."""
        if not FFM_API_KEY:
            self._send_json(json.dumps({'ac': [], 'total': 0, 'source': 'freeflightmap', 'configured': False}).encode(), 'NOKEY')
            return
        params = {}
        if '?' in self.path:
            qs = self.path.split('?', 1)[1]
            for kv in qs.split('&'):
                k, v = kv.split('=', 1) if '=' in kv else (kv, '')
                params[k] = v
        lat = float(params.get('lat', '-33.45'))
        lon = float(params.get('lon', '-70.66'))
        r = min(250, max(1, int(float(params.get('r', '250')))))
        cache_key = f'ffm_{lat}_{lon}_{r}'
        now = time.time()
        with _cache_lock:
            c = _cache.get(cache_key)
            if c and now - c[1] < FFM_TTL:
                self._send_json(c[0], c[2] if len(c) > 2 else 'MISS')
                return
        try:
            url = f'{FFM_BASE}/v1/positions?lat={lat}&lon={lon}&radiusNm={r}'
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'X-API-Key': FFM_API_KEY,
                'Accept': 'application/json',
            }
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as resp:
                raw = resp.read()
            raw_json = json.loads(raw)
            ac_list = []
            for a in raw_json.get('aircraft', []):
                ac_list.append({
                    'hex': (a.get('hex') or '').lower(),
                    'flight': (a.get('callsign') or '').strip(),
                    'lat': a.get('lat'),
                    'lon': a.get('lon'),
                    'alt_baro': a.get('altitude') if a.get('altitude') is not None else 0,
                    'gs': a.get('groundSpeed') if a.get('groundSpeed') is not None else 0,
                    'track': a.get('track') if a.get('track') is not None else 0,
                    'squawk': a.get('squawk') or '',
                    'r': a.get('registration') or '',
                    't': a.get('type') or '',
                })
            total = len(ac_list)
            result = json.dumps({'ac': ac_list, 'total': total, 'source': 'freeflightmap'}).encode()
            with _cache_lock:
                _cache[cache_key] = (result, now, 'MISS')
            self._send_json(result, 'MISS')
            print(f'[FreeFlightMap] Served {total} aircraft')
        except urllib.error.HTTPError as e:
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], stale[2] if len(stale) > 2 else 'STALE')
                print(f'[FreeFlightMap] HTTP error {e.code} — serving stale cache')
            else:
                self.send_response(e.code)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e), 'source': 'freeflightmap'}).encode())
        except Exception as e:
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], stale[2] if len(stale) > 2 else 'STALE')
                print(f'[FreeFlightMap] Error {e} — serving stale cache')
            else:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e), 'source': 'freeflightmap'}).encode())

    def _handle_opensky(self):
        """OpenSky Network — 250 NM N/S box; optional OAuth2 for 10x credits."""
        cache_key = 'opensky_chile'
        now = time.time()
        with _cache_lock:
            c = _cache.get(cache_key)
            if c and now - c[1] < OSKY_TTL:
                self._send_json(c[0], 'HIT')
                return
        try:
            # Caja 250 NM N/S de SCEL (~24 sq° = 1 crédito anónimo)
            url = f'https://opensky-network.org/api/states/all?lamin={OSKY_LAT_MIN}&lamax={OSKY_LAT_MAX}&lomin={OSKY_LON_MIN}&lomax={OSKY_LON_MAX}'
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json',
            }
            headers.update(_opensky_headers())
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as resp:
                raw = resp.read()
            raw_json = json.loads(raw)
            states = raw_json.get('states', [])
            # Convert OpenSky state vectors to adsb.lol-compatible format
            ac_list = []
            for sv in states:
                if not isinstance(sv, (list, tuple)) or len(sv) < 11:
                    continue
                ac_list.append({
                    'hex': (sv[0] or '').lower(),
                    'flight': (sv[1] or '').strip(),
                    'lat': sv[6], 'lon': sv[5],
                    'alt_baro': sv[7] or 0,
                    'gs': sv[9] or 0,
                    'track': sv[10] or 0,
                    'squawk': sv[14] or '',
                    'r': '', 't': '',
                })
            result = json.dumps({
                'ac': ac_list, 'total': len(ac_list), 'source': 'opensky'
            }).encode()
            with _cache_lock:
                _cache[cache_key] = (result, now)
            self._send_json(result, 'MISS')
            print(f'[OpenSky] Served {len(ac_list)} aircraft')
        except Exception as e:
            # Serve stale cache if we have it (keeps the map populated when
            # OpenSky is slow/rate-limited), otherwise a clean 502.
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], 'STALE')
                print(f'[OpenSky] Error {e} — serving stale cache')
            else:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e)}).encode())

    def _handle_airnav(self):
        """AirNav RadarBox — full Chile coverage via gRPC-web GetFlights."""
        cache_key = 'airnav_chile'
        now = time.time()
        with _cache_lock:
            c = _cache.get(cache_key)
            if c and now - c[1] < CACHE_TTL:
                self._send_json(c[0], 'HIT')
                return
        try:
            ac_list, err = _airnav_fetch()
            if ac_list:
                result = json.dumps({
                    'ac': ac_list, 'total': len(ac_list), 'source': 'airnav'
                }).encode()
                with _cache_lock:
                    _cache[cache_key] = (result, now)
                self._send_json(result, 'MISS')
                print(f'[AirNav] Served {len(ac_list)} Chile aircraft')
                return
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], 'STALE')
                print(f'[AirNav] No data ({err}) — serving stale cache')
            else:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': err or 'no_data', 'source': 'airnav'}).encode())
        except Exception as e:
            with _cache_lock:
                stale = _cache.get(cache_key)
            if stale:
                self._send_json(stale[0], 'STALE')
            else:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                
                self.end_headers()
                self._safe_write(json.dumps({'ac': [], 'error': str(e)}).encode())

    def _handle_proxy(self):
        """Pass-through CORS proxy."""
        raw_path = self.path[len(PROXY_PREFIX):]
        if '?' in raw_path:
            target_url = urllib.parse.unquote(raw_path.split('?')[0]) + '?' + raw_path.split('?', 1)[1]
        else:
            target_url = urllib.parse.unquote(raw_path)
        if not target_url.startswith('http'):
            self.send_error(400, 'Bad proxy URL')
            return
        if not _proxy_url_allowed(target_url):
            self.send_error(403, 'URL no permitida por el proxy')
            return
        now = time.time()
        with _cache_lock:
            c = _cache.get(target_url)
            if c and now - c[1] < CACHE_TTL:
                self._send_json(c[0], 'HIT')
                return
        try:
            req = urllib.request.Request(target_url, headers={
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json',
            })
            with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as resp:
                data = resp.read()
            with _cache_lock:
                _cache[target_url] = (data, now)
            self._send_json(data, 'MISS')
        except urllib.error.HTTPError as e:
            body = e.read() if hasattr(e, 'read') else b'{}'
            self.send_response(e.code)
            self.send_header('Content-Type', 'application/json')
            
            self.end_headers()
            self._safe_write(body if body else json.dumps({'error': str(e)}).encode())
        except Exception as e:
            self.send_response(502)
            self.send_header('Content-Type', 'application/json')
            
            self.end_headers()
            self._safe_write(json.dumps({'error': str(e)}).encode())

    def _safe_write(self, data):
        """Write response bytes, tolerating clients that aborted the request
        (ConnectionAbortedError / BrokenPipeError are normal when the browser
        cancels a fetch — the upstream already timed out on its own)."""
        try:
            self.wfile.write(data)
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            pass  # client went away — nothing to send
        except OSError:
            pass

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Allow', 'GET, POST, OPTIONS')
        self.end_headers()

    def log_message(self, format, *args):
        msg = str(args[0]) if args else ''
        if '/proxy/' in msg or '/live/' in msg:
            return
        super().log_message(format, *args)


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


if __name__ == '__main__':
    os.chdir(ROOT_DIR)
    with ThreadedHTTPServer((HOST, PORT), Handler) as httpd:
        print('  SCEL ATC Radar — Servidor activo')
        print(f'  http://localhost:{PORT}/SCEL_ATC_Radar.html')
        if HOST not in ('127.0.0.1', 'localhost'):
            print(f'  [AVISO] Escuchando en {HOST}:{PORT}. Expuesto a la red.')
        print(f'  FR24:  {PORT}/live/fr24')
        print(f'  ADSB:  {PORT}/live/chile')
        print(f'  ADSBfi:{PORT}/live/adsbfi')
        print(f'  AIRNAV:{PORT}/live/airnav')
        print(f'  FreeFlightMap:{PORT}/live/ffm')
        print(f'  Proxy: {PORT}/proxy/<url>')
        print(f'  Cache: {CACHE_TTL}s  |  Ctrl+C para detener')
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\n  Servidor detenido.')
