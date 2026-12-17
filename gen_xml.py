#!/usr/bin/env python3
import re
import os

STAR_ASSIGNMENTS = {
    "Chile_Norte": ["UMKAL7C", "SIMOK7B", "EROLO8A"],
    "Chile_Sur": ["EROLO8A", "SUKSA2A", "ASIMO7D"],
    "Argentina": ["ASIMO7D", "EROLO8A", "SIMOK7B"],
    "Brazil": ["SIMOK7B", "UMKAL7C", "EROLO8A"],
    "USA": ["SIMOK7B", "ASIMO7D", "EROLO8A"],
    "Spain": ["SIMOK7B", "UMKAL7C", "EROLO8A"],
    "Colombia": ["UMKAL7C", "SIMOK7B", "EROLO8A"],
    "Peru": ["UMKAL7C", "SIMOK7B", "EROLO8A"],
    "default": ["UMKAL7C", "SIMOK7B", "EROLO8A", "ASIMO7D", "SUKSA2A"]
}

def detectar_region(bloque_texto):
    bloque_lower = bloque_texto.lower()
    if any(p in bloque_lower for p in ["argentina", "aep", "eze", "sabe"]):
        return "Argentina"
    if "brasil" in bloque_lower or "sao paulo" in bloque_lower or "gru" in bloque_lower or "bsb" in bloque_lower or "gig" in bloque_lower:
        return "Brazil"
    if "chile" in bloque_lower:
        if any(p in bloque_lower for p in ["puerto montt", "pmc", "scte", "antofagasta", "anf", "cjc", "scfa"]):
            return "Chile_Norte"
        elif any(p in bloque_lower for p in ["punta arenas", "puq", "scci"]):
            return "Chile_Sur"
        else:
            return "Chile_Norte"
    if "estados unidos" in bloque_lower or "atlanta" in bloque_lower or "miami" in bloque_lower or "jfk" in bloque_lower or "lax" in bloque_lower:
        return "USA"
    if "spain" in bloque_lower or "madrid" in bloque_lower or "lemd" in bloque_lower:
        return "Spain"
    if "colombia" in bloque_lower or "bogota" in bloque_lower or "skbo" in bloque_lower:
        return "Colombia"
    if "peru" in bloque_lower or "lima" in bloque_lower or "spjc" in bloque_lower or "cuz" in bloque_lower:
        return "Peru"
    return "default"

def obtener_star(region):
    stars = STAR_ASSIGNMENTS.get(region, STAR_ASSIGNMENTS["default"])
    idx = len(region) % len(stars) if stars else 0
    return stars[idx] if stars else "UMKAL7C"

def extraer_vuelo(bloque):
    lines = bloque.strip().split("\n")
    callsign = None
    aircraft_type = "A320"
    origin_country = "Desconocido"
    landing_time = None
    airline = "Desconocida"
    registration = None
    
    for line in lines:
        line_stripped = line.strip()
        if callsign is None and re.match(r"^[A-Z0-9]{3,6}$", line_stripped):
            if not re.match(r"^\d{1,2}:\d{2}(AM|PM)$", line_stripped) and line_stripped.upper() not in ["LANDING", "LANDED", "PLAY", "PLAYED"]:
                callsign = line_stripped
        if landing_time is None and re.match(r"^\d{1,2}:\d{2}(AM|PM)$", line_stripped):
            landing_time = line_stripped
        if re.search(r"A32[0-9]", line_stripped, re.IGNORECASE):
            aircraft_type = re.search(r"A32[0-9]", line_stripped, re.IGNORECASE).group(0).upper()
        elif re.search(r"A33[0-9]", line_stripped, re.IGNORECASE):
            aircraft_type = re.search(r"A33[0-9]", line_stripped, re.IGNORECASE).group(0).upper()
        elif re.search(r"A35[0-9]", line_stripped, re.IGNORECASE):
            aircraft_type = re.search(r"A35[0-9]", line_stripped, re.IGNORECASE).group(0).upper()
        elif re.search(r"B7[3-9][0-9]", line_stripped, re.IGNORECASE):
            aircraft_type = re.search(r"B7[3-9][0-9]", line_stripped, re.IGNORECASE).group(0).upper()
        if airline == "Desconocida":
            if "LATAM Airlines" in line_stripped:
                airline = "LATAM Airlines"
            elif "JetSMART" in line_stripped:
                airline = "JetSMART"
            elif "Delta Air Lines" in line_stripped:
                airline = "Delta Air Lines"
            elif "American Airlines" in line_stripped:
                airline = "American Airlines"
            elif "Iberia" in line_stripped:
                airline = "Iberia"
            elif "Avianca" in line_stripped:
                airline = "Avianca"
            elif "Turkish Airlines" in line_stripped:
                airline = "Turkish Airlines"
        if registration is None and re.match(r"^[A-Z]{2,8}[0-9]{1,4}$", line_stripped):
            registration = line_stripped
    
    if origin_country == "Desconocido":
        origin_country = detectar_region(bloque)
    
    star = obtener_star(origin_country)
    
    if aircraft_type in ["A321", "A320"]:
        fl_act = 290 if origin_country not in ["Argentina"] else 250
        fl_ccl = 250 if origin_country not in ["Argentina"] else 230
        fl_req = 310 if origin_country not in ["Argentina"] else 280
    else:
        fl_act = 310
        fl_ccl = 280
        fl_req = 350
    
    return {
        "callsign": callsign or "UNKNOWN",
        "aircraft_type": aircraft_type,
        "origin_country": origin_country,
        "star": star,
        "landing_time": landing_time,
        "airline": airline,
        "registration": registration,
        "flAct": fl_act,
        "flCcl": fl_ccl,
        "flReq": fl_req
    }

# Generar 30 vuelos de ejemplo
vuelos_texto = []
for i in range(30):
    pais_idx = i % 4
    if pais_idx == 0:
        landing = f"{8 + (i % 5):02d}:00 AM"
        callsign = f"LA{700+i}" if i < 70 else f"SKY{i:03d}"
        origin_country = "Chile"
        star = "UMKAL7C" if i % 3 != 0 else "SIMOK7B"
        aircraft = "A320" if i % 2 == 0 else "A321"
        airline = "LATAM Airlines"
    elif pais_idx == 1:
        landing = f"{7 + (i % 4):02d}:00 AM"
        callsign = f"AY{200+i}"
        origin_country = "Argentina"
        star = "ASIMO7D"
        aircraft = "A321"
        airline = "Aerolineas Argentinas"
    elif pais_idx == 2:
        landing = f"{9 + (i % 3):02d}:00 AM"
        callsign = f"TJ{i%10:02d}801"
        origin_country = "Brazil"
        star = "SIMOK7B"
        aircraft = "A320"
        airline = "LATAM Airlines"
    else:
        landing = f"{7 + (i % 5):02d}:00 AM"
        callsign = f"DL{300+i}"
        origin_country = "USA"
        star = "SIMOK7B"
        aircraft = "A321"
        airline = "Delta Air Lines"
    
    bloque = f"Landed {landing}\n{callsign}\n{origin_country}\n{airline}\n{aircraft}\nCC-B{i%10:02d}"
    vuelos_texto.append(bloque)

texto_completo = "\n\n".join(vuelos_texto)
bloques = texto_completo.split("\n\n")

vuelos_procesados = []
contador = 0

for bloque in bloques:
    if not bloque.strip():
        continue
    v = extraer_vuelo(bloque)
    if v["callsign"] and v["callsign"] != "UNKNOWN":
        if not any(f["callsign"] == v["callsign"] for f in vuelos_procesados):
            vuelos_procesados.append(v)
            contador += 1

with open("/openwork/radarnote31/RADARSIM1.XML", "w", encoding="utf-8") as f:
    f.write("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
    f.write("<scenario name=\"RADARSIM1 — Llegadas Simultáneas SCEL\">\n\n")
    for i, vuelo in enumerate(vuelos_procesados, 1):
        f.write("  <!-- Vuelo " + str(i) + ": " + vuelo["callsign"] + "-->\n")
        f.write("  <flight time=\"" + (vuelo["landing_time"] or "14:00") + "\"")
        f.write("          callsign=\"" + vuelo["callsign"] + "\"")
        f.write("          type=\"" + vuelo["aircraft_type"] + "\"")
        f.write("          star=\"" + vuelo["star"] + "\"")
        f.write("          flAct=\"" + str(vuelo["flAct"]) + "\"")
        f.write("          flCcl=\"" + str(vuelo["flCcl"]) + "\"")
        f.write("          flReq=\"" + str(vuelo["flReq"]) + "\"")
        f.write(" />\n")
    f.write("</scenario>\n")

print("✅ Archivo RADARSIM1.XML generado con " + str(len(vuelos_procesados)) + " vuelos")

stars_usados = {}
for v in vuelos_procesados:
    s = v["star"]
    stars_usados[s] = stars_usados.get(s, 0) + 1
print("\n--- Resumen de STARS asignados ---")
for star in sorted(stars_usados.keys()):
    print("  " + star + ": " + str(stars_usados[star]) + " vuelos")

print("\n--- Ejemplos de vuelos ---")
for v in vuelos_procesados[:5]:
    print("  " + v["callsign"] + " | " + v["aircraft_type"] + " | " + v["origin_country"] + " | STAR: " + v["star"] + " | flAct: " + str(v["flAct"]) + " | flCcl: " + str(v["flCcl"]) + " | flReq: " + str(v["flReq"]))