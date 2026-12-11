# Auditoría de seguridad — SCEL ATC Radar

**Fecha:** 2026-12-10  
**Alcance:** `server.py`, `server.js`, `live_server.py`, `SCEL_ATC_Radar.html`, `users.xml`, despliegue Netlify/GitHub Pages y archivos auxiliares del proyecto.

---

## 1. Resumen ejecutivo

Se encontraron **vulnerabilidades críticas** que permitían:

- Leer la contraseña de acceso desde `users.xml` y saltarse el login.
- Modificar archivos del proyecto sin autenticación (`/save/*`).
- Usar el servidor como proxy abierto para atacar servicios internos o hacer scraping (`/proxy/`).
- Descargar el código fuente, credenciales, informes, ZIPs y copias de desarrollo.
- Ejecutar acciones desde cualquier sitio web contra el servidor local (CORS `*` + CSRF).

También se detectó **path traversal** en `server.js` y exposición del servidor en toda la red local (`0.0.0.0`).

Se aplicaron reparaciones en los tres servidores y en el frontend. El detalle está en la sección 4.

> **Límite importante:** cualquier código que llega al navegador (HTML/JS) puede ser copiado por un usuario con conocimientos técnicos. No existe una forma 100 % efectiva de impedir la copia de un frontend. Lo que sí se puede hacer es impedir el robo de datos, la modificación remota, el scraping automatizado y el acceso no autorizado al backend. Para proteger el código en sí hacen falta medidas legales/comerciales o ejecutar la parte sensible en un servidor.

---

## 2. Metodología

1. Revisión de rutas HTTP, archivos servidos, autenticación, CORS, proxy, escritura de archivos y configuración de red.
2. Búsqueda de secretos, credenciales, tokens y archivos sensibles en el repositorio.
3. Pruebas de humo contra el servidor local: login, sesión, endpoints protegidos, SSRF, archivos privados y cabeceras.
4. Corrección y validación de sintaxis (`py_compile`, `node --check`) y pruebas HTTP.

---

## 3. Hallazgos

| # | Severidad | Hallazgo | Evidencia | Impacto | Estado |
|---|-----------|----------|-----------|---------|--------|
| 1 | **Crítica** | `users.xml` público con contraseña en texto plano y login 100 % cliente | `users.xml` se servía en la raíz; el HTML hacía `fetch('users.xml')` y comparaba la contraseña en JS | Cualquiera podía leer la contraseña, entrar, o saltarse el modal con DevTools | **Corregido**: credenciales movidas a `private/`, hash PBKDF2, login contra `/api/login` |
| 2 | **Crítica** | Endpoints `/save/*` sin autenticación | `POST /save/datos_offline`, `/save/fraseologia`, `/save/mrvac_html` escribían archivos sin sesión | Un atacante o cualquier web visitada por el operador podía sobrescribir datos o inyectar contenido en el HTML | **Corregido**: sesión + same-origin + rate limit |
| 3 | **Crítica** | Proxy abierto (`/proxy/<url>`) = SSRF | `_handle_proxy` hacía `urlopen` a cualquier URL `http*` | Acceso a `localhost`, red interna, metadatos cloud, otros servicios y scraping | **Corregido**: solo HTTPS + allowlist de dominios + bloqueo de IP privadas |
| 4 | **Alta** | Servidor estático exponía todo el directorio | `SimpleHTTPRequestHandler` servía `server.py`, `.bat`, `.md`, `.zip`, PDFs, `users.xml`, etc. | Fuga de código, credenciales, informes y material de trabajo | **Corregido**: whitelist estricta de archivos públicos |
| 5 | **Alta** | CORS `Access-Control-Allow-Origin: *` en todos los endpoints | Cabecera `*` en respuestas JSON y `OPTIONS` | Cualquier sitio web podía leer respuestas del servidor local y enviar peticiones | **Corregido**: CORS eliminado; solo same-origin |
| 6 | **Alta** | Servidor expuesto en `0.0.0.0` | `ThreadedHTTPServer(('0.0.0.0', PORT), ...)` y `server.listen(8777, '0.0.0.0')` | Cualquier equipo de la LAN podía acceder | **Corregido**: por defecto `127.0.0.1`; `RADAR_HOST` solo si se necesita |
| 7 | **Alta** | Path traversal en `server.js` | `filePath = '.' + decodeURIComponent(req.url...)` sin normalizar | Lectura de archivos fuera del proyecto con `../` | **Corregido**: `path.resolve` + whitelist + comprobación de prefijo |
| 8 | **Alta** | El login cliente no es una frontera de seguridad | El modal se puede ocultar con DevTools; el HTML/JS es público | Falsa sensación de acceso restringido en GitHub Pages/Netlify | **Mitigado en servidor local**; para hosting estático se requiere protección externa (ver sección 6) |
| 9 | **Media** | Sin rate limiting | No había límite en `/live/*`, `/proxy/*`, `/save/*` ni login | Scraping, fuerza bruta y agotamiento de cuotas de APIs | **Corregido**: límites por IP |
| 10 | **Media** | Sin cabeceras de seguridad | No había CSP, `X-Frame-Options`, `nosniff`, etc. | Clickjacking, MIME sniffing, menos defensa ante XSS | **Corregido**: CSP, XFO, XCTO, Referrer-Policy, Permissions-Policy, COOP/CORP |
| 11 | **Media** | Sin anti-indexado | Páginas y datos podían ser indexados | Scraping por buscadores y bots | **Corregido**: `X-Robots-Tag` y `robots.txt` |
| 12 | **Media** | `server.js` sin CSRF en POST | `POST /save/*` aceptaba peticiones de cualquier origen | Escritura de archivos desde una web maliciosa | **Corregido**: same-origin + token opcional `RADAR_SAVE_TOKEN` |
| 13 | **Baja** | Token público de Mapbox en el HTML | `pk.eyJ1...` es un token público por diseño | Uso no autorizado del token si no se restringe | **Recomendación**: limitar por URL en el panel de Mapbox |
| 14 | **Baja** | Claves de API en variables de entorno | `FFM_API_KEY`, `OPENSKY_CLIENT_SECRET`, `ADSB_LOL_API_KEY` | Riesgo si se filtran en el repo o en logs | **Bien**: no están en el HTML; se añadió `.gitignore` y se retiró `users.xml` |
| 15 | **Baja** | Copia pública en `netlify-deploy/` | Contiene `index.html` y datos, sin `users.xml` | No expone credenciales, pero es una copia completa del frontend | **Aceptable** si el deploy es público; no subir secretos ahí |

---

## 4. Reparaciones aplicadas

### 4.1 `server.py`

- **Autenticación real en servidor**
  - `POST /api/login` valida usuario/contraseña con PBKDF2-HMAC-SHA256 (240 000 iteraciones).
  - Cookie `radar_session` con `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=28800`.
  - `GET /api/session` indica si hay sesión.
  - `POST/GET /api/logout` invalida la sesión.
- **Protección de endpoints**
  - `/live/*` y `/proxy/*` requieren sesión.
  - `/save/*` requiere sesión, same-origin y rate limit.
- **Anti-SSRF**
  - Solo `https://`.
  - Allowlist: `api.adsb.lol`, `opendata.adsb.fi`, `opensky-network.org`, `auth.opensky-network.org`, `api.freeflightmap.com`, `es.airnavradar.com`, `live.airnavradar.com`, `api.mapbox.com`.
  - Bloqueo de IP privadas/loopback/link-local/reservadas.
- **Whitelist estática**
  - Solo se sirven: `SCEL_ATC_Radar.html`, `coast_xy_smooth.js`, `border_xy.js`, XML/JSON necesarios, imágenes de referencia, `favicon.ico`, `robots.txt`.
  - `server.py`, `.bat`, `.md`, `.zip`, PDFs, `users.xml`, `private/`, `tests/`, `TRASH/`, `netlify-deploy/` quedan fuera.
- **Rate limiting**
  - `/live/*` y `/proxy/*`: 120 req/min por IP.
  - `/save/*`: 30 req/min por IP.
  - Login: 5 intentos/min por IP.
- **Cabeceras**
  - CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP, `X-Robots-Tag`.
- **Red**
  - Por defecto escucha en `127.0.0.1:8000`.
  - Se puede cambiar con `RADAR_HOST` / `RADAR_PORT`, pero avisa si se expone a la red.
- **CORS**
  - Eliminado `Access-Control-Allow-Origin: *`.
  - `OPTIONS` ya no autoriza orígenes arbitrarios.

### 4.2 `SCEL_ATC_Radar.html`

- El login ya **no lee `users.xml`**.
- El formulario hace `POST /api/login` con `fetch`, guarda la cookie de sesión y oculta el modal solo si el servidor responde `ok`.
- Se eliminó el selector manual de `users.xml`.
- Si no hay servidor de autenticación, el login falla cerrado y muestra un aviso.
- Se actualizaron comentarios y el diagnóstico de archivos externos.

### 4.3 Credenciales

- `private/users.json` contiene el usuario `atc2027` con hash PBKDF2.
- `users.xml` se retiró de la raíz pública y se eliminó el respaldo con contraseña en texto plano.
- `private/` está en `.gitignore` y **no se sirve por HTTP**.

**Cambiar contraseña:**

```bash
wsl python3 /mnt/c/openwork/radarnote31/private/set_password.py atc2027
```

El script pide la nueva contraseña dos veces y reescribe el hash. No guarda texto plano.

### 4.4 `server.js`

- Corregido **path traversal**: `path.resolve` + whitelist + verificación de prefijo.
- Escucha en `127.0.0.1` por defecto (`RADAR_HOST`/`RADAR_PORT` opcionales).
- Whitelist estática.
- Cabeceras de seguridad.
- POST `/save/*`: same-origin y token opcional `RADAR_SAVE_TOKEN`.
- `RADAR_SAVE_TOKEN` se envía como cabecera `X-Radar-Token` si se configura.

> `server.js` es un servidor de desarrollo heredado. Para el flujo completo con login y sesiones usa `server.py`.

### 4.5 `live_server.py`

- Whitelist estática.
- Proxy limitado a la allowlist.
- Same-origin en POST.
- Cabeceras de seguridad.
- Sin CORS `*`.
- Sigue escuchando en `127.0.0.1`.
- **No implementa login de usuario**: es un servidor heredado para desarrollo local. Para el flujo protegido usa `server.py`.

### 4.6 Otros archivos

- `.gitignore`: excluye `private/`, `.env`, claves, `__pycache__`, ZIP, informes y carpetas de trabajo.
- `robots.txt`: `Disallow: /`.
- `actualizar_deploy.bat`: copia `robots.txt` al deploy.

---

## 5. Verificación realizada

- `python3 -m py_compile server.py live_server.py` → OK.
- `node --check server.js` → OK.
- Pruebas HTTP locales:
  - `GET /` → redirige a `SCEL_ATC_Radar.html`.
  - `GET /SCEL_ATC_Radar.html` → 200.
  - `GET /users.xml` → 404.
  - `GET /server.py` → 404.
  - `GET /private/users.json` → 404.
  - `GET /live/chile` sin sesión → 401.
  - `POST /api/login` con credenciales correctas → 200 + `Set-Cookie` HttpOnly.
  - `GET /api/session` con cookie → `authenticated: true`.
  - `POST /save/datos_offline` sin sesión → 401.
  - `GET /proxy/http://127.0.0.1:.../server.py` → 403.
- Cabeceras comprobadas: CSP, XFO, XCTO, CORP y `Set-Cookie` con `HttpOnly; SameSite=Strict`.

---

## 6. Riesgos restantes y recomendaciones

### 6.1 El frontend se puede copiar

`SCEL_ATC_Radar.html` contiene todo el código. Cualquiera con el archivo puede copiarlo. Las medidas aplicadas evitan fugas de credenciales y modificaciones remotas, pero **no impiden la copia del HTML/JS**.

Para reducir el riesgo:

1. **No publiques el código fuente en GitHub si es privado.** Usa un repositorio privado y despliega desde ahí.
2. **Protege el sitio con autenticación de plataforma**, no con JS:
   - Cloudflare Access.
   - Netlify Identity / password protection.
   - Vercel Password Protection.
   - Basic Auth en un reverse proxy (Nginx/Caddy).
3. **Ofusca/minifica** el JS solo como disuasión. No es seguridad real.
4. **Añade licencia y aviso de copyright** visible y en el código.
5. **Marca de agua** con usuario/institución si el curso es privado.
6. **No incluyas datos sensibles** (coordenadas privadas, claves, credenciales) en el frontend.

### 6.2 GitHub Pages / Netlify estático

En hosting estático no hay backend para `/api/login`, `/save/*` ni `/live/*`. El HTML detecta que `/api/session` no existe, oculta el modal y entra en **modo público** para no romper GitHub Pages/Netlify. Ese modo no tiene seguridad real. Opciones:

- **Demo pública:** elimina el modal de login y asume que el código es público; protege solo los datos que no quieras exponer.
- **Acceso restringido:** pon el sitio detrás de Cloudflare Access, Netlify Identity, Vercel Password Protection o un proxy con Basic Auth.
- **Funciones serverless:** implementa `/api/login` y `/api/session` en Netlify Functions/Cloudflare Workers y protege `/save/*` con esa sesión.

### 6.3 Claves y tokens

- `FFM_API_KEY`, `OPENSKY_CLIENT_SECRET` y `ADSB_LOL_API_KEY` deben vivir solo en variables de entorno del servidor.
- No los pongas en `netlify-deploy/`, `SCEL_ATC_Radar.html` ni en el repositorio.
- El token de Mapbox es público, pero restringe su uso por dominio en el panel de Mapbox.
- Si alguna clave estuvo expuesta, rótala.

### 6.4 Scraping

Las medidas aplicadas (sesión, rate limit, `robots.txt`, `X-Robots-Tag`, whitelist) reducen el scraping automatizado, pero no lo eliminan por completo. Para datos realmente sensibles:

- Sirve los datos desde un backend con autenticación.
- Aplica cuotas por usuario.
- Registra y alerta sobre patrones anómalos.
- Considera firmar o caducar los datos.

### 6.5 XSS y contenido dinámico

No se encontró un punto claro de ejecución de comandos ni de SQL: el proyecto no usa shell ni base de datos. El frontend dibuja la etiqueta radar en canvas y usa plantillas propias. Sin embargo, la CSP incluye `'unsafe-inline'` y `'unsafe-eval'` por compatibilidad con el código existente. Si en el futuro se insertan textos externos (callsign, origen/destino, METAR, etc.) con `innerHTML`, hay que escaparlos o usar `textContent`. El CSP actual reduce el impacto de un XSS, pero no lo elimina.

---

## 7. Checklist para desplegar

- [ ] Cambiar la contraseña con `private/set_password.py`.
- [ ] Verificar que `private/` no está en el repositorio ni en el deploy.
- [ ] Confirmar que `users.xml` ya no existe en la raíz pública.
- [ ] Ejecutar `python server.py` y probar login, sesión y live.
- [ ] Confirmar que `GET /server.py`, `/users.xml` y `/private/...` devuelven 404.
- [ ] Confirmar que `/live/*` sin sesión devuelve 401.
- [ ] Confirmar que `/proxy/http://127.0.0.1...` devuelve 403.
- [ ] Si se publica en GitHub Pages/Netlify, decidir si el sitio será público o se protegerá con Cloudflare Access/Netlify Identity.
- [ ] Rotar cualquier clave que haya estado en un archivo público.

---

## 8. Archivos modificados

- `server.py`
- `SCEL_ATC_Radar.html`
- `server.js`
- `live_server.py`
- `actualizar_deploy.bat`
- `.gitignore`
- `robots.txt`
- `private/users.json` (nuevo, no commitear)
 - `private/set_password.py` (herramienta local, no commitear)

## 7. Actualización 2026-12-11

### Nuevos hallazgos

- **XSS en sinks de `innerHTML`**: `showLiveCtx` (línea ~6829), `openStarPicker` (línea ~7963), `_frasesCard`/`_frasesRender` (líneas ~10605‑10631), `_offCard` (línea ~11006), resultado de formulario (líneas ~11395/11434). Los valores se insertan sin escapar, permitiendo XSS reflejado o almacenado.

- **Clave TTS Azure en `localStorage`**: bajo `LSKEY='scel_voz_motor_v1'`; la región `st.region` se interpoló en `https://<region>.tts.speech.microsoft.com/...` sin validación, lo que permite exfiltrar la clave a un host arbitrario si el HTML es manipulado.

- **Token Mapbox `pk.*`**: incluido públicamente en `GMAP_TILE_URL`; recomendación restringir por dominio en el panel de Mapbox.

- **Proxies CORS públicos**: la app usa `api.allorigins.win`, `api.codetabs.com`, `api.cors.lol`, `r.jina.ai`; riesgo de integridad/privacidad; considerar proxies propios o validación de respuestas.

- **Reverse tabnabbing**: `window.open(AIPMAP_URL, ...)` sin `noopener,noreferrer`; añadir al segundo argumento.

- **Despliegue stale y `editor_callsigns.html`**: `netlify-deploy` contiene índice antiguo y `editor_callsigns.html` no copiado por `actualizar_deploy.bat` pero se sube al arrastrar la carpeta completa; limpiar y ejecutar el bat.

- **CSP**: incluye `'unsafe-inline'` y `'unsafe-eval'` por compatibilidad; quitar `'unsafe-eval'` al no haber uso de `eval` ni `new Function` en el código.

- **Sin límite de cuerpo POST** en `/save/*` de `server.py` y `server.js`; añadir cap tamaño máximo (1 MB) para evitar DoS.

- **Caché sin límite** en `server.py` y `server.js` con claves arbitrarias `lat/lon/r`; añadir TTL y tamaño máximo.

- **Validación de parámetros** en `/live/chile` y `/proxy/`; `lat`/`lon` deben ser finitos y `r` limitado (1‑250).

- **ACL NTFS en `private/users.json`**: legible y modificable por cualquier usuario local; restringir a propietario y Administradores con `icacls`.

- **Historial Git** posible `users.xml` con contraseña en texto plano; si se subió antes, rotar contraseña y purgar historial.

- **Logout CSRF** posible en `server.py` si `SameSite=Strict` no suficiente; añadir `Origin` check o `SameSite=Lax`.

### Recomendaciones de parcheo

1. Escapar todo `innerHTML` con función `_escHtml` (o `textContent`) en los sinks listados.
2. Añadir límite de tamaño a `readBody` en `server.py` y `server.js` (ej. 1 MB).
3. Validar `lat`, `lon` finitos y `r` en rangos permitidos en `/live/chile` y `/proxy/`.
4. Restringir `Secure` cookie solo en HTTPS directo; añadir `X-Forwarded-Proto` solo detrás de proxy de confianza.
5. Añadir `SameSite=Lax` o `Strict` y `Origin` check a logout.
6. Ejecutar `python -m py_compile server.py live_server.py` y `node --check server.js` después de parchear.
7. Limpiar `netlify-deploy` de archivos no deseados y ejecutar `actualizar_deploy.bat` para reflejar whitelist.
8. Rotar contraseña con `private/set_password.py` y asegurar que `private/` tenga ACL restrictiva.

### Verificación posterior

- Probar que `GET /fraseologia_editada.json` y `GET /datos_offline.json` requieren sesión (401 si no).
- Confirmar que `/proxy/http://...` devuelve 403 sin sesión.
- Revisar cabeceras CSP en respuesta `GET /`.
- Ejecutar pruebas de humo contra login, sesión y live.
