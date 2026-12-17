"use strict";
// ════════════════════════════════════════════════════
//  DEVICE PROFILES
// ════════════════════════════════════════════════════
const PROFILES={
  phone :{w:240,rose:136},
  tablet:{w:268,rose:160},
  tab11 :{w:300,rose:176},
  pc    :{w:300,rose:180},
  live  :{w:300,rose:180},
  real  :{w:300,rose:180},
};
let curDevice='tablet';
let liveMode=false; // true = entered via LIVE card (no simulated traffic)
let realMode=false; // true = ejercicio REAL: captura Mode S única, luego simulación

/** Activa/desactiva la capa TMA desde el menú de inicio (antes de elegir sector). */
function toggleDevTMA(which){
  if(which==='scse'){ toggleTMA_SCSE(); return; }
  showTMA=!showTMA;
  const el=document.getElementById('devTmaScie');
  if(el)el.classList.toggle('on',showTMA);
  const btn=document.getElementById('tmaBtn');
  if(btn){btn.classList.toggle('on',showTMA);btn.classList.toggle('off',!showTMA);}
  sysLog('TMA SCIE: '+(showTMA?'capa activada':'capa oculta'));
}
/** Riel lateral: en tablet deja más radar; en teléfono arranca plegado. */
function setLeftRail(collapsed,announce){
  const app=document.getElementById('app');if(!app)return;
  app.classList.toggle('rail-collapsed',!!collapsed);
  const b=document.getElementById('railBtn');
  if(b){b.classList.toggle('on',!collapsed);b.setAttribute('aria-pressed',String(!collapsed));}
  if(announce){try{sysLog(collapsed?'PANEL · capas ocultas · radar a pantalla completa':'PANEL · capas visibles');}catch(e){}}
  try{resize();forceRedraw();}catch(e){}
  setTimeout(function(){try{resize();forceRedraw();}catch(e){}},340);
}
function toggleLeftRail(){
  const app=document.getElementById('app');if(!app)return;
  setLeftRail(!app.classList.contains('rail-collapsed'),true);
}
function selectDevice(d){
  curDevice=d;
  liveMode=(d==='live');
  realMode=(d==='real');
  const loadAdsbBtn=document.getElementById('loadAdsbBtn');if(loadAdsbBtn)loadAdsbBtn.style.display=realMode?'inline-block':'none';
  document.getElementById('devModal').style.display='none';
  document.getElementById('app').style.display='block';
  setLeftRail(Math.min(window.innerWidth,window.innerHeight)<700,false);
  const p=PROFILES[d]||PROFILES.pc;
  document.getElementById('sidebar').style.width=p.w+'px';
  const lbl={phone:'CELULAR',tablet:'SECTOR G',tab11:'TABLET 11-12',pc:'SECTOR E',live:'LIVE ADS-B',real:'REAL · MODE S'};
  // Tablet/PC: alcance fijo 40 NM centrado en SCEL (ARP en 0,0)
  if(d==='tablet'||d==='tab11'||d==='pc'){currentScale=SCALE_NM;panX=0;panY=0;updateRangeLabel();}
  // Fullscreen automático al seleccionar dispositivo (elimina marcos en Google Sites)
  const el=document.documentElement;
  if(!document.fullscreenElement&&el.requestFullscreen)el.requestFullscreen().catch(()=>{});
  resize();
  // TABLET 11-12": zoom/tacto propios; el resto de dispositivos vuelve a la base.
  if(d==='tab11'){applyTablet11();}
  else{resetUiProfile();_touchBoost=(d==='tablet')?1.35:1;}
  // Autocomprobación táctil: en tablet, si no hay calibración o está vieja,
  // se abre sola la calibración de 2 puntos (se puede omitir).
  if(d==='tablet'||d==='tab11')_autoTouchCal();
  if(liveMode){
    // LIVE mode: no simulated traffic, auto-enable LIVE ADS-B
    aircraft=[];selected=-1;pendingHdg=null;deselect();
    document.getElementById('tb-count').textContent='0';
    document.getElementById('scenario').style.display='none';
    document.getElementById('autoDepRow').style.display='none';
    forceRedraw();
    sysLog('SCEL · LIVE ADS-B · Tránsito real Chile 750NM · Servidor requerido (servir.bat)');
    // Auto-enable LIVE after a short delay (let UI settle)
    setTimeout(()=>{
      if(!liveEnabled)toggleLive();
    },800);
  }else if(realMode){
    // REAL: una sola captura Mode S; después vuelan por STAR / instrucciones ATC.
    aircraft=[];selected=-1;pendingHdg=null;deselect();
    document.getElementById('tb-count').textContent='0';
    document.getElementById('scenario').style.display='none';
    document.getElementById('autoDepRow').style.display='none';
    if(liveEnabled)toggleLive();
    sysLog('SCEL · REAL · captura única MODE S en curso…');
    startRealExercise();
  }else{
    document.getElementById('scenario').style.display='';
    // Tablet y PC arrancan con las SALIDAS SCEL disponibles (17R/17L/35)
    if(d==='tablet'||d==='tab11'||d==='pc'){
      const sel=document.getElementById('scenario');
      if(sel)sel.value='deps';
    }
    loadScenario();
    spawnInitialFlights();
  }
  populateHoldSelect(); populateSpdSelect(); drawHdgDial();
  if(!liveMode) sysLog('SCEL · '+lbl[d]+' · Simbología AIP Chile DGAC · Di comandos en inglés o usa panel');
}
/** ── TABLET 11-12" ──────────────────────────────────────────
 *  Misma aplicacion, mismo codigo: la version tablet NO es un archivo aparte,
 *  por lo que hereda automaticamente cada mejora de la version normal. Solo
 *  ajusta zoom de pantalla y objetivos tactiles para 11-12 pulgadas.        */
let _tab11Active=false,_tab11FitMin=0;
/** Alcance (NM de radio) que deja 14 px CSS por NM en el lado corto de la
 *  pantalla: separacion suficiente entre etiquetas para tocar aviones. */
function tablet11Range(){
  const vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
  const minDim=Math.min(vw,vh)||800;
  const r=minDim*0.5/14;
  return Math.max(22,Math.min(40,Math.round(r)));
}
/** Aplica el perfil tablet 11-12": etiquetas/botones mas grandes, sector GOLF
 *  visible y zoom ajustado al tamano real de la pantalla. */
function applyTablet11(){
  _tab11Active=true;
  _touchBoost=1.35;                        // radio de toque de los blips
  labelScale=1.25;                         // etiquetas 125% (mas legibles/tocables)
  btnScale=1.45;                           // botones 145% (dedo, no mouse)
  document.documentElement.style.setProperty('--btn-scale',btnScale);
  // Configuracion tipo SECTOR GOLF (aproximacion): mostrar el limite GOLF.
  if('GOLF' in sectoresOn&&!sectoresOn.GOLF){sectoresOn.GOLF=true;try{_sectRender();}catch(_){}}
  currentScale=tablet11Range();panX=0;panY=0;
  _tab11FitMin=Math.min(document.documentElement.clientWidth,document.documentElement.clientHeight);
  updateRangeLabel();
  sysLog('TABLET 11-12": zoom '+Math.round(currentScale)+'NM · etiquetas 125% · botones 145% · táctil ampliado');
  forceRedraw();
}
/** Devuelve la base de UI si se cambia a otro dispositivo sin recargar. */
function resetUiProfile(){
  if(!_tab11Active)return;
  _tab11Active=false;_touchBoost=1;labelScale=1;btnScale=1.15;
  document.documentElement.style.setProperty('--btn-scale',btnScale);
  forceRedraw();
}
function showDevModal(){
  // Stop LIVE if active when returning to device picker
  if(liveEnabled)toggleLive();
  realMode=false;
  const loadAdsbBtn=document.getElementById('loadAdsbBtn');if(loadAdsbBtn)loadAdsbBtn.style.display='none';
  document.getElementById('devModal').style.display='flex';
  document.getElementById('app').style.display='none';
}

// ════════════════════════════════════════════════════
//  CONSTANTS — SCEL datos reales DGAC Chile (AIP AMDT 102)
// ════════════════════════════════════════════════════
const SCALE_NM=40, SCALE_MIN=5, SCALE_MAX=250;
let SIM_F=1; let simMultiplier=1; // 1 real sec = 1 sim sec · tiempo real · ajustable 1×–10×
// ── Retardo de reacción del piloto (estilo vida real) ──────────────────────
// Tras una instrucción ATC el piloto colaciona y recién ejecuta: el viraje,
// el ascenso/descenso o el cambio de velocidad comienzan pasados estos
// segundos SIMULADOS (no es instantáneo como antes). Ver atcReact() y el
// bloque de física en update().
const REACT_HDG_S=5;  // inicio del viraje tras la instrucción de rumbo
const REACT_ALT_S=6;  // inicio del ascenso/descenso tras la instrucción de nivel
const REACT_SPD_S=5;  // inicio del cambio de velocidad tras la instrucción
let _simT=0;          // reloj simulado en segundos — se acumula en update()
let TURN_RATE=3.0;  // 3°/sim-sec (standard rate en tiempo sim, se escala con SIM_F)
const VS_RATE=1500;   // ft/min sim — gives ~350 ft/NM gradient at 250 kt
const ACC_RATE=2;     // kt/s sim
const ARP_ELEV=1555;  // SCEL elevación MSL (ft)
// ILS 17L — SCEL real (AIP Chile)
const ILS_HDG=177, LOC_MAX=60, ILS_INTERCEPT_ALT=5000;
// Ganancia de la ley de seguimiento del eje del LOC: correccion (grados) =
// -(LOC_KP * desvio_nm + LOC_KD * tasa_lateral_nm_s). Ajustadas por simulacion.
let LOC_KP=70, LOC_KD=0;
// Margen de intercepcion: el rumbo asignado no debe exceder 60 grados respecto del
// curso del LOC (antes 45). Dentro del margen la aeronave VUELA el rumbo asignado y
// captura en el punto de anticipacion (viraje de regimen de 3 grados/s). // AIP ADC rwy heading (magnetic)
const RWY17L_LEN=2.025, RWY17R_LEN=2.052, RWY_SEP=0.115; // east(17L)=3750m, west(17R)=3800m

// ════════════════════════════════════════════════════
//  AIRCRAFT PERFORMANCE DATABASE — EUROCONTROL
//  Fuente: https://learningzone.eurocontrol.int/ilp/customs/ATCPFDB/
//  Datos: ROC/ROD ft/min, IAS/GS kt, MACH, Techo FL
// ════════════════════════════════════════════════════
const AC_PERF={
  // ── Airbus A320 family ──────────────────────────
  A318:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.76,machClimb_ROC:1000,
    cruise_TAS:460,cruise_M:0.79,ceiling:390,
    desc_IAS:290,desc_ROD:3500,desc240_M:0.76,desc240_ROD:800,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:125},
  A319:{climb_IAS:290,climb_ROC:2200,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.79,ceiling:390,
    desc_IAS:290,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:230,appr_MCS:210,appr_ROD:1500,vat:130},
  A320:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.79,ceiling:390,
    desc_IAS:290,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:137},
  A321:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.79,ceiling:410,
    desc_IAS:290,desc_ROD:2500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:225,appr_MCS:210,appr_ROD:1500,vat:141},
  A19N:{climb_IAS:290,climb_ROC:2200,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.78,ceiling:390,
    desc_IAS:290,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:230,appr_MCS:210,appr_ROD:1500,vat:130},
  A20N:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.78,ceiling:390,
    desc_IAS:290,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:137},
  A21N:{climb_IAS:290,climb_ROC:1500,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.78,ceiling:390,
    desc_IAS:290,desc_ROD:2500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:141},
  // ── Airbus wide-body ────────────────────────────
  A306:{climb_IAS:290,climb_ROC:3200,machClimb_M:0.79,machClimb_ROC:800,
    cruise_TAS:470,cruise_M:0.79,ceiling:370,
    desc_IAS:290,desc_ROD:3500,desc240_M:0.79,desc240_ROD:800,
    appr_IAS:240,appr_MCS:220,appr_ROD:1500,vat:140},
  A310:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.80,machClimb_ROC:1000,
    cruise_TAS:470,cruise_M:0.80,ceiling:390,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.80,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:200,appr_ROD:1500,vat:135},
  A332:{climb_IAS:290,climb_ROC:2500,machClimb_M:0.80,machClimb_ROC:1500,
    cruise_TAS:470,cruise_M:0.81,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.80,desc240_ROD:1000,
    appr_IAS:230,appr_MCS:200,appr_ROD:1600,vat:140},
  A333:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.80,machClimb_ROC:1000,
    cruise_TAS:475,cruise_M:0.81,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.81,desc240_ROD:1000,
    appr_IAS:220,appr_MCS:200,appr_ROD:1500,vat:140},
  A338:{climb_IAS:290,climb_ROC:2500,machClimb_M:0.82,machClimb_ROC:1000,
    cruise_TAS:475,cruise_M:0.82,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.82,desc240_ROD:1000,
    appr_IAS:220,appr_MCS:200,appr_ROD:1500,vat:140},
  A339:{climb_IAS:290,climb_ROC:1800,machClimb_M:0.82,machClimb_ROC:1000,
    cruise_TAS:475,cruise_M:0.82,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.82,desc240_ROD:1000,
    appr_IAS:220,appr_MCS:200,appr_ROD:1500,vat:140},
  A342:{climb_IAS:290,climb_ROC:1800,machClimb_M:0.80,machClimb_ROC:1000,
    cruise_TAS:470,cruise_M:0.80,ceiling:410,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.80,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:220,appr_ROD:1500,vat:140},
  A343:{climb_IAS:290,climb_ROC:1500,machClimb_M:0.80,machClimb_ROC:1000,
    cruise_TAS:480,cruise_M:0.82,ceiling:410,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.80,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:220,appr_ROD:1500,vat:140},
  A346:{climb_IAS:290,climb_ROC:1500,machClimb_M:0.80,machClimb_ROC:1000,
    cruise_TAS:485,cruise_M:0.83,ceiling:410,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.80,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:220,appr_ROD:1500,vat:145},
  A359:{climb_IAS:300,climb_ROC:2300,machClimb_M:0.82,machClimb_ROC:1400,
    cruise_TAS:490,cruise_M:0.85,ceiling:430,
    desc_IAS:250,desc_ROD:3000,desc240_M:0.85,desc240_ROD:1500,
    appr_IAS:240,appr_MCS:220,appr_ROD:1500,vat:140},
  A35K:{climb_IAS:300,climb_ROC:2300,machClimb_M:0.82,machClimb_ROC:1400,
    cruise_TAS:490,cruise_M:0.85,ceiling:430,
    desc_IAS:250,desc_ROD:3000,desc240_M:0.85,desc240_ROD:1500,
    appr_IAS:240,appr_MCS:220,appr_ROD:1500,vat:145},
  A388:{climb_IAS:250,climb_ROC:1500,machClimb_M:0.85,machClimb_ROC:1500,
    cruise_TAS:500,cruise_M:0.85,ceiling:430,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.85,desc240_ROD:800,
    appr_IAS:250,appr_MCS:250,appr_ROD:1500,vat:145},
  // ── Boeing 737 family ────────────────────────────
  B733:{climb_IAS:280,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.78,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.74,desc240_ROD:800,
    appr_IAS:250,appr_MCS:190,appr_ROD:1500,vat:132},
  B734:{climb_IAS:280,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.78,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.74,desc240_ROD:800,
    appr_IAS:250,appr_MCS:190,appr_ROD:1500,vat:135},
  B735:{climb_IAS:280,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.78,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.74,desc240_ROD:800,
    appr_IAS:250,appr_MCS:190,appr_ROD:1500,vat:135},
  B736:{climb_IAS:280,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.78,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.74,desc240_ROD:800,
    appr_IAS:250,appr_MCS:190,appr_ROD:1500,vat:137},
  B737:{climb_IAS:280,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.78,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.76,desc240_ROD:800,
    appr_IAS:250,appr_MCS:190,appr_ROD:1500,vat:137},
  B738:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.79,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.78,desc240_ROD:800,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:147},
  B739:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.79,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.78,desc240_ROD:800,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:145},
  B37M:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.79,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:140},
  B38M:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.79,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:145},
  B39M:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1500,
    cruise_TAS:460,cruise_M:0.79,ceiling:410,
    desc_IAS:280,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:145},
  // ── Boeing 747 ──────────────────────────────────
  B744:{climb_IAS:290,climb_ROC:1500,machClimb_M:0.84,machClimb_ROC:1000,
    cruise_TAS:490,cruise_M:0.85,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.84,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:240,appr_ROD:1500,vat:150},
  B748:{climb_IAS:290,climb_ROC:1800,machClimb_M:0.84,machClimb_ROC:1000,
    cruise_TAS:490,cruise_M:0.85,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.84,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:240,appr_ROD:1500,vat:150},
  // ── Boeing 757/767 ──────────────────────────────
  B752:{climb_IAS:290,climb_ROC:2500,machClimb_M:0.80,machClimb_ROC:1000,
    cruise_TAS:460,cruise_M:0.80,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.80,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:200,appr_ROD:1500,vat:140},
  B753:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.80,machClimb_ROC:1000,
    cruise_TAS:460,cruise_M:0.80,ceiling:410,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.80,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:200,appr_ROD:1500,vat:142},
  B762:{climb_IAS:290,climb_ROC:2500,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:460,cruise_M:0.80,ceiling:430,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:230,appr_MCS:220,appr_ROD:1500,vat:140},
  B763:{climb_IAS:290,climb_ROC:2500,machClimb_M:0.72,machClimb_ROC:1000,
    cruise_TAS:460,cruise_M:0.80,ceiling:450,
    desc_IAS:290,desc_ROD:3000,desc240_M:0.72,desc240_ROD:1000,
    appr_IAS:230,appr_MCS:220,appr_ROD:1500,vat:140},
  // ── Boeing 777 ──────────────────────────────────
  B772:{climb_IAS:300,climb_ROC:2500,machClimb_M:0.83,machClimb_ROC:1500,
    cruise_TAS:490,cruise_M:0.84,ceiling:430,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.83,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:240,appr_ROD:1500,vat:147},
  B773:{climb_IAS:300,climb_ROC:2500,machClimb_M:0.83,machClimb_ROC:1500,
    cruise_TAS:490,cruise_M:0.84,ceiling:430,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.83,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:240,appr_ROD:1500,vat:149},
  B77L:{climb_IAS:300,climb_ROC:2500,machClimb_M:0.83,machClimb_ROC:1500,
    cruise_TAS:490,cruise_M:0.84,ceiling:430,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.84,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:250,appr_ROD:1500,vat:147},
  B77W:{climb_IAS:300,climb_ROC:2500,machClimb_M:0.83,machClimb_ROC:1500,
    cruise_TAS:490,cruise_M:0.84,ceiling:430,
    desc_IAS:300,desc_ROD:3000,desc240_M:0.84,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:250,appr_ROD:1500,vat:149},
  // ── Boeing 787 ──────────────────────────────────
  B788:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.84,machClimb_ROC:1000,
    cruise_TAS:490,cruise_M:0.85,ceiling:430,
    desc_IAS:300,desc_ROD:2500,desc240_M:0.85,desc240_ROD:2500,
    appr_IAS:240,appr_MCS:210,appr_ROD:1500,vat:148},
  B789:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.84,machClimb_ROC:1000,
    cruise_TAS:490,cruise_M:0.85,ceiling:430,
    desc_IAS:300,desc_ROD:2500,desc240_M:0.85,desc240_ROD:2500,
    appr_IAS:240,appr_MCS:210,appr_ROD:1500,vat:150},
  B78X:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.84,machClimb_ROC:1000,
    cruise_TAS:490,cruise_M:0.85,ceiling:430,
    desc_IAS:300,desc_ROD:2500,desc240_M:0.85,desc240_ROD:2500,
    appr_IAS:240,appr_MCS:210,appr_ROD:1500,vat:150},
  // ── Embraer E-Jets ──────────────────────────────
  E170:{climb_IAS:280,climb_ROC:2200,machClimb_M:0.76,machClimb_ROC:1000,
    cruise_TAS:440,cruise_M:0.78,ceiling:390,
    desc_IAS:280,desc_ROD:3000,desc240_M:0.76,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:200,appr_ROD:1500,vat:130},
  E190:{climb_IAS:280,climb_ROC:2200,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.78,ceiling:390,
    desc_IAS:280,desc_ROD:3000,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:200,appr_ROD:1500,vat:132},
  E195:{climb_IAS:280,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.78,ceiling:390,
    desc_IAS:280,desc_ROD:3000,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:240,appr_MCS:200,appr_ROD:1500,vat:135},
  // ── Regional Jets ───────────────────────────────
  CRJ7:{climb_IAS:270,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1000,
    cruise_TAS:440,cruise_M:0.78,ceiling:390,
    desc_IAS:270,desc_ROD:3000,desc240_M:0.74,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:180,appr_ROD:1500,vat:130},
  CRJ9:{climb_IAS:270,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.78,ceiling:390,
    desc_IAS:270,desc_ROD:3000,desc240_M:0.74,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:180,appr_ROD:1500,vat:132},
  CRJX:{climb_IAS:270,climb_ROC:2500,machClimb_M:0.74,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.78,ceiling:390,
    desc_IAS:270,desc_ROD:3000,desc240_M:0.74,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:180,appr_ROD:1500,vat:135},
  // ── Default fallback (A320-like) ─────────────────
  _:{climb_IAS:290,climb_ROC:2000,machClimb_M:0.78,machClimb_ROC:1000,
    cruise_TAS:450,cruise_M:0.79,ceiling:390,
    desc_IAS:290,desc_ROD:3500,desc240_M:0.78,desc240_ROD:1000,
    appr_IAS:250,appr_MCS:210,appr_ROD:1500,vat:140}
};
// ════════════════════════════════════════════════════
//  CARGA performance.xml (Eurocontrol ATCPFDB) → AC_PERF
//  Datos reales por tipo ICAO (scraped de ATCPFDB, 106 tipos).
//  La física usa: climb_ROC, machClimb_ROC, desc_ROD,
//  desc240_ROD, appr_ROD, ceiling (FL)…
//  Merge: solo campos presentes en el XML; añade tipos nuevos.
// ════════════════════════════════════════════════════
try{
  (function(){
    var _xhr=new XMLHttpRequest();
    _xhr.open('GET','performance.xml',false); // síncrono: disponible antes del primer spawn
    _xhr.send();
    if(_xhr.status!==200&&_xhr.status!==0){(window._xmlMissing=window._xmlMissing||[]).push('performance.xml');return;}
    var _doc=new DOMParser().parseFromString(_xhr.responseText,'application/xml');
    if(_doc.getElementsByTagName('parsererror').length)return;
    var _list=_doc.getElementsByTagName('aircraft');
    for(var _i=0;_i<_list.length;_i++){
      var _ac=_list[_i], _icao=_ac.getAttribute('icao'); if(!_icao)continue;
      var _q=function(tag){return _ac.getElementsByTagName(tag)[0];};
      var _num=function(el,attr){var v=el?el.getAttribute(attr):null;return (v===null||v===''||isNaN(+v))?undefined:+v;};
      var _str=function(el,attr){var v=el?el.getAttribute(attr):null;return v?v:undefined;};
      var _to=_q('takeoff'), _c5=_q('climb5000'), _c150=_q('climb150'), _c240=_q('climb240'),
          _mc=_q('machClimb'), _cr=_q('cruise'), _d240=_q('descent240'), _d100=_q('descent100'),
          _ap=_q('approach'), _ld=_q('landing');
      var _p={};
      _p.climb_IAS=_num(_c150,'ias'); _p.climb_ROC=_num(_c150,'roc');
      _p.machClimb_M=_num(_mc,'mach'); _p.machClimb_ROC=_num(_mc,'roc');
      _p.cruise_TAS=_num(_cr,'tas'); _p.cruise_M=_num(_cr,'mach');
      var _cel=_num(_cr,'ceiling'); _p.ceiling=_cel!==undefined?Math.round(_cel/100):undefined;
      _p.desc_IAS=_num(_d100,'ias'); _p.desc_ROD=_num(_d240,'rod');
      _p.desc240_M=_num(_d240,'mach'); _p.desc240_ROD=_num(_d100,'rod');
      _p.appr_IAS=_num(_ap,'ias'); _p.appr_MCS=_num(_ap,'mcs'); _p.appr_ROD=_num(_ap,'rod');
      _p.vat=_num(_ld,'vat');
      // extras Eurocontrol (no usados por la física; disponibles para UI futura)
      _p.v2=_num(_to,'v2'); _p.mtow=_num(_to,'mtow'); _p.wtc=_str(_to,'wtc'); _p.recat=_str(_to,'recat');
      _p.takeoffDist=_num(_to,'distance'); _p.landingDist=_num(_ld,'distance'); _p.rangeNM=_num(_cr,'range');
      // merge sobre el perfil local (o crea el tipo nuevo)
      var _base=AC_PERF[_icao]||{};
      for(var _k in _p){ if(_p[_k]!==undefined) _base[_k]=_p[_k]; }
      AC_PERF[_icao]=_base;
    }
    console.log('[perf] performance.xml cargado · '+_list.length+' tipos');
  })();
}catch(_e){ console.warn('[perf] performance.xml no disponible:',_e); }
// ── CARGA callsign.xml (ICAO → distintivo de compañía para readback) ──
const CS_MAP={},CS_META={};
try{(function(){
  var _x=new XMLHttpRequest();_x.open('GET','callsign.xml',false);_x.send();
  if(_x.status===200||_x.status===0){
    var _d=_x.responseXML,_a=_d.querySelectorAll('airline');
    for(var i=0;i<_a.length;i++){var _i=_a[i].getAttribute('icao'),_c=_a[i].getAttribute('callsign'),_ct=_a[i].getAttribute('country')||'',_nm=_a[i].getAttribute('name')||'';
      if(_i&&_c){
        _i=_i.toUpperCase();
        CS_MAP[_i]=_c.toUpperCase();
        CS_META[_i]={callsign:_c.toUpperCase(),country:_ct.toUpperCase(),name:_nm};
      }
    }
    // ═══ EL XML ES LA ÚNICA FUENTE DE VERDAD ═══
    // Si callsign.xml trae una aerolínea, ese callsign manda tal cual (SKU="SKY",
    // SWR="SWISSAIR", QFA="QUANTAS", IBE="IBERIA", AFR="AIRFRANCE"…). Antes había
    // overrides duros aquí y el XML editado con el editor no tenía efecto.
    // Lo de abajo solo rellena lo que el XML NO traiga (archivo incompleto).
    if(!CS_MAP.SKU){CS_MAP.SKU='SKY';CS_META.SKU={callsign:'SKY',country:'CL',name:'Sky Airline'};}
    if(!CS_MAP.SKY){CS_MAP.SKY='SKY';CS_META.SKY={callsign:'SKY',country:'CL',name:'Sky Airline'};}
    if(!CS_MAP.IBE){CS_MAP.IBE='IBERIA';CS_META.IBE={callsign:'IBERIA',country:'ES',name:'Iberia'};}
    if(!CS_MAP.AFR){CS_MAP.AFR='AIRFRANCE';CS_META.AFR={callsign:'AIRFRANCE',country:'FR',name:'Air France'};}
    console.log('[callsign] callsign.xml cargado · '+_a.length+' aerolíneas');
    // Militares: FACH y otros — `<force code="FACH">` → CS_MAP['FACH']='FACH'
    var _fm=_d.querySelectorAll('military force');
    for(var i=0;i<_fm.length;i++){var _code=_fm[i].getAttribute('code'),_ct=_fm[i].getAttribute('country')||'',_nm=_fm[i].getAttribute('name')||'',_cs=_fm[i].getAttribute('callsign')||'';if(_code){_code=_code.toUpperCase();CS_MAP[_code]=(_cs||_code).toUpperCase();CS_META[_code]={callsign:(_cs||_code).toUpperCase(),country:_ct.toUpperCase(),name:_nm};
      // Nombres de combate: APACHE, MENTOR, etc. → mapear al mismo país
      var _cn=_fm[i].querySelectorAll('combatName');for(var j=0;j<_cn.length;j++){var _nm2=String(_cn[j].textContent||'').trim().toUpperCase();if(_nm2){CS_MAP[_nm2]=_nm2;CS_META[_nm2]={callsign:_nm2,country:_ct.toUpperCase(),name:_nm+' ('+(_cs||_code)+')'};}}}
    }
  }else{(window._xmlMissing=window._xmlMissing||[]).push('callsign.xml');}
})();}catch(_e){console.warn('[callsign] callsign.xml no disponible:',_e);}
// ── FALLBACK DURO: carriers críticos SIEMPRE disponibles ──
// Si callsign.xml falló, CS_META está vacío y TODOS los vuelos se tratan como inglés.
// Este mapa garantiza que los carriers de SCEL siempre tengan country correcto.
const _CS_FALLBACK={
  LAN:{c:'CL',n:'LATAM Chile'},LXP:{c:'CL',n:'LATAM Express',s:'LANEX'},LCO:{c:'CL',n:'LATAM Cargo',s:'LAN CARGO'},
  SKU:{c:'CL',n:'Sky Airline',s:'SKY'},SKY:{c:'CL',n:'Sky Airline',s:'SKY'},JAT:{c:'CL',n:'JetSMART',s:'ROCKSMART'},
  DAP:{c:'CL',n:'DAP',s:'DAP'},CDA:{c:'CL',n:'Aerocardal',s:'AEROCARDAL'},LDE:{c:'CL',n:'Ladeco',s:'LADECO'},
  TAM:{c:'BR',n:'LATAM Brasil',s:'TAM'},LPE:{c:'PE',n:'LATAM Perú',s:'LANPERU'},
  ARG:{c:'AR',n:'Aerolineas Argentinas',s:'ARGENTINA'},FBZ:{c:'AR',n:'Flybondi',s:'BONDI'},
  BOV:{c:'BO',n:'Boliviana',s:'BOLIVIANA'},
  AVA:{c:'CO',n:'Avianca',s:'AVIANCA'},CMP:{c:'PA',n:'Copa',s:'COPA'},
  AAL:{c:'US',n:'American',s:'AMERICAN'},DAL:{c:'US',n:'Delta',s:'DELTA'},  UAL:{c:'US',n:'United',s:'UNITED'},
  AMX:{c:'MX',n:'Aeromexico',s:'AEROMEXICO'},HAL:{c:'US',n:'Hawaiian',s:'HAWAIIAN'},
  BAW:{c:'GB',n:'British Airways',s:'SPEEDBIRD'},DLH:{c:'DE',n:'Lufthansa',s:'LUFTHANSA'},SWR:{c:'CH',n:'Swiss',s:'SWISS'},
  AFR:{c:'FR',n:'Air France',s:'AIRFRANCE'},KLM:{c:'NL',n:'KLM',s:'KLM'},IBE:{c:'ES',n:'Iberia',s:'IBERIA'},
  THY:{c:'TR',n:'Turkish',s:'TURKISH'},UAE:{c:'AE',n:'Emirates',s:'EMIRATES'},QTR:{c:'QA',n:'Qatar',s:'QATARI'},QAT:{c:'QA',n:'Qatar',s:'QATARI'},
  QFA:{c:'AU',n:'Qantas',s:'QANTAS'},
  ACA:{c:'CA',n:'Air Canada',s:'AIR CANADA'},FDX:{c:'US',n:'FedEx',s:'FEDEX'},
  UPS:{c:'US',n:'UPS',s:'UPS'},DHL:{c:'DE',n:'DHL',s:'DHL'},
  ANA:{c:'JP',n:'All Nippon Airways',s:'ALL NIPPON'},
  CES:{c:'CN',n:'China Eastern',s:'CHINA EASTERN'},JOY:{c:'CN',n:'Joy Air',s:'JOY AIR'},
  SIA:{c:'SG',n:'Singapore Airlines',s:'SINGAPORE'},ETH:{c:'ET',n:'Ethiopian',s:'ETHIOPIAN'},KAL:{c:'KR',n:'Korean Air',s:'KOREANAIR'},
  FACH:{c:'CL',n:'Fuerza Aérea de Chile',s:'FACH'}
};
Object.entries(_CS_FALLBACK).forEach(([k,v])=>{
  if(!CS_META[k])CS_META[k]={callsign:(v.s||k),country:v.c,name:v.n};
  if(!CS_MAP[k])CS_MAP[k]=(v.s||k);
});
console.log('[callsign] CS_META total entries: '+Object.keys(CS_META).length);
// ── FRASES_FALLBACK: fraseología embebida (respaldo sin servidor / file://) ──
// Copia de fraseologia_editada.json. Si el archivo existe, el simulador lo
// prefiere; este bloque solo se usa cuando no hay servidor ni archivo accesible
// (p. ej. abrir el HTML con doble clic). Mantener sincronizado con el JSON.
const FRASES_FALLBACK={
  "meta": {
    "version": 1,
    "fuente_base_original": "normativa.xml (fraseología establecida DAP-11/DAN-11 DGAC Chile)",
    "descripcion": "Fraseología radar ATC — fuente ÚNICA editable. Consolida TODO lo que antes vivía en normativa.xml + el diccionario de respaldo JS (readbacks en/es, diluciones, correcciones, fixes, patrones de espera). Si falta este archivo, la app carga normativa.xml y ofrece regenerarlo.",
    "instrucciones": "Este archivo es de SOLO LECTURA para el simulador pero EDITABLE desde el panel FRASES (CONFIG → FRASES). Los placeholders {cs},{val},{fl},{nivel},{fix},{star} NO se renombran: el simulador depende de ellos. Una frase completa ES + EN con misma clave = sin duplicidades.",
    "idiomas": ["es", "en"],
    "placeholders": [
      { "token": "{cs}",  "descripcion": "Indicativo de la aeronave (ej. LAN112)", "ejemplos": ["LAN112", "CMP106"] },
      { "token": "{val}", "descripcion": "Valor numérico dinámico (rumbo, nivel, velocidad, VS, hora)", "ejemplos": ["180", "350", "140", "F200", "15:30"] },
      { "token": "{fl}",  "descripcion": "Nivel de vuelo en formato hablado (p.ej. 'nivel de vuelo 140')", "ejemplos": ["nivel de vuelo 140"] },
      { "token": "{nivel}", "descripcion": "Colación del nivel autorizado con la regla de tres rangos: 050→'cinco mil pies' ... 100→'diez mil pies', 110+→'nivel de vuelo uno uno cero'", "ejemplos": ["cinco mil pies", "diez mil pies", "nivel de vuelo uno uno cero"] },
      { "token": "{fix}", "descripcion": "Nombre de fix/punto significativo (ej. UGOLA)", "ejemplos": ["UGOLA", "VILUM"] },
      { "token": "{star}", "descripcion": "Nombre de la STAR (ej. EROLO8A)", "ejemplos": ["EROLO8A", "PUMAR1A"] }
    ]
  },

  "readbacks": [
    { "id": "hdg_left",   "categoria": "rumbos", "es": "{cs}, virando izquierda rumbo {val}",  "en": "{cs}, turning left heading {val}",  "variables": ["{cs}","{val}"], "keyword_es": ["virando izquierda","rumbo"], "keyword_en": ["turning left","heading"] },
    { "id": "hdg_right",  "categoria": "rumbos", "es": "{cs}, virando derecha rumbo {val}",   "en": "{cs}, turning right heading {val}", "variables": ["{cs}","{val}"], "keyword_es": ["virando derecha","rumbo"], "keyword_en": ["turning right","heading"] },
    { "id": "hdg",        "categoria": "rumbos", "es": "{cs}, rumbo {val}",                   "en": "{cs}, heading {val}",               "variables": ["{cs}","{val}"], "keyword_es": ["rumbo"], "keyword_en": ["heading"] },
    { "id": "hdg_maintain","categoria":"rumbos","es": "{cs}, manteniendo rumbo {val}",         "en": "{cs}, maintaining heading {val}",   "variables": ["{cs}","{val}"], "keyword_es": ["manteniendo rumbo"], "keyword_en": ["maintaining heading"] },

    { "id": "climb",   "categoria": "niveles", "es": "{cs}, autorizado ascenso para {nivel}", "en": "{cs}, cleared to climb to {nivel}", "variables": ["{cs}","{nivel}"], "keyword_es": ["autorizado ascenso","nivel"], "keyword_en": ["cleared climb","flight level"] },
    { "id": "descend", "categoria": "niveles", "es": "{cs}, autorizado descenso para {nivel}", "en": "{cs}, cleared to descend to {nivel}", "variables": ["{cs}","{nivel}"], "keyword_es": ["autorizado descenso","nivel"], "keyword_en": ["cleared descend","flight level"] },
    { "id": "level",   "categoria": "niveles", "es": "{cs}, manteniendo {nivel}", "en": "{cs}, maintaining {nivel}", "variables": ["{cs}","{nivel}"], "keyword_es": ["manteniendo nivel"], "keyword_en": ["maintaining flight level"] },
    { "id": "alt",     "categoria": "niveles", "es": "{cs}, manteniendo {val} pies", "en": "{cs}, maintaining {val} feet", "variables": ["{cs}","{val}"], "keyword_es": ["manteniendo","pies"], "keyword_en": ["maintaining","feet"] },
    { "id": "qnh",     "categoria": "niveles", "es": "{cs}, Q-N-H {val}", "en": "{cs}, Q-N-H {val}", "variables": ["{cs}","{val}"], "keyword_es": ["qnh"], "keyword_en": ["qnh"] },

    { "id": "spd_red", "categoria": "velocidad", "es": "{cs}, reduciendo a {val} nudos", "en": "{cs}, reducing speed to {val} knots", "variables": ["{cs}","{val}"], "keyword_es": ["reduciendo","nudos"], "keyword_en": ["reducing","knots"] },
    { "id": "spd_inc", "categoria": "velocidad", "es": "{cs}, aumentando a {val} nudos", "en": "{cs}, increasing speed to {val} knots", "variables": ["{cs}","{val}"], "keyword_es": ["aumentando","nudos"], "keyword_en": ["increasing","knots"] },
    { "id": "spd_mnt", "categoria": "velocidad", "es": "{cs}, manteniendo {val} nudos", "en": "{cs}, maintaining {val} knots", "variables": ["{cs}","{val}"], "keyword_es": ["manteniendo","nudos"], "keyword_en": ["maintaining","knots"] },

    { "id": "mach_inc", "categoria": "velocidad", "es": "{cs}, aumentando velocidad Mach punto {val}", "en": "{cs}, increasing speed to Mach point {val}", "variables": ["{cs}","{val}"], "keyword_es": ["aumentando","mach"], "keyword_en": ["increasing","mach"] },
    { "id": "mach_red", "categoria": "velocidad", "es": "{cs}, reduciendo velocidad Mach punto {val}", "en": "{cs}, reducing speed to Mach point {val}", "variables": ["{cs}","{val}"], "keyword_es": ["reduciendo","mach"], "keyword_en": ["reducing","mach"] },
    { "id": "mach_mnt", "categoria": "velocidad", "es": "{cs}, manteniendo velocidad Mach punto {val}", "en": "{cs}, maintaining Mach point {val}", "variables": ["{cs}","{val}"], "keyword_es": ["manteniendo","mach"], "keyword_en": ["maintaining","mach"] },

    { "id": "reportfix",   "categoria": "informes", "es": "{cs}, notificaré pasando {fix}", "en": "{cs}, will report passing {fix}",   "variables": ["{cs}","{fix}"], "keyword_es": ["notificaré","pasando"], "keyword_en": ["report","passing"] },
    { "id": "reporthold",  "categoria": "informes", "es": "{cs}, notificaré establecido en espera sobre {fix}", "en": "{cs}, will report established in the hold at {fix}", "variables": ["{cs}","{fix}"], "keyword_es": ["notificaré","espera"], "keyword_en": ["report","established","hold"] },

    { "id": "direct", "categoria": "directos", "es": "{cs}, directo {fix}", "en": "{cs}, direct {fix}", "variables": ["{cs}","{fix}"], "keyword_es": ["directo"], "keyword_en": ["direct"] },
    { "id": "hold",   "categoria": "esperas", "es": "{cs}, sobre {fix} ingreso a patrón de espera publicado", "en": "{cs}, at {fix} entering the published hold", "variables": ["{cs}","{fix}"], "keyword_es": ["ingreso","espera"], "keyword_en": ["entering","hold"] },
    { "id": "inheld", "categoria": "esperas", "es": "{cs}, establecido en espera sobre {fix}", "en": "{cs}, established holding at {fix}", "variables": ["{cs}","{fix}"], "keyword_es": ["establecido","espera"], "keyword_en": ["established","hold"] },
    { "id": "leave",  "categoria": "esperas", "es": "{cs}, abandonando patrón de espera sobre {fix}, reanudo {star} o volando directo a {fix}", "en": "{cs}, leaving the hold at {fix}, resuming {star} or flying direct to {fix}", "variables": ["{cs}","{fix}","{star}"], "keyword_es": ["abandonando","espera"], "keyword_en": ["leaving","hold"] },
    { "id": "resume", "categoria": "esperas", "es": "{cs}, reanudando STAR", "en": "{cs}, resuming STAR", "variables": ["{cs}"], "keyword_es": ["reanudando"], "keyword_en": ["resuming"] },

    { "id": "loc",    "categoria": "aproximacion", "es": "{cs}, interceptando localizador pista {val}",  "en": "{cs}, intercepting the ILS runway {val}",  "variables": ["{cs}","{val}"], "keyword_es": ["interceptando","localizador","pista"], "keyword_en": ["intercepting","localizer","runway"] },
    { "id": "estloc", "categoria": "aproximacion", "es": "{cs}, establecido en localizador pista {val}", "en": "{cs}, established on the ILS runway {val}", "variables": ["{cs}","{val}"], "keyword_es": ["establecido","localizador","pista"], "keyword_en": ["established","localizer","runway"] },
    { "id": "switch", "categoria": "aproximacion", "es": "{cs}, cambio a pista {val}", "en": "{cs}, runway change confirmed, runway {val}", "variables": ["{cs}","{val}"], "keyword_es": ["cambio","pista"], "keyword_en": ["runway change"] },
    { "id": "goaround", "categoria": "aproximacion", "es": "{cs}, frustrando aproximación", "en": "{cs}, going around", "variables": ["{cs}"], "keyword_es": ["frustrando","aproximación"], "keyword_en": ["going around"] },
    { "id": "twr",    "categoria": "transferencia", "es": "{cs}, contacto Santiago Torre uno uno ocho coma uno", "en": "{cs}, contact Santiago Tower one one eight decimal one", "variables": ["{cs}"], "keyword_es": ["contacto","torre"], "keyword_en": ["contact","tower"] },
    { "id": "ident",  "categoria": "identificacion", "es": "{cs}, ident", "en": "{cs}, ident", "variables": ["{cs}"], "keyword_es": ["ident"], "keyword_en": ["ident"] },
    { "id": "switch_twr","categoria":"transferencia","es":"{cs}, cambie a torre Santiago uno uno ocho coma uno","en":"{cs}, contact Santiago Tower one one eight decimal one","variables":["{cs}"],"keyword_es":["cambie","torre","118.1"],"keyword_en":["contact","tower","118.1"]}
  ],

  "diluciones": [
    { "id": "dil_hold",   "categoria": "confirmacion", "es": "{cs}, ¿me confirma autorizado a {fix} patrón de espera publicado, nivel de vuelo {fl}?", "en": "{cs}, confirm authorized to {fix} published hold, flight level {fl}?", "variables": ["{cs}","{fix}","{fl}"], "keyword_es": ["confirma","autorizado","espera"], "keyword_en": ["confirm","authorized","hold"] },
    { "id": "dil_level",  "categoria": "confirmacion", "es": "{cs}, ¿confirma cambio de nivel a {val}?", "en": "{cs}, confirm level change to {val}?", "variables": ["{cs}","{val}"], "keyword_es": ["confirma","cambio","nivel"], "keyword_en": ["confirm","level"] },
    { "id": "dil_hdg",    "categoria": "confirmacion", "es": "{cs}, ¿confirma rumbo {val}?", "en": "{cs}, confirm heading {val}?", "variables": ["{cs}","{val}"], "keyword_es": ["confirma","rumbo"], "keyword_en": ["confirm","heading"] },
    { "id": "dil_spd",    "categoria": "confirmacion", "es": "{cs}, ¿confirma velocidad {val} nudos?", "en": "{cs}, confirm speed {val} knots?", "variables": ["{cs}","{val}"], "keyword_es": ["confirma","velocidad"], "keyword_en": ["confirm","speed"] },
    { "id": "dil_direct", "categoria": "confirmacion", "es": "{cs}, ¿confirma directo a {fix}?", "en": "{cs}, confirm direct to {fix}?", "variables": ["{cs}","{fix}"], "keyword_es": ["confirma","directo"], "keyword_en": ["confirm","direct"] },
    { "id": "dil_rwy",    "categoria": "confirmacion", "es": "{cs}, ¿confirma pista {val}?", "en": "{cs}, confirm runway {val}?", "variables": ["{cs}","{val}"], "keyword_es": ["confirma","pista"], "keyword_en": ["confirm","runway"] },
    { "id": "dil_twr",    "categoria": "confirmacion", "es": "{cs}, ¿confirma frecuencia torre uno uno ocho coma uno?", "en": "{cs}, confirm tower frequency one one eight decimal one?", "variables": ["{cs}"], "keyword_es": ["confirma","torre"], "keyword_en": ["confirm","tower"] },
    { "id": "dil_clarify","categoria": "confirmacion", "es": "{cs}, ¿puede repetir la instrucción?", "en": "{cs}, say again the instruction?", "variables": ["{cs}"], "keyword_es": ["repetir","instrucción"], "keyword_en": ["say again"] }
  ],

  "correcciones": [
    { "id": "corr_readback","categoria":"correcciones","es":"CORRECCIÓN: {cs}, repita el readback. Instrucción fue: {instr}","en":"CORRECTION: {cs}, readback. Instruction was: {instr}","variables":["{cs}","{instr}"],"keyword_es":["corrección","repita","readback"],"keyword_en":["correction","readback"] },
    { "id": "corr_callsign","categoria":"correcciones","es":"CORRECCIÓN: {cs}, su callsign es {correct}","en":"CORRECTION: {cs}, your callsign is {correct}","variables":["{cs}","{correct}"],"keyword_es":["corrección","callsign"],"keyword_en":["correction","callsign"] },
    { "id": "corr_hdg","categoria":"correcciones","es":"CORRECCIÓN: {cs}, rumbo {val}, no {wrong}","en":"CORRECTION: {cs}, heading {val}, not {wrong}","variables":["{cs}","{val}","{wrong}"],"keyword_es":["corrección","rumbo"],"keyword_en":["correction","heading"] },
    { "id": "corr_fl","categoria":"correcciones","es":"CORRECCIÓN: {cs}, nivel de vuelo {val}, no {wrong}","en":"CORRECTION: {cs}, flight level {val}, not {wrong}","variables":["{cs}","{val}","{wrong}"],"keyword_es":["corrección","nivel"],"keyword_en":["correction","flight level"] },
    { "id": "corr_spd","categoria":"correcciones","es":"CORRECCIÓN: {cs}, velocidad {val} nudos, no {wrong}","en":"CORRECTION: {cs}, speed {val} knots, not {wrong}","variables":["{cs}","{val}","{wrong}"],"keyword_es":["corrección","velocidad"],"keyword_en":["correction","speed"] },
    { "id": "corr_fix","categoria":"correcciones","es":"CORRECCIÓN: {cs}, directo a {val}, no {wrong}","en":"CORRECTION: {cs}, direct to {val}, not {wrong}","variables":["{cs}","{val}","{wrong}"],"keyword_es":["corrección","directo"],"keyword_en":["correction","direct"] },
    { "id": "corr_negate","categoria":"correcciones","es":"NEGATIVO. {cs}, {instr}","en":"NEGATIVE. {cs}, {instr}","variables":["{cs}","{instr}"],"keyword_es":["negativo"],"keyword_en":["negative"] }
  ],

  "instrucciones": [
    { "id": "hold_clear", "categoria": "esperas", "es": "autorizado hasta {fix}, mantenga patrón de espera publicado, prevea autorización de aproximación a las {val}", "en": "cleared to {fix}, hold as published, expect approach clearance at {val}", "variables": ["{fix}","{val}"], "keyword_es": ["autorizado","patrón de espera","prevea"], "keyword_en": ["cleared","hold as published","expect approach clearance"] },
    { "id": "leave_vec", "categoria": "esperas", "es": "vectores para abandonar espera", "en": "vectors to leave the hold", "variables": [], "keyword_es": ["vectores","abandonar"], "keyword_en": ["vectors","leave"] },
    { "id": "leave_via", "categoria": "esperas", "es": "abandone espera sobre {fix}, continúe vía {star}", "en": "leave the hold at {fix}, continue via {star}", "variables": ["{fix}","{star}"], "keyword_es": ["abandone","espera","vía"], "keyword_en": ["leave","hold","continue via"] }
  ],

  "fixes_pron": [
    { "fix": "UGOLA", "pron": "ugola" }, { "fix": "TEGEB", "pron": "tegeb" },
    { "fix": "SEDPA", "pron": "sedpa" }, { "fix": "PUMAR", "pron": "pumar" },
    { "fix": "EROLO", "pron": "erolo" }, { "fix": "MORPA", "pron": "morpa" },
    { "fix": "DABIT", "pron": "dabit" }, { "fix": "KADAK", "pron": "kadak" },
    { "fix": "VTN",   "pron": "vtn" },   { "fix": "SAG",   "pron": "sag" },
    { "fix": "DIT",   "pron": "dit" },   { "fix": "NAN",   "pron": "nan" },
    { "fix": "TUC",   "pron": "tuc" },   { "fix": "COR",   "pron": "cor" },
    { "fix": "CHC",   "pron": "chc" },   { "fix": "ANF",   "pron": "anf" },
    { "fix": "LTC",   "pron": "ltc" },   { "fix": "TGU",   "pron": "tgu" },
    { "fix": "GAV",   "pron": "gav" },   { "fix": "PRC",   "pron": "prc" }
  ],

  "hold_patterns": [
    { "nombre": "UGOLA", "inbound": 177, "turn": "left",  "alt": 7000 },
    { "nombre": "MORPA", "inbound": 21,  "turn": "left",  "alt": 7000 },
    { "nombre": "DABIT", "inbound": 177, "turn": "right", "alt": 8000 },
    { "nombre": "KADAK", "inbound": 21,  "turn": "right", "alt": 8000 },
    { "nombre": "VTN",   "inbound": 177, "turn": "left",  "alt": 9000 },
    { "nombre": "TEGEB", "inbound": 177, "turn": "left",  "alt": 7000 },
    { "nombre": "SEDPA", "inbound": 21,  "turn": "right", "alt": 8000 }
  ],

  "lenguaje": {
    "descripcion": "Lenguaje implícito — sinónimos/palabras clave para detectar la INTENCIÓN del controlador (nlpAction). Se combinan con OR. Prefijos cortos cubren variantes: 'gir' → gire/gira/girar. Acentos opcionales: 'patrón' ≡ 'patron'. Editable desde FRASES → LENGUAJE.",
    "acciones": {
      "hdg": ["rumbo", "heading", "hdg", "fly", "vire", "vira", "gir", "turn", "curso", "proa", "steer"],
      "climb": ["sub", "asciend", "ascend", "climb", "trep", "subir", "go up"],
      "descend": ["baj", "desciend", "descend", "descent", "go down"],
      "spd": ["velocidad", "speed", "reduce", "reduzc", "disminu", "slow", "aument", "increase", "nudos", "knots"],
      "direct": ["directo", "diríjase", "dirígete", "direct", "proceed direct", "go direct", "vaya directo", "ve directo", "vaya", "ve a", "go to"],
      "hold": ["espera", "espere", "esperando", "hold", "holding", "patrón de espera"]
    }
  },

  "establecida_referencia": [
    { "categoria": "area", "es": "Área de control {name}", "en": "Airspace {name}" },
    { "categoria": "area", "es": "Cumple con instrucciones de {name}", "en": "Comply with {name} instructions" },
    { "categoria": "approach", "es": "Control de aproximación {name}", "en": "Approach {name}" },
    { "categoria": "approach", "es": "Para {pista}, descendiendo a {nivel}", "en": "For {runway}, descending to {level}" },
    { "categoria": "aerodrome", "es": "Torre de {aeropuerto}", "en": "{airport} Tower" },
    { "categoria": "aerodrome", "es": "Pista {num}, alineación y despegue", "en": "Runway {num}, line up and wait" },
    { "categoria": "coord", "es": "Coordinado con {name}", "en": "Coordination with {name}" },
    { "categoria": "coord", "es": "Tráfico coordinado", "en": "Traffic coordinated" }
  ]
};
// ── LENGUAJE IMPLÍCITO — sinónimos para detectar la intención (editable: FRASES → LENGUAJE) ──
// Los regex de acción se construyen desde LANG_IMPLICITO, que se carga de la sección
// "lenguaje" de fraseologia_editada.json (o FRASES_FALLBACK). Estilo prefijo (sin \b final):
// "gir" matchea "gire/gira/girar", "sub" matchea "suba/subir". Acentos opcionales:
// "patrón" ≡ "patron" (el constructor genera clases [aá],[eé],[ií],[oó],[uúü]).
let _RE_HDG=null,_RE_CLIMB=null,_RE_DESCEND=null,_RE_SPD=null,_RE_DIRECT=null,_RE_HOLD=null;
const LANG_KEYS=['hdg','climb','descend','spd','direct','hold'];
const LANG_IMPLICITO={
  hdg:['rumbo','heading','hdg','fly','vire','vira','gir','turn','curso','proa','steer'],
  climb:['sub','asciend','ascend','climb','trep','subir','go up'],
  descend:['baj','desciend','descend','descent','go down'],
  spd:['velocidad','speed','reduce','reduzc','disminu','slow','aument','increase','nudos','knots'],
  direct:['directo','diríjase','dirígete','direct','proceed direct','go direct','vaya directo','ve directo','vaya','ve a','go to'],
  hold:['espera','espere','esperando','hold','holding','patrón de espera']
};
function _buildLangRegexes(){
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const acc=s=>esc(s).replace(/[aá]/g,'[aá]').replace(/[eé]/g,'[eé]').replace(/[ií]/g,'[ií]').replace(/[oó]/g,'[oó]').replace(/[uúü]/g,'[uúü]');
  const kw=arr=>arr.map(w=>acc(w).replace(/\s+/g,'\\s+')).join('|');
  _RE_HDG=new RegExp('\\b('+kw(LANG_IMPLICITO.hdg)+')','i');
  _RE_CLIMB=new RegExp('\\b('+kw(LANG_IMPLICITO.climb)+')','i');
  _RE_DESCEND=new RegExp('\\b('+kw(LANG_IMPLICITO.descend)+')','i');
  _RE_SPD=new RegExp('\\b('+kw(LANG_IMPLICITO.spd)+')','i');
  _RE_DIRECT=new RegExp('\\b('+kw(LANG_IMPLICITO.direct)+')','i');
  _RE_HOLD=new RegExp('\\b('+kw(LANG_IMPLICITO.hold)+')\\b','i');
}
// ── CARGA fraseología (fuente ÚNICA: fraseologia_editada.json) ──
// Si el JSON no existe (primera ejecución), cae a normativa.xml como respaldo.
const NORM={},FIX_PRON={},HOLD_PATTERNS_NORM={};
function _populateFromJson(_json,_src){
  // Readbacks (frase completa ES/EN)
  for(var i=0;i<_json.readbacks.length;i++){var _rb=_json.readbacks[i];
    if(_rb&&_rb.id){NORM[_rb.id]={es:_rb.es||'',en:_rb.en||''};}}
  // Diluciones
  if(_json.diluciones){for(var j=0;j<_json.diluciones.length;j++){var _dl=_json.diluciones[j];
    if(_dl&&_dl.id){NORM[_dl.id]={es:_dl.es||'',en:_dl.en||'',dilucion:true};}}}
  // Correcciones
  if(_json.correcciones){for(var k=0;k<_json.correcciones.length;k++){var _co=_json.correcciones[k];
    if(_co&&_co.id){NORM[_co.id]={es:_co.es||'',en:_co.en||'',correccion:true};}}}
  // Instrucciones del controlador
  if(_json.instrucciones){for(var p=0;p<_json.instrucciones.length;p++){var _in=_json.instrucciones[p];
    if(_in&&_in.id){NORM[_in.id]={es:_in.es||'',en:_in.en||'',instruccion:true};}}}
  // Fixes (nombre → pronunciación como palabra)
  if(_json.fixes_pron){for(var m=0;m<_json.fixes_pron.length;m++){var _fx=_json.fixes_pron[m];
    if(_fx&&_fx.fix&&_fx.pron)FIX_PRON[_fx.fix.toUpperCase()]=_fx.pron;}}
  // Hold patterns
  if(_json.hold_patterns){for(var n=0;n<_json.hold_patterns.length;n++){var _hp=_json.hold_patterns[n];
    if(_hp&&_hp.nombre)HOLD_PATTERNS_NORM[_hp.nombre.toUpperCase()]={inbound:parseInt(_hp.inbound),turn:_hp.turn,alt:parseInt(_hp.alt)};}}
  // Lenguaje implícito (sinónimos por acción → regex de intención)
  if(_json.lenguaje&&_json.lenguaje.acciones){
    for(var q=0;q<LANG_KEYS.length;q++){var _lk=LANG_KEYS[q];
      if(Array.isArray(_json.lenguaje.acciones[_lk])&&_json.lenguaje.acciones[_lk].length){
        LANG_IMPLICITO[_lk]=_json.lenguaje.acciones[_lk].map(String);}}
  }
  console.log('[fraseologia] '+_src+' cargado · '+_json.readbacks.length+' readbacks, '+
    (_json.diluciones?_json.diluciones.length:0)+' diluciones, '+(_json.fixes_pron?_json.fixes_pron.length:0)+' fixes');
}
try{(function(){
  var _src=null,_json=null;
  try{
    var _x=new XMLHttpRequest();_x.open('GET','fraseologia_editada.json',false);_x.send();
    if(_x.status===200||_x.status===0){_json=JSON.parse(_x.responseText);_src='fraseologia_editada.json';}
    else{(window._xmlMissing=window._xmlMissing||[]).push('fraseologia_editada.json');}
  }catch(_e){_json=null;}
  if(_json&&_json.readbacks){
    _populateFromJson(_json,_src);
  }else{
    // Respaldo 1: normativa.xml (solo si aún no existe fraseologia_editada.json)
    var _x2=new XMLHttpRequest();_x2.open('GET','normativa.xml',false);_x2.send();
    if((_x2.status===200||_x2.status===0)&&_x2.responseXML){
      var _d=_x2.responseXML;
      var _rb2=_d.querySelectorAll('readback > item');
      for(var i2=0;i2<_rb2.length;i2++){var _id2=_rb2[i2].getAttribute('id');
        if(_id2){NORM[_id2]={es:_rb2[i2].getAttribute('es')||'',en:_rb2[i2].getAttribute('en')||''};}}
      var _dl2=_d.querySelectorAll('dilucion > item');
      for(var i3=0;i3<_dl2.length;i3++){var _id3=_dl2[i3].getAttribute('id');
        if(_id3){NORM[_id3]={es:_dl2[i3].getAttribute('es')||'',en:_dl2[i3].getAttribute('en')||'',dilucion:true};}}
      var _co2=_d.querySelectorAll('correccion > item');
      for(var i4=0;i4<_co2.length;i4++){var _id4=_co2[i4].getAttribute('id');
        if(_id4){NORM[_id4]={es:_co2[i4].getAttribute('es')||'',en:_co2[i4].getAttribute('en')||'',correccion:true};}}
      var _in2=_d.querySelectorAll('instruccion > item');
      for(var i8=0;i8<_in2.length;i8++){var _id8=_in2[i8].getAttribute('id');
        if(_id8){NORM[_id8]={es:_in2[i8].getAttribute('es')||'',en:_in2[i8].getAttribute('en')||'',instruccion:true};}}
      var _fx2=_d.querySelectorAll('fixes > fix');
      for(var i5=0;i5<_fx2.length;i5++){var _n5=_fx2[i5].getAttribute('name'),_p5=_fx2[i5].getAttribute('pron');
        if(_n5&&_p5)FIX_PRON[_n5.toUpperCase()]=_p5;}
      var _hp2=_d.querySelectorAll('hold_patterns > pattern');
      for(var i6=0;i6<_hp2.length;i6++){var _n6=_hp2[i6].getAttribute('name');
        if(_n6)HOLD_PATTERNS_NORM[_n6.toUpperCase()]={inbound:parseInt(_hp2[i6].getAttribute('inbound')),turn:_hp2[i6].getAttribute('turn'),alt:parseInt(_hp2[i6].getAttribute('alt'))};}
      console.log('[fraseologia] normativa.xml (respaldo) cargado · '+_rb2.length+' readbacks, '+_dl2.length+' diluciones, '+_fx2.length+' fixes');
    }else if(typeof FRASES_FALLBACK!=='undefined'&&FRASES_FALLBACK&&FRASES_FALLBACK.readbacks){
      // Respaldo 2: datos embebidos (funciona sin servidor — página abierta por file://)
      _populateFromJson(FRASES_FALLBACK,'FRASES_FALLBACK (embebido)');
    }
  }
})();}catch(_e){console.warn('[fraseologia] no disponible:',_e);}
_buildLangRegexes(); // siempre: construye los regex desde LANG_IMPLICITO (defaults o JSON cargado)
// THR coordinates from AIP SCEL ADC (AMDT 102, 14 MAY 2026)
// Relative to code ARP (33°23'39.99"S / 70°47'37.69"W ≈ same as ADC ARP)
// East rwy: THR 17L=33°22'33.89"S/70°47'12.15"W, THR 35R=33°24'17.60"S/70°47'06.57"W
// West rwy: THR 17R=33°22'19.02"S/70°48'13.38"W, THR 35L=33°24'22.25"S/70°48'06.77"W (AIP waypoint)
const THR17L_X=-0.056, THR17L_Y=1.088;  // east rwy north end (17L landing southward 177°)
const THR35R_X=0.022, THR35R_Y=-0.641;  // east rwy south end (35R landing northward 357°)
const THR17R_X=-0.907, THR17R_Y=1.335;  // west rwy north end (17R landing southward 177°)
const THR35L_X=-0.816, THR35L_Y=-0.719;  // west rwy south end (35L landing northward 357°)
const FAF_DIST_NM=9.42, IAF_DIST_NM=15.70;
let vectorMinutes=1, showTrail=true, showHolds=true, selectedHold='';
// Sectores de control (OFFLINE → SECTORES): capa general + toggles individuales
let showSectores=true;
const SECT_NAMES=['CHARLIE','DELTA','ECHO','GOLF','FOXTROT','HOTEL','INDIA'];
let sectoresOn={CHARLIE:false,DELTA:true,ECHO:false,GOLF:false,FOXTROT:true,HOTEL:false,INDIA:false};
// TMA SCIE (Concepción): límites laterales del área terminal (AIP Chile)
let showTMA=false;
// TMA SCSE (La Serena): área terminal — origen VOR SER 116.5 (AIP Chile)
let showTMA_SCSE=false;
let ttsSpeedPct=110; // 100 = normal, 110 = +10%
try{
  const _ttsSaved=Number(localStorage.getItem('ttsSpeedPct'));
  if(Number.isFinite(_ttsSaved)&&_ttsSaved>0)ttsSpeedPct=_ttsSaved;
}catch(e){}
const APT_ELEV=1555, ILS_GS_ANGLE=3;
const MAG_VAR=0.9; // Variación magnética (AIP Chile SCEL ADC: 0.9°E 2023)
const SCEL_LAT=-33.3942, SCEL_LNG=-70.7856; // ARP coord (S°, W°)

// ── AERÓDROMOS PRINCIPALES DE LA RED AIP CHILE ──────────────────────
// ARP en DMS (cartilla entregada) → decimal → proyección local del radar.
// SCEL NO se incluye: su símbolo de aeropuerto taparía la presentación radar.
const AD_PRINCIPALES = [
  ['SCES',26,18,41,69,45,55],
  ['SCAR',18,20,55,70,20,19],
  ['SCDA',20,32,7,70,10,53],
  ['SCCF',22,30,0,68,54,11],
  ['SCFA',23,26,40,70,26,42],
  ['SCAT',27,15,42,70,46,45],
  ['SCSE',29,54,59,71,11,58],
  ['SCTB',33,27,25,70,32,50],
  ['SCPD',33,7,3,70,41,2],
  ['SCLC',33,22,51,70,34,56],
  ['SCRG',34,10,30,70,46,32],
  ['SCIC',34,58,0,71,12,59],
  ['SCIE',36,46,17,73,3,45],
  ['SCQP',38,55,33,72,39,5],
  ['SCTE',41,26,20,73,5,38],
  ['SCPQ',42,20,25,73,42,57],
  ['SCCY',45,35,37,72,6,19],
  ['SCBA',45,54,51,71,41,24],
  ['SCCI',53,0,13,70,51,13]
].map(function(r){
  const lat=-(r[1]+r[2]/60+r[3]/3600), lon=-(r[4]+r[5]/60+r[6]/3600);
  return {id:r[0],lat:lat,lon:lon,
    x:(lon-SCEL_LNG)*60*Math.cos(SCEL_LAT*Math.PI/180),
    y:(lat-SCEL_LAT)*60};
});

// ─────────────────────────────────────────────────────────────
//  LAT/LONG — coordenada exacta bajo el cursor
//  Usa la MISMA inversa del motor (screenToNM) y las MISMAS
//  constantes (SCEL_LAT/SCEL_LNG) con que se dibuja el radar, de
//  modo que el valor mostrado coincide siempre con el punto real.
// ─────────────────────────────────────────────────────────────
let showLatLon = false;
try { showLatLon = localStorage.getItem('scel_latlon') === '1'; } catch(e){}

const _LATLON_CSS = [
'#latlonHud{position:fixed;z-index:2147483647;display:none;pointer-events:none;',
' background:rgba(0,8,14,.94);border:1px solid rgba(0,230,255,.85);border-radius:4px;',
' padding:4px 8px;color:#00e6ff;font:11px/1.5 "Share Tech Mono",Consolas,monospace;',
' letter-spacing:.6px;white-space:nowrap;text-shadow:0 0 5px rgba(0,230,255,.45);',
' box-shadow:0 0 10px rgba(0,230,255,.18)}',
'#latlonHud .ll1{font-size:12px;color:#7ff3ff}',
'#latlonHud .ll2{font-size:9px;color:#3fb6cc;letter-spacing:.3px}',
'#latlonCross{position:fixed;z-index:2147483646;width:17px;height:17px;pointer-events:none;',
' transform:translate(-50%,-50%);display:none;filter:drop-shadow(0 0 3px rgba(0,230,255,.95))}',
'#latlonCross i,#latlonCross b{position:absolute;background:#00e6ff}',
'#latlonCross i{left:0;top:8px;width:17px;height:1px}',
'#latlonCross b{top:0;left:8px;width:1px;height:17px}'
].join('');

function _latLonUI(){
  if(!document.getElementById('latlonStyle')){
    const st=document.createElement('style');
    st.id='latlonStyle';
    st.textContent=_LATLON_CSS;
    document.head.appendChild(st);
  }
  let h=document.getElementById('latlonHud');
  if(!h){
    h=document.createElement('div');
    h.id='latlonHud';
    h.innerHTML='<div class="ll1"></div>';
    document.body.appendChild(h);
  }
  let x=document.getElementById('latlonCross');
  if(!x){
    x=document.createElement('div');
    x.id='latlonCross';
    x.innerHTML='<i></i><b></b>';
    document.body.appendChild(x);
  }
  return {h:h,x:x};
}

// valor absoluto -> grados/minutos/segundos con acarreo correcto
function _dmsParts(v){
  let a=Math.abs(v);
  let d=Math.floor(a);
  let mf=(a-d)*60;
  let m=Math.floor(mf);
  let s=Math.round((mf-m)*60);
  if(s===60){s=0;m++;}
  if(m===60){m=0;d++;}
  return {d:d,m:m,s:s};
}

// DDMMSS compacto (sin separadores)
function _fmtDMS(v,isLat){
  const p=_dmsParts(v);
  const h=v<0?(isLat?'S':'W'):(isLat?'N':'E');
  return String(p.d).padStart(2,'0')+String(p.m).padStart(2,'0')+String(p.s).padStart(2,'0')+h;
}

// 33°23'39"S — con separadores, sin ambigüedad de lectura
function _fmtDMSPretty(v,isLat){
  const p=_dmsParts(v);
  const h=v<0?(isLat?'S':'W'):(isLat?'N':'E');
  return p.d+'°'+String(p.m).padStart(2,'0')+"'"+String(p.s).padStart(2,'0')+'"'+h;
}

function _mouseToGeo(e){
  const c=document.getElementById('rc');
  if(!c)return null;
  const r=c.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  // Escala real backing-store / CSS: correcto aun con zoom de navegador o CSS escalado
  const bx=(e.clientX-r.left)*(c.width /r.width);
  const by=(e.clientY-r.top )*(c.height/r.height);
  const nm=screenToNM(bx,by);                 // inversa oficial del motor
  if(!isFinite(nm.x)||!isFinite(nm.y))return null;
  const lat=SCEL_LAT+nm.y/60;
  const lon=SCEL_LNG+nm.x/(60*Math.cos(SCEL_LAT*Math.PI/180));
  if(!isFinite(lat)||!isFinite(lon))return null;
  return {lat:lat,lon:lon};
}

function _latLonDraw(e){
  const ui=_latLonUI();
  const c=document.getElementById('rc');
  if(!c){ui.h.style.display='none';ui.x.style.display='none';return;}
  const r=c.getBoundingClientRect();
  const inside=(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom);
  const ll=inside?_mouseToGeo(e):null;
  if(!ll){ui.h.style.display='none';ui.x.style.display='none';return;}

  // mira exacta en el punto medido
  ui.x.style.display='block';
  ui.x.style.left=e.clientX+'px';
  ui.x.style.top =e.clientY+'px';

  const l1=ui.h.querySelector('.ll1');
  if(l1)l1.textContent=_fmtDMSPretty(ll.lat,true)+'  '+_fmtDMSPretty(ll.lon,false);
  ui.h.style.display='block';

  // etiqueta arriba-derecha, sin tapar el punto ni sugerir otra posición
  const hw=ui.h.offsetWidth, hh=ui.h.offsetHeight;
  let px=e.clientX+14, py=e.clientY-14-hh;
  if(px+hw>window.innerWidth-6)px=e.clientX-14-hw;
  if(px<6)px=e.clientX+14;
  if(py<6)py=e.clientY+14;
  ui.h.style.left=px+'px';
  ui.h.style.top =py+'px';
}

function toggleLatLon(){
  showLatLon=!showLatLon;
  const ui=_latLonUI();
  const b=document.getElementById('latlonBtn');
  if(b){b.classList.toggle('on',showLatLon);b.classList.toggle('off',!showLatLon);}
  if(!showLatLon){ui.h.style.display='none';ui.x.style.display='none';}
  try{localStorage.setItem('scel_latlon',showLatLon?'1':'0');}catch(e){}
}

document.addEventListener('mousemove',function(e){
  if(!showLatLon)return;
  _latLonDraw(e);
},true);

document.addEventListener('touchstart',function(e){
  if(!showLatLon||!e.touches||!e.touches.length)return;
  _latLonDraw(e.touches[0]);
},{passive:true});

document.addEventListener('touchmove',function(e){
  if(!showLatLon||!e.touches||!e.touches.length)return;
  _latLonDraw(e.touches[0]);
},{passive:true});

document.addEventListener('mouseleave',function(){
  if(!showLatLon)return;
  const ui=_latLonUI();
  ui.h.style.display='none';
  ui.x.style.display='none';
});

document.addEventListener('DOMContentLoaded',function(){
  const ui=_latLonUI();
  const b=document.getElementById('latlonBtn');
  if(b){b.classList.toggle('on',showLatLon);b.classList.toggle('off',!showLatLon);}
  if(!showLatLon){ui.h.style.display='none';ui.x.style.display='none';}
});

// ════════════════════════════════════════════════════
//  SÍMBOLOS AIP CHILE — NAVAIDs (AIP Chile GEN 2)
//  Coordenadas en NM desde referencia aeropuerto SCEL
// ════════════════════════════════════════════════════
const NAVAIDS = {
  // ════════════════════════════════════════════════════════════════
  // TODOS los VOR/DME del país — AIP Chile ENR 4.1-1 al 4.1-16 (AMDT 66)
  // Coordenadas en NM desde ARP radar: -33.3942°S, -70.7856°W
  // PROYECCIÓN (idéntica a ll2xy, tiles y aeronaves LIVE):
  //   x = (lon - SCEL_LNG) * 60 * cos(SCEL_LAT)   cos(SCEL_LAT)=0.8349036
  //   y = (lat - SCEL_LAT) * 60
  // Corregido 2026-10-13: antes cada punto usaba cos(lat LOCAL), lo que
  // desplazaba el símbolo al ESTE. El error crece con |lat - 33.39|:
  //   VOR_BAL 7.7 NM · VOR_MPI 16.8 NM · VOR_PNT 21.5 NM · VOR_IRJ 260.9 NM
  //   (y VOR_IPA tenía además el signo invertido: +3162.397 → -1934.650).
  // Cerca de SCEL (AMB, PDH) era despreciable, por eso pasó inadvertido.
  // El cálculo ahora se deriva de la coordenada AIP del comentario.
  // Nota: BQE (El Bosque), STI (Cerrillos) y los NDB no figuran en el
  // AIP vigente (desactivados) → eliminados de la presentación.
  // ════════════════════════════════════════════════════════════════
  VOR_AMB:    {x:   0.058, y:   -1.531, type:'VORDME', freq:'116.10', name:'AMB'}, // 332511S 704704W - Santiago - AMBAR (SCEL)
  VOR_ARI:    {x:  22.002, y:  901.485, type:'VORDME', freq:'116.50', name:'ARI'}, // 182210S 702047W - Arica - Chacalluta
  VOR_BAL:    {x: -46.432, y: -751.131, type:'VORDME', freq:'115.50', name:'BAL'}, // 455447S 714245W - Balmaceda
  VOR_CAR:    {x:-113.586, y: -201.681, type:'VORDME', freq:'114.30', name:'CAR'}, // 364520S 730311W - Concepcion - Carriel Sur
  VOR_CHI:    {x: -62.476, y: -191.531, type:'VORDME', freq:'115.90', name:'CHI'}, // 363511S 720158W - Chillan - G.B. O'Higgins
  VOR_DAT:    {x:   0.406, y:  366.885, type:'VORDME', freq:'117.10', name:'DAT'}, // 271646S 704639W - Copiaco - D. de Atacama
  VOR_DGO:    {x: -41.520, y:  -15.781, type:'VORDME', freq:'112.30', name:'DGO'}, // 333926S 713652W - Santo Domingo
  VOR_FAG:    {x:  16.923, y:  595.635, type:'VORDME', freq:'114.90', name:'FAG'}, // 232801S 702652W - Antofagasta - A. Sabella
  VOR_ICO:    {x: -21.552, y:  -94.415, type:'VORDME', freq:'114.70', name:'ICO'}, // 345804S 711257W - Curico - G. Freire
  VOR_IPA:    {x:-1934.650, y:  373.819, type:'VORDME', freq:'117.10', name:'IPA'}, // 270950S 1092421W - Isla de Pascua - Mataveri
  VOR_IQQ:    {x:  30.184, y:  769.402, type:'VORDME', freq:'113.30', name:'IQQ'}, // 203415S 701059W - Iquique - D. Aracena
  VOR_IRJ:    {x: 591.267, y:-1727.798, type:'VORDME', freq:'113.30', name:'IRJ'}, // 621127S 585857W - Antartica - Tte. R. Marsh
  VOR_LOA:    {x:  95.682, y:  653.535, type:'VORDME', freq:'113.50', name:'LOA'}, // 223007S 685232W - Calama - El Loa
  VOR_MAD:    {x: -82.111, y: -240.748, type:'VORDME', freq:'116.30', name:'MAD'}, // 372424S 722529W - Temuco - Maquehue
  VOR_MON:    {x:-115.535, y: -482.098, type:'VORDME', freq:'115.70', name:'MON'}, // 412545S 730531W - Puerto Montt - El Tepual
  VOR_MPI:    {x:-146.676, y: -536.881, type:'VORDME', freq:'113.30', name:'MPI'}, // 422032S 734249W - Dalcahue - Mocopulli
  VOR_NAS:    {x:  -3.490, y:-1176.598, type:'VORDME', freq:'114.10', name:'NAS'}, // 530015S 705119W - Punta Arenas - C. Ibanez (DVOR)
  VOR_NIA:    {x: -93.090, y: -330.715, type:'VORDME', freq:'114.00', name:'NIA'}, // 385422S 723838W - Los Angeles - M. Dolores
  VOR_OSO:    {x:-113.628, y: -433.465, type:'VORDME', freq:'112.50', name:'OSO'}, // 403707S 730314W - Osorno - Canal Bajo
  VOR_PDH:    {x:  -0.791, y:   -1.231, type:'VORDME', freq:'117.20', name:'PDH'}, // 332453S 704805W - Santiago - PUDAHUEL (SCEL)
  VOR_PNT:    {x: -83.279, y:-1100.448, type:'VORDME', freq:'115.90', name:'PNT'}, // 514406S 722653W - Puerto Natales
  VOR_PWL:    {x: 158.523, y:-1292.115, type:'VORDME', freq:'114.90', name:'PWL'}, // 545546S 673716W - Pto. Williams - Zanartu (DVOR)
  VOR_SER:    {x: -20.606, y:  208.719, type:'VORDME', freq:'116.50', name:'SER'}, // 295456S 711149W - La Serena - La Florida (TVOR)
  VOR_TBN:    {x:  -2.586, y:   28.552, type:'VORDME', freq:'113.90', name:'TBN'}, // 325506S 705014W - Santiago - Tobalaba (DVOR)
  VOR_TEN:    {x:-102.774, y: -563.765, type:'VORDME', freq:'112.30', name:'TEN'}, // 424725S 725014W - Chile Chico
  VOR_TOY:    {x: -34.465, y:  187.069, type:'VORDME', freq:'115.50', name:'TOY'}, // 301635S 712825W - Tongoy
  VOR_VDM:    {x: -34.479, y:   26.935, type:'VORDME', freq:'114.90', name:'VDM'}, // 325643S 712826W - Valparaiso - Vina del Mar (Armada)
  VOR_VLD:    {x:-115.214, y: -376.615, type:'VORDME', freq:'114.50', name:'VLD'}, // 394016S 730508W - Valdivia - Pichoy (DVOR)
  VOR_VTN:    {x: -35.592, y:   39.335, type:'VORDME', freq:'113.30', name:'VTN'}, // 324419S 712946W - Ventanas (DVOR)
};
// Unión publicada de llegada: EROLO2D termina en VOVPO y únicamente enlaza
// con la aproximación RT17R (IAC 20 RNP T RWY 17R).
// EROLO2D es SOLO pista 17R: NO existe variante EROLO2D para 17L.
const STAR_APPROACH_LINKS={'EROLO2D_17R':'RT17R'};
/** Enlace STAR->aproximacion por nombre base (EROLO2D -> RT17R). Tolerante al
 *  sufijo de pista y a la clave heredada _17L del editor offline. */
function starApproachLink(starKey){
  const u=String(starKey||'').toUpperCase().replace(/\s+/g,'');
  if(!u)return null;
  const bases=[u,u.replace(/_(?:17L|17R|35L|35R)$/,'')];
  for(const b of bases){
    if(STAR_APPROACH_LINKS[b])return STAR_APPROACH_LINKS[b];
    if(STAR_APPROACH_LINKS[b+'_17R'])return STAR_APPROACH_LINKS[b+'_17R'];
    if(STAR_APPROACH_LINKS[b+'_17L'])return STAR_APPROACH_LINKS[b+'_17L'];
  }
  return null;
}

// ════════════════════════════════════════════════════
//  WAYPOINTS — SCEL AIP Chile AMDT 102 · 14 MAY 2026
//  Coordenadas en NM desde referencia: -33.3942°S, -70.7856°W
// ════════════════════════════════════════════════════
const WPT = {
  // ── Arrival gates ────────────────────
  SIMOK: {x:-3.38,y:98.55,alt:17000}, ASIMO:{x:23.489,y:90.654,alt:17000},
  UMKAL: {x:39.35,y:30.65,alt:15000}, EROLO:{x:-31.17,y:-75.38,alt:10000},
  SUKSA: {x:-9.36,y:98.21,alt:16000}, SABLA:{x:-30.76,y:4.82,alt:10000},
  // ── Transitions ──────────────────────
  DABIT: {x:-2.485,y:68.562,alt:12000},   MORPA:{x:-1.88,y:48.53,alt:10000},
  VUDOG: {x:-1.583,y:38.52,alt:9000},    UGOLA:{x:-1.28,y:28.50,alt:9000},
  TABON: {x:-2.59,y:28.55,alt:9000},  ENPAK:{x:-5.31,y:28.47,alt:8000},
  EL483: {x:-7.829,y:48.346,alt:10000},   EL681:{x:-8.443,y:68.271,alt:12000},
  KADAK: {x:-14.47,y:-34.53,alt:8000},MAPOC:{x:-4.71,y:-10.33,alt:7000},
  VOVPO: {x:0.03,y:-2.61,alt:6500},   PULKI:{x:4.76,y:5.12,alt:8000},
  ISILO: {x:4.02,y:12.35,alt:7000},   OLMUE:{x:-11.73,y:31.52,alt:9000},
  TENUT: {x:-20.38,y:34.34,alt:9500}, EL370:{x:-15.324,y:11.484,alt:8000},
  LOSAN: {x:22.46,y:32.52,alt:10000}, EL449:{x:13.385,y:33.534,alt:9000},
  SAFEL: {x:4.32,y:34.57,alt:8000},   RIBLA:{x:12.32,y:29.25,alt:9000},
  TEPOK: {x:-8.81,y:10.96,alt:7000},  EL273:{x:-7.431,y:-1.758,alt:7000},
  ANKES: {x:-6.3,y:-12.0,alt:7000},   EL382:{x:-5.039,y:19.728,alt:7000},
  LOBOX: {x:-7.75,y:-28.26,alt:8000}, VISEK:{x:1.03,y:-20.05,alt:7000},
  UGANO: {x:-2.68,y:36.57,alt:8000},
   EL790: {x:14.628,y:75.852,alt:15000}, // ASIMO7D · AIP: 32°07'47.97"S / 70°29'36.93"W
  VULBI: {x:8.456,y:65.604,alt:13000}, // ASIMO7D · AIP: 32°18'03.05"S / 70°37'00.54"W
  EL570: {x:3.291,y:57.066,alt:11000},  // ASIMO7D · AIP: 32°26'35.28"S / 70°43'11.48"W

  // ── FAF / Final Approach ──────────────
  EL220: {x:-1.04,y:23.162,alt:8000},    PUMAR:{x:-0.92,y:20.49,alt:6500}, // IAF
  EL222: {x:-1.919,y:23.388,alt:8000},    TEMUS:{x:-1.80,y:20.79,alt:6500}, // 17R

  // ── Circuito visual / autorización de aproximación ──
  // Parque Bicentenario (Vitacura): paso a 8000 ft — punto INVISIBLE (no se dibuja)
  BICEN: {x:9.0,y:-0.5,alt:8000},
  // Cerro Renca: llegada a 3500 ft — se dibuja como V invertida AMARILLA
  RENCA: {x:4.3,y:0.7,alt:3500},

  // ── SID gates ─────────────────────────
  GELUS: {x:-20.91,y:-31.25,alt:15000},DILOK:{x:7.628,y:87.652,alt:15000},
  GUVOL: {x:28.08,y:61.15,alt:15000}, DONTI:{x:-20.258,y:26.652,alt:13000}, D26VTN:{x:-25.86,y:15.23,alt:0},// D26 VTN - SID3 DONTI6A (26 NM R157 VTN)
  NEBEG: {x:44.36,y:-24.35,alt:12000},
  ALBAL: {x:48.538,y:-47.348,alt:18000},

  // ── SID intermediates ─────────────────
  LOLAT: {x:-9.50,y:-8.77,alt:4000},  PARKE:{x:5.78,y:-3.61,alt:4000},
  GENPO: {x:-0.32,y:-11.73,alt:6000}, SEKSU:{x:-10.04,y:-4.70,alt:4000},
  TINGO: {x:4.40,y:29.16,alt:10000},  EL680:{x:5.4,y:47.172,alt:12000},
  ISOVA: {x:-1.15,y:6.67,alt:5000},   ATTES:{x:-0.251,y:5.471,alt:4000}, // AIP: 33°18'10.85"S / 70°47'26.23"W

  // ── Holding / missed approach fixes ───────
  TEGEB: {x:-0.54,y:11.92,alt:5000}, // IFIS · 33°11'43.64"S / 70°47'47.28"W
  SEDPA: {x:-1.39,y:12.20,alt:8000}, // IFIS · 33°11'27.26"S / 70°48'48.2"W

  // ── SUKSA2A intermediate ───────────────
  TINPI: {x:-6.8,y:38.5,alt:10000},   // SUKSA2A · between EL483 and ENPAK
  EL239: {x:-5.127,y:24.161,alt:7500}, // AIP: 32°59'29.45"S / 70°53'16.61"W
  EDRIK: {x:-4.989,y:20.958,alt:6700},    // SUKSA2A · final fix before PUMAR

  // ── KODVO6 / EROLO4C intermediates ─────
  KODVO: {x:-27.647,y:-17.215,alt:12000},   // KODVO6 · from DGO VOR
  PEFOR: {x:0.511,y:-11.541,alt:7000}, // AIP: 33°35'11.56"S / 70°46'31.45"W
  UKARA: {x:0.448,y:-11.181,alt:7000},    // EROLO4C/KODVO6

  // ── BAYOS9 entry ──────────────────────
  // D54 N AMB VOR along R357(TR177) — approximate
  D54_AMB: {x:3.3,y:-55.4,alt:12000}, // BAYOS9 entry

  // ── SID fixes — AIP Chile DGAC (SCEL SID 1–14) ──────
  // Coordenadas verificadas contra la tabla oficial DGAC (SCEL Tabla de coordenadas,
  // ed. 06-AUG-2026). YESOS no figura en esa tabla (134 fijaciones) porque es una
  // intersección de aerovía, no un fix RNAV: sus coordenadas oficiales están en
  // AIP ENR 3.1 A-307 (33°45'42"S / 70°15'48"W, D68 DGO, 18 NM al O de NEBEG).
  // Convencionales SID1 (RWY 17R/L)
  YESOS: {x:26.133,y:-22.047,alt:23000}, // NEBEG7A · AIP ENR 3.1 A-307: 33°45'42"S / 70°15'48"W
  SUPRA: {x:14.196,y:-35.548,alt:10000}, // ALBAL7A · AIP: 33°59'12"S / 70°30'08"W
  ETEMI: {x:-5.34,y:-29.05,alt:10000}, // ANGOD8B · AIP: 33°52'42"S / 70°53'32"W
  ANGOD: {x:-6.96,y:-37.21,alt:10000}, // ANGOD8B · AIP: 34°00'52"S / 70°55'28"W
  ESKUL: {x:0.52,y:-11.70,alt:7000},   // ANGOD8B 17L · AIP: 33°35'21"S / 70°46'31"W
  // Convencionales SID2/3 (R177 PDH/AMB)
  VAGOS: {x:-0.471,y:-8.231,alt:6000},   // 17R · R177 PDH AIP: 33°31'53.00"S / 70°47'42.00"W
  DESIT: {x:0.424,y:-8.535,alt:6000},  // 17L · R177 AMB AIP: 33°32'11.21"S / 70°46'37.70"W
  LINER: {x:1.672,y:-31.881,alt:8000},   // LINER5A/6C · R175 PDH AIP: 33°55'32.00"S / 70°45'08.00"W
  KIDUG: {x:-15.36,y:-11.30,alt:7500}, // SID2/3 · AIP: 33°34'57"S / 71°05'32"W
  ARSEV: {x:-28.18,y:-13.51,alt:7000}, // SID2/3 · AIP: 33°37'10"S / 71°20'53"W
  DGO:   {x:-41.53,y:-15.78,alt:7000}, // VOR DOMINGO · AIP: 33°39'26"S / 71°36'52"W
  VTN:   {x:-35.60,y:39.34,alt:8000},  // VOR VENTANAS · AIP: 32°44'19"S / 71°29'46"W
  // SID4 (RWY 35R/L)
  PABEK: {x:4.27,y:35.79,alt:13000},   // GUVOL5C · AIP: 32°47'52"S / 70°42'01"W
  AMB:   {x:0.06,y:-1.53,alt:11000},   // VOR SANTIAGO · AIP: 33°25'11"S / 70°47'04"W
  D22AMB:{x:7.91,y:19.02,alt:14000},// D22 AMB · SID4 SANTIAGO5 (22 NM R020 AMB)
  // RNAV SID9/10/11 (ELxxx hacia el SE)
  EL250: {x:1.316,y:-25.953,alt:8000},     // NEBEG7C/ALBAL7C AIP: 33°49'36.31"S / 70°45'33.57"W
  EL400: {x:16.339,y:-25.433,alt:10000},   // NEBEG7C/5D · TR087 AIP: 33°49'05.11"S / 70°27'33.95"W
  EL401: {x:14.991,y:-32.212,alt:11000},   // ALBAL7C/5D AIP: 33°55'51.84"S / 70°29'10.81"W
  EL403: {x:3.337,y:-20.5,alt:11000},    // LINER5D · entre PARKE y LINER AIP: 33°44'09.12"S / 70°43'08.34"W
  EL500: {x:26.353,y:-25.062,alt:12000},   // NEBEG7C/5D AIP: 33°48'42.84"S / 70°15'34.32"W
  // RNP SID13/14 (RWY 17R/17L)
  EL019: {x:-0.728,y:-2.721,alt:2200}, // 17R · TR177 2.0 NM AIP: 33°26'22.36"S / 70°48'00.51"W
  EL034: {x:-0.91,y:-4.101,alt:2700}, // 17R · 2.0 NM tras EL019 AIP: 33°27'45.20"S / 70°48'13.53"W
  EL021: {x:0.112,y:-2.643,alt:2200},  // 17L · TR177 AIP: 33°26'17.70"S / 70°47'00.12"W
  EL070: {x:-2.31,y:-6.634,alt:3700},       // 17L · TR177 AIP: 33°30'17.15"S / 70°49'54.15"W
  EL080: {x:-2.995,y:-6.951,alt:4000},  // 17R/17L · TR257 4.8 NM AIP: 33°30'36.16"S / 70°50'43.43"W
  EL091: {x:-4.807,y:-7.794,alt:4700}, // 17R · TR244 1.4 NM AIP: 33°31'26.74"S / 70°52'53.64"W
  EL106: {x:-6.543,y:-6.714,alt:5500},      // RNP · 5500–9000 AIP: 33°30'21.93"S / 70°54'58.36"W
  EL131: {x:-8.071,y:-4.982,alt:6000},      // RNP · ≥6000 AIP: 33°28'38.01"S / 70°56'48.17"W
  EL177: {x:-10.079,y:-0.762,alt:7000},      // RNP · ≥7000 AIP: 33°24'24.81"S / 70°59'12.51"W
  EL299: {x:-9.028,y:10.667,alt:10000},      // RNP · ≥10000, hacia TEMUS AIP: 33°12'59.09"S / 70°57'56.94"W

  // -- SCSE (La Serena) fixes -- AIP Chile SCSE Tabla de coordenadas + ENR 3 RNAV
  // 97 fixes extraidos del PDF oficial DGAC (AMDT 102 - 14 MAY 2026).
  // Coordenadas relativas a SCEL (-33.3942S, -70.7856W), en NM.
  // ARSUS y KILIN no figuran en la tabla de coordenadas SCSE (solo en graficos
  // de cartas SID/STAR y en ENR 3 RNAV Q); sus coords se derivaron de calculo
  // track/distancia de las cartas oficiales.
  ANDAK:{x:-16.71,y:189.035,alt:0},
  ARSUS:{x:-3.379,y:98.552,alt:0},
  BOMEG:{x:-0.596,y:279.152,alt:0},
  BUSRI:{x:-25.74,y:211.242,alt:0},
  DANLA:{x:-34.577,y:172.035,alt:0},
  EDRON:{x:-18.338,y:155.969,alt:0},
  EDSAT:{x:-14.782,y:205.609,alt:0},
  EDVAS:{x:-1.304,y:230.498,alt:0},
  EKOMI:{x:-9.119,y:196.009,alt:0},
  ENLIT:{x:-31.686,y:200.374,alt:0},
  ESNAT:{x:-4.039,y:206.81,alt:0},
  ESNOL:{x:-22.262,y:205.164,alt:0},
  ISGUD:{x:-1.32,y:123.519,alt:0},
  ITAXA:{x:-18.497,y:200.607,alt:0},
  ITEKI:{x:-6.577,y:201.409,alt:0},
  KILIN:{x:-11.032,y:247.535,alt:0},
  KODSA:{x:-27.959,y:224.953,alt:0},
  KUBUS:{x:-18.678,y:223.543,alt:0},
  KUGAP:{x:-18.853,y:145.952,alt:0},
  LIVAS:{x:-32.392,y:214.652,alt:0},
  LOMIR:{x:-3.497,y:151.261,alt:0},
  MALVU:{x:-1.131,y:243.128,alt:0},
  MIBAS:{x:24.743,y:156.652,alt:0},
  NEGUL:{x:-8.382,y:209.388,alt:0},
  NIRNU:{x:2.312,y:168.102,alt:0},
  PACAS:{x:-15.371,y:205.911,alt:0},
  RW12:{x:-21.189,y:208.899,alt:0},
  RW30:{x:-20.286,y:208.434,alt:0},
  SALSO:{x:-12.245,y:204.307,alt:0},
  SAVRO:{x:-15.893,y:199.497,alt:0},
  SE010:{x:-20.286,y:208.434,alt:0},
  SE024:{x:-18.226,y:207.376,alt:0},
  SE025:{x:-18.204,y:207.364,alt:0},
  SE030:{x:-17.7,y:207.106,alt:0},
  SE040:{x:-16.838,y:206.662,alt:0},
  SE041:{x:-16.832,y:206.676,alt:0},
  SE042:{x:-16.688,y:206.585,alt:0},
  SE051:{x:-24.633,y:210.672,alt:0},
  SE053:{x:-15.709,y:206.082,alt:0},
  SE065:{x:-14.998,y:204.967,alt:0},
  SE073:{x:-14.033,y:205.223,alt:0},
  SE074:{x:-13.907,y:205.156,alt:0},
  SE075:{x:-18.582,y:212.051,alt:0},
  SE084:{x:-13.044,y:204.713,alt:0},
  SE085:{x:-27.339,y:213.764,alt:0},
  SE091:{x:-13.171,y:203.592,alt:0},
  SE095:{x:-12.492,y:203.708,alt:0},
  SE100:{x:-29.807,y:213.321,alt:0},
  SE105:{x:-29.766,y:209.444,alt:0},
  SE113:{x:-10.727,y:203.747,alt:0},
  SE117:{x:-13.502,y:201.04,alt:0},
  SE120:{x:-27.539,y:217.357,alt:0},
  SE123:{x:-22.888,y:214.265,alt:0},
  SE125:{x:-30.327,y:207.578,alt:0},
  SE129:{x:-9.168,y:202.733,alt:0},
  SE132:{x:-9.574,y:205.177,alt:0},
  SE146:{x:-14.936,y:198.575,alt:0},
  SE150:{x:-9.193,y:198.05,alt:0},
  SE157:{x:-31.276,y:204.423,alt:0},
  SE166:{x:-6.332,y:204.986,alt:0},
  SE170:{x:-8.031,y:208.952,alt:0},
  SE171:{x:-16.184,y:196.432,alt:0},
  SE172:{x:-7.848,y:208.75,alt:0},
  SE190:{x:-36.103,y:206.665,alt:0},
  SE208:{x:-16.445,y:192.733,alt:0},
  SE217:{x:-3.997,y:210.863,alt:0},
  SE219:{x:-1.396,y:198.767,alt:0},
  SE241:{x:-37.029,y:206.871,alt:0},
  SE264:{x:-1.762,y:214.932,alt:0},
  SE270:{x:-25.363,y:187.385,alt:0},
  SE279:{x:1.142,y:204.168,alt:0},
  SE297:{x:-24.261,y:210.805,alt:0},
  SE300:{x:-0.882,y:214.361,alt:0},
  SE315:{x:-1.735,y:220.1,alt:0},
  SE316:{x:-9.171,y:223.552,alt:0},
  SE350:{x:-25.807,y:170.316,alt:0},
  SE352:{x:-4.116,y:216.202,alt:0},
  SE366:{x:1.641,y:220.402,alt:0},
  SE399:{x:2.895,y:223.424,alt:0},
  SE423:{x:-5.091,y:171.735,alt:0},
  SE432:{x:0.077,y:222.918,alt:0},
  SE465:{x:5.407,y:229.473,alt:0},
  SE672:{x:14.22,y:162.022,alt:0},
  SE995:{x:-12.368,y:208.584,alt:0},
  SE996:{x:-27.016,y:208.546,alt:0},
  SE997:{x:-24.464,y:213.938,alt:0},
  SE998:{x:-19.433,y:210.242,alt:0},
  SE999:{x:-16.15,y:202.714,alt:0},
  SEBTO:{x:-30.764,y:229.702,alt:0},
  SIGES:{x:-34.111,y:215.538,alt:0},
  TEDIN:{x:-29.205,y:247.802,alt:0},
  TIMDA:{x:-27.744,y:220.952,alt:0},
  TITKI:{x:-17.239,y:178.152,alt:0},
  UMBUX:{x:-25.076,y:198.407,alt:0},
  USVAL:{x:-11.757,y:204.058,alt:0},
  VARUN:{x:-31.575,y:222.175,alt:0},
  VUGUS:{x:-7.428,y:293.652,alt:0},

  // ── AIP Chile SCEL «TABLA DE COORDENADAS» AMDT 103 (06 AUG 2026) ──
  //    46 puntos nuevos añadidos 2026-10-22 (coords DMS del AIP en el comentario);
  //    10 existentes reposicionados a 3 decimales en esta misma pasada.
  ARUKI:{x:-3.511,y:11.639,alt:0}, // 33°12'00,78'' S 70°51'20,51'' W
  EL001:{x:-4.686,y:9.206,alt:0}, // 33°14'26,76'' S 70°52'44,91'' W
  EL015:{x:0.089,y:-2.143,alt:0}, // 33°25'47,68'' S 70°47'01,73'' W
  EL023:{x:-0.802,y:-1.017,alt:0}, // 33°24'40,14'' S 70°48'05,80'' W
  EL025:{x:-0.703,y:-3.221,alt:0}, // 33°26'52,38'' S 70°47'58,70'' W
  EL035:{x:-0.658,y:-4.222,alt:0}, // 33°27'52,43'' S 70°47'55,47'' W
  EL041:{x:-0.724,y:-2.75,alt:0}, // 33°26'24,11'' S 70°48'00,21'' W
  EL059:{x:2.771,y:-5.736,alt:0}, // 33°29'23,25'' S 70°43'49,04'' W
  EL069:{x:-1.279,y:8.317,alt:0}, // 33°15'20,10'' S 70°48'40,08'' W
  EL076:{x:-1.242,y:8.942,alt:0}, // 33°14'42,60'' S 70°48'37,38'' W
  EL079:{x:-0.551,y:-6.598,alt:0}, // 33°30'14,99'' S 70°47'47,78'' W
  EL099:{x:6.527,y:-4.234,alt:0}, // 33°27'53,16'' S 70°39'19,08'' W
  EL129:{x:-2.388,y:14.33,alt:0}, // 33°09'19,31'' S 70°49'59,78'' W
  EL130:{x:-5.161,y:11.869,alt:0}, // 33°11'47,01'' S 70°53'19,07'' W
  EL138:{x:7.168,y:-0.459,alt:0}, // 33°24'06,64'' S 70°38'33,06'' W
  EL148:{x:-6.667,y:11.034,alt:0}, // 33°12'37,10'' S 70°55'07,29'' W
  EL179:{x:-13.103,y:-7.348,alt:0}, // 33°31'00,00'' S 71°02'49,82'' W
  EL184:{x:-6.912,y:7.695,alt:0}, // 33°15'57,41'' S 70°55'24,90'' W
  EL243:{x:-3.606,y:2.779,alt:0}, // 33°20'52,37'' S 70°51'27,27'' W
  EL383:{x:-7.519,y:38.331,alt:0}, // 32°45'19,23'' S 70°56'08,50'' W
  EL981:{x:0.1,y:4.063,alt:0}, // 33°19'35,31'' S 70°47'00,95'' W
  EL982:{x:-4.14,y:-2.834,alt:0}, // 33°26'29,15'' S 70°52'05,71'' W
  EL983:{x:-4.324,y:-3.194,alt:0}, // 33°26'50,79'' S 70°52'18,88'' W
  EL984:{x:-4.552,y:-3.557,alt:0}, // 33°27'12,52'' S 70°52'35,27'' W
  EL985:{x:-4.054,y:-2.83,alt:0}, // 33°26'28,91'' S 70°51'59,53'' W
  EL986:{x:-4.29,y:-3.165,alt:0}, // 33°26'49,02'' S 70°52'16,49'' W
  EL987:{x:-4.553,y:-3.58,alt:0}, // 33°27'13,89'' S 70°52'35,38'' W
  EL988:{x:-4.535,y:-3.621,alt:0}, // 33°27'16,37'' S 70°52'34,03'' W
  EL992:{x:0.832,y:3.985,alt:0}, // 33°19'40,02'' S 70°46'08,34'' W
  EL995:{x:-4.686,y:9.206,alt:0}, // 33°14'26,76'' S 70°52'44,91'' W
  EL996:{x:-4.686,y:9.206,alt:0}, // 33°14'26,76'' S 70°52'44,91'' W
  ILKOS:{x:-0.369,y:8.093,alt:0}, // 33°15'33,52'' S 70°47'34,70'' W
  KIDAS:{x:-1.373,y:11.78,alt:0}, // 33°11'52,31'' S 70°48'46,84'' W
  KUDKA:{x:-1.175,y:7.31,alt:0}, // 33°16'20,51'' S 70°48'32,61'' W
  MESAL:{x:-0.548,y:12.097,alt:0}, // 33°11'33,31'' S 70°47'47,55'' W
  MOLPU:{x:-3.045,y:68.635,alt:0}, // 32°15'01,00'' S 70°50'47,00'' W
  NEGAG:{x:-1.119,y:6.046,alt:0}, // 33°17'36,36'' S 70°48'28,55'' W
  NEGTA:{x:-0.459,y:10.095,alt:0}, // 33°13'33,41'' S 70°47'41,13'' W
  PADOP:{x:-0.524,y:11.48,alt:0}, // 33°12'10,31'' S 70°47'45,84'' W
  PORMA:{x:2.048,y:-8.721,alt:0}, // 33°32'22,39'' S 70°44'40,98'' W
  ROBAK:{x:-4.859,y:17.955,alt:0}, // 33°05'41,82'' S 70°52'57,38'' W
  TELAG:{x:-7.401,y:-17.348,alt:0}, // 33°41'00,00'' S 70°56'00,00'' W
  TEPIL:{x:-0.547,y:-6.694,alt:0}, // 33°30'20,76'' S 70°47'47,49'' W
  UKEMU:{x:0.247,y:-5.656,alt:0}, // 33°29'18,46'' S 70°46'50,39'' W
  VUARI:{x:-1.867,y:11.881,alt:0}, // 33°11'46,26'' S 70°49'22,34'' W
};

// ════════════════════════════════════════════════════
//  HOLDING PATTERNS — AIP Chile DGAC / Jeppesen SCEL
//  Patrones de espera (racetrack) para SCEL
//  Coordenadas en NM desde referencia: -33.3942°S, -70.7856°W
// ════════════════════════════════════════════════════
const HOLD_PATTERNS = {
  // CAT C/D — 1 min inbound bajo FL140, 1.5 min ≥ FL140
  // Velocidad espera ICAO: bajo FL100=210kt, FL100-140=230kt, ≥FL140=240kt
  // leg = round(spd/60) para <FL140, round(spd/40) para ≥FL140
  MORPA: {
    fix: WPT.MORPA,
    inbound: 177,     // rumbo acercamiento 177° (publicado)
    turn: 'right',    // viraje derecha (publicado)
    leg: 4,           // 1 min a 230 kt → 4 NM
    alt: 12000,       // FL120 o superior (publicado)
    spd: 230,         // velocidad espera CAT C/D bajo FL140
    name: 'MORPA'
  },
  DABIT: {
    fix: WPT.DABIT,
    inbound: 177,     // rumbo acercamiento 177° (publicado)
    turn: 'right',    // viraje derecha (publicado)
    leg: 6,           // 1.5 min a 240 kt → 6 NM
    alt: 16000,       // FL160 o superior (publicado)
    spd: 240,         // velocidad espera CAT C/D ≥ FL140
    name: 'DABIT'
  },
  KADAK: {
    fix: WPT.KADAK,
    inbound: 21,      // rumbo acercamiento 021° (publicado, viraje izquierda)
    turn: 'left',     // viraje izquierda (publicado)
    leg: 4,           // 1 min a 230 kt → 4 NM
    alt: 10000,       // FL100 o superior (publicado)
    spd: 230,         // velocidad espera CAT C/D FL100-140
    name: 'KADAK'
  },
  VTN: {
    // VENTANAS (VOR VTN) — patrón publicado AIP Chile
    fix: {x:NAVAIDS.VOR_VTN.x, y:NAVAIDS.VOR_VTN.y},
    inbound: 107,     // tramo de acercamiento 107° (publicado)
    turn: 'left',     // virajes a la IZQUIERDA (publicado)
    leg: 7,           // tramo de alejamiento 287° por 7 NM (publicado)
    alt: 11000,       // nivel mínimo de espera FL110 (publicado)
    spd: 230,         // CAT C/D entre FL100 y FL140 (ICAO)
    name: 'VENTANAS'
  },
  TEGEB: {
    fix: WPT.TEGEB,
    inbound: 177,     // rumbo acercamiento magnético (IFIS: viraje izquierda)
    turn: 'left',     // viraje izquierda (IFIS publicado)
    leg: 4,           // 1 min a 210 kt → 4 NM
    alt: 5000,        // FL050 o superior (IFIS)
    spd: 210,
    name: 'TEGEB',
    viaWpt: WPT.PUMAR // seguir STAR hasta PUMAR, luego directo a TEGEB
  },
  SEDPA: {
    fix: WPT.SEDPA,
    inbound: 177,     // rumbo acercamiento (IAC 2 SCEL publicado)
    turn: 'left',     // viraje izquierda (IFIS publicado)
    leg: 4,           // 1 min a 210 kt → 4 NM
    alt: 5000,        // FL050 o superior (IFIS)
    spd: 210,
    name: 'SEDPA',
    viaWpt: WPT.PUMAR // seguir STAR hasta PUMAR, luego directo a SEDPA
  },
  UGOLA: {
    fix: WPT.UGOLA,
    inbound: 177,     // rumbo acercamiento 177° (publicado)
    turn: 'right',    // viraje derecha (publicado)
    leg: 4,           // 1 min a 210 kt → 4 NM
    alt: 9000,        // FL090 o superior (publicado)
    spd: 210,
    name: 'UGOLA'
  }
};

// ════════════════════════════════════════════════════
//  RESTRICTED ZONES — AIP Chile ENR 5.1
//  Coordenadas en NM desde referencia: -33.3942°S, -70.7856°W
// ════════════════════════════════════════════════════
const RESTRICTED = {
  // SC-R27 Escuela de Aviación — GND a 9000 ft AMSL
  // Convertido desde OpenAir: 33°30'00"S–33°38'45"S, 070°36'15"W–070°43'00"W
  R27: {
    name: 'SC-R27',
    label: 'ESCUELA DE AVIACIÓN',
    altLimit: 'GND/9000',
    fill: 'rgba(180,100,40,.045)',
    stroke: 'rgba(200,120,50,.6)',
    vertices: [
      {x: 6.10, y: -6.35},
      {x: 3.45, y: -13.35},
      {x: 4.29, y: -15.10},
      {x: 8.88, y: -13.35},
      {x: 9.09, y: -9.60},
      {x: 8.25, y: -8.85},
      {x: 7.63, y: -6.35},
      {x: 6.10, y: -6.35}
    ]
  }
};

// ════════════════════════════════════════════════════
//  SECTOR MINIMUM ALTITUDES — AIP Chile IAC
//  Coordenadas en NM desde referencia: -33.3942°S, -70.7856°W
// ════════════════════════════════════════════════════
const SECTOR_MIN = {
  OUTER_BOUNDARY: {
    name: 'OUTER_BOUNDARY',
    alt: 'FL100-FL070',
    fill: 'rgba(0,180,90,.02)',
    stroke: 'rgba(255,122,26,0.95)',
    vertices: [
      {x: -2.656, y: 25.285},
      {x: 5.387, y: 25.069},
      {x: 7.864, y: 13.635},
      {x: 7.433, y: 2.435},
      {x: 10.675, y: -6.848},
      {x: 8.546, y: -30.115},
      {x: 1.589, y: -27.831},
      {x: -5.466, y: -27.531},
      {x: -6.023, y: -25.615},
      {x: -21.079, y: -24.631},
      {x: -18.393, y: -17.665},
      {x: -8.625, y: -5.498},
      {x: -4.534, y: -2.115},
      {x: -5.703, y: 19.802},
      {x: -4.409, y: 21.235},
      {x: -2.656, y: 25.285},
    ]
  },
  CHAPE: {
    name: 'CHAPE',
    alt: 'FL100-FL070',
    fill: 'rgba(0,180,90,.02)',
    stroke: 'rgba(0,200,100,.35)',
    vertices: [
      {x: -2.962, y: 1.202},
      {x: -4.534, y: -2.115},
      {x: -5.703, y: 19.802},
      {x: -4.409, y: 21.235},
      {x: -4.131, y: 21.052},
      {x: -2.962, y: 1.202},
    ]
  },
  OUTER_CHAPE: {
    name: 'OUTER_CHAPE',
    alt: 'FL100-FL070',
    fill: 'rgba(0,180,90,.02)',
    stroke: 'rgba(0,200,100,.35)',
    vertices: [
      {x: -4.409, y: 21.235},
      {x: -2.656, y: 25.285},
      {x: 5.387, y: 25.069},
      {x: 7.864, y: 13.635},
      {x: 7.433, y: 2.435},
      {x: 5.916, y: 4.852},
      {x: 5.443, y: 10.819},
      {x: 4.065, y: 16.552},
      {x: 4.024, y: 21.052},
      {x: -4.131, y: 21.052},
      {x: -4.409, y: 21.235},
    ]
  },
  UKL4: {
    name: 'UKL4',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 39.284, y: 30.085},
      {x: 28.347, y: 25.619},
      {x: 32.021, y: 36.502},
      {x: 32.104, y: 39.452},
      {x: 39.284, y: 30.085},
    ]
  },
  UKL3: {
    name: 'UKL3',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 28.347, y: 25.619},
      {x: 32.021, y: 36.502},
      {x: 21.863, y: 38.319},
      {x: 21.668, y: 24.952},
      {x: 28.347, y: 25.619},
    ]
  },
  UKL2: {
    name: 'UKL2',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 21.863, y: 38.319},
      {x: 21.668, y: 24.952},
      {x: 13.208, y: 19.902},
      {x: 13.889, y: 36.952},
      {x: 4.483, y: 59.635},
      {x: 18.161, y: 59.719},
      {x: 21.863, y: 38.319},
    ]
  },
  UKL1: {
    name: 'UKL1',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 13.889, y: 36.952},
      {x: 13.208, y: 19.902},
      {x: 13.375, y: 13.552},
      {x: 7.976, y: 13.302},
      {x: 5.262, y: 25.902},
      {x: 6.139, y: 39.619},
      {x: 13.889, y: 36.952},
    ]
  },
  ANDES2: {
    name: 'ANDES2',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 6.139, y: 39.619},
      {x: 13.889, y: 36.952},
      {x: 4.483, y: 59.635},
      {x: -1.96, y: 75.319},
      {x: -1.946, y: 98.519},
      {x: -9.223, y: 98.052},
      {x: -9.279, y: 73.752},
      {x: 6.139, y: 39.619},
    ]
  },
  ANDES3: {
    name: 'ANDES3',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -1.946, y: 98.519},
      {x: -1.96, y: 75.319},
      {x: 4.483, y: 59.635},
      {x: 11.607, y: 59.702},
      {x: 6.681, y: 98.402},
      {x: -1.946, y: 98.519},
    ]
  },
  ANDES1: {
    name: 'ANDES1',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 6.139, y: 39.619},
      {x: -9.279, y: 73.752},
      {x: -9.223, y: 98.052},
      {x: -32.698, y: 92.935},
      {x: -30.931, y: 73.102},
      {x: -20.87, y: 35.035},
      {x: 6.139, y: 39.619},
    ]
  },
  PAPUDO: {
    name: 'PAPUDO',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -21.594, y: 31.335},
      {x: -20.87, y: 35.035},
      {x: -30.931, y: 73.102},
      {x: -32.698, y: 92.935},
      {x: -43.928, y: 88.085},
      {x: -37.054, y: 28.902},
      {x: -21.594, y: 31.335},
    ]
  },
  PIL1: {
    name: 'PIL1',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -36.887, y: -5.031},
      {x: -23.319, y: -4.531},
      {x: -26.089, y: 2.685},
      {x: -21.594, y: 31.335},
      {x: -37.054, y: 28.902},
      {x: -36.887, y: -5.031},
    ]
  },
  PIL2: {
    name: 'PIL2',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -36.887, y: -5.031},
      {x: -23.319, y: -4.531},
      {x: -18.324, y: -17.615},
      {x: -36.914, y: -17.615},
      {x: -36.887, y: -5.031},
    ]
  },
  PIL3: {
    name: 'PIL3',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -38.974, y: -47.181},
      {x: -36.914, y: -17.615},
      {x: -18.324, y: -17.615},
      {x: -21.079, y: -24.631},
      {x: -29.679, y: -49.698},
      {x: -38.974, y: -47.181},
    ]
  },
  MONTE: {
    name: 'MONTE',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -21.079, y: -24.631},
      {x: -6.023, y: -25.615},
      {x: -7.47, y: -19.398},
      {x: -12.619, y: -19.715},
      {x: -15.889, y: -17.715},
      {x: -18.393, y: -17.665},
      {x: -21.079, y: -24.631},
    ]
  },
  ANGOD1: {
    name: 'ANGOD1',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -29.679, y: -49.698},
      {x: -4.311, y: -56.565},
      {x: 1.589, y: -27.831},
      {x: -5.466, y: -27.531},
      {x: -6.023, y: -25.615},
      {x: -21.079, y: -24.631},
      {x: -29.679, y: -49.698},
    ]
  },
  ANGOD2: {
    name: 'ANGOD2',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -4.311, y: -56.565},
      {x: -9.585, y: -81.048},
      {x: -16.682, y: -80.065},
      {x: -31.39, y: -75.515},
      {x: -41.2, y: -70.381},
      {x: -41.632, y: -70.081},
      {x: -38.974, y: -47.181},
      {x: -4.311, y: -56.565},
    ]
  },
  PLOMO1: {
    name: 'PLOMO1',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 7.976, y: 13.302},
      {x: 12.08, y: 13.385},
      {x: 13.208, y: 6.152},
      {x: 13.138, y: -6.498},
      {x: 10.536, y: -6.565},
      {x: 7.335, y: 2.602},
      {x: 7.976, y: 13.302},
    ]
  },
  PLOMO2: {
    name: 'PLOMO2',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 12.08, y: 13.385},
      {x: 13.375, y: 13.552},
      {x: 13.208, y: 19.902},
      {x: 21.668, y: 24.952},
      {x: 21.863, y: 6.102},
      {x: 13.208, y: 6.152},
      {x: 12.08, y: 13.385},
    ]
  },
  PLOMO3: {
    name: 'PLOMO3',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 21.668, y: 24.952},
      {x: 28.347, y: 25.619},
      {x: 34.178, y: 3.402},
      {x: 21.765, y: 3.319},
      {x: 21.668, y: 24.952},
    ]
  },
  NEBEG1: {
    name: 'NEBEG1',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 23.101, y: -14.615},
      {x: 34.331, y: -14.531},
      {x: 32.87, y: -37.015},
      {x: 16.993, y: -32.665},
      {x: 23.101, y: -14.615},
    ]
  },
  NEBEG2: {
    name: 'NEBEG2',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 32.87, y: -37.015},
      {x: 47.23, y: -40.448},
      {x: 39.284, y: 30.085},
      {x: 28.347, y: 25.619},
      {x: 34.178, y: 3.402},
      {x: 34.331, y: -14.531},
      {x: 32.87, y: -37.015},
    ]
  },
  PIRQUE: {
    name: 'PIRQUE',
    alt: 'GND-FL050/FL075',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 21.765, y: 3.319},
      {x: 34.178, y: 3.402},
      {x: 34.331, y: -14.531},
      {x: 23.101, y: -14.615},
      {x: 21.765, y: 3.319},
    ]
  },
  TANGO1: {
    name: 'TANGO1',
    alt: 'FL90',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 1.589, y: -27.831},
      {x: 9.423, y: -30.548},
      {x: 3.94, y: -58.631},
      {x: -4.673, y: -58.615},
      {x: 1.589, y: -27.831},
    ]
  },
  TANGO2: {
    name: 'TANGO2',
    alt: 'FL100',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: -4.673, y: -58.615},
      {x: 3.94, y: -58.631},
      {x: 0.127, y: -77.331},
      {x: 0.002, y: -81.665},
      {x: -9.474, y: -81.098},
      {x: -4.673, y: -58.615},
    ]
  },
  MAIPO: {
    name: 'MAIPO',
    alt: "8000'",
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 10.675, y: -6.848},
      {x: 8.546, y: -30.115},
      {x: 1.589, y: -27.831},
      {x: 4.232, y: -24.031},
      {x: 4.121, y: -18.448},
      {x: 6.932, y: -17.031},
      {x: 10.675, y: -6.848},
    ]
  },
  ALBAL1: {
    name: 'ALBAL1',
    alt: 'FL160',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 17.062, y: -32.581},
      {x: 25.926, y: -35.198},
      {x: 25.954, y: -58.565},
      {x: 14.196, y: -58.615},
    ]
  },
  ALBAL2: {
    name: 'ALBAL2',
    alt: 'FL190',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 25.926, y: -35.198},
      {x: 25.954, y: -58.565},
      {x: 30.935, y: -58.515},
      {x: 30.963, y: -36.615},
    ]
  },
  ALBAL3: {
    name: 'ALBAL3',
    alt: 'FL200',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 47.202, y: -40.515},
      {x: 30.963, y: -36.615},
      {x: 30.935, y: -58.515},
      {x: 37.935, y: -58.581},
    ]
  },
  COBRE1: {
    name: 'COBRE1',
    alt: 'FL165',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 6.709, y: -81.298},
      {x: 6.668, y: -70.431},
      {x: 14.196, y: -58.615},
      {x: 25.954, y: -58.565},
      {x: 14.168, y: -78.381},
      {x: 14.571, y: -80.365},
    ]
  },
  COBRE2: {
    name: 'COBRE2',
    alt: 'FL190',
    fill: 'rgba(0,120,60,.03)',
    stroke: 'rgba(0,170,80,.5)',
    vertices: [
      {x: 37.935, y: -58.581},
      {x: 30.935, y: -58.515},
      {x: 25.954, y: -58.565},
      {x: 14.168, y: -78.381},
      {x: 14.571, y: -80.365},
      {x: 27.805, y: -76.631},
    ]
  },
};

// ── MÍNIMOS DE SECTOR — cartilla MRVAC SCEL ─────────────────────────────
// Carta "CARTA DE ALTITUDES MÍNIMAS DE VIGILANCIA ATC" (AIP Chile, SCEL):
// INFO SUP AIP S9 · AMDT 86 · 03-dic-2020.
// https://aipchile.dgac.gob.cl/dasa/aip_chile_con_contenido/aipmap/SCEL/MRVAC%20SCEL.pdf
// Se guardan TODOS los valores de la cartilla aunque el sector aún no tenga
// geometría: al añadir un sector nuevo a SECTOR_MIN (o en el editor OFFLINE
// sin alt) el campo `alt` se rellena automáticamente desde aquí.
const MRVAC_SECTOR_MINS = {
  // ── Ya tienen geometría en SECTOR_MIN (26) ──
  CHAPE:'7000\'', UKL1:'FL110', UKL2:'FL150', UKL3:'FL180', UKL4:'FL210',
  ANDES1:'FL100', ANDES2:'FL120', ANDES3:'FL140', PAPUDO:'FL60',
  PIL1:'5500\'', PIL2:'6000\'', PIL3:'FL55', MONTE:'5500\'',
  ANGOD1:'FL100', ANGOD2:'FL120',
  PLOMO1:'8500\'', PLOMO2:'FL160', PLOMO3:'FL210',
  NEBEG1:'FL160', NEBEG2:'FL230', PIRQUE:'FL180', ALBAL1:'FL160', ALBAL2:'FL190', ALBAL3:'FL200', COBRE1:'FL165', COBRE2:'FL190',
  // ── Pendientes de coordenadas (10): se aplican cuando ingresen en SECTOR_MIN ──
  ACONCAGUA:'FL190', QUINTAY1:'2000\'', QUINTAY2:'4500\'', CASABLANCA:'8500\'',
  TBN:'8000\'', PELDEHUE:'7000\'', PAINE:'FL130', MAIPO:'8000\'',
  TANGO1:'FL90', TANGO2:'FL100',
  // ── Valores SIN nombre en la cartilla (cajas/círculos solo con altitud) ──
  //    "5000'" caja al sur de CHAPE · "5200'" caja sobre el fix AMB ·
  //    "4000'" círculo junto a AMB · FL260 ×2 y FL250 = círculos de espacio superior.
  _SIN_NOMBRE:['5000\'','5200\'','4000\'','FL260','FL260','FL250'],
};
// Aplicar la cartilla a los sectores ya cargados (los valores de la carta
// son la referencia para el campo `alt` de cada sector).
Object.keys(SECTOR_MIN).forEach(function(k){
  if(MRVAC_SECTOR_MINS[k]&&!SECTOR_MIN[k].altEdited) SECTOR_MIN[k].alt=MRVAC_SECTOR_MINS[k];
});

// ── MSAW — mínimo de sector aplicable en una posición ──────────────
// Convierte la cota MRVAC a pies. Los rangos (GND-FL050/FL075,
// FL100-FL070) quedan SIN valor numérico hasta definir su MRVAC.
function _msawFt(v){
  if(v==null)return null;
  const t=String(v).trim();
  let m=t.match(/^FL\s*(\d{2,3})$/i);
  if(m)return parseInt(m[1],10)*100;
  m=t.match(/^(\d+(?:\.\d+)?)\s*['’]?$/);
  if(m)return Math.round(parseFloat(m[1]));
  return null;
}
function _msawInPoly(x,y,vs){
  if(!vs||vs.length<3)return false;
  let inside=false;
  for(let i=0,j=vs.length-1;i<vs.length;j=i++){
    const xi=vs[i].x,yi=vs[i].y,xj=vs[j].x,yj=vs[j].y;
    if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;
  }
  return inside;
}
function _msawMinAt(x,y){
  let min=null;
  Object.values(SECTOR_MIN).forEach(function(z){
    const ft=_msawFt(z.alt||MRVAC_SECTOR_MINS[z.name]);
    if(ft==null||!_msawInPoly(x,y,z.vertices))return;
    if(min==null||ft>min)min=ft;
  });
  return min;
}


// ════════════════════════════════════════════════════
//  SECTORES DE CONTROL — dibujados por el controlador
//  (OFFLINE → SECTORES). Amarillo dorado, línea gruesa continua.
//  Datos integrados (builtins): DELTA y FOXTROT se dibujan SIEMPRE,
//  incluso sin servidor (file://). datos_offline.json (sección
//  "sectores") los reemplaza si existe.
// ════════════════════════════════════════════════════
const SECTORES = {
  DELTA:{name:'DELTA',fill:'rgba(245,220,96,.045)',stroke:'rgba(245,220,96,.95)',vertices:[
    {x:-103.067,y:187.685},{x:-78.02,y:141.569},{x:-42.647,y:137.535},{x:-15.624,y:111.652},
    {x:-15.527,y:26.669},{x:-11.993,y:10.735},{x:-10.364,y:-4.581},{x:-38.306,y:-37.381},
    {x:-116.898,y:-37.298},{x:-111.207,y:-20.431},{x:-103.067,y:187.685}
  ]},
  FOXTROT:{name:'FOXTROT',fill:'rgba(245,220,96,.045)',stroke:'rgba(245,220,96,.95)',vertices:[
    {x:46.061,y:-14.498},{x:-18.812,y:-14.498},{x:-38.306,y:-37.381},{x:-116.898,y:-37.298},
    {x:-141.11,y:-109.881},{x:-64.48,y:-115.215},{x:-42.773,y:-124.698},{x:-32.434,y:-121.815},
    {x:-26.603,y:-128.965},{x:19.956,y:-132.065}
  ]}
};

// ════════════════════════════════════════════════════
//  TMA SCIE (Concepción) — límites laterales del área terminal
//  AIP Chile. Centro de arcos: VOR/DME CAR (ENR 4.1: 36°45'20"S 073°03'11"W
//  → NAVAIDS.VOR_CAR). Proyección del radar (igual que waypoints, sectores,
//  ll2xy y tiles): x=(lon-SCEL_LNG)*60*cos(SCEL_LAT), y=(lat-SCEL_LAT)*60,
//  con cos(SCEL_LAT)=0.8349036. ANTES se usaba cos(lat local), lo que
//  desplazaba todo el TMA ~4.6 NM al este (CAR caía en 72°57.7'W en vez de
//  73°03.2'W); corregido 2026-10-09.
//  Contorno ÚNICO cerrado (sentido horario):
//   C →(arco DME 60 NM geodésico WGS84, radial 12.0°→51.2°)→ 2 → 3 → 4 → 5 → 6
//   → A →(arco DME 40 NM geodésico WGS84, radial 208.1°→367.6° por el oeste,
//   pasando por 270° y 360°)→ B → C (recta, cierre).
//  arc60/arc40: puntos intermedios cada 2° calculados con Vincenty directa
//  (WGS84) a distancia exacta desde CAR; los extremos del contorno son los
//  vértices C/2 y A/B (distancia verificada: C 59.27 NM, 2 60.09 NM,
//  A 40.08 NM, B 39.64 NM — todas dentro de ±1 NM).
// ════════════════════════════════════════════════════
const TMA_SCIE={
  car:{lat:-36.7555556,lon:-73.0530556,x:-113.586,y:-201.681},
  pts:{
    '2':{x:-65.343,y:-163.715},
    '3':{x:-80.733,y:-176.948},
    '4':{x:-87.634,y:-233.631},
    '5':{x:-84.072,y:-253.081},
    '6':{x:-133.415,y:-267.281},
    C:{x:-100.924,y:-143.615},
    A:{x:-133.373,y:-237.031},
    B:{x:-108.159,y:-162.331}
  },
  arc60:[{x:-98.674,y:-143.364},{x:-96.596,y:-143.9},{x:-94.54,y:-144.507},{x:-92.504,y:-145.182},{x:-90.493,y:-145.925},{x:-88.51,y:-146.736},{x:-86.556,y:-147.612},{x:-84.634,y:-148.554},{x:-82.747,y:-149.56},{x:-80.896,y:-150.629},{x:-79.082,y:-151.76},{x:-77.31,y:-152.951},{x:-75.58,y:-154.2},{x:-73.896,y:-155.507},{x:-72.258,y:-156.871},{x:-70.67,y:-158.288},{x:-69.132,y:-159.758},{x:-67.647,y:-161.279},{x:-66.216,y:-162.848}],
  arc40:[{x:-134.608,y:-236.275},{x:-135.855,y:-235.547},{x:-137.075,y:-234.778},{x:-138.266,y:-233.967},{x:-139.425,y:-233.118},{x:-140.553,y:-232.229},{x:-141.647,y:-231.304},{x:-142.706,y:-230.342},{x:-143.729,y:-229.345},{x:-144.715,y:-228.314},{x:-145.662,y:-227.251},{x:-146.57,y:-226.157},{x:-147.437,y:-225.032},{x:-148.261,y:-223.88},{x:-149.043,y:-222.7},{x:-149.781,y:-221.495},{x:-150.474,y:-220.265},{x:-151.122,y:-219.013},{x:-151.724,y:-217.741},{x:-152.279,y:-216.448},{x:-152.786,y:-215.138},{x:-153.245,y:-213.811},{x:-153.656,y:-212.47},{x:-154.017,y:-211.116},{x:-154.329,y:-209.751},{x:-154.59,y:-208.375},{x:-154.801,y:-206.992},{x:-154.963,y:-205.603},{x:-155.074,y:-204.209},{x:-155.134,y:-202.812},{x:-155.143,y:-201.414},{x:-155.101,y:-200.017},{x:-155.009,y:-198.622},{x:-154.868,y:-197.23},{x:-154.676,y:-195.845},{x:-154.433,y:-194.466},{x:-154.142,y:-193.097},{x:-153.8,y:-191.738},{x:-153.411,y:-190.392},{x:-152.973,y:-189.059},{x:-152.489,y:-187.742},{x:-151.957,y:-186.442},{x:-151.378,y:-185.161},{x:-150.753,y:-183.9},{x:-150.085,y:-182.66},{x:-149.372,y:-181.444},{x:-148.617,y:-180.253},{x:-147.819,y:-179.088},{x:-146.98,y:-177.95},{x:-146.101,y:-176.841},{x:-145.183,y:-175.763},{x:-144.227,y:-174.716},{x:-143.235,y:-173.701},{x:-142.207,y:-172.721},{x:-141.145,y:-171.776},{x:-140.05,y:-170.867},{x:-138.923,y:-169.996},{x:-137.766,y:-169.163},{x:-136.58,y:-168.369},{x:-135.367,y:-167.616},{x:-134.127,y:-166.904},{x:-132.864,y:-166.234},{x:-131.578,y:-165.607},{x:-130.269,y:-165.023},{x:-128.941,y:-164.484},{x:-127.595,y:-163.99},{x:-126.232,y:-163.542},{x:-124.855,y:-163.139},{x:-123.463,y:-162.784},{x:-122.06,y:-162.475},{x:-120.647,y:-162.214},{x:-119.226,y:-162},{x:-117.798,y:-161.834},{x:-116.365,y:-161.717},{x:-114.928,y:-161.647},{x:-113.491,y:-161.626},{x:-112.052,y:-161.654},{x:-110.616,y:-161.729},{x:-109.184,y:-161.854}],
  label:{x:-99.068,y:-205}
};

//========================================================
//  TMA SCSE (La Serena / AD La Florida) -- limites del area terminal.
//  Origen fijado en el VOR SER 116.5 (AIP Chile, carta SCSE IAC1):
//  29-54-56S 71-11-49W. Los rumbos de la carta son magneticos;
//  convertidos a verdaderos con declinacion WMM2025 = -1.451 deg
//  (BGS/NOAA, 2026-10-13). Vertices: E 40.1NM/002M, B 40.1NM/130M,
//  D 60.1NM/151M, A 60.1NM/201M, F 40.1NM/245M.
//  Contorno = 185 puntos [x,y] NM en una sola linea cerrada
//  (E -> arco40 N->E -> B -> recta -> arco60 -> A -> recta -> F -> arco40 -> E).
//  Sin relleno. Entregables: TMA_SCSE.kml y TMA_SCSE_coordenadas.{txt,csv}.
//========================================================
const TMA_SCSE={
  ser:{lat:-29.915556,lon:-71.196944,x:-20.606,y:208.719},
  pts:[[-20.239,248.916],[-20.239,248.916],[-18.904,248.878],[-17.571,248.792],[-16.241,248.657],[-14.916,248.474],[-13.599,248.243],[-12.289,247.964],[-10.99,247.637],[-9.702,247.263],[-8.427,246.843],[-7.167,246.376],[-5.923,245.864],[-4.696,245.307],[-3.489,244.705],[-2.302,244.06],[-1.136,243.372],[0.005,242.642],[1.123,241.871],[2.214,241.06],[3.278,240.209],[4.313,239.32],[5.318,238.394],[6.292,237.432],[7.234,236.435],[8.142,235.404],[9.016,234.341],[9.854,233.247],[10.656,232.123],[11.419,230.97],[12.145,229.79],[12.83,228.585],[13.476,227.355],[14.08,226.102],[14.643,224.829],[15.162,223.535],[15.639,222.224],[16.072,220.896],[16.46,219.552],[16.803,218.196],[17.101,216.828],[17.354,215.45],[17.56,214.063],[17.72,212.67],[17.833,211.272],[17.899,209.871],[17.919,208.468],[17.892,207.065],[17.817,205.664],[17.696,204.267],[17.528,202.875],[17.314,201.49],[17.053,200.113],[16.746,198.747],[16.393,197.393],[15.995,196.053],[15.552,194.728],[15.065,193.42],[14.534,192.13],[13.96,190.861],[13.343,189.613],[12.685,188.388],[11.985,187.189],[11.246,186.015],[10.467,184.869],[9.65,183.752],[9.593,181.684],[9.537,179.616],[9.481,177.547],[9.424,175.479],[9.367,173.411],[9.311,171.343],[9.254,169.274],[9.198,167.206],[9.141,165.138],[9.084,163.07],[9.027,161.002],[8.97,158.934],[8.914,156.865],[8.914,156.865],[7.148,155.822],[5.348,154.844],[3.515,153.932],[1.652,153.088],[-0.238,152.312],[-2.155,151.605],[-4.094,150.968],[-6.054,150.402],[-8.033,149.908],[-10.027,149.487],[-12.034,149.138],[-14.053,148.863],[-16.079,148.661],[-18.111,148.533],[-20.147,148.479],[-22.183,148.5],[-24.217,148.594],[-26.246,148.763],[-28.268,149.005],[-30.281,149.321],[-32.282,149.709],[-34.267,150.171],[-36.236,150.704],[-38.185,151.309],[-40.112,151.984],[-40.835,153.837],[-41.558,155.691],[-42.28,157.544],[-43.002,159.397],[-43.723,161.251],[-44.444,163.105],[-45.164,164.959],[-45.884,166.812],[-46.603,168.666],[-47.322,170.52],[-48.041,172.375],[-48.759,174.229],[-49.476,176.083],[-50.194,177.938],[-50.91,179.793],[-51.626,181.647],[-52.342,183.502],[-53.058,185.357],[-53.772,187.212],[-54.487,189.067],[-55.201,190.922],[-55.201,190.922],[-55.778,192.204],[-56.311,193.506],[-56.799,194.826],[-57.242,196.164],[-57.639,197.517],[-57.991,198.884],[-58.295,200.263],[-58.553,201.653],[-58.764,203.051],[-58.927,204.456],[-59.043,205.866],[-59.111,207.279],[-59.131,208.694],[-59.103,210.109],[-59.028,211.522],[-58.905,212.931],[-58.735,214.335],[-58.518,215.732],[-58.254,217.12],[-57.943,218.497],[-57.587,219.863],[-57.184,221.214],[-56.737,222.55],[-56.245,223.868],[-55.71,225.168],[-55.131,226.447],[-54.51,227.704],[-53.847,228.937],[-53.144,230.146],[-52.4,231.327],[-51.618,232.481],[-50.798,233.606],[-49.94,234.699],[-49.047,235.761],[-48.119,236.788],[-47.158,237.782],[-46.163,238.739],[-45.138,239.659],[-44.083,240.541],[-42.999,241.384],[-41.888,242.186],[-40.751,242.947],[-39.589,243.666],[-38.404,244.342],[-37.198,244.974],[-35.971,245.561],[-34.726,246.102],[-33.463,246.598],[-32.185,247.047],[-30.893,247.449],[-29.588,247.803],[-28.272,248.109],[-26.947,248.366],[-25.615,248.574],[-24.276,248.734],[-22.933,248.844],[-21.587,248.905],[-20.239,248.916]],
  label:{x:-20.606,y:198.697}
};

// ════════════════════════════════════════════════════
//  OFFLINE DATA — datos_offline.json (fuente editable)
//  Si el archivo existe, REEMPLAZA los datos integrados:
//  SECTOR_MIN / RESTRICTED / WPT+FIX_PRON / AWY / RWY
//  (los editores OFFLINE guardan este archivo)
//  Debe ejecutarse ANTES de derivar IAF/STARS de WPT.
// ════════════════════════════════════════════════════
const AWY={},RWY={},STAR_ENTRY_ALT={};
(function(){
  function _replace(obj,arr,mapFn){
    Object.keys(obj).forEach(function(k){delete obj[k];});
    (arr||[]).forEach(function(e){var r=mapFn(e);if(r&&r.key)obj[r.key]=r.val;});
  }
  function _apply(_d){
    if(Array.isArray(_d.mrvac)){
      _replace(SECTOR_MIN,_d.mrvac,function(z){return{key:z.name,val:{name:z.name,alt:z.altEdited?z.alt:(z.alt||MRVAC_SECTOR_MINS[z.name]||''),altEdited:!!z.altEdited,fill:z.fill||'rgba(0,180,90,.02)',stroke:z.stroke||'rgba(0,200,100,.35)',vertices:(z.vertices||[]).map(function(v){return{x:v[0],y:v[1]};})}};});
    }
    if(Array.isArray(_d.zonas)){
      _replace(RESTRICTED,_d.zonas,function(z){return{key:z.name,val:{name:z.name,label:z.label||'',altLimit:z.altLimit||'',fill:z.fill||'rgba(180,100,40,.045)',stroke:z.stroke||'rgba(200,120,50,.6)',vertices:(z.vertices||[]).map(function(v){return{x:v[0],y:v[1]};})}};});
    }
    if(Array.isArray(_d.fixes)){
      _replace(WPT,_d.fixes,function(f){return{key:f.fix,val:{x:f.x,y:f.y,alt:f.alt||0}};});
      Object.keys(FIX_PRON).forEach(function(k){delete FIX_PRON[k];});
      _d.fixes.forEach(function(f){if(f.pron)FIX_PRON[f.fix]=f.pron;});
    }
    if(Array.isArray(_d.awy)){
      _replace(AWY,_d.awy,function(a){return{key:a.id,val:{id:a.id,nombre:a.nombre||'',fixes:a.fixes||[],nivel:a.nivel||''}};});
    }
    if(Array.isArray(_d.rwy)){
      _replace(RWY,_d.rwy,function(r){return{key:r.id,val:{id:r.id,largo_m:r.largo_m||0,thr_x:r.thr_x||0,thr_y:r.thr_y||0,ils:r.ils||''}};});
    }
    if(Array.isArray(_d.sectores)){
      _replace(SECTORES,_d.sectores,function(z){return{key:z.name,val:{name:z.name,fill:z.fill||'rgba(245,220,96,.045)',stroke:z.stroke||'rgba(245,220,96,.95)',vertices:(z.vertices||[]).map(function(v){return{x:v[0],y:v[1]};})}};});
      // Activar los sectores que existen (se visualizan al iniciar)
      Object.keys(SECTORES).forEach(function(n){sectoresOn[n]=true;});
    }
    if(Array.isArray(_d.star)){
      Object.keys(STARS).forEach(function(k){delete STARS[k];});
      _d.star.forEach(function(s){
        if(!s.id)return;
        STARS[s.id]=(s.wpts||[]).map(function(p){
          var alt=p.alt||0,w=null;
          if(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(p.fix)){
            var xy=p.fix.split(',').map(Number);w={x:xy[0],y:xy[1],alt:alt};
          }else if(WPT[p.fix]){
            w=alt?{x:WPT[p.fix].x,y:WPT[p.fix].y,alt:alt}:WPT[p.fix];
          }else{
            w={x:0,y:0,alt:alt};
          }
          if(p.spdMin)w.spdMin=p.spdMin;
          if(p.spdMax)w.spdMax=p.spdMax;
          return w;
        });
      });
      Object.keys(STAR_ENTRY_ALT).forEach(function(k){delete STAR_ENTRY_ALT[k];});
      _d.star.forEach(function(s){if(s.entry)STAR_ENTRY_ALT[s.id]=s.entry;});
      // EROLO2D solo existe para 17R (via RT17R): normalizar la clave heredada _17L.
      if(STARS['EROLO2D_17L']){STARS['EROLO2D_17R']=STARS['EROLO2D_17L'];delete STARS['EROLO2D_17L'];}
    }
    console.log('[offline] datos_offline.json aplicado · mrvac='+(_d.mrvac?_d.mrvac.length:0)+' zonas='+(_d.zonas?_d.zonas.length:0)+' fixes='+(_d.fixes?_d.fixes.length:0)+' awy='+(_d.awy?_d.awy.length:0)+' rwy='+(_d.rwy?_d.rwy.length:0)+' star='+(_d.star?_d.star.length:0)+' sectores='+(_d.sectores?_d.sectores.length:0));
  }
  // Carga ASÍNCRONA con timeout (3s): si el servidor no responde o el
  // archivo no existe, la app NO se congela — usa los datos integrados
  // (builtins). El callback se ejecuta tras evaluar todo el script, por
  // lo que STARS/STAR_ENTRY_ALT ya están declarados.
  try{
    var _ctrl=new AbortController();
    var _tid=setTimeout(function(){try{_ctrl.abort();}catch(e){}},3000);
    fetch('datos_offline.json',{signal:_ctrl.signal,cache:'no-store'})
      .then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
      .then(function(d){clearTimeout(_tid);_apply(d);})
      .catch(function(e){clearTimeout(_tid);console.warn('[offline] datos_offline.json no disponible:',e&&e.message||e);});
  }catch(_e){console.warn('[offline] fetch no disponible:',_e);}
})();

// ====================================================
//  AEROVIAS AIP Chile ENR 3.1 - CONVENCIONAL V (boton AWY-INF)
//  Coordenadas oficiales del AIP (lat/lon) convertidas a la
//  proyeccion local de la app: x=(lon-SCEL_LNG)*60*cos(SCEL_LAT),
//  y=(lat-SCEL_LAT)*60. Fuente: PDF sENR 3 CONVENCIONAL V.
// ====================================================
const AWY_FIX_LL={
  'AMB':[-33.419722,-70.784444],
  'ARI':[-18.369444,-70.346389],
  'BAL':[-45.913056,-71.712500],
  'CAR':[-36.755556,-73.053056],
  'CHI':[-36.586389,-72.032778],
  'DAT':[-27.279444,-70.777500],
  'DGO':[-33.657222,-71.614444],
  'FAG':[-23.466944,-70.447778],
  'ICO':[-34.967778,-71.215833],
  'IQQ':[-20.570833,-70.183056],
  'LOA':[-22.501944,-68.875556],
  'MON':[-41.429167,-73.091944],
  'MPI':[-42.342222,-73.713611],
  'NAS':[-53.004167,-70.855278],
  'NIA':[-38.906111,-72.643889],
  'PNT':[-51.735000,-72.448056],
  'PWL':[-54.929444,-67.621111],
  'SER':[-29.915556,-71.196944],
  'TBN':[-32.918333,-70.837222],
  'TEN':[-42.790278,-72.837222],
  'TOY':[-30.276389,-71.473611],
  'VLD':[-39.671111,-73.085556],
  'VTN':[-32.738611,-71.496111],
  'ALMIR':[-54.000000,-69.808300],
  'ANGOD':[-34.014400,-70.924400],
  'ANGOL':[-37.675000,-72.708300],
  'ANPIP':[-42.090000,-73.539700],
  'ANROS':[-40.339200,-72.891400],
  'ARSEV':[-33.619400,-71.348100],
  'ASETI':[-36.275000,-71.876700],
  'BRADA':[-26.446400,-70.703600],
  'BUXIS':[-32.259200,-71.491700],
  'DANLA':[-30.526900,-71.475800],
  'DOVKA':[-25.433300,-70.615000],
  'DOVRI':[-21.891900,-70.745300],
  'EMBAL':[-31.333300,-70.858300],
  'ENSER':[-37.645800,-72.289400],
  'ESNOX':[-31.721900,-71.486700],
  'ESOKI':[-34.282800,-71.895600],
  'ETEMI':[-33.878300,-70.892200],
  'GUXER':[-40.081900,-73.178900],
  'ISENO':[-29.247800,-71.230000],
  'ISUDO':[-40.261700,-73.087800],
  'KETIR':[-38.254700,-72.458900],
  'KEVET':[-41.997800,-73.629400],
  'KIBEL':[-39.291100,-72.864700],
  'KIDEM':[-38.406100,-72.670300],
  'KIKOP':[-40.928900,-73.091900],
  'KODVO':[-33.681100,-71.337500],
  'LINER':[-33.925600,-70.752200],
  'LIXAN':[-38.268900,-72.896700],
  'MALTU':[-39.401700,-72.733100],
  'MAULE':[-35.418900,-71.441100],
  'MOLTU':[-34.279400,-71.426900],
  'MULTO':[-36.909400,-72.122500],
  'NEDAX':[-52.082200,-72.023300],
  'NEKOR':[-39.254200,-73.081400],
  'OLMUE':[-32.868900,-71.019700],
  'OPURA':[-45.268600,-71.955000],
  'OSARA':[-42.443600,-72.903100],
  'PANEX':[-37.766400,-73.093100],
  'PUGOT':[-19.374400,-70.259700],
  'PUKAN':[-39.713600,-72.789700],
  'PUKEL':[-30.684700,-71.378100],
  'PUNSO':[-24.800600,-70.560600],
  'REBOL':[-21.920800,-70.310000],
  'REKET':[-44.098900,-72.380800],
  'SABLA':[-33.313900,-71.399700],
  'SASTI':[-42.591900,-73.228300],
  'SIRAM':[-19.438600,-70.601400],
  'SIRUS':[-31.776100,-71.117200],
  'SOSTA':[-35.821700,-72.606900],
  'SUNLI':[-54.963100,-68.736700],
  'TENUT':[-32.821900,-71.192500],
  'TIMDA':[-29.711700,-71.339400],
  'TOMUS':[-41.013100,-73.394400],
  'URIDA':[-43.275300,-72.670600],
  'UPUKU':[-28.262200,-71.001400],
  'VOVKI':[-41.098900,-73.030000],
  'VUBLA':[-22.937200,-69.581100],
  'VUMIT':[-36.653600,-72.444400],
};
const AWY_FIX_XY={};
(function(){
  var _c=Math.cos(SCEL_LAT*Math.PI/180);
  Object.keys(AWY_FIX_LL).forEach(function(k){
    var ll=AWY_FIX_LL[k];
    AWY_FIX_XY[k]=[(ll[1]-SCEL_LNG)*60*_c,(ll[0]-SCEL_LAT)*60];
  });
  // Rutas en orden del AIP (id = lista de fixes)
  var _R={
    'V103':['CHI','VUMIT','CAR','ANGOL','KIDEM','NIA','KIBEL','VLD'],
    'V107':['LINER','DGO','MOLTU','ICO'],
    'V109':['CAR','PANEX','LIXAN','NIA'],
    'V110':['PNT','NEDAX','NAS'],
    'V115':['NAS','ALMIR','PWL','SUNLI'],
    'V120':['VLD','GUXER','TOMUS','KEVET','MPI'],
    'V121':['MON','ANPIP','MPI'],
    'V123':['MON','OSARA','TEN','URIDA','REKET','OPURA','BAL'],
    'V124':['MPI','SASTI','TEN'],
    'V200':['ARI','SIRAM','IQQ','DOVRI','FAG','PUNSO','DOVKA','BRADA','DAT','UPUKU','ISENO','TIMDA','TOY','DANLA','ESNOX','BUXIS','VTN','DGO','ESOKI','SOSTA','CAR','PANEX','NEKOR','VLD','ISUDO','KIKOP','MON'],
    'V203':['VTN','SABLA','ARSEV','KODVO'],
    'V204':['ARI','PUGOT','IQQ','REBOL','FAG','VUBLA','LOA'],
    'V206':['VTN','TENUT','OLMUE','TBN'],
    'V208':['SER','TOY','EMBAL','TBN'],
    'V551':['TOY','PUKEL','SIRUS','TBN','AMB','ETEMI','ANGOD','ICO','MAULE','ASETI','CHI','MULTO','ENSER','KETIR','NIA','MALTU','PUKAN','ANROS','VOVKI','MON'],
  };
  Object.keys(_R).forEach(function(id){
    AWY[id]={id:id,nombre:id.charAt(0)+' '+id.slice(1),fixes:_R[id],nivel:'FL245'};
  });
})();


// ====================================================
//  AEROVIAS SUPERIORES - Boton AWY-SUP
//  UV  = AIP Chile ENR 3.1 CONVENCIONAL UV (VOR)
//        (pag. 1: UV 107/115/120/123, pag. 3-4: UV 200, pag. 4/6: UV 204/206/208)
//  UL/UT/UQ = AIP Chile ENR 3.2 RNAV UL / UT / UQ (RNAV 5/10; UQ con ADS-C)
//   UQ  = AIP Chile ENR 3.2 RNAV UQ (ADS-C).
//   Todas (UV/UL/UT/UQ) con trazo continuo; se distinguen por el designador.
//  Proyeccion local: x=(lon-SCEL_LNG)*60*cos(SCEL_LAT), y=(lat-SCEL_LAT)*60.
//  OJO: BRADA/DOVRI/PUNSO del UV tienen coords distintas a las del V inferior,
//  por eso este mapa es independiente de AWY_FIX_LL.
// ====================================================
const AWY_SUP_FIX_LL={
  'ALMIR':[-54.000000,-69.808333],
  'ARI':[-18.369444,-70.346389],
  'BAL':[-45.913056,-71.712500],
  'BRADA':[-21.891944,-70.745278],
  'BUXIS':[-32.259167,-71.491667],
  'CAR':[-36.755556,-73.053056],
  'DAT':[-27.279444,-70.777500],
  'DGO':[-33.657222,-71.614444],
  'DOVRI':[-24.800556,-70.560556],
  'EKUBO':[-28.281944,-70.796944],
  'EMBAL':[-31.333333,-70.858333],
  'ESNOX':[-31.721944,-71.486667],
  'ESOKI':[-34.282778,-71.895556],
  'FAG':[-23.466944,-70.447778],
  'GUXER':[-40.081944,-73.178889],
  'IQQ':[-20.570833,-70.183056],
  'ISENO':[-29.247778,-71.230000],
  'ISUDO':[-40.261667,-73.087778],
  'KEVET':[-41.997778,-73.629444],
  'KIKOP':[-40.928889,-73.091944],
  'LINER':[-33.925556,-70.752222],
  'MOLPU':[-32.250278,-70.846389],
  'MON':[-41.429167,-73.091944],
  'MPI':[-42.342222,-73.713611],
  'NAS':[-53.004167,-70.855278],
  'OLMUE':[-32.868889,-71.019722],
  'OPURA':[-45.268611,-71.955000],
  'PANEX':[-37.766389,-73.093056],
  'PUGOT':[-19.374444,-70.259722],
  'PUMEN':[-26.332222,-70.409722],
  'PUNSO':[-25.433333,-70.615000],
  'PWL':[-54.929444,-67.621111],
  'REBOL':[-21.920833,-70.310000],
  'SILEN':[-25.433333,-70.066667],
  'SIMOK':[-31.751667,-70.853056],
  'SIRAM':[-19.438611,-70.601389],
  'SOSTA':[-35.821667,-72.606944],
  'SUNLI':[-54.963056,-68.736667],
  'TBN':[-32.918333,-70.837222],
  'TEN':[-42.790278,-72.837222],
  'TENUT':[-32.821944,-71.192500],
  'TIMDA':[-29.711667,-71.339444],
  'TOMUS':[-41.013056,-73.394444],
  'TOY':[-30.276389,-71.473611],
  'UPUKU':[-28.262222,-71.001389],
  'VADIX':[-24.784167,-70.193889],
  'VLD':[-39.671111,-73.085556],
  'VTN':[-32.738611,-71.496111],
  'VUNIK':[-30.549444,-70.841667],
}
// --- Puntos de las RNAV UL (ENR 3.2) que no estaban en el mapa UV ---
// Coordenadas tal cual la columna COORDENADAS del PDF (DMS -> decimal).
// Los VOR/DME (AMB, IPA, LOA, NIA) van sin sufijo, igual que en _RS.
Object.assign(AWY_SUP_FIX_LL,{
  'AKNUV':[-21.179700,-69.775600],
  'AKPOK':[-31.670000,-71.745300],
  'ALDAX':[-18.350000,-72.472200],
  'ALGEK':[-35.410600,-71.827500],
  'AMB':[-33.419700,-70.784400],
  'ANDAK':[-30.243600,-71.119200],
  'ANDIX':[-34.726100,-71.119200],
  'ANGAT':[-23.151900,-68.553100],
  'ANGOD':[-34.014400,-70.924400],
  'ANGOL':[-37.675000,-72.708300],
  'ANKON':[-35.200000,-70.500000],
  'ANPIP':[-42.090000,-73.539700],
  'ANPUK':[-28.503300,-74.402500],
  'ANROS':[-40.339200,-72.891400],
  'ARNAK':[-36.256900,-72.124700],
  'ARPOM':[-22.886900,-70.562800],
  'ARUNI':[-35.885600,-72.440300],
  'ASAKU':[-39.261900,-72.981900],
  'ASALA':[-27.675600,-108.439400],
  'ASEPU':[-21.172500,-74.521400],
  'ASIMO':[-31.883300,-70.316700],
  'ATEDA':[-27.528300,-72.443900],
  'BETRI':[-47.000000,-72.677800],
  'BODOM':[-50.366400,-73.767200],
  'BOGAD':[-44.189700,-72.586700],
  'BOLOK':[-35.470600,-71.642500],
  'BOMEG':[-28.741700,-70.797500],
  'BUVSA':[-27.266900,-70.067500],
  'CAUKE':[-42.425300,-73.201900],
  'CEPAM':[-23.325800,-69.020000],
  'CHI':[-36.586400,-72.032800],
  'DADGI':[-20.621400,-70.536700],
  'DALAX':[-34.567200,-71.605300],
  'DALUS':[-29.475000,-71.760600],
  'DEXOT':[-35.755800,-72.980600],
  'DILOK':[-31.933300,-70.633300],
  'DIMIM':[-28.186400,-69.900300],
  'DONTI':[-32.950000,-71.190000],
  'DOTGU':[-43.514700,-72.473100],
  'DOVKA':[-26.446400,-70.703600],
  'DRAKE':[-59.307800,-63.594700],
  'EDNIX':[-21.354400,-70.540800],
  'EDRON':[-30.794700,-71.151700],
  'EDSUK':[-31.416700,-90.000000],
  'EGOSA':[-52.000000,-70.995000],
  'EGULU':[-32.876400,-71.986900],
  'EKEVI':[-23.109200,-70.443100],
  'EKOSO':[-28.500000,-72.502500],
  'ELABA':[-38.500000,-72.528100],
  'ELAKI':[-31.335600,-70.607500],
  'ELASA':[-24.011700,-73.618900],
  'EMPEX':[-20.511900,-68.665000],
  'ENLOP':[-28.500000,-72.229200],
  'ENLUS':[-21.893100,-70.221100],
  'ENSER':[-37.645800,-72.289400],
  'ENTOP':[-25.553900,-69.414700],
  'ERISO':[-18.369400,-69.796900],
  'EROLO':[-34.650600,-71.407800],
  'EROPI':[-27.313100,-108.296400],
  'ERUKA':[-39.751100,-72.524200],
  'ERVAR':[-20.374700,-70.215800],
  'ESDIN':[-18.350000,-80.203300],
  'ESEPA':[-33.726100,-72.838900],
  'ESGOR':[-45.159200,-73.522500],
  'ESIDO':[-35.782800,-72.759400],
  'ETADI':[-28.069400,-105.793300],
  'ETAGA':[-35.309700,-72.071700],
  'GAXIR':[-21.891900,-70.543900],
  'GEDIN':[-38.500000,-72.119200],
  'GEKAL':[-27.780600,-69.091700],
  'GEKAM':[-52.724700,-71.367500],
  'GELUS':[-33.915000,-71.203100],
  'GENEK':[-42.360000,-72.973900],
  'GERKI':[-33.717800,-76.965300],
  'GUTIN':[-42.406700,-72.812500],
  'HANPI':[-26.927200,-111.630000],
  'HORNO':[-56.476700,-67.266700],
  'ILNUT':[-38.500000,-73.087500],
  'ILPEM':[-20.961700,-68.385000],
  'ILSOT':[-26.668900,-70.741700],
  'IPA':[-27.163900,-109.405800],
  'IREMI':[-18.350000,-75.383300],
  'IRJ':[-62.190800,-58.982500],
  'IRUDI':[-41.282800,-72.115000],
  'IRULI':[-20.372500,-70.752500],
  'ISEKA':[-23.796400,-70.384700],
  'ISGUD':[-31.335600,-70.811900],
  'ISPEL':[-21.421900,-75.379400],
  'ITANO':[-33.153300,-73.000000],
  'ITAPO':[-38.500000,-72.377200],
  'ITAVA':[-31.781100,-71.211400],
  'JURAK':[-24.785000,-76.629200],
  'KADAK':[-33.969700,-71.074400],
  'KAMEK':[-43.071900,-72.850000],
  'KATOS':[-31.102200,-71.633600],
  'KETIR':[-38.254700,-72.458900],
  'KEXEM':[-31.150000,-95.000000],
  'KIBEL':[-39.291100,-72.864700],
  'KIDEM':[-38.406100,-72.670300],
  'KIDOX':[-29.533300,-100.000000],
  'KILIN':[-29.268600,-71.005800],
  'KIMUP':[-19.990300,-70.533100],
  'KODVO':[-33.681100,-71.337500],
  'KOLPU':[-50.366400,-74.027500],
  'KONDI':[-37.640300,-72.583300],
  'KONRI':[-24.116700,-67.533300],
  'KORKO':[-43.147800,-73.277800],
  'KRILL':[-61.206100,-60.686400],
  'KUGAP':[-30.961700,-71.161900],
  'KUGER':[-29.452500,-71.034400],
  'LITUX':[-24.782200,-69.093300],
  'LIVOR':[-24.264200,-74.487500],
  'LIXAN':[-38.268900,-72.896700],
  'LOA':[-22.501900,-68.875600],
  'LOBAG':[-19.428300,-70.212500],
  'LODOS':[-36.042500,-72.183300],
  'LOKIR':[-19.695300,-70.954400],
  'LOKOL':[-33.666700,-75.000000],
  'LONEK':[-24.214400,-70.564200],
  'MALTU':[-39.401700,-72.733100],
  'MARGU':[-23.352200,-68.841100],
  'MIBAS':[-30.783300,-70.291700],
  'MIKAS':[-42.808600,-73.683100],
  'MINAG':[-22.736700,-68.420600],
  'MOPNU':[-30.659400,-72.171900],
  'MORMI':[-28.500000,-70.536100],
  'MOSBA':[-43.398100,-72.791900],
  'MUBIL':[-38.915600,-72.252200],
  'MUGUK':[-30.033300,-100.000000],
  'MUKSO':[-43.280300,-72.974400],
  'MUNEP':[-35.544400,-71.319400],
  'MUPAV':[-35.056400,-70.944700],
  'NEBEG':[-33.800000,-69.900000],
  'NEDAX':[-52.082200,-72.023300],
  'NEDOM':[-32.050000,-85.000000],
  'NEKOR':[-39.254200,-73.081400],
  'NENAT':[-26.067800,-70.308300],
  'NEPOL':[-51.203600,-72.972500],
  'NIA':[-38.906100,-72.643900],
  'NIDMU':[-33.701900,-71.612200],
  'NILTA':[-33.098600,-72.796400],
  'NIPLA':[-48.270800,-73.334400],
  'NIRNU':[-30.592500,-70.739400],
  'NISDO':[-36.719700,-71.238100],
  'NUXUP':[-28.500000,-72.106900],
  'OGROS':[-28.920800,-70.575600],
  'OPLES':[-20.571100,-70.183300],
  'OSABO':[-33.728300,-72.998100],
  'OSANI':[-33.665800,-78.929200],
  'OSEPI':[-32.700000,-75.000000],
  'OSOGU':[-32.033300,-90.000000],
  'PABOS':[-27.522500,-69.775800],
  'PAGUN':[-25.580800,-69.232800],
  'PAKEN':[-32.735300,-72.772200],
  'PALEK':[-24.732500,-70.922200],
  'PAMIP':[-52.843300,-70.928100],
  'PANED':[-22.965300,-68.494700],
  'PANIN':[-34.752200,-70.892500],
  'PNT':[-51.735000,-72.448100],
  'PORVA':[-52.643600,-71.220800],
  'PUDRO':[-33.673600,-72.835300],
  'PUKAN':[-39.713600,-72.789700],
  'PUKTA':[-22.885300,-70.377800],
  'PULOK':[-31.033900,-72.661100],
  'PUMPI':[-28.008100,-107.363900],
  'PUNAP':[-28.271400,-70.910300],
  'PUNDA':[-28.500000,-69.959700],
  'PUPAR':[-38.500000,-72.792500],
  'REBEP':[-26.980000,-70.392500],
  'REKOD':[-45.351700,-72.275000],
  'RENAB':[-33.738900,-75.000000],
  'RIBLA':[-32.906700,-70.539700],
  'ROMIV':[-54.668100,-68.610600],
  'RONUV':[-26.367200,-71.078600],
  'SACON':[-24.382800,-70.889200],
  'SAKOB':[-26.500000,-115.000000],
  'SARTO':[-40.946900,-72.915800],
  'SATIN':[-47.000000,-73.606900],
  'SAURI':[-25.750000,-120.000000],
  'SEBTO':[-29.565800,-71.399700],
  'SIBOT':[-29.615300,-71.978100],
  'SIDOT':[-22.886900,-70.802200],
  'SIKAB':[-28.500000,-73.053300],
  'SILAS':[-41.616700,-73.100300],
  'SINEL':[-49.290600,-73.886700],
  'SIRUN':[-52.221100,-72.109200],
  'SISAM':[-43.757500,-73.619700],
  'SORTA':[-18.350000,-76.303300],
  'SOTKU':[-21.866700,-68.062500],
  'SUGRO':[-32.450000,-80.000000],
  'SULNA':[-27.778600,-73.339200],
  'SUMKO':[-37.717500,-71.873300],
  'SUNRU':[-23.796400,-70.566700],
  'SURTA':[-46.305300,-72.332800],
  'TATIO':[-22.805000,-69.675600],
  'TEDIN':[-29.264200,-71.368600],
  'TELAG':[-33.683300,-70.933300],
  'TESEX':[-38.931100,-71.433600],
  'TIGNO':[-47.000000,-73.088900],
  'TIRLO':[-33.675000,-73.000000],
  'TITKI':[-30.425000,-71.129700],
  'TIVGU':[-28.500000,-72.811400],
  'TOGUP':[-32.716700,-85.000000],
  'TOKOL':[-21.181400,-68.735800],
  'TOKOS':[-51.283300,-73.187500],
  'TOLAS':[-32.221700,-71.855000],
  'TOPEM':[-51.834700,-72.662800],
  'TOSET':[-38.500000,-71.566700],
  'UBKON':[-28.500000,-71.290600],
  'UDOVI':[-45.261100,-71.910600],
  'UGOLA':[-32.919200,-70.811100],
  'UKATO':[-24.802500,-70.351100],
  'UMKAL':[-32.883300,-70.000000],
  'UPUSI':[-33.714200,-72.158900],
  'USAVI':[-27.644400,-107.224200],
  'USORI':[-52.900800,-71.070600],
  'UTNUN':[-25.064400,-72.498600],
  'VAGUR':[-17.589400,-69.441700],
  'VALUM':[-28.434700,-105.929200],
  'VAMAN':[-33.863300,-71.305800],
  'VANIL':[-30.710300,-70.461400],
  'VISEK':[-33.728300,-70.765000],
  'VOVKI':[-41.098900,-73.030000],
  'VUDAP':[-23.143900,-68.805000],
  'VUGSU':[-27.050000,-110.519200],
  'VUGUS':[-28.500000,-70.933900],
  'VULOX':[-28.885000,-72.526100],
  'VUNPA':[-30.600000,-95.000000],
  'VUSAL':[-32.733300,-73.000000],
  'VUTRA':[-29.682800,-72.575600],
  'VUTRU':[-48.248600,-73.756100],
  'XONAT':[-33.200000,-80.000000],
  'XONOG':[-20.987200,-70.218100],
  'XOPIR':[-30.448600,-71.786400],
  'YESOS':[-33.761700,-70.263300],
});
const AWY_SUP_FIX_XY={};
const AWY_SUP={};
(function(){
  var _c=Math.cos(SCEL_LAT*Math.PI/180);
  Object.keys(AWY_SUP_FIX_LL).forEach(function(k){
    var ll=AWY_SUP_FIX_LL[k];
    AWY_SUP_FIX_XY[k]=[(ll[1]-SCEL_LNG)*60*_c,(ll[0]-SCEL_LAT)*60];
  });
  // Rutas UV en orden del AIP (UV 200 y UV 204 unificadas con su CONTINUACION)
  var _RS={
    'UV107':['DGO','LINER'],
    'UV115':['NAS','ALMIR','SUNLI','PWL'],
    'UV120':['VLD','GUXER','TOMUS','KEVET','MPI'],
    'UV123':['MON','TEN','OPURA','BAL'],
    'UV200':['ARI','SIRAM','IQQ','BRADA','FAG','DOVRI','PUNSO','DAT','UPUKU','ISENO','TIMDA','TOY','ESNOX','BUXIS','VTN','DGO','ESOKI','SOSTA','CAR','PANEX','VLD','ISUDO','KIKOP','MON'],
    'UV204':['ARI','PUGOT','IQQ','REBOL','FAG','VADIX','SILEN','PUMEN','DAT','EKUBO','VUNIK','EMBAL','SIMOK','MOLPU','TBN'],
    'UV206':['VTN','TENUT','OLMUE','TBN'],
    'UV208':['TOY','EMBAL','SIMOK','MOLPU','TBN'],
    // RNAV UL/UT (ENR 3.2). UL 348 trae su CONTINUACION en ENR 3.2-5.UL: ASALA se
    // repite en el corte de pagina, va una sola vez.
    'UL300':['ARI','SIRAM','IRULI','BRADA','SIDOT','SACON','PALEK','RONUV','UBKON','TEDIN','SEBTO','TOY'],
    'UL302':['IREMI','ASEPU','ELASA','ATEDA','NUXUP','DALUS','TOY','EDRON','ISGUD','SIMOK'],
    'UL309':['EMPEX','TOKOL','LOA'],
    'UL322':['ASIMO','DILOK','TBN'],
    'UL348':['DGO','PUDRO','TIRLO','LOKOL','XONAT','TOGUP','OSOGU','KEXEM','MUGUK','VALUM','PUMPI','ASALA','IPA','VUGSU','HANPI','SAKOB','SAURI'],
    'UL401':['ESDIN','JURAK','ANPUK','PULOK','TOLAS','VTN'],
    'UL405':['UMKAL','RIBLA','UGOLA','DONTI','VTN'],
    'UL416':['TOY','TITKI','VUNIK','NIRNU','VANIL','MIBAS'],
    'UL531':['AMB','VISEK','YESOS','NEBEG'],
    'UL540':['SOTKU','LOA','EKEVI'],
    'UL550':['ALDAX','IRULI','DADGI','XONOG','LOA','PANED','KONRI'],
    'UL650':['ELASA','UTNUN','RONUV','ILSOT','REBEP','BUVSA','PABOS','GEKAL'],
    'UL653':['NIA','MUBIL','TESEX'],
    'UL670':['MON','GUTIN','DOTGU','UDOVI','BAL','EGOSA','NAS','ALMIR','ROMIV','PWL'],
    'UL780':['SORTA','ISPEL','LIVOR','SULNA','SIKAB','VUTRA','MOPNU','AKPOK','BUXIS','DONTI'],
    'UL797':['OPLES','AKNUV','TOKOL','ILPEM'],
    // RNAV UT (ENR 3.2, 18 paginas, AMDT 60). UT 200 trae su CONTINUACION en
    // ENR 3.2-13.UT: SOSTA se repite en el corte de pagina, va una sola vez.
    // UT 316 es la ruta oceanica a Isla de Pascua: sigue al oeste hasta 109W y
    // sus tramos de 318/268/262/259/256/254 NM son reales, no errores de copia.
    'UT100':['NAS','HORNO','DRAKE','KRILL','IRJ'],
    'UT101':['LOKOL','ITANO','NILTA','EGULU','VTN','TENUT','TBN'],
    'UT102':['MON','GUTIN','DOTGU','UDOVI','BAL','SURTA','BETRI','NIPLA','SINEL'],
    'UT103':['LOA','TATIO','EKEVI','FAG'],
    'UT104':['UPUSI','ESIDO','CAR','ANGOL','KIDEM','NIA'],
    'UT105':['TOY','KATOS','AKPOK','TOLAS','EGULU','UPUSI','SOSTA','CAR','PANEX','LIXAN','NIA'],
    'UT107':['MUNEP','CHI'],
    'UT115':['SUMKO','ITAPO','NIA','KIBEL','VLD'],
    'UT118':['TELAG','KODVO','NIDMU','UPUSI','ESEPA','OSABO','RENAB','GERKI','OSANI'],
    'UT121':['ERUKA','SARTO','MON','ANPIP','MPI'],
    'UT122':['EROLO','MUPAV','ANKON'],
    'UT125':['TEN','MUKSO','ESGOR'],
    'UT127':['MON','SILAS','GENEK','KAMEK','MOSBA','BOGAD','REKOD','BAL'],
    'UT131':['ATEDA','ENLOP','SIBOT','XOPIR','KATOS','ESNOX','DONTI'],
    'UT134':['ATEDA','EKOSO','VULOX','VUTRA','PULOK','PAKEN','NILTA','PUDRO','ESEPA','DEXOT','CAR'],
    'UT200':['PUNSO','DAT','UPUKU','ISENO','TIMDA','TOY','ESNOX','BUXIS','VTN','DGO','ESOKI','SOSTA','CAR','PANEX'],
    'UT210':['ALDAX','LOKIR','OPLES'],
    'UT252':['MORMI','BOMEG','TEDIN'],
    'UT258':['GEKAL','DIMIM','MORMI','KUGER','TOY'],
    'UT276':['ENTOP','PABOS'],
    'UT291':['VAGUR','ERISO','LOBAG','KIMUP','IRULI'],
    'UT293':['SOTKU','MINAG','PANED','ANGAT','LITUX','ENTOP','NENAT'],
    'UT295':['ISEKA','VADIX','NENAT'],
    'UT296':['PAGUN','BUVSA','PUNAP','UBKON'],
    'UT315':['SULNA','TIVGU','VULOX','SIBOT','TOY'],
    'UT316':['IPA','EROPI','USAVI','ETADI','KIDOX','VUNPA','EDSUK','NEDOM','SUGRO','OSEPI','VUSAL','PAKEN','VTN'],
    // RNAV UQ (ENR 3.2, 16 paginas). Rutas RNAV/RNP con tramos largos y
    // control ADS-C (ACCS/ACCM); el AIP las publica aparte de las UL/UT.
    'UQ802':['SIRAM','KIMUP','DADGI','EDNIX','GAXIR','ARPOM','SUNRU','LONEK','DOVRI','PUNSO','DOVKA','ILSOT','PUNAP','VUGUS','KILIN','KUGER','ANDAK','TITKI','EDRON','KUGAP','ITAVA','TENUT','DONTI','VAMAN','EROLO','BOLOK','ENSER','KETIR','ELABA','NIA','MALTU','PUKAN','ANROS','VOVKI','MON','CAUKE','KORKO','ESGOR','SATIN','VUTRU','SINEL','KOLPU','TOKOS','TOPEM','SIRUN','GEKAM','USORI','NAS'],
    'UQ803':['LOBAG','ERVAR','XONOG','ENLUS','PUKTA','ISEKA','UKATO','NENAT','REBEP','MORMI','OGROS','NIRNU','ISGUD','SIMOK','UGOLA','ANGOD','ANDIX','MUNEP','SUMKO','GEDIN','MUBIL','ERUKA','GUTIN','KAMEK','TIGNO','NIPLA','BODOM','NEPOL','PNT','NEDAX','PORVA','PAMIP','NAS'],
    'UQ805':['LINER','PANIN','MUPAV','NISDO','TOSET','IRUDI','DOTGU','BOGAD','TIGNO'],
    'UQ808':['KADAK','EROLO','ALGEK','LODOS'],
    'UQ809':['GELUS','DALAX','ETAGA','ARUNI','PANEX','ILNUT','NEKOR','VLD','GUXER','TOMUS','KEVET','MPI','MIKAS','SISAM','ESGOR','TIGNO'],
    'UQ810':['KADAK','EROLO','ALGEK','ARNAK','KONDI','PUPAR','ASAKU','VLD'],
    'UQ814':['LOA','VUDAP','MARGU','LITUX','PAGUN','PABOS','DIMIM','PUNDA','VANIL','ELAKI','DILOK'],
    'UQ815':['LOA','CEPAM','ENTOP','BUVSA','MORMI','OGROS','NIRNU','ISGUD','SIMOK']
  };
  Object.keys(_RS).forEach(function(id){
    AWY_SUP[id]={id:id,nombre:id.slice(0,2)+' '+id.slice(2),fixes:_RS[id]};
  });
})();


const IAF=WPT.PUMAR;

// ════════════════════════════════════════════════════
//  STAR ROUTES — AIP Chile · RWY 17L/17R
//  Con restricciones de altitud por waypoint
//  _w(name,alt) = copia WPT con altitud override
// ════════════════════════════════════════════════════
function _w(name,alt){const w=WPT[name];return w?{x:w.x,y:w.y,alt:alt}:w;}
const STARS={
  // ── SIMOK 7B: SIMOK→DABIT→MORPA→VUDOG→UGOLA→EL220/PUMAR ──
  'SIMOK7B_17L':[WPT.SIMOK,WPT.DABIT,WPT.MORPA,WPT.VUDOG,WPT.UGOLA,WPT.EL220,WPT.PUMAR],

  // ── ASIMO 7D: ASIMO≥FL250, EL790≥FL200, VULBI≥FL170, EL570≥FL145, MORPA≥FL120, VUDOG≥10000, UGOLA≥8000 ──
  'ASIMO7D_17L':[_w('ASIMO',25000),_w('EL790',20000),_w('VULBI',17000),_w('EL570',14500),WPT.MORPA,WPT.VUDOG,WPT.UGOLA,WPT.EL220,WPT.PUMAR],

  // ── UMKAL 7C: UMKAL→LOSAN→EL449→SAFEL→UGOLA→EL220/PUMAR ──
  'UMKAL7C_17L':[WPT.UMKAL,WPT.LOSAN,WPT.EL449,WPT.SAFEL,WPT.UGOLA,WPT.EL220,WPT.PUMAR],

  // ── EROLO 8A: VOVPO ≥10000, PULKI ≥8000, ISILO ≥6000 ──
  'EROLO8A_17L':[WPT.EROLO,WPT.KADAK,WPT.MAPOC,_w('VOVPO',10000),_w('PULKI',8000),_w('ISILO',6000),WPT.PUMAR],

  // ── EROLO 7F: EL370≥10000, OLMUE≥9500, UGOLA≥8000, EL220≥7000, PUMAR≥6500 ──
  'EROLO7F_17L':[WPT.EROLO,WPT.KADAK,_w('EL370',10000),_w('OLMUE',9500),_w('UGOLA',8000),_w('EL220',7000),_w('PUMAR',6500)],

  // ── VTN 1D: OLMUE≥9500, UGOLA≥8000, EL220≥7000, PUMAR≥6500 ──
  'VTN1D_17L':[{x:-31,y:19,alt:9500},WPT.TENUT,_w('OLMUE',9500),_w('UGOLA',8000),_w('EL220',7000),_w('PUMAR',6500)],

  // ── SABLA 5A: EL179≥8000, ANKES≥6000 ──
  'SABLA5A_17L':[WPT.SABLA,{x:-12.5,y:5.5,alt:8000},_w('ANKES',6000),WPT.UGOLA,WPT.EL220,WPT.PUMAR],

  // ── SUKSA 2A: SUKSA≥FL160, EL681≥FL160, EL483≥FL120, TINPI≥10000, ENPAK≥8300, EL239≥7500, EDRIK≥6700 ──
  'SUKSA2A_17L':[WPT.SUKSA,_w('EL681',16000),_w('EL483',12000),WPT.TINPI,_w('ENPAK',8300),WPT.EL239,_w('EDRIK',6700),WPT.PUMAR],

  // ── NEW STARs ──────────────────────────────────────────────

  // ── ANDES 1: D40 N TBN≥FL140, D24 TBN≥FL120, D16 TBN≥FL110, UGANO≥10000, TBN≥8000, D25 PDH/AMB≥7000, TEMUS/PUMAR≥6500 ──
  'ANDES1_17L':[
    {x:NAVAIDS.VOR_TBN.x,y:NAVAIDS.VOR_TBN.y+40,alt:14000},    // D40 N TBN FL140+
    {x:NAVAIDS.VOR_TBN.x,y:NAVAIDS.VOR_TBN.y+24,alt:12000},    // D24 TBN FL120+
    {x:NAVAIDS.VOR_TBN.x,y:NAVAIDS.VOR_TBN.y+16,alt:11000},    // D16 TBN FL110+
    WPT.UGANO,                                                    // UGANO ≥10000 (WPT default)
    _w('UGOLA',8000),                                             // TBN area → UGOLA ≥8000
    _w('EL220',7000),                                             // D25 area ≥7000
    _w('PUMAR',6500)                                              // TEMUS/PUMAR ≥6500
  ],

  // ── BAYOS 9: Entry D54 N AMB → R357 TR177° → UGOLA → PUMAR/TEMUS ──
  'BAYOS9_17L':[WPT.D54_AMB,WPT.UGOLA,WPT.EL220,WPT.PUMAR],

  // ── UMKAL 6A: UMKAL→SAFEL→left→R357→UGOLA→PUMAR/TEMUS ──
  'UMKAL6A_17L':[WPT.UMKAL,WPT.SAFEL,WPT.UGOLA,WPT.EL220,WPT.PUMAR],

  // ── ASIMO 1B: ASIMO≥FL250, EL790≥FL200, VULBI≥FL170, EL570≥FL145, MORPA≥FL120, VUDOG≥10000, UGOLA≥8000 ──
  'ASIMO1B_17L':[
    _w('ASIMO',25000),_w('EL790',20000),_w('VULBI',17000),
    _w('EL570',14500),_w('MORPA',12000),_w('VUDOG',10000),
    _w('UGOLA',8000),WPT.EL220,WPT.PUMAR
  ],

  // ── EROLO 6E: EROLO→KADAK→MAPOC≥10000, AMB/PDH≥10000, KIDAS/SEDPA/PADOP/TEGEB 8000→5000 ──
  'EROLO6E_17L':[WPT.EROLO,WPT.KADAK,_w('MAPOC',10000),_w('VOVPO',10000),WPT.PUMAR],

  // ── EROLO 4C: EROLO→KADAK→VISEK→PEFOR/UKARA→AMB/PDH ──
  'EROLO4C_17L':[WPT.EROLO,WPT.KADAK,WPT.VISEK,WPT.PEFOR,WPT.PUMAR],

  // ── KODVO 6: KODVO→VISEK→PEFOR/UKARA→AMB/PDH ──
  'KODVO6_17L':[WPT.KODVO,WPT.VISEK,WPT.PEFOR,WPT.PUMAR],

  // ── EROLO 2D (SOLO RWY 17R): EROLO→KADAK→MAPOC→VOVPO≥10000 ──
  // Esta STAR termina exclusivamente en VOVPO; desde allí se continúa por RT17R.
  // No existe EROLO2D para 17L.
  'EROLO2D_17R':[WPT.EROLO,WPT.KADAK,WPT.MAPOC,_w('VOVPO',10000)],

  // ── SIMOK 6D: SIMOK→DABIT→UGOLA→EL382→TEPOK→EL273→ANKES ──
  'SIMOK6D_17L':[WPT.SIMOK,WPT.DABIT,WPT.UGOLA,WPT.EL382,WPT.TEPOK,WPT.EL273,WPT.ANKES],

  // ── ASIMO 5C: ASIMO→EL790→VULBI→EL570→MORPA→UGOLA→EL382→TEPOK→EL273→ANKES ──
  'ASIMO5C_17L':[WPT.ASIMO,WPT.EL790,WPT.VULBI,WPT.EL570,WPT.MORPA,WPT.UGOLA,WPT.EL382,WPT.TEPOK,WPT.EL273,WPT.ANKES],

  // ── UMKAL 7B: UMKAL→RIBLA→UGOLA→EL382→TEPOK→EL273→ANKES ──
  'UMKAL7B_17L':[WPT.UMKAL,WPT.RIBLA,WPT.UGOLA,WPT.EL382,WPT.TEPOK,WPT.EL273,WPT.ANKES],

  // ── EROLO 4B: EROLO→KADAK→LOBOX≥10000→VISEK≥7000 ──
  'EROLO4B_17L':[WPT.EROLO,WPT.KADAK,_w('LOBOX',10000),_w('VISEK',7000)],
};
// ── SIDs reales SCEL — AIP Chile DGAC (cartas SID 1–14) ──
// Convención: primer punto = THR de la pista; luego la secuencia de la carta.
// 17R: R177 PDH · 17L: R177 AMB · 35L/R: R357 PDH/AMB.
const RWY_AXIS={ // THR y rumbo de eje de pista (eje prolongado)
  '17R':{x:THR17R_X,y:THR17R_Y,hdg:177},
  '17L':{x:THR17L_X,y:THR17L_Y,hdg:177},
  '35L':{x:THR35L_X,y:THR35L_Y,hdg:357},
  '35R':{x:THR35R_X,y:THR35R_Y,hdg:357},
};
/** Viraje a FL130 sobre el radial R177 — SID 1 NEBEG 7A / ALBAL 7A.
 *  La carta publica «ascenso en R177 PDH/AMB hasta FL130, posterior viraje
 *  izquierda directo a YESOS/SUPRA INT». El viraje lo dispara el NIVEL (`altTurn`):
 *  la aeronave mantiene 177° hasta alcanzar FL130, igual que en la carta.
 *  El marcador (solo dibujo/label) se sitúa a 28.4 NM del THR, que es donde la
 *  flota del simulador (B738/A320, ≈400 FT/NM) alcanza FL130. A la razón mínima
 *  publicada (350 FT/NM desde 1555 ft) FL130 cae a 32.7 NM: el antiguo
 *  `_ax(roc,13000)` ponía ahí el marcador y el viraje a ~100° hacia el NE se veía
 *  como una «reversa»; el avión vira antes (por nivel) y quedaba despegado de la
 *  línea dibujada. Con 28.4 NM la línea y el vuelo coinciden. */
const FL130_17R={x:0.579,y:-27.026,alt:0,altTurn:13000,axisHdg:177,name:'FL130'};
const FL130_17L={x:1.430,y:-27.273,alt:0,altTurn:13000,axisHdg:177,name:'FL130'};
// Interceptores sobre el radial 190 del VOR AMB, posteriores a GENPO/ESKUL.
// El eje 177 se abandona con viraje a la derecha y luego se sigue el radial
// hasta ETEMI, antes de continuar a ANGOD.
const RAD190_INT_17R={x:-2.547,y:-16.303,alt:0,name:'R190 INT'};
const RAD190_INT_17L={x:-2.547,y:-16.303,alt:0,name:'R190 INT'};
const ETEMI_R190=Object.assign({},WPT.ETEMI,{axisHdg:191,name:'ETEMI'});
/** Punto de viraje EN EJE DE PISTA (AIP SCEL SID 1–14).
 *  La aeronave asciende por el eje de pista (TR177°/TR357°) y NO inicia el viraje
 *  hacia el punto siguiente hasta alcanzar `altTurn` pies — p.ej. «Ascenso en TR177°
 *  hasta 4000FT, viraje derecha directo a LOLAT». La distancia del marcador se
 *  calcula con la razón de ascenso mínima publicada, para que el viraje sea
 *  también correcto en planta. `altTurn` + `axisHdg` → viraje por nivel. */
function _ax(rwy,roc,altTurn){
  const r=RWY_AXIS[rwy];if(!r)throw new Error('pista inválida '+rwy);
  const dist=Math.max(2.5,(altTurn-ARP_ELEV)/roc);
  const h=r.hdg*Math.PI/180; // inline: d2r se declara despues (TDZ en carga de SIDS)
  return {x:r.x+Math.sin(h)*dist,y:r.y+Math.cos(h)*dist,alt:0,
          altTurn:altTurn,axisHdg:r.hdg,dist:dist};
}
/** THR de pista como primer punto de la SID (con su rumbo de eje). */
function thr(rwy){
  const r=RWY_AXIS[rwy];if(!r)throw new Error('pista inválida '+rwy);
  return {x:r.x,y:r.y,alt:0,axisHdg:r.hdg,rwy:rwy};
}
/** Clone de waypoint con ventana de nivel de la SID (no muta WPT compartido con STARs). */
function _sw(name,min,max){
  const w=WPT[name];if(!w)throw new Error('fix desconocido '+name);
  const o=Object.assign({},w);
  // El clon conserva el NOMBRE del fix: la visualización de ruta (ROUTE) y los
  // popups lo resuelven por identidad contra WPT, y un clon nunca coincide.
  // Sin esto las salidas se dibujaban sin rótulos (no se ve la ruta fix-to-fix).
  o.name=name;
  if(min!=null)o.altMin=min;
  if(max!=null)o.altMax=max;
  return o;
}
/** Primer punto alcanzado EN EJE DE PISTA (viraje sobre el punto, no antes).
 *  «Ascenso en TR177° hasta EL019», «R177 AMB VOR hasta LINER INT»,
 *  «Ascenso en R357 PDH/AMB VOR hasta TEMUS/PUMAR». El clon lleva `axisHdg`,
 *  por lo que la aeronave mantiene el rumbo de eje hasta sobrepasar el fix. */
function _ap(rwy,name,min,max){
  const o=_sw(name,min,max);
  o.axisHdg=RWY_AXIS[rwy].hdg;
  return o;
}
/** MNM Razón ASC (FT/NM) por SID — nota «MNM Razón ASC» de cada carta (pies donde cesa). */
const SID_ROC={
  NEBEG7A:{roc:350,til:13000}, ALBAL7A:{roc:350,til:13000}, ANGOD8B:{roc:310,til:10000},
  LINER5A:{roc:300,til:9000},  GELUS6A:{roc:310,til:9000},  SABLA8:{roc:310,til:9000},
  DOMINGO6:{roc:310,til:4000}, VENTANAS6:{roc:310,til:4000},DONTI6A:{roc:310,til:4000},
  TABON6A:{roc:310,til:4000},
  TENUT5:{roc:330,til:10000}, GUVOL5C:{roc:331,til:25000},SANTIAGO5:{roc:330,til:11000},
  GELUS5B:{roc:350,til:9000},  GELUS3C:{roc:450,til:11000},
  DILOK7B:{roc:445,til:7500},  DILOK5A:{roc:370,til:18000},
  GUVOL6B:{roc:445,til:7500},  GUVOL4A:{roc:370,til:18000},
  DONTI5B:{roc:445,til:7500},
  NEBEG7C:{roc:350,til:23000}, NEBEG5D:{roc:400,til:19000},
  ALBAL7C:{roc:320,til:16000}, ALBAL5D:{roc:400,til:9000}, // SID10 AMDT102: 320 FT/NM TIL FL160 · 400 TIL 9000'
  LINER6C:{roc:310,til:11000}, LINER5D:{roc:450,til:11000},
  ANGOD6C:{roc:310,til:10000},
  DONTI1R:{roc:370,til:5500}, DILOK1R:{roc:370,til:5500},GUVOL1R:{roc:370,til:5500},
  DOMINGO1R:{roc:370,til:5500},GELUS1R:{roc:370,til:5500},VENTANAS1R:{roc:370,til:5500},
  DONTI1L:{roc:330,til:5500}, DILOK1L:{roc:330,til:5500}, GUVOL1L:{roc:330,til:5500},
  DOMINGO1L:{roc:330,til:5500},GELUS1L:{roc:330,til:5500},VENTANAS1L:{roc:330,til:5500},
};
// ════════════════════════════════════════════════════
//  NIVEL AUTORIZADO DE ASCENSO POR SALIDA (SID)
//  Configuración del usuario (2026-10-07):
//    DONTI, DILOK, VTN (VENTANAS), DGO (DOMINGO), SABLA8, TENUT5 → FL280
//    LINER, ANGOD, GELUS, GUVOL, NEBEG, ALBAL, TABON6A, SANTIAGO5 → FL270
//  Todas las SID tienen nivel autorizado configurado (39 SIDs).
// ════════════════════════════════════════════════════
const SID_AUTH_LVL={
  // ── FL280 ──
  DONTI6A:28000,DONTI5B:28000,DONTI1R:28000,DONTI1L:28000,
  DILOK7B:28000,DILOK5A:28000,DILOK1R:28000,DILOK1L:28000,
  VENTANAS6:28000,VENTANAS1R:28000,VENTANAS1L:28000, // → VTN
  DOMINGO6:28000,DOMINGO1R:28000,DOMINGO1L:28000,     // → DGO
  SABLA8:28000,TENUT5:28000,
  // ── FL270 ──
  LINER5A:27000,LINER6C:27000,LINER5D:27000,
  ANGOD8B:27000,ANGOD6C:27000,
  GELUS6A:27000,GELUS5B:27000,GELUS3C:27000,GELUS1R:27000,GELUS1L:27000,
  GUVOL5C:27000,GUVOL6B:27000,GUVOL4A:27000,GUVOL1R:27000,GUVOL1L:27000,
  NEBEG7A:27000,NEBEG7C:27000,NEBEG5D:27000,
  ALBAL7A:27000,ALBAL7C:27000,ALBAL5D:27000,
  TABON6A:27000,SANTIAGO5:27000
};
const SIDS={
  // ═══ SID1 — RWY 17R/L: NEBEG 7A / ALBAL 7A / ANGOD 8B ═══
  // «Climb via R177 PDH/AMB VOR until FL130, then left turn direct to <termino> INT»
  // GENPO (D10 PDH) y ESKUL (D10 AMB) son las fijaciones D10 de la radial: la salida
  // las sobrepasa SIN virar (4000'-9000' NO se publica para estas dos SID; esa ventana
  // es de LINER/GELUS/SABLA/DOMINGO/TABON) y continúa por R177 hasta FL130.
  // FL130_17R/17L (cruce R177 × A-307) → viraje izquierda directo a YESOS / SUPRA.
  // YESOS: mínimo de cruce FL210 o superior; NEBEG: FL230 o superior.
  // Tras FL130 se abandona el eje R177 y se procede directo a YESOS y luego NEBEG.
  'NEBEG7A_17R':[thr('17R'),_ap('17R','GENPO'),_sw('EL250',10000),_sw('YESOS',21000),_sw('NEBEG',23000)],
  'NEBEG7A_17L':[thr('17L'),_ap('17L','ESKUL'),_sw('EL250',10000),_sw('YESOS',21000),_sw('NEBEG',23000)],
  'ALBAL7A_17R':[thr('17R'),_ap('17R','GENPO'),_sw('EL250',10000),_sw('SUPRA',16500),_sw('ALBAL',21000)],
  'ALBAL7A_17L':[thr('17L'),_ap('17L','ESKUL'),_sw('EL250',10000),_sw('SUPRA',16500),_sw('ALBAL',21000)],
  // ANGOD 8B: GENPO/ESKUL → viraje derecha a radial 190 AMB → ETEMI → ANGOD.
  'ANGOD8B_17R':[thr('17R'),_ap('17R','GENPO'),RAD190_INT_17R,ETEMI_R190,_sw('ANGOD',20000)],
  'ANGOD8B_17L':[thr('17L'),_ap('17L','ESKUL'),RAD190_INT_17L,ETEMI_R190,_sw('ANGOD',20000)],

  // ═══ SID2 — RWY 17R/L: LINER 5A / GELUS 6A / SABLA 8 ═══
  // 310 FT/NM TIL VAGOS/DESIT · SABLA8/GELUS6A 210 FT/NM TO 6000' · LINER5A 300 FT/NM
  // VAGOS/DESIT entre 4000' y 9000' · LINER FL110
  'LINER5A_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('LINER',11000)],
  'LINER5A_17L':[thr('17L'),_ap('17L','LINER',11000)],
  'GELUS6A_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('KIDUG',7500,10000),_sw('GELUS',10000)],
  'GELUS6A_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('KIDUG',7500,10000),_sw('GELUS',10000)],
  'SABLA8_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('ARSEV',8000),_sw('SABLA',10000)],
  'SABLA8_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('ARSEV',8000),_sw('SABLA',10000)],

  // ═══ SID3 — RWY 17R/L: DOMINGO 6 / VENTANAS 6 / DONTI 6A / TABON 6A ═══
  // 310 FT/NM TIL 4000' · 210 FT/NM FM 4000' TO 6000' · KIDUG 7500'-10000' (solo DOMINGO6) · VAGOS/DESIT 4000'-9000'
  'DOMINGO6_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('KIDUG',7500,10000),_sw('DGO',9000)],
  'DOMINGO6_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('KIDUG',7500,10000),_sw('DGO',9000)],
  'VENTANAS6_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('KIDUG',7500,10000),_sw('VTN',8000)],
  'VENTANAS6_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('KIDUG',7500,10000),_sw('VTN',8000)],
  'DONTI6A_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),WPT.D26VTN,_sw('DONTI',24000)],
  'DONTI6A_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),WPT.D26VTN,_sw('DONTI',24000)],
  'TABON6A_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('KIDUG',7500,10000),WPT.TABON],
  'TABON6A_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('KIDUG',7500,10000),WPT.TABON],
  // Carta SID3 (verificada 2026-10-26 contra AIP): VENTANAS 6 = 'viraje derecha para interceptar
  // R157 (TR337) VTN directo VTN'. KIDUG cae sobre R157 VTN (158 grados) y sobre R196 TBN (198),
  // de modo que el dogleg VAGOS/DESIT -> KIDUG -> VTN reproduce el intercept publicado.
  // DONTI 6A: 'R157 VTN hasta D26 VTN, viraje derecha R026 DGO hasta DONTI' -> WPT.D26VTN.
  // TABON 6A: 'viraje derecha para interceptar R196 (TR016) TBN directo TBN'; KIDUG esta
  // tambien sobre R196 TBN y sirve de punto de intercepcion del radial.


  // ═══ SID4 — RWY 35L/R: TENUT 5 / GUVOL 5C / SANTIAGO 5 ═══
  // TEMUS/PUMAR (D22 PDH / D8S TBN) entre 8000' y FL140
  // TENUT5: TBN(TABON) 10000'-FL140 · OLMUE 10000'-FL170
  // GUVOL5C: TBN 10000'-FL140 · PABEK FL130-FL170
  // SANTIAGO5: D22 AMB FL110-FL140 · AMB ≥FL110
  'TENUT5_35L':[thr('35L'),_ap('35L','TEMUS',8000,14000),_sw('TABON',10000,14000),_sw('OLMUE',10000,17000),WPT.TENUT],
  'TENUT5_35R':[thr('35R'),_ap('35R','PUMAR',8000,14000),_sw('TABON',10000,14000),_sw('OLMUE',10000,17000),WPT.TENUT],
  'GUVOL5C_35L':[thr('35L'),_ap('35L','TEMUS',8000,14000),_sw('TABON',10000,14000),_sw('PABEK',13000,17000),_sw('GUVOL',25000)],
  'GUVOL5C_35R':[thr('35R'),_ap('35R','PUMAR',8000,14000),_sw('TABON',10000,14000),_sw('PABEK',13000,17000),_sw('GUVOL',25000)],
  'SANTIAGO5_35L':[thr('35L'),_ap('35L','TEMUS',8000,14000),_sw('D22AMB',11000,14000),_sw('AMB',11000)],
  'SANTIAGO5_35R':[thr('35R'),_ap('35R','PUMAR',8000,14000),_sw('D22AMB',11000,14000),_sw('AMB',11000)],

  // ═══ SID5 RNAV — RWY 17R/L y 35L/R: GELUS 5B / GELUS 3C ═══
  // «Climb on TR177° until 4000 FT, turn right direct to LOLAT» · 350 FT/NM TIL 9000'
  // «Climb on TR357° to 5000 FT right turn direct to PARKE» · 450 FT/NM TIL FL110
  'GELUS5B_17R':[thr('17R'),_ax('17R',350,4000),_sw('LOLAT',6500,9000),_sw('GELUS',10000)],
  'GELUS5B_17L':[thr('17L'),_ax('17L',350,4000),_sw('LOLAT',6500,9000),_sw('GELUS',10000)],
  'GELUS3C_35L':[thr('35L'),_ax('35L',450,5000),_sw('PARKE',11000),_sw('GENPO',13000),_sw('GELUS',15000)],
  'GELUS3C_35R':[thr('35R'),_ax('35R',450,5000),_sw('PARKE',11000),_sw('GENPO',13000),_sw('GELUS',15000)],

  // ═══ SID6 RNAV — RWY 17R/L y 35L/R: DILOK 7B / DILOK 5A ═══
  // 7B: TR177° hasta 4000 FT → SEKSU 7500'-9000' · TEPOK FL115 · TEMUS FL150 · TINGO FL180 · EL680/DILOK FL210
  // 5A: TR357° hasta ISOVA(≥3600')/ATTES(≥3200') · TINGO FL120 · EL680 FL170 · DILOK FL210
  'DILOK7B_17R':[thr('17R'),_ax('17R',445,4000),_sw('SEKSU',7500,9000),_sw('TEPOK',11500),_sw('TEMUS',15000),_sw('TINGO',18000),_sw('EL680',21000),_sw('DILOK',21000)],
  'DILOK7B_17L':[thr('17L'),_ax('17L',445,4000),_sw('SEKSU',7500,9000),_sw('TEPOK',11500),_sw('TEMUS',15000),_sw('TINGO',18000),_sw('EL680',21000),_sw('DILOK',21000)],
  'DILOK5A_35L':[thr('35L'),_ap('35L','ISOVA',3600),_sw('TINGO',12000),_sw('EL680',17000),_sw('DILOK',21000)],
  'DILOK5A_35R':[thr('35R'),_ap('35R','ATTES',3200),_sw('TINGO',12000),_sw('EL680',17000),_sw('DILOK',21000)],

  // ═══ SID7 RNAV — RWY 17R/L y 35L/R: GUVOL 6B / GUVOL 4A ═══
  'GUVOL6B_17R':[thr('17R'),_ax('17R',445,4000),_sw('SEKSU',7500,9000),_sw('TEPOK',11500),_sw('TEMUS',15000),_sw('TINGO',18000),_sw('EL680',21000),_sw('GUVOL',25000)],
  'GUVOL6B_17L':[thr('17L'),_ax('17L',445,4000),_sw('SEKSU',7500,9000),_sw('TEPOK',11500),_sw('TEMUS',15000),_sw('TINGO',18000),_sw('EL680',21000),_sw('GUVOL',25000)],
  'GUVOL4A_35L':[thr('35L'),_ap('35L','ISOVA',3600),_sw('TINGO',12000),_sw('EL680',17000),_sw('GUVOL',25000)],
  'GUVOL4A_35R':[thr('35R'),_ap('35R','ATTES',3200),_sw('TINGO',12000),_sw('EL680',17000),_sw('GUVOL',25000)],

  // ═══ SID8 RNAV — RWY 17R/L: DONTI 5B ═══
  // «Climb on TR177° to 4000 FT right turn direct to SEKSU» · SEKSU 7500'-9000' · EL370 ≥FL110 · DONTI ≥FL130
  'DONTI5B_17R':[thr('17R'),_ax('17R',445,4000),_sw('SEKSU',9500),_sw('EL370',11000),_sw('DONTI',24000)],
  'DONTI5B_17L':[thr('17L'),_ax('17L',445,4000),_sw('SEKSU',9500),_sw('EL370',11000),_sw('DONTI',24000)],

  // ═══ SID9 RNAV — RWY 17R/L y 35L/R: NEBEG 7C / NEBEG 5D ═══
  // Carta SID 9 (texto de usuario, 2026-10-22 — verifica carta AIP Chile):
  //  7C: «Ascenso en TR176° hasta DESIT o VAGOS, según corresponda, continuar
  //       directo hacia EL250, posterior viraje izquierda continuar en TR087°
  //       hacia EL400-EL500-NEBEG para interceptar AWY» (TAKE-OFF: Climb on
  //       TR176º to DESIT or VAGOS... continue on TR087° to intercept AWY).
  //       MNM Razón ASC: 350 FT/NM TIL FL230 (SID_ROC).
  //  5D: «Ascenso en TR357° hasta 5000FT viraje derecha directo PARKE, continuar
  //       en TR153° hasta EL400 y luego viraje izquierda TR087° hacia
  //       EL500-NEBEG para interceptar AWY» (TAKE-OFF: Climb on TR357º to 5000FT
  //       right turn direct to PARKE, continue on TR153° until EL400, then turn
  //       left TR087° to EL500-NEBEG to intercept AWY).
  //       MNM Razón ASC: 400 FT/NM TIL FL190 (SID_ROC).
  // Geometría verificada (coords del simulador, grados true): eje 7C 177.1°/177.4°
  // (TR176°M=177,07°T) · EL250→EL400→EL500→NEBEG 88.0/87.9/87.7° (TR087°) ·
  // PARKE→EL400 154.2° (TR153°M≈154,4°T) · eje 5D 357°.
  // 7C: DESIT/VAGOS 4000'-9000' · EL250 10000' · EL400 FL135 · EL500 FL170 · NEBEG FL230
  // 5D: TR357° hasta 5000 FT → PARKE 8000' · EL400 FL170 · EL500 FL190
  'NEBEG7C_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('EL250',10000),_sw('EL400',13500),_sw('EL500',17000),_sw('NEBEG',23000)],
  'NEBEG7C_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('EL250',10000),_sw('EL400',13500),_sw('EL500',17000),_sw('NEBEG',23000)],
  'NEBEG5D_35L':[thr('35L'),_ax('35L',400,5000),_sw('PARKE',8000),_sw('EL400',17000),_sw('EL500',19000),WPT.NEBEG],
  'NEBEG5D_35R':[thr('35R'),_ax('35R',400,5000),_sw('PARKE',8000),_sw('EL400',17000),_sw('EL500',19000),WPT.NEBEG],

  // ═══ SID10 RNAV — RWY 17R/L y 35L/R: ALBAL 7C / ALBAL 5D ═══
  // Carta SID 10 (AMDT 102, 14 MAY 2026):
  //  7C: «Ascenso en TR176°M (177,07°T) hasta DESIT o VAGOS, según corresponda,
  //       continuar hacia EL250, posterior viraje izquierda hacia EL401-ALBAL
  //       para interceptar AWY». DIST desde ARP: 17L DESIT 7,59 · EL250 17,41 ·
  //       ALBAL 36,64 NM (17R: VAGOS 7,51 · 17,78 · 36,64). MNM Razón ASC: 320 FT/NM TIL FL160.
  //  5D: «Ascenso en TR357°M (357,44°T) hasta 5000FT, viraje derecha directo a
  //       PARKE, luego continuar hacia EL401-ALBAL para interceptar AWY».
  //       MNM Razón ASC: 400 FT/NM TIL 9000'. PATH: CA(5000FT) · DF PARKE · TF EL401 · TF ALBAL.
  // 7C: DESIT/VAGOS 4000'-9000' · EL250 10000' · EL401 FL140 · ALBAL FL210
  // 5D: TR357° hasta 5000 FT → PARKE 8000' · EL401 FL140 · ALBAL FL210
  'ALBAL7C_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('EL250',10000),_sw('EL401',14000),_sw('SUPRA',16500),_sw('ALBAL',21000)],
  'ALBAL7C_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('EL250',10000),_sw('EL401',14000),_sw('SUPRA',16500),_sw('ALBAL',21000)],
  'ALBAL5D_35L':[thr('35L'),_ax('35L',400,5000),_sw('PARKE',8000),_sw('EL401',14000),_sw('ALBAL',21000)],
  'ALBAL5D_35R':[thr('35R'),_ax('35R',400,5000),_sw('PARKE',8000),_sw('EL401',14000),_sw('ALBAL',21000)],

  // ═══ SID11 RNAV — RWY 17R/L y 35L/R: LINER 6C / LINER 5D ═══
  // 6C: DESIT/VAGOS 4000'-9000' · LINER FL110
  // 5D: TR357° hasta 5000 FT → PARKE FL110 · EL403 FL130 · LINER FL150
  'LINER6C_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('LINER',11000)],
  'LINER6C_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('LINER',11000)],
  'LINER5D_35L':[thr('35L'),_ax('35L',450,5000),_sw('PARKE',11000),_sw('EL403',13000),_sw('LINER',15000)],
  'LINER5D_35R':[thr('35R'),_ax('35R',450,5000),_sw('PARKE',11000),_sw('EL403',13000),_sw('LINER',15000)],

  // ═══ SID12 RNAV — RWY 17R/L: ANGOD 6C ═══
  // «Climb on TR176° to VAGOS-GENPO, then turn right TR194° to ANGOD» · 310 FT/NM TIL ANGOD
  'ANGOD6C_17R':[thr('17R'),_ap('17R','VAGOS',4000,9000),_sw('GENPO',9000),_sw('ANGOD',20000)],
  'ANGOD6C_17L':[thr('17L'),_ap('17L','DESIT',4000,9000),_sw('GENPO',9000),_sw('ANGOD',20000)],

  // ═══ SID13 RNP RWY 17R — DONTI/DILOK/GUVOL/DOMINGO/GELUS/VENTANAS 1R ═══
  // 370 FT/NM TIL 5500' · TR177° → EL019(≥2200') → TR187° → EL034(≥2700') → EL080(≥4000')
  'DONTI1R_17R':[thr('17R'),_ap('17R','EL019',2200),_sw('EL034',2700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('EL370',9000),_sw('DONTI',13000)],
  'DILOK1R_17R':[thr('17R'),_ap('17R','EL019',2200),_sw('EL034',2700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('EL299',10000),_sw('TEMUS',14000),_sw('TINGO',18000),_sw('EL680',21000),_sw('DILOK',21000)],
  'GUVOL1R_17R':[thr('17R'),_ap('17R','EL019',2200),_sw('EL034',2700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('EL299',10000),_sw('TEMUS',14000),_sw('TINGO',18000),_sw('EL680',21000),_sw('GUVOL',25000)],
  'DOMINGO1R_17R':[thr('17R'),_ap('17R','EL019',2200),_sw('EL034',2700),_sw('EL080',4000),_sw('EL091',4700),_sw('LOLAT',5500,9000),_sw('ARSEV',7000),_sw('DGO',7000)],
  'GELUS1R_17R':[thr('17R'),_ap('17R','EL019',2200),_sw('EL034',2700),_sw('EL080',4000),_sw('EL091',4700),_sw('LOLAT',5500,9000),_sw('GELUS',10000)],
  'VENTANAS1R_17R':[thr('17R'),_ap('17R','EL019',2200),_sw('EL034',2700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('VTN',8000)],

  // ═══ SID14 RNP RWY 17L — DONTI/DILOK/GUVOL/DOMINGO/GELUS/VENTANAS 1L ═══
  // 330 FT/NM TIL 5500' · TR177° → EL021(≥2200') · EL070(≥3700') · EL080(≥4000')
  'DONTI1L_17L':[thr('17L'),_ap('17L','EL021',2200),_sw('EL070',3700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('EL370',9000),_sw('DONTI',13000)],
  'DILOK1L_17L':[thr('17L'),_ap('17L','EL021',2200),_sw('EL070',3700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('TEPOK',10000),_sw('TEMUS',14000),_sw('TINGO',18000),_sw('EL680',21000),_sw('DILOK',21000)],
  'GUVOL1L_17L':[thr('17L'),_ap('17L','EL021',2200),_sw('EL070',3700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('TEPOK',10000),_sw('TEMUS',14000),_sw('TINGO',18000),_sw('EL680',21000),_sw('GUVOL',25000)],
  'DOMINGO1L_17L':[thr('17L'),_ap('17L','EL021',2200),_sw('EL080',4000),_sw('LOLAT',5500,9000),_sw('ARSEV',7000),_sw('DGO',7000)],
  'GELUS1L_17L':[thr('17L'),_ap('17L','EL021',2200),_sw('EL080',4000),_sw('LOLAT',5500,9000),_sw('GELUS',10000)],
  'VENTANAS1L_17L':[thr('17L'),_ap('17L','EL021',2200),_sw('EL070',3700),_sw('EL080',4000),_sw('EL106',5500,9000),_sw('EL131',6000),_sw('EL177',7000),_sw('VTN',8000)],
};

// ════════════════════════════════════════════════════
//  OFFLINE DATA — Parte B: STARs (requiere STARS declarado)
//  Repuebla STARS con los puntos editados (FIX,ALT,SPDMIN,SPDMAX)
//  y STAR_ENTRY_ALT con el nivel de entrada de cada STAR.
//  AHORA se aplica en el callback asíncrono de la Parte A (fetch con
//  timeout): un solo fetch de datos_offline.json, sin XHR síncrono que
//  pueda congelar la app si el servidor no responde.
// ════════════════════════════════════════════════════

// ════════════════════════════════════════════════════
//  AIRCRAFT TEMPLATES
// ════════════════════════════════════════════════════
const ARR_TEMPLATES=[
  {id:'LAN101',star:'SIMOK7B_17L',spd:260,alt:29000,acType:'A320',t:'14:00'},
  {id:'SKU220',star:'ASIMO7D_17L',spd:255,alt:31000,acType:'A321',t:'14:05'},
  {id:'TAM330',star:'UMKAL7C_17L',spd:250,alt:24000,acType:'A319',t:'14:10'},
  {id:'IBE345',star:'EROLO8A_17L',spd:250,alt:29000,acType:'A330',t:'14:15'},
  {id:'UAE871',star:'SUKSA2A_17L',spd:265,alt:29000,acType:'B777',t:'14:20'},
  {id:'QTR401',star:'SABLA5A_17L',spd:250,alt:10000,acType:'B787',t:'14:25'},
  {id:'AMX501',star:'VTN1D_17L',spd:245,alt:9500,acType:'B737',t:'14:30'},
];
const DEP_TEMPLATES=[
  {id:'LAN202',sid:'GELUS5B_17L',spd:180,alt:3000,acType:'A320'},
  {id:'SKU314',sid:'DILOK7B_17L',spd:180,alt:3000,acType:'A321'},
  {id:'TAM416',sid:'GUVOL6B_17L',spd:180,alt:3000,acType:'A319'},
  {id:'JOY501',sid:'DONTI5B_17L',spd:180,alt:3000,acType:'B737'},
  {id:'ETH606',sid:'NEBEG7C_17L',spd:180,alt:3000,acType:'B789'},
  {id:'KAL708',sid:'GUVOL5C_35L',spd:180,alt:3000,acType:'A333'},
  {id:'ACA810',sid:'DILOK5A_35R',spd:180,alt:3000,acType:'B762'},
  {id:'SIA912',sid:'TENUT5_35L',spd:180,alt:3000,acType:'A359'},
];

// ── Auto-departure pool (1 cada 2 min · RWY 17R) ──────
// Rota TODAS las SIDs reales de la 17R (AIP Chile, cartas SID 1–14).
// 24 bases ICAO únicas → ids únicos por ciclo (LAN200…HAL200, LAN201…).
const AUTO_DEP=[
  {base:'LAN',sid:'NEBEG7A_17R',spd:180,alt:3000,acType:'A320'},
  {base:'SKU',sid:'ALBAL7A_17R',spd:180,alt:3000,acType:'A321'},
  {base:'TAM',sid:'ANGOD8B_17R',spd:180,alt:3000,acType:'A319'},
  {base:'IBE',sid:'LINER5A_17R',spd:180,alt:3000,acType:'A330'},
  {base:'AVA',sid:'SABLA8_17R',spd:180,alt:3000,acType:'A320'},
  {base:'DLH',sid:'DOMINGO6_17R',spd:180,alt:3000,acType:'A350'},
  {base:'AFR',sid:'VENTANAS6_17R',spd:180,alt:3000,acType:'A330'},
  {base:'KLM',sid:'DONTI6A_17R',spd:180,alt:3000,acType:'B777'},
  {base:'QTR',sid:'TABON6A_17R',spd:180,alt:3000,acType:'B787'},
  {base:'UAE',sid:'GELUS5B_17R',spd:180,alt:3000,acType:'A380'},
  {base:'AMX',sid:'DILOK7B_17R',spd:180,alt:3000,acType:'B737'},
  {base:'AAL',sid:'GUVOL6B_17R',spd:180,alt:3000,acType:'B738'},
  {base:'UAL',sid:'DONTI5B_17R',spd:180,alt:3000,acType:'B739'},
  {base:'DAL',sid:'NEBEG7C_17R',spd:180,alt:3000,acType:'A321'},
  {base:'BAW',sid:'ALBAL7C_17R',spd:180,alt:3000,acType:'B788'},
  {base:'SIA',sid:'ANGOD6C_17R',spd:180,alt:3000,acType:'B77W'},
  {base:'ETH',sid:'DONTI1R_17R',spd:180,alt:3000,acType:'B788'},
  {base:'KAL',sid:'DILOK1R_17R',spd:180,alt:3000,acType:'B789'},
  {base:'ACA',sid:'GUVOL1R_17R',spd:180,alt:3000,acType:'A333'},
  {base:'ANA',sid:'DOMINGO1R_17R',spd:180,alt:3000,acType:'B788'},
  {base:'CES',sid:'GELUS1R_17R',spd:180,alt:3000,acType:'A359'},
  {base:'HAL',sid:'VENTANAS1R_17R',spd:180,alt:3000,acType:'A332'},
];
let autoDepSeq=0, autoDepTimer=null;

// ── AUTO DEP: pistas de despegue ──────────────────────────────
// Las salidas salen SIEMPRE de una sola pista (no hay operacion simultanea de
// ambas pistas) y con el mismo intervalo: 1 despegue cada 2 minutos.
//   '17R' | '17L' | '35L' | '35R'  → siempre esa pista
const AUTO_DEP_BASES=AUTO_DEP.map(t=>t.base);      // 22 bases ICAO únicas
const AUTO_DEP_AC=['A320','A321','A319','B738','B789','A333','B77W','A359'];
const AUTO_DEP_MS=120000;                          // 1 cada 2 min
// Anti-ráfaga: nunca dos despegues con menos de 10 s de diferencia. La cadena de
// `setTimeout` de abajo ya garantiza un solo temporalero vivo; este piso cubre
// además los reinicios (cambio de pista) y las entregas agrupadas del navegador.
const AUTO_DEP_MIN_GAP_MS=10000;
let _depLastAt=0;      // marca del último despegue real (anclaje)
let _depStopped=true;  // el Auto DEP está parado
let _depWatchdog=null; // vigilante de respaldo
let autoDepRwyMode='17R';
/** SIDs de una pista, en el orden en que las publica el AIP (SID1 → SID14). */
function autoDepSids(rwy){
  return Object.keys(SIDS).filter(k=>k.endsWith('_'+rwy));
}
/** Pool de salidas de una pista: 17R usa el pool validado (AUTO_DEP), el resto
 *  se genera con las mismas bases ICAO y los mismos intervalos de performance. */
function autoDepPool(rwy){
  if(rwy==='17R')return AUTO_DEP;
  const sids=autoDepSids(rwy);
  return sids.map((sid,i)=>({
    base:AUTO_DEP_BASES[i%AUTO_DEP_BASES.length],
    sid:sid, spd:180, alt:3000,
    acType:AUTO_DEP_AC[i%AUTO_DEP_AC.length]
  }));
}
/** Serial monotónico por base ICAO: garantiza ids únicos aunque se repita la
 *  base en el mismo ciclo (cada pista usa las mismas 22 bases ICAO). */
const autoDepSerial={};
function nextDepId(base){
  autoDepSerial[base]=(autoDepSerial[base]==null?199:autoDepSerial[base])+1;
  return base+autoDepSerial[base];
}
/** Pista del próximo despegue según el modo elegido. */
function autoDepRunway(){
  return autoDepRwyMode;
}

// ════════════════════════════════════════════════════
//  WAYPOINT NAVIGATION
// ════════════════════════════════════════════════════
/** Nivel de aparición mínimo según STAR (pies).
 *  UMKAL7C → FL240 mínimo · EROLO8A/SIMOK7B/SUKSA2A → FL290 mínimo ·
 *  ASIMO7D → FL310 (cruzando para FL250) · resto → nivel del XML/escenario */
function starSpawnAlt(starKey,xmlAlt){
  const base=parseInt(xmlAlt)||0;
  const u=String(starKey||'').toUpperCase();
  if(STAR_ENTRY_ALT[u])return Math.max(STAR_ENTRY_ALT[u],base);
  if(u.startsWith('UMKAL7C'))return Math.max(24000,base);
  if(u.startsWith('EROLO8A')||u.startsWith('EROLO2D')||u.startsWith('SIMOK7B')||u.startsWith('SUKSA2A'))return Math.max(29000,base);
  if(u.startsWith('ASIMO7D'))return 31000;
  return base||15000;
}
/** Nivel autorizado de aparición según STAR (pies).
 *  ASIMO7D → FL250 (mínimo de cruce de ASIMO) · resto → nivel del XML/escenario */
function starCclAlt(starKey,xmlCcl){
  const base=parseInt(xmlCcl)||0;
  const u=String(starKey||'').toUpperCase();
  if(u.startsWith('ASIMO7D'))return 25000;
  return base;
}
function mkACwithRoute(tmpl,routeWpts,spawnBack){
  const start=routeWpts[0],next=routeWpts[1]||start;
  const dx=next.x-start.x,dy=next.y-start.y;
  const hdg=(Math.atan2(dx,dy)*180/Math.PI+360)%360;
  const role=tmpl.star?'arr':'dep';
  const alt0=role==='dep'?ARP_ELEV:starSpawnAlt(tmpl.star,tmpl.alt||15000);
  // Posición de aparición: 20 NM del fix de entrada (rumbo de entrada si está configurado)
  let sx=start.x,sy=start.y;
  let route=routeWpts;
  const entryCfg=tmpl.star?STAR_ENTRY[tmpl.star]:null;
  if(role==='arr'){
    if(entryCfg&&entryCfg.entryHdg&&entryCfg.spawnDist){
      // Spawn a spawnDist NM del fix en el rumbo de entrada (entryHdg)
      // La aeronave viene volando DESDE entryHdg hacia el fix
      const h=d2r(entryCfg.entryHdg);
      sx=start.x+Math.sin(h)*entryCfg.spawnDist;
      sy=start.y+Math.cos(h)*entryCfg.spawnDist;
      // Navegar primero hacia el fix de entrada, luego seguir la ruta
      route=[start].concat(routeWpts);
    } else {
      // Sin rumbo configurado: 20 NM antes del fix a lo largo de la ruta
      const back=spawnBack||20;
      const d0=Math.hypot(dx,dy)||1;
      sx=start.x-(dx/d0)*back;
      sy=start.y-(dy/d0)*back;
    }
  }
  const a=mkAC(tmpl.id,sx,sy,hdg,tmpl.spd||240,alt0,role);
  a.route=route;a.routeIdx=0;a.showRoute=false;
  a.starName=tmpl.star||tmpl.sid||'';
  a.acType=tmpl.acType||'B738';
  a.wtc=parseWtc(a.acType);
  a.perf=AC_PERF[a.acType]||AC_PERF._;
  a.vectored=false;
  // Altitude constraints
  if(role==='dep'){
    // Despegue SIEMPRE en rumbo de eje de pista (nunca viraje en el primer tercio)
    const mk=route.find(w=>w.axisHdg!=null);
    const axHdg=mk?mk.axisHdg:(Math.abs(((hdg-177+540)%360)-180)<=Math.abs(((hdg-357+540)%360)-180)?177:357);
    a.axisHdg=axHdg;a.hdg=axHdg;a.tHdg=axHdg;
    a.rwy=(start.rwy||'');
    // MNM Razón ASC de la carta (FT/NM) hasta el nivel indicado
    const base=String(tmpl.sid||'').replace(/_(17R|17L|35L|35R)$/,'');
    const rc=SID_ROC[base];
    if(rc){a.sidRoc=rc.roc;a.sidRocTil=rc.til;
      // Velocidad vertical inicial: la aeronave ya está en ascenso al entrar al
      // alcance del radar (despegó del umbral). Sin esto, vSpd=0 al spawn y la
      // inercia (TC 4 s) hace que llegue ~250-300 ft por debajo del punto de
      // viraje _ax calculado a razón constante.
      a.vSpd=rc.roc*Math.max(200,a.tSpd||250)/60;
    }
    // NEBEG7A y ALBAL7A: ascenso acelerado 2500 ft/min hasta cruzar FL130;
    // al alcanzar ese nivel la ruta puede continuar al punto NEBEG/ALBAL.
    if(base==='NEBEG7A'||base==='ALBAL7A'){
      a.sidHighRoc=2500;a.sidHighRocTil=13000;a.vSpd=2500;
    }
    // Departures: start at ARP elevation, climb to crossing altitudes
    if(start.alt&&start.alt>ARP_ELEV+200)a.tAlt=start.alt; else a.tAlt=ARP_ELEV+500;
    // NIVEL AUTORIZADO preacordado (FL280/FL270 según SID): se asigna desde el
    // despegue para que la etiqueta muestre el nivel autorizado (cfl/SA) y el
    // escenario quede configurado con los niveles preacordados. El ascenso real
    // respeta las restricciones de cruce (tAlt) y al completar la SID
    // updateRouteNav sube tAlt al nivel autorizado (_setTAlt sincroniza todo).
    const authLvl=sidAuthLvl(tmpl.sid)||sidCrossAlt(tmpl.sid);
    if(authLvl){a.cfl=Math.round(authLvl/100);a.assignedFL=a.cfl;a.selAlt=authLvl;a.authLvl=authLvl;}
  } else {
    if(start.alt)a.tAlt=start.alt;
    // ASIMO7D: mínimo de cruce de ASIMO = FL250
    if(String(tmpl.star||'').toUpperCase().startsWith('ASIMO7D')){
      a.tAlt=25000;
      a.cfl=250;a.assignedFL=250;a.selAlt=25000;
    }
    // Unión publicada EROLO2D -> RT17R: la STAR termina en VOVPO y sigue la
    // aproximación RNP T RWY 17R (tramo y guía final). EROLO2D es solo 17R:
    // no existe ruta EROLO2D a 17L. La ROUTE dibuja STAR2D + RT17R encadenadas.
    if(starApproachLink(tmpl.star)==='RT17R'){
      a.route=a.route.concat(rt17rRoute().slice(1));
      a.apprAuth={type:'ILS',rwy:'17R'};
      a.apprInterceptAlt=3000;
      a._rt17r=true;
    }
    // Nivel autorizado = nivel al que la aeronave desciende (tAlt), concordante con la etiqueta
    a.cfl=Math.round(a.tAlt/100);
    a.assignedFL=Math.round(a.tAlt/100);
    a.selAlt=a.tAlt; // FCU/SA concordante con el nivel autorizado
  }
  return a;
}
function updateRouteNav(a,sdt){
  if(!a.route||a.locMode||a.gsMode||a.vectored)return;
  const ni=a.routeIdx+1;if(ni>=a.route.length){
    // ── Aproximación autorizada: al llegar al punto de alineación → captura LOC ──
    if(a.apprAuth){
      const rwy=a.apprAuth.rwy;
      if(a.apprAuth.type==='VISUAL'){
        a.visualMode=true;a.tHdg=177;a.rodSel='max';
        a.lastCmd='VISUAL '+rwy;
        sysLog(a.id+' ⬇ APPR VISUAL '+rwy+': inicia tramo visual');
        return;
      }
      a.locRwy=rwy;a.locMode=true;a.gsMode=false;a._locRep=false;
      a.tSpd=Math.min(a.tSpd,180);
      // Altitud mínima de interceptación del localizador: 5000 ft.
      // Puede interceptar más alto (p. ej. 8000 ft en UGOLA) — la senda de
      // planeo lo deja a ~5000 ft en TEGEB/SEDPA.
       if(a.tAlt<(a.apprInterceptAlt||ILS_INTERCEPT_ALT))a.tAlt=(a.apprInterceptAlt||ILS_INTERCEPT_ALT);
      a.lastCmd='LOC '+rwy;
      sysLog(a.id+' ⬇ APPR '+a.apprAuth.type+': alineado → LOC '+rwy);
      readback(a,'estloc',rwy);
    }else if(a.role==='dep'){
      // ── Salida sin aproximación: al completar la SID continúa el ascenso
      //    hasta el NIVEL AUTORIZADO configurado (FL280/FL270 según SID).
      //    Solo si aún sigue la ruta (no vectoreado ni con instrucción ATC:
      //    updateRouteNav ya retornó antes en esos casos). ──
      const al=sidAuthLvl(a.starName);
      if(al&&a.tAlt<al)_setTAlt(a,al);
    }
    return;
  }
  const w=a.route[ni],dx=w.x-a.x,dy=w.y-a.y;
  const d=Math.hypot(dx,dy);a.tHdg=(Math.atan2(dx,dy)*180/Math.PI+360)%360;
  // Altitude constraints: departures climb TO, arrivals descend TO waypoint alt
  let adv;
  if(w.axisHdg!=null){
    // ── SID: el primer viraje NO ocurre antes del punto publicado ──
    //  · Con `altTurn`: ascenso por el EJE DE PISTA hasta el nivel de viraje
    //    («Ascenso en TR177° hasta 4000FT, viraje derecha directo a LOLAT»).
    //  · Sin `altTurn`: ascenso por el EJE DE PISTA hasta SOBREPASAR el punto
    //    («Ascenso en TR177° hasta EL019», «R177 AMB VOR hasta LINER INT»).
    // En ambos casos mantiene el rumbo de eje y NO vira antes de tiempo.
    a.tHdg=w.axisHdg;
    updateAltConstraint(a,w);
    adv=w.altTurn?(a.alt>=w.altTurn):routePointPassed(a,w,dx,dy,d);
  }else{
    updateAltConstraint(a,w);
    // IAF de aproximacion autorizado: no capturar LOC/GP a 1.2 NM del punto;
    // llegar practicamente sobre SEDPA/TEGEB/VUARI a la altitud publicada.
    adv=w.entryStrict?d<0.2:routePointPassed(a,w,dx,dy,d);
  }
  // SID 1 exige cruzar YESOS/NEBEG/ALBAL al minimo publicado; no avanzar
  // simplemente por haber pasado geometricamente el punto si aun esta bajo.
  if(adv&&a.role==='dep'&&/^(?:NEBEG7A|ALBAL7A|ALBAL7C)/i.test(a.starName||a.sid||'')&&w.altMin!=null&&a.alt<w.altMin)adv=false;
  if(adv){
    a.routeIdx++;
    _checkEntryReport(a); // auto-report entrada al área
    // ── Auto-start hold if this waypoint is the assigned hold fix ──
    if(a.hold && a.holdPhase==='tofix' && HOLD_PATTERNS[a.hold] && w===HOLD_PATTERNS[a.hold].fix){
      a.vectored=true;
      sysLog(a.id+' → INICIA ESPERA '+a.hold+' en el punto');
    }
    // ── Si el hold tiene viaWpt (PUMAR), transicionar al llegar allí ──
    if(a.hold && a.holdPhase==='tofix' && !a.vectored && HOLD_PATTERNS[a.hold]){
      const hp=HOLD_PATTERNS[a.hold];
      if(hp.viaWpt && w===hp.viaWpt){
        a.vectored=true;
        sysLog(a.id+' → TRANSICIÓN a espera '+a.hold+' desde PUMAR');
      }
    }
    const nn=a.route[a.routeIdx+1];
    if(nn){
      // Si el siguiente punto publica un eje/radial, interceptarlo con ese
      // rumbo; no volar directo al punto y perder el radial de salida.
      a.tHdg=nn.axisHdg!=null?nn.axisHdg:(Math.atan2(nn.x-a.x,nn.y-a.y)*180/Math.PI+360)%360;
      updateAltConstraint(a,nn);
      updateSpdConstraint(a,nn);
    }
  }
}
// Reafirma el tramo posterior a FL130 de las SID 7A. Desde FL130 el rumbo
// siempre apunta al siguiente fix publicado, sin quedar retenido en R177.
function enforceSid7AAfterFL130(a){
  if(a.role!=='dep'||a.routeIdx<2||a.routeIdx>=a.route.length-1)return;
  if(!/^(?:NEBEG7A|ALBAL7A)/i.test(a.starName||a.sid||''))return;
  const n=a.route[a.routeIdx+1];if(!n)return;
  a.tHdg=n.axisHdg!=null?n.axisHdg:norm(Math.atan2(n.x-a.x,n.y-a.y)*180/Math.PI);
  a.turnDir=null;
}
// Aproximacion visual autorizada por CFL 002/004 (17L/17R):
// intercepta la prolongacion de eje, sigue senda ~3° y aterriza cruzando
// el umbral a 1550 ft (elevacion de pista); luego desaparece del radar.
function updateVisualApproach(a){
  if(!a.visualMode||!a.apprAuth||a.landing||a.landed)return;
  const rwy=a.apprAuth.rwy;
  const d=ilsDistFor(a,rwy);
  const lat=ilsLatFor(a,rwy);
  const thr=(rwy==='17R')?{x:THR17R_X,y:THR17R_Y}:{x:THR17L_X,y:THR17L_Y};
  const THR_ALT=1550; // altitud objetivo al cruzar umbral 17L/17R
  a.rodSel='max';

  // ── Guiado lateral: interceptar eje de pista y mantener rumbo 177° ──
  if(d>15 || Math.abs(lat)>4){
    a.tHdg=Math.round(norm(Math.atan2(thr.x-a.x,thr.y-a.y)*180/Math.PI));
  }else if(Math.abs(lat)>0.25){
    const cut=Math.min(30, Math.abs(lat)*12);
    a.tHdg=Math.round(norm(177 + (lat>0 ? -cut : cut)));
  }else{
    a.tHdg=177;
  }

  // ── Guiado vertical: perfil continuo hasta 1550 ft en umbral ──
  // Senda 3° como referencia; en tramo final fuerza descenso al umbral.
  const gsTarget=gsAlt(d);
  if(d>10){
    a.tAlt=a.visualEntryAlt||7000;
  }else if(d>4){
    // Interceptar senda 3° desde arriba (sin nivelar si viene alto)
    a.tAlt=Math.max(THR_ALT, Math.round(Math.min(a.tAlt>0?a.tAlt:gsTarget, gsTarget + 200)));
    if(a.alt > gsTarget + 100) a.tAlt=Math.max(THR_ALT, Math.round(gsTarget));
  }else if(d>0.25){
    // Tramo final: seguir senda 3° estricta para llegar a ~1550 en umbral
    a.tAlt=Math.max(THR_ALT, Math.round(gsTarget));
    const vSpd=160 - (160-130)*Math.max(0,Math.min(1,(4-d)/3.75));
    a.tSpd=Math.min(a.tSpd, iasToTas(vSpd, Math.max(a.alt, THR_ALT)));
  }else{
    // Ultimo tramo: forzar objetivo al umbral (1550 ft)
    a.tAlt=THR_ALT;
    a.tSpd=Math.min(a.tSpd, iasToTas(130, Math.max(a.alt, THR_ALT)));
  }

  // ── Aterrizaje: cruce de umbral a ~1550 ft ──
  // Ventana amplia para capturar incluso si llega algo alto (fuerza 1550).
  if(d<0.28 && a.alt<=THR_ALT+700){
    a.alt=THR_ALT; a.spd=0; a.landing=true; a.visualMode=false;
    a.locMode=false; a.gsMode=false;
    sysLog(a.id+' ✓ ATERRIZAJE VISUAL RWY '+rwy+' (umbral '+THR_ALT+' ft)');
    setTimeout(()=>{
      const rmIdx=aircraft.indexOf(a);
      if(rmIdx<0){a.landed=true;return;}
      a.landed=true; aircraft=aircraft.filter(x=>!x.landed);
      if(selected===rmIdx)deselect();else if(selected>rmIdx)selected--;
      _rbls=_rbls.filter(r=>r.idx1!==rmIdx&&r.idx2!==rmIdx);
      _rbls.forEach(r=>{if(r.idx1>rmIdx)r.idx1--;if(r.idx2>rmIdx)r.idx2--;});
      const tc=document.getElementById('tb-count'); if(tc)tc.textContent=aircraft.filter(x=>!x.landed).length;
    }, 2500);
  }
}
/** ¿Alcanzó la aeronave el punto?
 *  · SID (role 'dep'): viraje EN el punto — se exige haber atravesado su plano
 *    (proyección longitudinal sobre el tramo ≥ 1) dentro de un corredor de 2.5 NM.
 *    Evita el viraje anticipado de la antigua captura por esfera de 1.2 NM.
 *  · Llegadas: captura amplia heredada (1.2 NM) — las STARs validadas no cambian. */
function _isBoeingAirbusCitation(acType){
  if(!acType) return true;
  const t=String(acType).toUpperCase().trim();
  if(/^A\d/.test(t)) return true;
  if(/^B\d|^B3/.test(t)) return true;
  if(/^(?:C25|C50|C51|C52|C55|C56|C65|C68|C70|C75|C82)/.test(t)) return true;
  if(t.includes('CITATION')) return true;
  return false;
}
function routePointPassed(a,w,dx,dy,d){
  if(d<0.2)return true;
  if(a.role!=='dep')return d<1.2;
  const p=a.route[a.routeIdx];
  if(!p)return false;
  const vx=w.x-p.x,vy=w.y-p.y,L=Math.hypot(vx,vy);
  if(L<0.01)return false;
  const rx=a.x-p.x,ry=a.y-p.y;
  const along=(rx*vx+ry*vy)/(L*L);   // ≥1 → el punto quedó atrás
  const xt=Math.abs(rx*vy-ry*vx)/L;   // distancia perpendicular al tramo (NM)
  return along>=1&&xt<2.5;
}
function updateAltConstraint(a,wp){
  if(!wp||a.atcAlt)return; // Instrucción ATC prevalece sobre STAR/SID
  if(a.role!=='dep'){
    // STAR: maximum crossing altitude — descend to meet it
    if(wp.alt&&a.alt>wp.alt+200)_setTAlt(a,wp.alt);
    return;
  }
  // ── SID ──
  // 1) Viraje en eje de pista: el nivel publicado es el objetivo de ascenso.
  if(wp.altTurn){ if(a.alt<wp.altTurn)_setTAlt(a,wp.altTurn); return; }
  const lo=wp.altMin!=null?wp.altMin:0;
  const hi=wp.altMax||0;
  // 2) Techo del punto: nunca excederlo antes del viraje («EL106 entre 5500 y 9000»).
  if(hi&&(a.alt>hi+150||a.tAlt>hi)){ _setTAlt(a,hi); return; }
  // Salidas ALBAL / NEBEG (aeronaves comerciales): los niveles publicados son MÍNIMOS O SUPERIOR.
  // Sin techo superior (`!hi`), ascender directamente hacia el NIVEL AUTORIZADO (FL270) a máxima BADA.
  const isAlbalNebeg = /^(?:ALBAL|NEBEG)/i.test(a.starName || a.sid || '');
  if(isAlbalNebeg && _isBoeingAirbusCitation(a.acType) && !hi && a.authLvl){
    _setTAlt(a, a.authLvl);
    return;
  }
  // 3) Mínimo de cruce publicado («cruzar EL131 a 6000 FT o superior»).
  if(lo&&a.alt<lo-100){ _setTAlt(a,lo); return; }
  // 3b) Mínimo cumplido (ventana «a N ft o superior»): LIBRE ASCENSO hacia la
  //     siguiente cota publicada de la ruta (o el nivel autorizado al cerrar
  //     la SID), sin exceder el techo de la ventana actual si la carta define
  //     uno. Sin esto la salida se NIVELABA en el mínimo (p. ej. DESIT/VAGOS
  //     4000-9000 → tAlt quedaba en 4000 hasta pasar el fix). Las salidas por
  //     SEKSU conservan su ventana publicada (7500-9000): la regla 3 las
  //     sigue elevando al mínimo antes de que esta regla aplique.
  if(lo||hi){
    const wi=a.route?a.route.indexOf(wp):-1;
    let nx=nextSidAlt(a,wi>=0?wi+1:a.routeIdx+2);
    if(!nx)nx=a.authLvl||0;
    if(hi&&nx>hi)nx=hi;
    if(nx)_setTAlt(a,nx);
    return;
  }
  // 4) Punto sin cota → seguir ascendiendo hacia la siguiente cota de la ruta.
  if(!lo&&!hi){
    const nx=nextSidAlt(a);
    if(nx)_setTAlt(a,nx);
  }
}
function _setTAlt(a,v){
  if(!v||v===a.tAlt||v<=0)return;
  a.tAlt=v;
  // Salida con nivel autorizado preacordado (FL280/FL270 según SID): las
  // restricciones de cruce de la SID NO cambian el nivel autorizado — la
  // etiqueta debe mostrar cfl/SA = nivel autorizado desde el despegue. Solo
  // al alcanzar el nivel autorizado (fin de SID, updateRouteNav) se
  // sincroniza cfl/assignedFL/selAlt con tAlt.
  if(a.authLvl&&a.role==='dep'&&v<a.authLvl)return;
  a.cfl=Math.round(v/100);a.assignedFL=a.cfl;a.selAlt=v;
}
/** Próxima cota vertical de la ruta SID (nivel de viraje en eje o mínimo/techo).
 *  `start`: índice absoluto desde donde escanear (por defecto el punto siguiente). */
function nextSidAlt(a,start){
  for(let i=(start!=null?start:a.routeIdx+1);i<a.route.length;i++){
    const p=a.route[i];
    if(p.altTurn)return p.altTurn;
    if(p.altMin!=null)return p.altMin;
    if(p.altMax!=null)return p.altMax;
  }
  return 0;
}
function updateSpdConstraint(a,wp){
  // Restricciones de velocidad por punto (SPDMIN/SPDMAX de la ruta editada)
  if(!wp||(!wp.spdMin&&!wp.spdMax))return;
  if(a.atcSpd)return; // Instrucción ATC prevalece sobre restricción de ruta
  const ias=Math.round(tasToIas(a.tSpd,a.alt));
  if(wp.spdMax&&ias>wp.spdMax)a.tSpd=iasToTas(wp.spdMax,a.alt);
  else if(wp.spdMin&&ias<wp.spdMin)a.tSpd=iasToTas(wp.spdMin,a.alt);
}
// ════════════════════════════════════════════════════
//  AUTO-REPORT: notificación de entrada al área terminal
//  Las aeronaves reportan secuencialmente (sin cortarse):
//  "CALLSIGN on your frequency, pasando PUNTO, STAR XXX, nivel FLXXX"
// ════════════════════════════════════════════════════
const _reportQueue=[];
let _reportBusy=false;
let _reportTimer=0;
const REPORT_INTERVAL_MS=30000; // 30 segundos entre llamados (para que el ATC dé instrucciones)

// ════════════════════════════════════════════════════
//  ENTRY REPORT — Primer llamado del piloto al entrar al área
// ════════════════════════════════════════════════════

/** Configuración de punto de primer llamado por STAR.
 *  entryWpt: nombre del waypoint de entrada
 *  entryDist: distancia NM antes del wpt para llamar (0 = en el wpt)
 *  entryHdg: rumbo (grados) desde el que entra la aeronave hacia el fix (concordante con la llegada)
 *  spawnDist: distancia NM del wpt donde aparece la aeronave (20 = 5 NM antes del punto de llamada)
 *  starLabel: texto legible de la STAR para el readback (número + letra en alfabeto ICAO) */
const STAR_ENTRY={
  'SIMOK7B': {entryWpt:'SIMOK', entryDist:15, entryHdg:358, spawnDist:20, starLabel:'SIMOK Seven Bravo'},
  'SIMOK7B_17L': {entryWpt:'SIMOK', entryDist:15, entryHdg:358, spawnDist:20, starLabel:'SIMOK Seven Bravo'},
  'ASIMO7D': {entryWpt:'ASIMO', entryDist:15, entryHdg:31, spawnDist:20, starLabel:'ASIMO Seven Delta'},
  'ASIMO7D_17L': {entryWpt:'ASIMO', entryDist:15, entryHdg:31, spawnDist:20, starLabel:'ASIMO Seven Delta'},
  'UMKAL7C': {entryWpt:'UMKAL', entryDist:15, entryHdg:96, spawnDist:20, starLabel:'UMKAL Seven Charlie'},
  'UMKAL7C_17L': {entryWpt:'UMKAL', entryDist:15, entryHdg:96, spawnDist:20, starLabel:'UMKAL Seven Charlie'},
  'EROLO8A': {entryWpt:'EROLO', entryDist:15, entryHdg:202, spawnDist:20, starLabel:'EROLO Eight Alpha'},
  'EROLO8A_17L': {entryWpt:'EROLO', entryDist:15, entryHdg:202, spawnDist:20, starLabel:'EROLO Eight Alpha'},
  'EROLO2D': {entryWpt:'EROLO', entryDist:15, entryHdg:202, spawnDist:20, starLabel:'EROLO Two Delta'},
  'EROLO2D_17R': {entryWpt:'EROLO', entryDist:15, entryHdg:202, spawnDist:20, starLabel:'EROLO Two Delta'},
  'SUKSA2A': {entryWpt:'SUKSA', entryDist:15, entryHdg:358, spawnDist:20, starLabel:'SUKSA Two Alpha'},
  'SUKSA2A_17L': {entryWpt:'SUKSA', entryDist:15, entryHdg:358, spawnDist:20, starLabel:'SUKSA Two Alpha'},
  // Otras STARS: default — reportar al 2do waypoint (comportamiento anterior)
};

function _checkEntryReport(a){
  if(a._reported||a.role!=='arr'||!a.starName)return;

  const cfg=STAR_ENTRY[a.starName];

  if(cfg){
    // ── Modo nuevo: verificar distancia al punto de llamada direccional ──
    // El punto de llamada está a `entryDist` NM del waypoint en el rumbo de entrada `entryHdg`
    // (rumbo desde el que la aeronave viene volando hacia el fix).
    const wpt=WPT[cfg.entryWpt];
    if(!wpt)return; // waypoint no encontrado, skip
    let cx=wpt.x,cy=wpt.y;
    if(cfg.entryHdg){
      const h=d2r(cfg.entryHdg);
      cx=wpt.x+Math.sin(h)*cfg.entryDist;
      cy=wpt.y+Math.cos(h)*cfg.entryDist;
    }
    const dist=Math.hypot(a.x-cx,a.y-cy);
    if(dist<=1.2){ // +1.2 NM margen por timestep
      queueEntryReport(a,cfg);
    }
  } else {
    // ── Default: reportar al avanzar al 2do waypoint (comportamiento original) ──
    if(a.routeIdx>=1) queuePositionReport(a);
  }
}

/** Primer llamado del piloto — formato ICAO:
 *  "Santiago Radar, buen día, LXP202 en descenso vía UMKAL7C llegada,
 *   cruzando nivel de vuelo XXX, autorizado para nivel de vuelo XXX, instrucciones"
 *  La STAR se lee: nombre tal cual + número en español + letra en alfabeto aeronáutico */
function queueEntryReport(a,cfg){
  if(a._reported)return;
  a._reported=true;
  const useEs=_speechLangForId(a.id)==='es';
  const cs=resolveCallsign(a.id);
  const curFl=Math.round(a.alt/100);
  const cfl=a.cfl||curFl;
  const starLabel=useEs?spkStar(a.starName):spkStarEn(a.starName);
  // Fase: descenso / ascenso / nivel según relación altitud objetivo vs actual
  const dAlt=a.tAlt-a.alt;
  const fase=Math.abs(dAlt)<300?(useEs?'en nivel':'level'):(dAlt<0?(useEs?'en descenso':'descending'):(useEs?'en ascenso':'climbing'));
  const msg=useEs
    ?'Santiago Radar, buen día, '+cs+' '+fase+' vía '+starLabel+' llegada, cruzando '+spkCrossAlt(a.alt)+', autorizado para '+spkCrossAlt(cfl*100)+', instrucciones'
    :'Santiago Radar, good day, '+cs+' '+fase+' via '+starLabel+' arrival, passing '+spkCrossAltEn(a.alt)+', cleared '+spkCrossAltEn(cfl*100)+', instructions';
  _reportQueue.push({msg,es:useEs,id:a.id,ts:0});
}

/** Reporte de posición legacy (para STARS sin config específica) */
function queuePositionReport(a){
  if(a._reported||a.role!=='arr'||!a.starName)return;
  a._reported=true;
  const useEs=_speechLangForId(a.id)==='es';
  const cs=resolveCallsign(a.id);
  const curFl=Math.round(a.alt/100);
  const cfl=a.cfl||curFl;
  const starLabel=useEs?spkStar(a.starName):spkStarEn(a.starName);
  let nextWpt=useEs?'su ruta':'our route';
  if(a.route&&a.routeIdx<a.route.length-1){
    const nw=a.route[a.routeIdx+1];
    const nm=_wptName(nw);
    if(nm)nextWpt=nm;
    else if(nw.alt)nextWpt=useEs?'punto restricting':'restriction';
  }
  // Fase: descenso / ascenso / nivel según relación altitud objetivo vs actual
  const dAlt=a.tAlt-a.alt;
  const fase=Math.abs(dAlt)<300?(useEs?'en nivel':'level'):(dAlt<0?(useEs?'en descenso':'descending'):(useEs?'en ascenso':'climbing'));
  const msg=useEs
    ?'Santiago Radar, buen día, '+cs+' '+fase+' vía '+starLabel+' llegada, pasando '+spkFixEs(nextWpt)+', cruzando '+spkCrossAlt(a.alt)+', autorizado para '+spkCrossAlt(cfl*100)+', instrucciones'
    :'Santiago Radar, good day, '+cs+' '+fase+' via '+starLabel+' arrival, passing '+spkFix(nextWpt)+', passing '+spkCrossAltEn(a.alt)+', cleared '+spkCrossAltEn(cfl*100)+', instructions';
  _reportQueue.push({msg,es:useEs,id:a.id,ts:0});
}

// ════════════════════════════════════════════════════
//  SALIDA — fraseología DGAC: "SANTIAGO RADAR" + ID +
//  "SALIDA" (SID) + "CRUZANDO" (NIVEL ACTUAL) +
//  "AUTORIZADO PARA NIVEL" (NIVEL AUTORIZADO)
//  (FRASEOLOGIA RADAR.txt §47)
// ════════════════════════════════════════════════════
/** Nivel autorizado de ascenso configurado para una SID (en ft), o 0 si la SID
 *  no tiene nivel configurado. Se busca por nombre base (antes del sufijo de
 *  pista): DONTI/DILOK/VENTANAS/DOMINGO → FL280; LINER/ANGOD/GELUS/GUVOL/
 *  NEBEG/ALBAL → FL270 (configuración del usuario, 2026-10-07). */
function sidAuthLvl(sid){
  return SID_AUTH_LVL[String(sid||'').split('_')[0]]||0;
}
/** Altitud de cruce publicada de una SID.
 *
 *  Se toma la MAYOR restricción `altMin` explícita de la propia ruta (las fijaciones
 *  declaradas con `_sw(fix,nivel)`), no el campo `alt` de un `WPT.x` suelto: ese `alt`
 *  pertenece a la STAR asociada y no al perfil de salida. Ejemplos:
 *    NEBEG7A → _sw('NEBEG',13000)            → FL130  («ascenso hasta FL130»)
 *    ALBAL7A → _sw('SUPRA',13000) + WPT.ALBAL→ FL130  (no el alt=18000 de la STAR)
 *    LINER5A → _sw('LINER',11000)            → FL110  («LINER FL110»)
 *    SANTIAGO5→ _sw('AMB',11000)              → FL110
 *  Si la ruta no declara ninguno, se recurre a la nota «MNM Razón ASC hasta N» (SID_ROC)
 *  y, en último caso, a la altura del último punto. */
function sidCrossAlt(sid){
  const r=SIDS[sid];if(!r)return 0;
  let mx=0;
  for(const p of r){ if(p&&p.altMin!=null&&p.altMin>mx)mx=p.altMin; }
  if(mx)return mx;
  const roc=SID_ROC[String(sid||'').split('_')[0]];
  if(roc&&roc.til)return roc.til;
  const last=r[r.length-1];
  return last?Math.round(last.alt||0):0;
}
/** Reporte de nivel o altitud. El valor se redondea al FL que muestra la
 *  etiqueta (FLxxx = ft/100) y se lee segun la regla de tres rangos:
 *    FL001-009 -> cientos de pies: "cien pies" ... "novecientos pies"
 *    FL010-109 -> miles y cientos de pies: FL043 -> "cuatro mil trescientos pies"
 *    FL110+    -> nivel de vuelo: FL120 -> "nivel de vuelo uno dos cero" */
function spkCrossAlt(ft){
  ft=Math.round(Number(ft)||0);
  if(ft<=0)return '';
  const fl=Math.round(ft/100);          // FL de la etiqueta (FLxxx)
  if(fl>=110)return 'nivel de vuelo '+spkes(fl);
  if(fl<1)return '';
  const C=['','cien','doscientos','trescientos','cuatrocientos','quinientos',
           'seiscientos','setecientos','ochocientos','novecientos'];
  if(fl<10)return C[fl]+' pies';        // FL001-009 -> cientos de pies
  // FL010-109 -> miles y cientos de pies
  const pies=fl*100, k=Math.floor(pies/1000), r=pies%1000;
  const U=['','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez'];
  const mil=k===1?'mil':U[k]+' mil';
  const cien=r===100?'cien':C[r/100];   // "mil cien" (nunca "mil ciento")
  return (r?mil+' '+cien:mil)+' pies';
}
/** Version EN de spkCrossAlt: FL110+ -> "flight level NNN"; por debajo, pies en
 *  palabras inglesas con la misma regla de tres rangos
 *    FL001-009 -> "one hundred feet" ... "nine hundred feet"
 *    FL010-109 -> FL043 -> "four thousand three hundred feet" */
function spkCrossAltEn(ft){
  ft=Math.round(Number(ft)||0);
  if(ft<=0)return '';
  const fl=Math.round(ft/100);
  if(fl>=110)return 'flight level '+spk(fl);
  if(fl<1)return '';
  const E=['','one','two','three','four','five','six','seven','eight','nine','ten'];
  const k=Math.floor(ft/1000), r=ft%1000;   // fl<110 -> ft<=10900 -> k<=10
  let out='';
  if(k===1)out='one thousand';
  else if(k>1)out=E[k]+' thousand';
  if(r)out+=(out?' ':'')+E[r/100]+' hundred';
  return out+' feet';
}
/** Llamada de la aeronave que sale: se encola como el resto de reportes para respetar
 *  la cola y no interrumpir conversaciones en curso. */
function queueDepReport(a){
  if(a._reported||a.role!=='dep'||!a.starName)return;
  a._reported=true;
  const useEs=_speechLangForId(a.id)==='es';
  const cs=resolveCallsign(a.id);
  const sidLabel=useEs?spkStar(a.starName):spkStarEn(a.starName);
  // CRUZANDO = nivel ACTUAL de la aeronave. AUTORIZADO = nivel autorizado de
  // la SID (configuración SID_AUTH_LVL: FL280/FL270 según salida); si la SID
  // no tiene nivel configurado, se usa la altitud de cruce publicada (autorización
  // de salida). Antes estaban invertidos: se hablaba la altitud de cruce de la
  // SID como si fuera el nivel actual (p. ej. "cruzando 13000 pies" con la
  // aeronave todavía en 1555 ft en pista) y el nivel autorizado no se decía.
  const authLvl=sidAuthLvl(a.starName)||sidCrossAlt(a.starName)||((a.cfl||Math.round(a.alt/100))*100);
  const auth=useEs?spkCrossAlt(authLvl):spkCrossAltEn(authLvl);
  // Se encola una FUNCIÓN, no un string: `a.alt` se lee al momento de hablar
  // (hasta REPORT_INTERVAL_MS después), para que "cruzando" coincida con el
  // nivel que la etiqueta muestra en ese instante.
  const msg=()=> {
    const cross=useEs?spkCrossAlt(a.alt):spkCrossAltEn(a.alt);
    return useEs
      ?'Santiago Radar, '+cs+', salida '+sidLabel
        +(cross?', cruzando '+cross:'')
        +(auth?', autorizado para '+auth:'')
      :'Santiago Radar, '+cs+', '+sidLabel+' departure'
        +(cross?', passing '+cross:'')
        +(auth?', cleared '+auth:'');
  };
  _reportQueue.push({msg,es:useEs,id:a.id,ts:0});
}

function processReportQueue(now){
  if(_reportBusy||_reportQueue.length===0)return;
  // NO interrumpir conversación en curso: si el TTS está hablando
  // (instrucción del ATC o readback del piloto), esperar a que termine.
  // _ttsBusy() cubre también los 110 ms de pausa ENTRE chunks de una cadena.
  if(window.speechSynthesis&&_ttsBusy())return;
  if(_pendingReadback)return; // hay un readback pendiente por hablar
  const r=_reportQueue[0];
  // Una aceleracion puede dejar reportes en cola de aeronaves que ya
  // abandonaron el radar o fueron retiradas. No reproducir reportes huerfanos.
  const liveReportAc=r.id&&aircraft.find(a=>a&&a.id===r.id&&!a.landed);
  if(r.id&& !liveReportAc){
    _reportQueue.shift();
    return;
  }
  if(liveReportAc){const rp=acXY(liveReportAc);if(rp.x<-30||rp.x>W+30||rp.y<-30||rp.y>H+30){_reportQueue.shift();return;}}
  if(r.ts===0){r.ts=now;return;} // primera vez: marcar tiempo
  if(now-r.ts<REPORT_INTERVAL_MS)return; // esperar intervalo
  // Enviar reporte
  _reportBusy=true;
  _entryReportSpeaking=true;
  // `msg` puede ser string (llegadas) o función (salidas): resolver AHORA, al
  // momento de hablar. Así el nivel que se dice es el nivel ACTUAL de la
  // aeronave, no el que tenía al encolarse (hasta 30 s antes, REPORT_INTERVAL_MS).
  const txt=(typeof r.msg==='function')?r.msg():r.msg;
  _entryReportMsg=txt;
  _entryReportEs=(r.es!==false);_entryReportId=r.id||'';
  showReadback('📻 '+txt);
  // Idioma y voz del DUEÑO del reporte (aeronave): nunca cambiar de idioma
  // ni de voz a mitad del diálogo — semilla = id de la aeronave.
  _ttsSpeak(txt,_entryReportEs,false,false,r.id);
  _reportQueue.shift();
  setTimeout(()=>{_reportBusy=false;_entryReportSpeaking=false;_entryReportMsg='';},8000); // cooldown post-TTS (8s para que termine de hablar)
}

// ════════════════════════════════════════════════════
//  CANVAS + STATE
// ════════════════════════════════════════════════════
const RC=document.getElementById('rc'),ctx=RC.getContext('2d');
let W=0,H=0,CX=0,CY=0,DPR=1,SZ=0;
let aircraft=[],selected=-1,paused=false,showMRVAC=true,showFLMinSec=false,showFixNames=true,showAD=true,showCOAST=false,showLPI=false,showMAP=false,showGMAP=false,showRWY17L=true,showRWY17R=true,showRT17R=true,showAwy=false,showSup=false;
// Fixes que SIGUEN existiendo en WPT/rutas pero cuyo nombre NO se dibuja (pedido del usuario)
const HIDDEN_FIX_LABELS=new Set(['ANKES','RENCA']);
// Tamaño de etiqueta radar: 1 (base) a 5 (5×) — controlado desde CONFIG → LABEL
let labelScale=1;
// Tamaño de símbolos y nombres de fixes: 1=100% ... 5=180%.
let fixScale=1;
let btnScale=1.15; // base +15% (CONFIG → BUTTON); debe coincidir con --btn-scale en :root
// Color para líneas de mínimos de sector (cambiar aquí para configurar)
const SECTOR_MIN_STROKE='rgba(160,185,200,.5)';
let pendingHdg=null, hdgTurnDir=null; // hdgTurnDir: 'left'|'right'|null — sentido del viraje asignado
let lastT=performance.now(),conflictPairs=[],msawPairs=[];
let currentScale=SCALE_NM;
let panX=0,panY=0,centerPickMode=false;
// Touch state
let _isPinching=false,_pinchDist0=0,_pinchScale0=0;
let _dragging=-1,_dragOX=0,_dragOY=0;
let _liveDragging=-1,_liveDragOX=0,_liveDragOY=0; // LIVE label drag
let _tapBlipIdx=-1,_tapMoved=false,_tapSX=0,_tapSY=0;
let _twoTouchActive=false,_twoTouchPos={x:0,y:0};
let _touchBoost=1; // >1 en tablet: amplia el radio de toque de los blips
let _measP1=null,_measP2=null,_measCursor=null; // Range/bearing measurement
let _rbls=[]; // Array of Persistent RBL pairs: {idx1,idx2,id1,id2}
let _pendingRbl=-1; // Aircraft index waiting for RBL partner
let _rblCursor=null; // {x,y} NM coords of mouse during pending RBL (preview)
// LIVE aircraft RBLs
let _liveRbls=[]; // {hex1,hex2} or {hex1,x,y}
let _pendingLiveRbl=null; // hex of first LIVE aircraft waiting for RBL partner
let _liveRblCursor=null;

// ════════════════════════════════════════════════════
//  RESIZE
// ════════════════════════════════════════════════════
function resize(){
  DPR=Math.min(window.devicePixelRatio||1,2);
  const vw=document.documentElement.clientWidth;
  const vh=document.documentElement.clientHeight;
  RC.width=Math.round(vw*DPR);
  RC.height=Math.round(vh*DPR);
  W=RC.width;H=RC.height;CX=W/2;CY=H/2;SZ=Math.min(W,H);
  // TABLET 11-12": si cambia la orientacion, recalcular el zoom de 14 px/NM.
  if(_tab11Active&&Math.abs(Math.min(vw,vh)-_tab11FitMin)>60){
    _tab11FitMin=Math.min(vw,vh);currentScale=tablet11Range();updateRangeLabel();
  }
  forceRedraw();
}
window.addEventListener('resize',resize);

// ════════════════════════════════════════════════════
//  HELPERS
// ════════════════════════════════════════════════════
const d2r=d=>d*Math.PI/180;const r2d=r=>r*180/Math.PI;
const norm=d=>{d%=360;if(d<0)d+=360;return d;};
function nmPx(nm){return nm*(SZ*.5)/currentScale;}
function acXY(a){return{x:CX+(a.x-panX)*nmPx(1),y:CY-(a.y-panY)*nmPx(1)};}
function locDiff(hdg){return Math.abs(((hdg-ILS_HDG+540)%360)-180);}
function sysLog(m){document.getElementById('syslog').textContent=m;}
function screenToNM(x,y){return{x:(x-CX)/nmPx(1)+panX,y:-(y-CY)/nmPx(1)+panY};}
function rwDx(){return Math.sin(d2r(ILS_HDG));}
function rwDy(){return Math.cos(d2r(ILS_HDG));}
function ilsThr(rwy){return rwy==='17R'?{x:THR17R_X,y:THR17R_Y}:{x:THR17L_X,y:THR17L_Y};}
function ilsDistFor(a,rwy){const r=ilsThr(rwy);const dx=a.x-r.x,dy=a.y-r.y;return -(dx*rwDx()+dy*rwDy());}
function ilsLatFor(a,rwy){const r=ilsThr(rwy);const dx=a.x-r.x,dy=a.y-r.y;return dx*rwDy()-dy*rwDx();}
function ilsDist(a){return ilsDistFor(a,a.locRwy);}
function ilsLat(a){return ilsLatFor(a,a.locRwy);}

/** IF (fix de inicio) de cada LOC y su distancia al umbral sobre el eje: 17R -> SEDPA, 17L -> TEGEB (AIP SCEL IAC 17R / IAC 17L). */
function ifLocFix(rwy){return rwy==='17R'?WPT.SEDPA:WPT.TEGEB;}
function ifLocDist(rwy){const f=ifLocFix(rwy);const r=ilsThr(rwy);return -((f.x-r.x)*rwDx()+(f.y-r.y)*rwDy());}
/** Regla de interceptacion: el LOC se captura EN el IF o al NORTE de el. Una aeronave al sur de SEDPA/TEGEB (mas cerca del umbral, o al sur del aeropuerto) NO captura: sigue con guia vectorial hasta cruzar el IF. */
function locCaptureOk(a,rwy){return ilsDistFor(a,rwy)>=ifLocDist(rwy)-0.25;}
/** Radio de viraje de regimen (NM) para la TAS dada: R = v / w, con w = TURN_RATE (3 grados/s). */
function turnRadiusNm(tasKt){return (tasKt/3600)/(TURN_RATE*Math.PI/180);}
/** Anticipacion lateral (NM) para que un viraje de regimen desde `thDeg` ruede sobre el eje:
 *  lat = R(1-cos th) (FCTM/AOM: iniciar el viraje en el punto de anticipacion, no sobre el eje). */
function locLeadNm(a,thDeg){return Math.max(0.15,turnRadiusNm(a.spd)*(1-Math.cos(d2r(Math.min(thDeg,LOC_MAX)))));}
/** El rumbo actual converge al eje del LOC?  d(lat)/dt = v*sin(hdg-ILS_HDG). */
function locConverging(a,rwy){const lat=ilsLatFor(a,rwy);return Math.abs(lat)<=0.15||lat*Math.sin(d2r(a.tHdg-ILS_HDG))<0;}function gsAlt(d){return APT_ELEV+Math.max(0,d*Math.tan(d2r(ILS_GS_ANGLE))*6076);}

// ════════════════════════════════════════════════════
//  AIRCRAFT
// ════════════════════════════════════════════════════
function genSsr(){return String(Math.floor(Math.random()*6000)+1000);}
function parseWtc(t){const u=t.toUpperCase();
  return /^(B74|B77|B78|A330|A332|A333|A339|A340|A342|A343|A345|A346|A350|A359|A35K|A388)/.test(u)?'H':
    /^(C172|PA28|DA40|DA20|P28A|BE36|C152|C208)/.test(u)?'L':'M';
}
function mkAC(id,x,y,hdg,spd,alt,role='arr'){
  const fl=Math.round(alt/100);
    const a={id,x,y,hdg,spd,alt,role,tHdg:hdg,tSpd:spd,tAlt:alt,
      sel:false,locMode:false,gsMode:false,transferred:false,atcAlt:false,
      locRwy:null,
      landed:false,landing:false,lblX:22,lblY:-38,trail:[],_trailTime:0,
      acType:'B738',callsignId:id,
      hold:null,holdPhase:null,holdDist:0,
      identFlash:0,vSpd:0,dctWpt:null,lastCmd:null,turnDir:null,atcSpd:null,
      // ── Fraseología radar (nuevos comandos) ──
      machMode:false,mach:null,       // velocidad Mach asignada (ej. 0.82)
      vsRate:null,                    // razón vertical ATC ft/min (signo: +asc/-desc)
      rocSel:null,rodSel:null,        // ROC/ROD MIN|MAX fijos por el ATC (tabla BADA)
      vecFinal:null,                  // '17L'|'17R' — vector final (auto-captura LOC)
      apprAuth:null,                  // {type:'ILS'|'VISUAL', rwy:'17L'|'17R'}
      apprCode:null,                  // 1-5 · código de aproximación ATC (001-005); NO es nivel
      reportFix:null,reportFixDone:false, // "notifique pasando X"
      reportHoldReq:false};           // "notifique establecido en espera"
  // TopSky label fields
  a.ssr=genSsr();         // SSR transponder code
  // Initial 'spd' param is IAS, convert to TAS for physics
  // Performance limit: aeronaves comerciales máx 300 kt IAS
  const initIas=Math.min(PERF_MAX_IAS,spd);
  a.tSpd=iasToTas(initIas,alt);
  a.spd=a.tSpd;
  a.ias=Math.round(initIas);
  a.gspd=a.spd;             // ground speed ≈ TAS (sin viento)
  a.cfl=fl;               // cleared flight level
  a.assignedFL=fl;        // assigned flight level
  a.selAlt=alt;           // FCU selected altitude
  a.wtc=parseWtc(a.acType);
  a.perf=AC_PERF[a.acType]||AC_PERF._;
  a.opcode='';a.txt=''; // campos OPCODE y TXT (menú derecho)
  a._reported=false; // control de notificación de entrada al área
  return a;
}

// ════════════════════════════════════════════════════
//  SCENARIOS
// ════════════════════════════════════════════════════
/** Despegue programado. La pista sale del modo elegido (misma pista o rotativa)
 *  y dentro de esa pista rota la SID, de modo que nunca se repite salida. */
function spawnDep(){
  const rwy=autoDepRunway();
  const pool=autoDepPool(rwy);
  if(!pool||!pool.length){sysLog('⚠ Auto DEP: sin SIDs para la pista '+rwy);return;}
  const t=pool[autoDepSeq%pool.length];
  const sid=t.sid,r=SIDS[sid];
  if(!r){autoDepSeq++;return;}
  // Serial por base ICAO → ids únicos (LAN200, LAN201…) aunque dos pistas
  // compartan base dentro del mismo ciclo. Offset 200: evita colisión con
  // llegadas/tránsitos (LAN101, SKU220…).
  const id=nextDepId(t.base);
  const a=mkACwithRoute({id,sid:t.sid,spd:t.spd,alt:t.alt,acType:t.acType},r);
  a.depRwy=rwy;
  // Despegue: etiqueta parpadea en naranjo (otro sector) hasta que el ATC lo ACEPTE.
  a.handoffPending=true;
  aircraft.push(a);
  autoDepSeq++;
  // Llamada de salida (FRASEOLOGIA RADAR.txt §47): va por la cola de reportes, igual
  // que las llegadas, para no cortar una instrucción del ATC en curso.
  queueDepReport(a);
  if(document.getElementById('planPopup')?.style.display==='block')renderPlanPopup();
  sysLog('✈ '+id+' SALIDA RWY '+rwy+' › '+sid);
  document.getElementById('tb-count').textContent=aircraft.filter(x=>!x.landed).length;
}
// ── AUTO DEP: temporizador de intervalo ANCLADO (nunca ráfaga) ────────────
// `setInterval` programa N disparos con UNA sola suscripción: si el hilo principal
// se bloquea (canvas con zoom alto, XHR síncrono de la fraseología, carga de un
// escenario) o la pestaña pasa a segundo plano, el navegador agrupa los disparos
// pendientes y al desbloquear ejecuta VARIOS `spawnDep()` en el mismo instante
// (ráfaga observada: 8 despegues juntos). Además el intervalo se throttling > 2 min.
//
// Se sustituye por una CADENA de `setTimeout`: como cada temporizador se programa
// DESPUÉS de ejecutarse, solo puede existir uno pendiente. Si el navegador retrasa o
// agrupa la entrega, el atraso se descarta y se reancla al presente — nunca se
// "recupera" una acumulación, que es justamente lo que provoca la ráfaga.
// (Estado declarado arriba, junto a AUTO_DEP_MS, para no depender del orden de ejecución.)
function _autoDepSchedule(){
  if(_depStopped||_depWatchdog)return;
  autoDepTimer=setTimeout(_autoDepTick,AUTO_DEP_MS);
}
/** Eslabón: genera COMO MUCHO UN despegue y se reancla al presente. */
function _autoDepTick(){
  autoDepTimer=null;
  if(_depStopped)return;
  const now=Date.now();
  // Entregó demasiado pronto (o se reancló tras un retraso): NO genera, solo espera.
  if(_depLastAt&&(now-_depLastAt)<AUTO_DEP_MIN_GAP_MS){_autoDepSchedule();return;}
  try{spawnDep();}
  catch(err){console.warn('[auto-dep] spawnDep falló:',err);}  // la cadena NO se rompe
  finally{_depLastAt=Date.now();_autoDepSchedule();}
}
/** Vigilante: si el eslabón se perdiera (p. ej. `spawnDep` lanzó antes del
 *  try/finally), rearma dentro del intervalo para respetar los 2 min. */
function _autoDepWatch(){
  if(_depStopped)return;
  const dt=_depLastAt?Date.now()-_depLastAt:0;
  if(dt>=AUTO_DEP_MS){try{spawnDep();}catch(err){console.warn('[auto-dep] spawnDep falló:',err);} _depLastAt=Date.now();}
  _depWatchdog=setTimeout(_autoDepWatch,AUTO_DEP_MIN_GAP_MS);
}

function startAutoDep(){
  stopAutoDep();
  _depStopped=false;
  spawnDep();
  _depLastAt=Date.now();
  _autoDepSchedule();
  _depWatchdog=setTimeout(_autoDepWatch,AUTO_DEP_MIN_GAP_MS);
  const lbl='siempre RWY '+autoDepRwyMode;
  sysLog('🔄 Auto DEP 1 cada 2 min · '+lbl);
}
function stopAutoDep(){
  _depStopped=true;
  if(autoDepTimer){clearTimeout(autoDepTimer);autoDepTimer=null;}
  if(_depWatchdog){clearTimeout(_depWatchdog);_depWatchdog=null;}
}
/** Cambia la pista de despegue; si el Auto DEP está corriendo, reinicia el
 *  ciclo para que la perubahan surta efecto de inmediato. */
function setAutoDepRwy(v){
  if(v!=='17R'&&v!=='17L'&&v!=='35L'&&v!=='35R')v='17R';
  autoDepRwyMode=v;
  if(autoDepTimer){
    stopAutoDep();
    autoDepSeq=0;
    startAutoDep();
  }else{
    const lbl='siempre RWY '+v;
    sysLog('🛫 Auto DEP programado: '+lbl);
  }
}

function loadScenario(){
  const s=document.getElementById('scenario').value;
  stopAutoDep();
  aircraft=[];selected=-1;pendingHdg=null;deselect();
  if(s==='arrivals'){
    _scheduleFlights('Llegadas · SIMOK/ASIMO/EROLO',
      [ARR_TEMPLATES[0],ARR_TEMPLATES[1],ARR_TEMPLATES[3]].map(t=>_tmplToScheduledFlight(t)));
  } else if(s==='star_full'){
    _scheduleFlights('Todas las STARs',
      ARR_TEMPLATES.map(t=>_tmplToScheduledFlight(t)));
  } else if(s==='mixed'){
    _scheduleFlights('Mixto ARR+DEP',
      [ARR_TEMPLATES[0],ARR_TEMPLATES[1],ARR_TEMPLATES[4]].map(t=>_tmplToScheduledFlight(t)));
    DEP_TEMPLATES.slice(0,2).forEach(t=>{const r=SIDS[t.sid];if(r)aircraft.push(mkACwithRoute(t,r));});
  } else if(s==='conflict'){
    _scheduleFlights('Conflicto · SIMOK+SUKSA FL170',
      [_tmplToScheduledFlight(ARR_TEMPLATES[0]),
       _tmplToScheduledFlight(ARR_TEMPLATES[4],{alt:17000}),
       _tmplToScheduledFlight(ARR_TEMPLATES[2])]);
  } else if(s==='auto'){
    // Llegadas programadas por hora; 1 dep cada 2 min por timer
    _scheduleFlights('Auto DEP · llegadas',
      [ARR_TEMPLATES[0],ARR_TEMPLATES[1],ARR_TEMPLATES[3]].map(t=>_tmplToScheduledFlight(t)));
    startAutoDep();
  } else if(s==='tablet'){
    // Versión tablet: tránsitos en UGOLA y TEGEB + Auto DEP RWY 17R
    // (rota TODAS las SIDs reales de la 17R — AIP Chile, cartas SID 1–14)
    _spawnTransit(WPT.UGOLA,'LAN101','A320',9000,250);
    _spawnTransit(WPT.TEGEB,'SKU220','A321',5000,250);
    startAutoDep();
  } else if(s==='deps'){
    // Salidas SCEL — disponible en TABLET y PC.
    // SOLO 2 tránsitos de entrada. Los despegues NO se injectan de golpe: los
    // genera el Auto DEP, UNO cada 2 minutos, con el intervalo que fija el
    // selector de pista (siempre una sola pista: 17R, 17L, 35L o 35R).
    _spawnTransit(WPT.UGOLA,'LAN101','A320',9000,250);
    _spawnTransit(WPT.TEGEB,'SKU220','A321',5000,250);
    startAutoDep();
  }
  document.getElementById('autoDepRow').style.display=(s==='auto'||s==='tablet'||s==='deps')?'':'none';
  document.getElementById('tb-count').textContent=aircraft.length;
  forceRedraw();
  const names={arrivals:'Llegadas · reloj 14:00',
    star_full:'Todas las STARs · reloj 14:00',
    mixed:'Mixto ARR+DEP',
    conflict:'Conflicto · SIMOK+SUKSA FL170',
    auto:'Auto DEP RWY 17R · 24 SIDs reales SCEL',
    deps:'Salidas SCEL · 1 despegue cada 2 min',
    tablet:'Tablet · Tránsitos UGOLA/TEGEB · Auto DEP 17R'};
  sysLog('SCEL › '+(names[s]||s)+' · Simbología AIP Chile · '+aircraft.length+' activos');
}

// Tránsito posicionado en un waypoint, volando hacia SCEL (0,0)
function _spawnTransit(wpt,id,acType,alt,spd){
  const dx=-wpt.x,dy=-wpt.y;
  const hdg=(Math.atan2(dx,dy)*180/Math.PI+360)%360;
  const a=mkAC(id,wpt.x,wpt.y,hdg,spd,alt,'arr');
  a.acType=acType;a.wtc=parseWtc(acType);a.perf=AC_PERF[acType]||AC_PERF._;
  a.starName='TRÁNSITO';
  aircraft.push(a);
}

// ════════════════════════════════════════════════════
//  SELECTION
// ════════════════════════════════════════════════════
function selectAC(i){
  if(i<aircraft.length){
    if(selected!==i){pendingHdg=null;}
    selected=i;_liveSelected=-1;
    aircraft.forEach((a,j)=>a.sel=(j===i));
    liveAircraft.forEach(a=>a.sel=false);
    document.getElementById('sidebar').classList.add('open');
    updateSB();sysLog(aircraft[i].id+' seleccionado · '+aircraft[i].acType);
  } else if(liveEnabled){
    const li=i-aircraft.length;
    if(li<liveAircraft.length){
      _liveSelected=li;selected=-1;
      liveAircraft.forEach((a,j)=>a.sel=(j===li));
      aircraft.forEach(a=>a.sel=false);
      document.getElementById('sidebar').classList.add('open');
      const a=liveAircraft[li];
      document.getElementById('sidebar').classList.add('open');
      const info=(a.cs||'---')+((a.alt||0)>0?' FL'+Math.round(a.alt/100):'')+(a.spd?' '+Math.round(a.spd)+'kt':'')+(a.tipo?' '+a.tipo:'');
      document.getElementById('tb-info').textContent=info;
      sysLog((a.cs||a.hex)+' LIVE seleccionado'+(a.tipo?' · '+a.tipo:''));
    }
  }
  forceRedraw();
}
function deselect(){selected=-1;_liveSelected=-1;aircraft.forEach(a=>a.sel=false);liveAircraft.forEach(a=>a.sel=false);
  pendingHdg=null;hdgTurnDir=null;
  const bl=document.getElementById('turnLeftBtn'),br=document.getElementById('turnRightBtn');
  if(bl)bl.classList.remove('on');if(br)br.classList.remove('on');
  const flSel=document.getElementById('flSelect');
  if(flSel)flSel.value='';
  document.getElementById('sidebar').classList.remove('open');
  closeLiveCtx();forceRedraw();}
function deselectLive(){_liveSelected=-1;liveAircraft.forEach(a=>a.sel=false);if(selected<0)document.getElementById('sidebar').classList.remove('open');forceRedraw();}
function cur(){return selected>=0&&selected<aircraft.length?aircraft[selected]:null;}

// ════════════════════════════════════════════════════
//  ELIMINAR VUELO (clic en el símbolo radar + tecla SUPR)
//  No toca el escenario del ejercicio: sólo saca esa aeronave de la
//  simulación (útil para limpiar tráfico que ya no interesa).
// ════════════════════════════════════════════════════
let _delIdx=-1,_delId='';
function delFlightPrompt(){
  if(selected<0||selected>=aircraft.length)return false;
  const a=aircraft[selected];
  _delIdx=selected;_delId=a.id;
  const cs=document.getElementById('delCs');
  if(cs)cs.textContent=resolveCallsign(a.id);
  const sub=document.getElementById('delSub');
  if(sub){
    const bits=[];
    if(a.acType)bits.push(a.acType);
    if(a.alt)bits.push(Math.round(a.alt/100)*100+' ft');
    if(a.landed)bits.push('aterrizado');
    sub.textContent=(bits.length?bits.join(' · ')+'. ':'')+'Desaparece del radar y del listado. No se puede deshacer.';
  }
  const m=document.getElementById('delModal');if(m)m.style.display='flex';
  return true;
}
function delFlightCancel(){
  _delIdx=-1;_delId='';
  const m=document.getElementById('delModal');if(m)m.style.display='none';
}
function delFlightConfirm(){
  const i=_delIdx,id=_delId;
  delFlightCancel();
  if(i<0||i>=aircraft.length)return;
  // El índice pudo moverse (aterrizaje/limpieza) → revalidar por callsign
  const idx=(aircraft[i].id===id)?i:aircraft.findIndex(x=>x.id===id);
  if(idx<0)return;
  const a=aircraft[idx];
  aircraft.splice(idx,1);
  if(selected===idx)deselect();else if(selected>idx)selected--;
  // Mismas limpiezas que el aterrizaje: RBLs por índice y edición en curso
  _rbls=_rbls.filter(r=>r.idx1!==idx&&r.idx2!==idx);
  _rbls.forEach(r=>{if(r.idx1>idx)r.idx1--;if(r.idx2>idx)r.idx2--;});
  _liveRbls=_liveRbls.filter(r=>r.hex1!==a.id&&r.hex2!==a.id);
  if(typeof _editIdx!=='undefined'&&_editIdx>=0){if(_editIdx===idx)_editIdx=-1;else if(_editIdx>idx)_editIdx--;}
  _tapBlipIdx=-1;_pendingRbl=-1;
  const tc=document.getElementById('tb-count');
  if(tc)tc.textContent=aircraft.filter(x=>!x.landed).length;
  sysLog('✕ VUELO ELIMINADO · '+a.id+(a.acType?' · '+a.acType:'')+' · quedan '+aircraft.length);
  forceRedraw();
}
/** ¿Hay otro modal abierto? (SUPR no debe dispararse encima de ellos) */
function _modalOpenBesides(id){
  return ['devModal','flightsModal','helpModal','frasesModal','offlineModal','offEditModal','starPickModal']
    .some(m=>{const el=document.getElementById(m);return el&&el!==document.getElementById(id)&&getComputedStyle(el).display!=='none';});
}

// ════════════════════════════════════════════════════
//  COMMANDS
// ════════════════════════════════════════════════════
// ── Retardo de reacción del piloto (vida real) ─────────────────────────────
// Llamar ANTES de asignar el nuevo objetivo (tHdg/tAlt/tSpd) cuando la
// instrucción viene del ATC (panel, voz, menú, etiqueta). Guarda el objetivo
// ANTERIOR para que, durante la espera, la física siga la maniobra previa
// (mientras el piloto colaciona y reacciona). Si llega otra instrucción
// antes de expirar, se conserva el objetivo anterior original y el retardo
// se reinicia. La navegación automática (ruta/hold/LOC/GS) NO usa retardo.
function atcReact(a,tipo){
  const now=_simT;
  if(tipo==='hdg'){
    if(!(a.rHdgAt>now&&a._oldTHdg!==undefined))a._oldTHdg=a.tHdg;
    a.rHdgAt=now+REACT_HDG_S;
  }else if(tipo==='alt'){
    if(!(a.rAltAt>now&&a._oldTAlt!==undefined))a._oldTAlt=a.tAlt;
    a.rAltAt=now+REACT_ALT_S;
  }else{
    if(!(a.rSpdAt>now&&a._oldTSpd!==undefined))a._oldTSpd=a.tSpd;
    a.rSpdAt=now+REACT_SPD_S;
  }
}
function applyHdg(){
  const a=cur();if(!a||pendingHdg===null)return;
  atcReact(a,'hdg'); // el piloto inicia el viraje tras el retardo de reacción
  a.tHdg=pendingHdg;a.locMode=false;a.gsMode=false;a.vectored=true;
  a.dctWpt=null;a.hold=null;a.holdPhase=null;a.holdDist=0;
  a.turnDir=hdgTurnDir||null;
  const dirTxt=a.turnDir==='left'?' L':a.turnDir==='right'?' R':'';
  a.lastCmd='HDG '+hdg3(pendingHdg)+'°'+dirTxt;
  sysLog(a.id+' HDG → '+hdg3(pendingHdg)+'°'+dirTxt+' · cancela DCT/HOLD');
  // Readback + TTS
  readback(a,a.turnDir==='left'?'hdg_left':a.turnDir==='right'?'hdg_right':'hdg',pendingHdg);
  pendingHdg=null;updateSB();forceRedraw();
}
function setHdgTurn(dir){
  hdgTurnDir=(hdgTurnDir===dir)?null:dir; // toggle: otro clic cancela
  const bl=document.getElementById('turnLeftBtn'),br=document.getElementById('turnRightBtn');
  if(bl)bl.classList.toggle('on',hdgTurnDir==='left');
  if(br)br.classList.toggle('on',hdgTurnDir==='right');
  sysLog(hdgTurnDir?('Viraje al rumbo asignado: '+(hdgTurnDir==='left'?'IZQUIERDA':'DERECHA'))
    :'Viraje: automático (menor giro)');
  updateSB();
}
function cancelHdg(){pendingHdg=null;hdgTurnDir=null;
  const bl=document.getElementById('turnLeftBtn'),br=document.getElementById('turnRightBtn');
  if(bl)bl.classList.remove('on');if(br)br.classList.remove('on');
  const a=cur();if(a)a.lastCmd=null;updateSB();forceRedraw();}
function holdHdg(){const a=cur();if(!a)return;a.tHdg=Math.round(a.hdg);pendingHdg=a.tHdg;
  a.vectored=true;a.dctWpt=null;a.hold=null;a.holdPhase=null;a.holdDist=0;
  a.turnDir=null;hdgTurnDir=null;
  const bl=document.getElementById('turnLeftBtn'),br=document.getElementById('turnRightBtn');
  if(bl)bl.classList.remove('on');if(br)br.classList.remove('on');
  a.lastCmd='HDG '+hdg3(a.tHdg)+'° (HOLD HDG)';
  sysLog(a.id+' HOLD HDG '+hdg3(a.tHdg)+'° · cancela DCT/HOLD');
  readback(a,'hdg',a.tHdg);updateSB();forceRedraw();}
function selectHdg(v){
  if(v===null||v===undefined||v===''){pendingHdg=null;updateSB();return;}
  pendingHdg=parseInt(v);updateSB();
}
function selectSpd(v){
  const a=cur();if(!a||!v)return;
  const ias=Math.max(100,Math.min(ATC_MAX_IAS,parseInt(v)));
  const minIas=perfMinIas(a.alt),maxIas=perfMaxIas(a.alt);
  if(ias<minIas||ias>maxIas){
    sysLog(a.id+' ✗ '+ias+'kt fuera de rango performance ('+Math.round(minIas)+'-'+Math.round(maxIas)+'kt)');
    readback(a,'perf_reject',ias);updateSB();forceRedraw();return;
  }
  atcReact(a,'spd'); // el piloto reduce/acelera tras el retardo de reacción
  a.tSpd=iasToTas(ias,a.alt);
  a.atcSpd=ias; // instrucción ATC de velocidad
  sysLog(a.id+' IAS→'+ias+'kt (TAS '+Math.round(a.tSpd)+'kt)');
  readback(a,spdReadbackCmd(a,ias),ias);
  updateSB();forceRedraw();
}
function drawHdgDial(){
  const cv=document.getElementById('hdgDial'); if(!cv)return;
  const cx=cv.width/2,cy=cv.height/2,R=88,ctx=cv.getContext('2d');
  const DPR=window.devicePixelRatio||1;
  ctx.clearRect(0,0,cv.width,cv.height);
  // Outer ring
  ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);
  ctx.fillStyle='rgba(1,6,12,.92)';ctx.fill();
  ctx.strokeStyle='rgba(0,180,220,.35)';ctx.lineWidth=1.5*DPR;ctx.stroke();
  // Inner ring
  ctx.beginPath();ctx.arc(cx,cy,R-18*DPR,0,Math.PI*2);
  ctx.strokeStyle='rgba(0,180,220,.15)';ctx.lineWidth=1*DPR;ctx.stroke();
  // Tick marks every 10°
  for(let h=0;h<360;h+=10){
    const a=(h-90)*Math.PI/180;
    const isMajor=h%30===0;
    const len=isMajor?10*DPR:5*DPR;
    const x1=cx+Math.cos(a)*(R-12*DPR),y1=cy+Math.sin(a)*(R-12*DPR);
    const x2=cx+Math.cos(a)*(R-12*DPR-len),y2=cy+Math.sin(a)*(R-12*DPR-len);
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
    ctx.strokeStyle=isMajor?'rgba(0,220,255,.6)':'rgba(0,180,220,.25)';
    ctx.lineWidth=isMajor?1.2*DPR:0.7*DPR;ctx.stroke();
  }
  // Heading labels every 30° — en el borde del aro, amarillo dorado con contorno negro
  ctx.font=`bold ${10*DPR}px Share Tech Mono,monospace`;
  ctx.textAlign='center';ctx.textBaseline='middle';
  const labelR=R-10*DPR;
  for(let h=0;h<360;h+=30){
    const a=(h-90)*Math.PI/180;
    const lx=cx+Math.cos(a)*labelR,ly=cy+Math.sin(a)*labelR;
    ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=2.4*DPR;
    ctx.strokeText(h+'°',lx,ly);
    ctx.fillStyle='#ffd86b';
    ctx.fillText(h+'°',lx,ly);
  }
  // Cardinal N/S/E/W
  [0,90,180,270].forEach((h,i)=>{
    const a=(h-90)*Math.PI/180;
    const lbl=['N','E','S','W'][i];
    ctx.fillStyle=h===0?'#ffdd60':h===180?'#60c8e0':'rgba(0,220,255,.7)';
    ctx.font=`bold ${11*DPR}px Share Tech Mono,monospace`;
    ctx.fillText(lbl,cx+Math.cos(a)*(R-36*DPR),cy+Math.sin(a)*(R-36*DPR));
  });
  // Selected heading indicator
  if(pendingHdg!==null){
    const a=(pendingHdg-90)*Math.PI/180;
    const tipX=cx+Math.cos(a)*(R-6*DPR),tipY=cy+Math.sin(a)*(R-6*DPR);
    const baseX=cx+Math.cos(a)*(R-16*DPR),baseY=cy+Math.sin(a)*(R-16*DPR);
    const perpA=a+Math.PI/2;
    const w=4*DPR;
    ctx.beginPath();
    ctx.moveTo(tipX,tipY);
    ctx.lineTo(baseX+Math.cos(perpA)*w,baseY+Math.sin(perpA)*w);
    ctx.lineTo(baseX-Math.cos(perpA)*w,baseY-Math.sin(perpA)*w);
    ctx.closePath();
    ctx.fillStyle='rgba(0,230,255,.9)';ctx.fill();
    // Center heading value
    ctx.fillStyle='#b0e8ff';ctx.font=`bold ${16*DPR}px Share Tech Mono,monospace`;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(hdg3(pendingHdg)+'°',cx,cy+2*DPR);
  } else {
    ctx.fillStyle='#407090';ctx.font=`${13*DPR}px Share Tech Mono,monospace`;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('—°',cx,cy+2*DPR);
  }
}
function clickHdgDial(ev){
  const cv=document.getElementById('hdgDial'); if(!cv)return;
  const rect=cv.getBoundingClientRect();
  const cx=rect.width/2,cy=rect.height/2;
  const dx=ev.clientX-rect.left-cx,dy=ev.clientY-rect.top-cy;
  const dist=Math.hypot(dx,dy);
  const R=88; // matches drawHdgDial
  if(dist<R*0.35||dist>R+4)return; // too close to center or outside ring
  let hdg=(Math.atan2(dy,dx)*180/Math.PI+90+360)%360;
  hdg=Math.round(hdg/10)*10;
  if(hdg===360)hdg=0;
  selectHdg(hdg);
}
// Dirección del readback de nivel: ASCENSO/DESCENSO según la comparación
// del nivel asignado con la altitud actual de la aeronave.
function levelDir(a,alt){return alt>a.alt?'climb':alt<a.alt?'descend':'level';}
// ── Códigos de pista 001-005: NO son niveles de vuelo ──────────────────────
// Al "seleccionar" estos valores identifican la pista o el procedimiento a
// utilizar (AIP/DAP): 001 aprox IFR 17L, 002 aprox visual 17L, 003 aprox IFR
// 17R, 004 aprox visual 17R, 005 ingreso VFR especial SCEL. El piloto NO los
// colaciona como nivel — el código ACCIONA el procedimiento (apprAuth) y la
// autorización de aproximación sí se colaciona (readback appr_ils/appr_visual).
const RWY_CODES={
  1:'aproximación IFR a pista 17L',
  2:'aproximación visual a pista 17L',
  3:'aproximación IFR a pista 17R',
  4:'aproximación visual a pista 17R',
  5:'ingreso VFR especial a SCEL'
};
// Procedimiento que ACCIONA cada código (AIP/DAP SCEL): el código NO baja a la
// aeronave a 100-500 ft, sino que autoriza la aproximación/ingreso real.
// 005 (ingreso VFR especial) no tiene mecanismo VFR en el simulador: se ejecuta
// como aproximación visual a la pista principal 17L (entra visual y aterriza).
const RWY_CODE_ACT={
  1:['ILS','17L'],
  2:['VISUAL','17L'],
  3:['ILS','17R'],
  4:['VISUAL','17R'],
  5:['VFR','17L']
};
function isRwyCode(fl){return Number(fl)>=1&&Number(fl)<=5;}
function applyFL(){
  const a=cur();if(!a)return;
  const sel=document.getElementById('flSelect');
  const v=parseInt(sel.value);
  if(isNaN(v))return;
  const fl=Math.round(v/100);
  if(isRwyCode(fl)){
    // Código de pista/procedimiento: NO es un nivel — no se toca la altitud
    // asignada y se ACCIONA el procedimiento (autorización de aproximación).
    // El código se guarda en apprCode para mostrarlo en la etiqueta (campo de
    // nivel autorizado) como codificación ATC C001-C005 — no como FL.
    sysLog(a.id+' ← CÓDIGO '+String(fl).padStart(3,'0')+' · '+RWY_CODES[fl]);
    a.apprCode=fl;
    const act=RWY_CODE_ACT[fl];
    apprAuth(a,act[0],act[1]);
  }else{
    atcReact(a,'alt'); // el piloto inicia el ascenso/descenso tras el retardo
    a.tAlt=v;a.locMode=false;a.gsMode=false;a.vectored=true;a.atcAlt=true;
    a.cfl=Math.round(v/100);a.assignedFL=Math.round(v/100);a.selAlt=v;
    a.apprCode=null; // nivel real reemplaza al código de aproximación
    const lbl=v>=1000?'FL'+String(fl).padStart(3,'0'):'F'+String(fl).padStart(3,'0');
    sysLog(a.id+' ALT → '+lbl+' ('+v+'ft)');
    readback(a,levelDir(a,v),fl);
  }
  updateSB();forceRedraw();
}
function flStep(d){
  const a=cur();if(!a)return;
  const step=d*100;
  const newAlt=Math.max(0,Math.min(45000,a.tAlt+step));
  const fls=Math.round(newAlt/100);
  if(isRwyCode(fls)){
    // Al caer en un código de pista: NO es un nivel — no se toca la altitud
    // asignada y se ACCIONA el procedimiento (autorización de aproximación).
    sysLog(a.id+' ← CÓDIGO '+String(fls).padStart(3,'0')+' · '+(RWY_CODES[fls]||''));
    a.apprCode=fls; // mostrable en etiqueta como C001-C005 (no es nivel)
    const act=RWY_CODE_ACT[fls];
    apprAuth(a,act[0],act[1]);
  }else{
    atcReact(a,'alt'); // el piloto inicia el ascenso/descenso tras el retardo
    a.tAlt=newAlt;
    a.locMode=false;a.gsMode=false;a.vectored=true;a.atcAlt=true;
    a.cfl=Math.round(a.tAlt/100);a.assignedFL=a.cfl;a.selAlt=a.tAlt;
    a.apprCode=null; // nivel real reemplaza al código de aproximación
    sysLog(a.id+' ALT → FL'+String(fls).padStart(3,'0')+' ('+a.tAlt+'ft)');
    readback(a,levelDir(a,a.tAlt),fls);
  }
  updateSB();forceRedraw();
}
function interceptLoc(rwy){
  const a=cur();if(!a)return;
  const newRwy=(rwy==='17R')?'17R':'17L';
  // ── Contingencia: cambio rápido de pista (switch) ──
  // Si ya está en LOC/GS en OTRA pista, permite el cambio sin bloquear.
  if(a.locMode||a.gsMode){
    if(a.locRwy===newRwy){sysLog(a.id+' ya en LOC '+newRwy+' activo — sin cambio');return;}
    sysLog(a.id+' ← CONTINGENCIA: LOC '+a.locRwy+' → '+newRwy+' · cambio de pista');
    a.locRwy=newRwy;a.gsMode=false;a._locRep=false;
    a.lastCmd='LOC '+newRwy;
    readback(a,'loc',newRwy);
    updateSB();forceRedraw();
    return;
  }
  const d=locDiff(a.hdg);
  if(d>LOC_MAX){sysLog('? '+a.id+' '+Math.round(d)+' grados del eje (> '+LOC_MAX+') - asigna un rumbo dentro del margen');return;}
  // Interceptacion manual: misma regla que el vector final (EN el IF o al norte).
  if(!locCaptureOk(a,newRwy)){sysLog('? '+a.id+' aun al SUR del IF ('+(newRwy==='17R'?'SEDPA':'TEGEB')+') - mantenga el vector; el LOC se captura en el IF o al norte');return;}
  if(!locConverging(a,newRwy)){sysLog('? '+a.id+' rumbo '+hdg3(a.hdg)+' no converge al eje de '+newRwy+' - asigna un rumbo de interceptacion (margen '+LOC_MAX+' grados)');return;}
  // Arma la interceptacion: la aeronave mantiene el rumbo asignado y captura en el
  // punto de anticipacion (viraje de regimen), igual que el vector final por voz.
  a.vecFinal=newRwy;
  a.locMode=false;a.gsMode=false;a._locRoll=false;
  a._locNoConv=false;a._locWaitIf=false;
  a.turnDir=null;
  a.tAlt=ILS_INTERCEPT_ALT;a._gsNoCap=false;  a.lastCmd='LOC '+newRwy+' ARMADO';
  sysLog(a.id+' LOC '+newRwy+' ARMADO - rumbo '+hdg3(a.hdg)+' a '+Math.round(d)+' grados del eje, captura en '+locLeadNm(a,d).toFixed(2)+' NM');
  updateSB();
}
// ⇒ TRANSFERIR TWR (botón sidebar) — hand-off a Santiago Torre 118.1.
// La AERONAVE colaciona la nueva frecuencia dígito a dígito:
//   ES "... contacto Santiago Torre uno uno ocho coma uno"
//   EN "... contact Santiago Tower one one eight decimal one"
// (idioma según aeronave vía _speechLangForId → readback(a,'twr','')).
function transferTwr(a){a=a||cur();
  if(!a){sysLog('⚠ Selecciona una aeronave para transferir a Torre');return;}
  a.handedOff=true;a.lastCmd='→ TWR 118.1';
  sysLog(a.id+' → TRANSFERIDO A SANTIAGO TORRE 118.1');
  vFbk.textContent='✓ '+a.id+' CONTACTO TWR 118.1';
  updateSB();forceRedraw();
  readback(a,'twr','');}
function togglePause(){paused=!paused;
  document.getElementById('pauseBtn').textContent=paused?'▶':'⏸';
  const spb=document.getElementById('simPauseBtn');
  if(spb){spb.textContent=paused?'▶ PLAY':'⏸ PAUSA';spb.classList.toggle('paused',paused);}
  document.getElementById('tb-state').textContent=paused?'PAUSA':'ACTIVO';forceRedraw();}

// ── HOLDING PATTERN COMMANDS ────────────────────────
function applyHold(){
  const a=cur();if(!a)return;
  const sel=document.getElementById('holdSelectAC');
  if(!sel)return; // panel HOLDING eliminado del sidebar; HOLD vía voz/menú contextual
  const name=sel.value;
  if(!name){sysLog('⚠ Selecciona un patrón de espera o LEAVE HOLDING');return;}

  // ── LEAVE HOLDING ─────────────────────────────
  if(name==='LEAVE'){
    if(!a.hold){sysLog('⚠ Sin HOLD asignado');return;}
    const hp=HOLD_PATTERNS[a.hold];
    sysLog(a.id+' ABANDONA HOLD '+a.hold+' · retomando STAR');
    readback(a,'leave',hp?hp.fix:a.hold);
    _releaseHoldSpeed(a);
    a.hold=null;a.holdPhase=null;a.holdDist=0;
    delete a._heldRep;
    a.expectAppr=null;
    a.vectored=false; // Resume STAR / ruta
    a.lastCmd='SIN INSTRUCCIÓN';
    sel.value='';
    updateSB();forceRedraw();
    return;
  }

  // ── Asignar HOLD ──────────────────────────────
  if(!HOLD_PATTERNS[name]){sysLog('⚠ Patrón de espera no encontrado');return;}
  const hp=HOLD_PATTERNS[name];
  // Nivel autorizado por ATC: si es inferior al nivel de espera publicado,
  // el piloto RECHAZA y pide confirmación (no ingresa al patrón).
  if(a.tAlt<hp.alt){
    const c=resolveCallsign(a.id);
    const useEs=_speechLangForId(a.id)==='es';
    const msg=useEs
      ? c+', nivel inferior al nivel de espera publicado en la STAR, confirme nivel'
      : c+', level below the published holding level on the STAR, confirm level';
    sysLog(a.id+' ⚠ NIVEL '+Math.round(a.tAlt/100)+' < PUBLICADO FL'+Math.round(hp.alt/100)+' en '+name+' — PILOTO RECHAZA');
    pilotSay(msg,a.id);
    sel.value='';
    return;
  }
  a.hold=name;
  a.holdPhase='tofix';
  a.holdDist=0;
  a._heldRep=false;      // "establecido en espera" se reporta una sola vez al entrar
  a._preHoldSpd=a.tSpd;  // guarda la velocidad previa para restaurarla al abandonar
  atcReact(a,'hdg'); // el piloto vira hacia el fix de espera tras el retardo
  // Ingresar al patrón AL NIVEL AUTORIZADO POR ATC (no al nivel publicado del patrón)
  a.atcAlt=true;
  if(hp.spd){atcReact(a,'spd');a.tSpd=hp.spd;} // Reducir a velocidad de espera (con retardo de reacción)
  a.lastCmd='HOLD '+name;
  a.dctWpt=null;
  readback(a,'hold',name);

  // ¿El punto de espera está en la ruta STAR y no lo hemos pasado aún?
  // Si la aeronave fue vectorizada (heading), NO seguir la STAR aunque
  // el fix esté en ruta — ir directo, y avanzar routeIdx para que al
  // ABANDONAR ESPERA retome desde el punto siguiente correcto.
  const fixInRoute=a.route && a.route.some((wp,i)=>i>a.routeIdx && wp===hp.fix);
  // ¿Fix no en STAR pero hay viaWpt intermedio en la ruta?
  const viaWptAhead=!fixInRoute && hp.viaWpt && a.route &&
    a.route.some((wp,i)=>i>a.routeIdx && wp===hp.viaWpt);
  if(fixInRoute && !a.vectored){
    // Seguir STAR hasta el fix, luego iniciar espera automáticamente
    a.vectored=false;
    sysLog(a.id+' → HOLD '+name+' · siguiendo STAR hasta '+name);
  } else if(viaWptAhead && !a.vectored){
    // Seguir STAR hasta el viaWpt (PUMAR), luego transición automática al hold
    a.vectored=false;
    sysLog(a.id+' → HOLD '+name+' · siguiendo STAR hasta PUMAR luego '+name);
  } else {
    // Ir directo al fix (fix no en ruta, o aeronave vectorizada)
    a.vectored=true;
    sysLog(a.id+' → HOLD '+name+' directo a '+name+' /'+hp.inbound+'° '+(hp.turn==='left'?'IZQ':'DER'));
    // Avanzar routeIdx hasta el fix para que ABANDONAR HOLD retome la STAR
    // desde el waypoint siguiente al fix, no desde atrás.
    if(fixInRoute && a.route){
      for(let i=a.routeIdx+1;i<a.route.length;i++){
        if(a.route[i]===hp.fix){ a.routeIdx=i; break; }
      }
    }
  }
  sel.value='';
  updateSB();forceRedraw();
}
// ── Hold context popup ───────────────────────────────────
// Reverse lookup: WPT.name → string name (built once)
let _wptNameMap=null;
function _buildWptNameMap(){
  _wptNameMap={};
  for(const key of Object.keys(WPT)){
    const v=WPT[key];
    if(v && typeof v.x==='number' && typeof v.y==='number'){
      _wptNameMap[key]=v;
    }
  }
}
function _wptName(w){
  if(!w||typeof w!=='object')return null;
  if(w.name)return w.name;
  if(!_wptNameMap)_buildWptNameMap();
  for(const key of Object.keys(_wptNameMap)){
    if(_wptNameMap[key]===w)return key;
  }
  return null;
}
let _ctxAcIdx=-1;
let _liveCtxIdx=-1; // index in liveAircraft[]
let _routeCtxIdx=-1; // index in aircraft[] para el popup ROUTE

// ── LIVE aircraft right-click context popup ──────────
function showLiveCtx(li,clientX,clientY){
  _liveCtxIdx=li;
  const a=liveAircraft[li];
  if(!a)return;
  const cs=a.cs||a.hex.toUpperCase();
  document.getElementById('liveCtxLabel').textContent=cs;
  const fl=a.alt>0?'FL'+String(Math.round(a.alt/100)).padStart(3,'0'):'---';
  const gs=a.spd>0?String(Math.round(a.spd))+' kt':'--- kt';
  const hd=a.hdg==null?'---°':hdg3(a.hdg)+'°';
  const tipo=a.tipo||a.type||'?';
  document.getElementById('liveCtxInfo').innerHTML=
    '<div style="color:#8098a0">'+tipo+'</div>'+
    '<div style="display:flex;gap:10px">'+
      '<span><span style="color:#00e87a">'+fl+'</span></span>'+
      '<span><span style="color:#60c8ff">'+gs+'</span></span>'+
      '<span><span style="color:#f0c040">'+hd+'</span></span>'+
    '</div>';
  // Position popup
  const pop=document.getElementById('liveCtxPopup');
  pop.style.display='block';
  const pw=165,ph=55;
  let px=Math.min(clientX,window.innerWidth-pw-8);
  let py=Math.min(clientY,window.innerHeight-ph-8);
  if(px<8)px=8;if(py<8)py=8;
  pop.style.left=px+'px';pop.style.top=py+'px';
}
function closeLiveCtx(){
  document.getElementById('liveCtxPopup').style.display='none';
  _liveCtxIdx=-1;
}
function liveCtxRbl(){
  if(_liveCtxIdx<0||_liveCtxIdx>=liveAircraft.length){closeLiveCtx();return;}
  const hex=liveAircraft[_liveCtxIdx].hex;
  if(!hex){closeLiveCtx();return;}
  _pendingLiveRbl=hex;_liveRblCursor=null;
  closeLiveCtx();
  const a=liveAircraft[_liveCtxIdx];
  sysLog('RBL LIVE: '+(a.cs||hex)+' → clic izquierdo en otro LIVE BLIP o en el mapa para completar');
}
function liveCtxCenter(){
  if(_liveCtxIdx<0||_liveCtxIdx>=liveAircraft.length){closeLiveCtx();return;}
  const a=liveAircraft[_liveCtxIdx];
  const _cp=ll2xy(a.lat,a.lon);panX=_cp.x;panY=_cp.y;
  forceRedraw();
  closeLiveCtx();
  sysLog('Centrado en '+(a.cs||a.hex));
}

function showHoldCtx(acIdx,clientX,clientY){
  _ctxAcIdx=acIdx;
  closeCflCtx(); // un solo popup a la vez
  const a=aircraft[acIdx];
  if(!a)return;
  if(a.landed)return;
  const id=a.id;
  document.getElementById('ctxLabel').textContent=id;
  // Populate HOLD dropdown — SOLO el nombre del patrón (los detalles ocupan mucho espacio)
  const holdSel=document.getElementById('ctxHoldSelect');
  holdSel.innerHTML='<option value="">— SIN HOLD —</option>';
  Object.keys(HOLD_PATTERNS).forEach(name=>{
    const opt=document.createElement('option');
    opt.value=name;
    opt.textContent=name;
    if(name===a.hold)opt.selected=true;
    holdSel.appendChild(opt);
  });
  // Populate DCT dropdown with waypoints ahead on route
  const dctSel=document.getElementById('ctxDctSelect');
  dctSel.innerHTML='<option value="">— SELECCIONE —</option>';
  if(a.route && !_wptNameMap)_buildWptNameMap();
  if(a.route){
    for(let i=a.routeIdx+1;i<a.route.length;i++){
      const w=a.route[i];
      const wn=_wptName(w);
      if(wn){
        const opt=document.createElement('option');
        opt.value=wn;
        opt.textContent=wn+' '+(w.alt?'FL'+Math.round(w.alt/100):'');
        dctSel.appendChild(opt);
      }
    }
  }
  if(dctSel.options.length<2){
    const opt=document.createElement('option');
    opt.value='';opt.textContent='— SIN RUTA —';
    dctSel.appendChild(opt);
  }
  // Default to HOLD tab
  switchCtxTab('hold');
  // Position popup — tamaño REAL (la ventana es más grande ahora: vertical)
  const pop=document.getElementById('holdCtxPopup');
  pop.style.display='block';
  const pw=pop.offsetWidth||190, ph=pop.offsetHeight||160;
  let px=Math.min(clientX,window.innerWidth-pw-8);
  let py=Math.min(clientY,window.innerHeight-ph-8);
  if(px<8)px=8;if(py<8)py=8;
  pop.style.left=px+'px';pop.style.top=py+'px';
}
function switchCtxTab(tab){
  document.getElementById('ctxHoldSection').style.display=tab==='hold'?'block':'none';
  document.getElementById('ctxDctSection').style.display=tab==='dct'?'block':'none';
  document.getElementById('ctxOpcSection').style.display=tab==='opc'?'block':'none';
  document.getElementById('ctxTxtSection').style.display=tab==='txt'?'block':'none';
  const tabs={hold:'ctxTabHold',dct:'ctxTabDct',opc:'ctxTabOpc',txt:'ctxTabTxt'};
  const accents={hold:'#3dd6c3',dct:'#6aa9ff',opc:'#e3c46a',txt:'#7fd4e6'};
  Object.entries(tabs).forEach(([k,id])=>{
    const el=document.getElementById(id);
    if(!el) return;
    if(k===tab){el.style.background='rgba(255,255,255,.08)';el.style.color=accents[k];el.style.border='1px solid '+accents[k];el.style.boxShadow='inset 0 0 0 1px rgba(255,255,255,.02)';}
    else{el.style.background='rgba(255,255,255,.03)';el.style.color='#9fb3c2';el.style.border='1px solid rgba(255,255,255,.08)';el.style.boxShadow='none';}
  });
  if(tab==='opc'){const a=_ctxAcIdx>=0?aircraft[_ctxAcIdx]:null;document.getElementById('ctxOpcInput').value=a?a.opcode||'':'';}
  if(tab==='txt'){const a=_ctxAcIdx>=0?aircraft[_ctxAcIdx]:null;document.getElementById('ctxTxtInput').value=a?a.txt||'':'';}
}
function _ctxAc(){return _ctxAcIdx>=0?aircraft[_ctxAcIdx]:null;}
function validOpcCtx(){const a=_ctxAc();if(!a){closeHoldCtx();return;}a.opcode=(document.getElementById('ctxOpcInput').value||'').substring(0,13).toUpperCase();a.lastCmd='OPCODE: '+a.opcode;if(a.opcode==='RT')applyOpcodeRT(a);sysLog(a.id+' ← OPCODE: '+a.opcode);updateSB();forceRedraw();closeHoldCtx();}
function resetOpcCtx(){const a=_ctxAc();if(!a){closeHoldCtx();return;}a.opcode='';sysLog(a.id+' ← OPCODE RESET');updateSB();forceRedraw();closeHoldCtx();}
function validTxtCtx(){const a=_ctxAc();if(!a){closeHoldCtx();return;}a.txt=(document.getElementById('ctxTxtInput').value||'').substring(0,12).toUpperCase();a.lastCmd='TXT: '+a.txt;sysLog(a.id+' ← TXT: '+a.txt);updateSB();forceRedraw();closeHoldCtx();}
function resetTxtCtx(){const a=_ctxAc();if(!a){closeHoldCtx();return;}a.txt='';sysLog(a.id+' ← TXT RESET');updateSB();forceRedraw();closeHoldCtx();}
function closeHoldCtx(){
  document.getElementById('holdCtxPopup').style.display='none';
  _ctxAcIdx=-1;
}
function applyHoldCtx(){
  const sel=document.getElementById('ctxHoldSelect');
  const name=sel.value;
  if(!name){sysLog('⚠ Selecciona un patrón de espera');closeHoldCtx();return;}
  const a=_ctxAcIdx>=0?aircraft[_ctxAcIdx]:null;
  if(!a){closeHoldCtx();return;}
  selected=_ctxAcIdx;updateSB();
  const hp=HOLD_PATTERNS[name];
  // Nivel autorizado por ATC: si es inferior al nivel de espera publicado,
  // el piloto RECHAZA y pide confirmación (no ingresa al patrón).
  if(a.tAlt<hp.alt){
    const c=resolveCallsign(a.id);
    const useEs=_speechLangForId(a.id)==='es';
    const msg=useEs
      ? c+', nivel inferior al nivel de espera publicado en la STAR, confirme nivel'
      : c+', level below the published holding level on the STAR, confirm level';
    sysLog(a.id+' ⚠ NIVEL '+Math.round(a.tAlt/100)+' < PUBLICADO FL'+Math.round(hp.alt/100)+' en '+name+' — PILOTO RECHAZA');
    pilotSay(msg,a.id);
    closeHoldCtx();
    return;
  }
  a.hold=name;a.holdPhase='tofix';a.holdDist=0;
  a._heldRep=false;      // "establecido en espera" se reporta una sola vez al entrar
  a._preHoldSpd=a.tSpd;  // guarda la velocidad previa para restaurarla al abandonar
  // HOLD cancela gu?a vectorial / interceptaci?n / aproximaci?n previa y manda al patr?n.
  a.vectored=true;
  a.dctWpt=null;
  a.locMode=false; a.gsMode=false; a._locRep=false;
  a.vecFinal=null; a.apprAuth=null; a.visualMode=false;
  a.turnDir=null;
  atcReact(a,'hdg'); // el piloto vira hacia el fix de espera tras el retardo
  a.atcAlt=true;
  a.expectAppr=null; // nuevo hold por men?: sin hora de expectativa
  if(hp.spd){atcReact(a,'spd');a.tSpd=hp.spd;}
  a.lastCmd='HOLD '+name;
  const fixInRoute=a.route && a.route.some((wp,i)=>i>a.routeIdx && wp===hp.fix);
  const viaWptAhead=!fixInRoute && hp.viaWpt && a.route &&
    a.route.some((wp,i)=>i>a.routeIdx && wp===hp.viaWpt);
  if(fixInRoute && !a.vectored){
    a.vectored=true; // HOLD prioritario sobre gu?a/localizador
    sysLog(a.id+' → HOLD '+name+' · siguiendo STAR hasta '+name);
  } else if(viaWptAhead && !a.vectored){
    a.vectored=true; // HOLD prioritario
    sysLog(a.id+' → HOLD '+name+' · siguiendo STAR hasta PUMAR luego '+name);
    } else {
      a.vectored=true;
      sysLog(a.id+' → HOLD '+name+' directo a '+name+' /'+hp.inbound+'° '+(hp.turn==='left'?'IZQ':'DER'));
    if(fixInRoute && a.route){
      for(let i=a.routeIdx+1;i<a.route.length;i++){
        if(a.route[i]===hp.fix){ a.routeIdx=i; break; }
      }
    }
  }
  readback(a,'hold',name);
  closeHoldCtx();forceRedraw();
}
function applyDctCtx(){
  const sel=document.getElementById('ctxDctSelect');
  const wptName=sel.value;
  if(!wptName){sysLog('⚠ Selecciona un waypoint');closeHoldCtx();return;}
  const a=_ctxAcIdx>=0?aircraft[_ctxAcIdx]:null;
  if(!a){closeHoldCtx();return;}
  selected=_ctxAcIdx;updateSB();
  const wpt=WPT[wptName];
  if(!wpt){sysLog('⚠ Waypoint '+wptName+' no encontrado');closeHoldCtx();return;}
  a.vectored=true;a.locMode=false;a.gsMode=false;
  a.hold=null;a.holdPhase=null;a.holdDist=0;
  a.expectAppr=null;
  a.turnDir=null; // DCT dirige el avión: cancela viraje forzado LEFT/RIGHT
  a.lastCmd='DCT → '+wptName;
  a.dctWpt=wpt; // Guardamos el waypoint DCT para tracking continuo
  atcReact(a,'hdg'); // el piloto inicia el viraje hacia el DCT tras el retardo
  a.tHdg=Math.round((Math.atan2(wpt.x-a.x,wpt.y-a.y)*180/Math.PI+360)%360);
  // NO avanzamos routeIdx — la ruta original se conserva intacta
  // para que el piloto pueda: (a) hacer otro DCT a cualquier punto de la STAR,
  // (b) ver la ruta completa dibujada, (c) retomar la STAR luego con vectored=false.
  sysLog(a.id+' DCT '+wptName+' · rumbo '+hdg3(a.tHdg)+'° · ruta preservada');
  readback(a,'direct',wptName);
  closeHoldCtx();forceRedraw();
}
function leaveHoldCtx(){
  const a=_ctxAcIdx>=0?aircraft[_ctxAcIdx]:null;
  if(!a||!a.hold){closeHoldCtx();return;}
  selected=_ctxAcIdx;updateSB();
  const hp=HOLD_PATTERNS[a.hold];
  sysLog(a.id+' ABANDONA HOLD '+a.hold+' · retomando STAR');
  readback(a,'leave',hp?hp.fix:a.hold);
  _releaseHoldSpeed(a);
  a.hold=null;a.holdPhase=null;a.holdDist=0;
  delete a._heldRep;
  a.expectAppr=null;
  a.vectored=false;a.dctWpt=null;
  closeHoldCtx();forceRedraw();
}
/** TRANSFER desde el men? contextual: entrega el tr?nsito a OTRA DEPENDENCIA.
 *  No es el hand-off espec?fico a Torre del panel lateral (transferTwr). */
function transferTwrCtx(){
  const a=_ctxAc();
  if(!a){closeHoldCtx();return;}
  selected=_ctxAcIdx;updateSB();
  a.handedOff=true;
  a.transferred=true;
  a.lastCmd='TRANSFER';
  sysLog(a.id+' TRANSFER a otra dependencia');
  if(typeof vFbk!=='undefined'&&vFbk)vFbk.textContent='? '+a.id+' TRANSFER';
  forceRedraw();
  closeHoldCtx();
}
/** ACCEPT desde el men? contextual: acepta tr?nsito desde OTRA DEPENDENCIA.
 *  Al aceptar, la etiqueta deja de parpadear en naranjo y pasa al azul
 *  de los vuelos bajo control radar (limpia handoff/handedOff). */
function acceptDepCtx(){
  const a=_ctxAc();if(!a){closeHoldCtx();return;}
  a.handoffPending=false;
  a.handedOff=false;
  a.transferred=false;
  a.lastCmd='ACCEPT';
  selected=_ctxAcIdx;updateSB();
  sysLog(a.id+' ACCEPT ? tr?nsito aceptado desde otra dependencia');
  if(typeof vFbk!=='undefined'&&vFbk)vFbk.textContent='? '+a.id+' ACCEPT';
  forceRedraw();
  closeHoldCtx();
}

// ── ROC/ROD — razón de ascenso/descenso MIN/MAX según la tabla BADA ──
let _rocRodMode=null; // 'roc' | 'rod'
/** Rangos MIN/MAX de la razón vertical según la performance Eurocontrol (BADA)
 *  ROC: climb_ROC (baja altura) vs machClimb_ROC (alta altura).
 *  ROD: desc_ROD (≥FL240) vs desc240_ROD (media) vs appr_ROD (aproximación). */
function _rocRodRates(mode,perf){
  const p=perf||((cur()&&cur().perf)||null);
  if(!p)return null;
  if(mode==='roc'){
    // MIN/MAX de la tabla BADA: MAX = razón normal de ascenso (climb_ROC),
    // MIN = razón reducida en régimen Mach (machClimb_ROC ≤ climb_ROC).
    // (Antes: lo=climb_ROC y hi=max(...) → MIN y MAX idénticos, sin efecto.)
    const vals=[p.climb_ROC,p.machClimb_ROC||p.climb_ROC];
    return{min:Math.min.apply(null,vals),max:Math.max.apply(null,vals)};
  }
  const vals=[p.desc_ROD,p.desc240_ROD||p.desc_ROD,p.appr_ROD||p.desc_ROD];
  return{min:Math.min.apply(null,vals),max:Math.max.apply(null,vals)};
}
function openRocRod(mode,ev){
  if(ev&&ev.stopPropagation)ev.stopPropagation(); // no cerrar con este mismo clic
  const _pop=document.getElementById('rocRodMenu');
  if(_rocRodMode===mode&&_pop.style.display==='block'){closeRocRod();return;} // segundo clic → cerrar
  const a=cur();
  if(!a){sysLog('⚠ Selecciona una aeronave para ROC/ROD');return;}
  if(!a.perf){sysLog('⚠ '+a.id+' · sin datos BADA para ROC/ROD');return;}
  _rocRodMode=mode;
  const r=_rocRodRates(mode,a.perf);
  if(!r){closeRocRod();return;}
  document.getElementById('rrTitle').textContent=mode==='roc'?'ROC · RAZÓN ASC':'ROD · RAZÓN DESC';
  document.getElementById('rrMinVal').textContent=r.min;
  document.getElementById('rrMaxVal').textContent=r.max;
  document.getElementById('rrHint').textContent='BADA '+a.acType+' · '+(mode==='roc'?'ascenso':'descenso');
  const active=mode==='roc'?a.rocSel:a.rodSel;
  const mn=document.getElementById('rrMinBtn'),mx=document.getElementById('rrMaxBtn');
  mn.style.borderColor=active==='min'?'#0f7b52':'#8a9098';
  mn.style.boxShadow=active==='min'?'0 0 6px rgba(15,123,82,.55)':'none';
  mn.style.background=active==='min'?'#d8f5e6':'#eef1f4';
  mx.style.borderColor=active==='max'?'#0f7b52':'#8a9098';
  mx.style.boxShadow=active==='max'?'0 0 6px rgba(15,123,82,.55)':'none';
  mx.style.background=active==='max'?'#d8f5e6':'#eef1f4';
  const pop=document.getElementById('rocRodMenu');
  pop.style.display='block';
  let px=8,py=8;
  const btn=(ev&&ev.currentTarget)?ev.currentTarget:null;
  if(btn){
    const b=btn.getBoundingClientRect();
    const pw=pop.offsetWidth||180, ph=pop.offsetHeight||130;
    px=b.left; py=b.bottom+6;
    if(px+pw>window.innerWidth-8)px=window.innerWidth-pw-8;
    if(py+ph>window.innerHeight-8)py=Math.max(8,b.top-ph-6);
    if(px<8)px=8;
  }
  pop.style.left=px+'px';pop.style.top=py+'px';
}
function applyRocRod(kind){
  const a=cur();
  if(!a||!_rocRodMode){closeRocRod();return;}
  const r=_rocRodRates(_rocRodMode,a.perf);
  if(!r){closeRocRod();return;}
  const val=kind==='min'?r.min:r.max;
  if(_rocRodMode==='roc'){a.rocSel=kind;}else{a.rodSel=kind;}
  a.lastCmd=(_rocRodMode==='roc'?'ROC':'ROD')+' '+kind.toUpperCase()+' '+val+' ft/min';
  sysLog(a.id+' ← '+a.lastCmd);
  updateSB();forceRedraw();
  closeRocRod();
}
function closeRocRod(){
  document.getElementById('rocRodMenu').style.display='none';
  _rocRodMode=null;
}
// ── Popup ROUTE: click derecho sobre el símbolo de posición radar ──
function showRouteCtx(acIdx,clientX,clientY){
  _routeCtxIdx=acIdx;
  const a=aircraft[acIdx];
  if(!a)return;
  document.getElementById('routeCtxLabel').textContent=a.id;
  const btn=document.getElementById('routeCtxBtn');
  btn.className='route-btn '+(a.showRoute?'on':'off');
  btn.textContent='ROUTE '+(a.showRoute?'●':'○');
  const hbtn=document.getElementById('haloCtxBtn');
  hbtn.className='route-btn halo '+(a.showHalo?'on':'off');
  hbtn.textContent='HALO '+(a.showHalo?(haloRadiusNm(a)+'NM ●'):'○');
  const pop=document.getElementById('routeCtxPopup');
  pop.style.display='block';
  // Adosado al símbolo de posición radar (blip), no al cursor
  const pos=acXY(a);
  const rect=RC.getBoundingClientRect();
  const sx=rect.left+pos.x/DPR, sy=rect.top+pos.y/DPR;
  const pw=120,ph=76;
  let px=sx+14,py=sy-14;
  if(px+pw>window.innerWidth-8)px=sx-pw-14;
  if(py+ph>window.innerHeight-8)py=sy-ph+14;
  if(px<8)px=8;if(py<8)py=8;
  pop.style.left=px+'px';pop.style.top=py+'px';
}
function toggleRouteCtx(){
  const a=_routeCtxIdx>=0?aircraft[_routeCtxIdx]:null;
  if(!a){closeRouteCtx();return;}
  a.showRoute=!a.showRoute;
  // Exclusivo: al mostrar la ruta de esta aeronave se oculta la de cualquier otra
  if(a.showRoute){
    for(const o of aircraft){
      if(o!==a&&o.showRoute){o.showRoute=false;sysLog(o.id+' ← RUTA OCULTA (otra aeronave activó ROUTE)');}
    }
  }
  sysLog(a.id+' ← RUTA '+(a.showRoute?'VISIBLE':'OCULTA'));
  forceRedraw();
  closeRouteCtx();
}
/** Radio del HALO según los mínimos de separación vigentes:
 *  5 NM en o por encima de FL250 · 3 NM por debajo de FL250.
 *  Se evalúa en cada dibujo: si la aeronave cruza FL250 con el HALO activo,
 *  el círculo cambia de radio en vivo. */
function haloRadiusNm(a){
  return (a&&a.alt>=25000)?5:3;
}
/** HALO — círculo verde intenso alrededor de la aeronave (click derecho). */
function toggleHaloCtx(){
  const a=_routeCtxIdx>=0?aircraft[_routeCtxIdx]:null;
  if(!a){closeRouteCtx();return;}
  a.showHalo=!a.showHalo;
  const r=haloRadiusNm(a);
  sysLog(a.id+' ← HALO '+r+'NM ('+(a.alt>=25000?'≥FL250':'<FL250')+') '+(a.showHalo?'ACTIVO':'OFF'));
  forceRedraw();
  closeRouteCtx();
}
function closeRouteCtx(){
  document.getElementById('routeCtxPopup').style.display='none';
  _routeCtxIdx=-1;
}
// Dibuja la ruta (SID + autorización IFR) de aeronaves con showRoute=true
/** Cota para rótulos de ruta: «4.000'» bajo la transición, «FL135» desde 10.000'. */
function _fmtAlt(v){
  if(v==null||!isFinite(v))return '';
  if(v>=10000)return 'FL'+Math.round(v/100);
  return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+"'";
}
function drawRoute(){
  if(!aircraft.length)return;
  if(!_wptNameMap)_buildWptNameMap();
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  for(const a of aircraft){
    // ROUTE explícito (menú contextual) o —novedad— la SALIDA seleccionada:
    // al seleccionar una aeronave en salida su plan SID se dibuja atenuado, de
    // modo que la ruta fix-to-fix queda siempre a la vista sin abrir el menú.
    const auto=a.role==='dep'&&aircraft.indexOf(a)===selected&&!a.landed;
    if(!a.showRoute&&!auto)continue;
    if(a.landed||!a.route||a.route.length<2)continue;
    const pos=acXY(a);
    if(!isFinite(pos.x)||!isFinite(pos.y))continue;
    const start=Math.max(0,Math.min(a.routeIdx,a.route.length-1));
    const pts=[pos];
    for(let i=start;i<a.route.length;i++){
      const w=a.route[i];
      pts.push({x:w2x(w.x),y:w2y(w.y)});
    }
    if(pts.length<2)continue;
    ctx.save();
    if(!a.showRoute)ctx.globalAlpha=.5; // traza automática: más tenue
    // Polilínea punteada cian (debajo de los blips)
    ctx.strokeStyle='rgba(0,230,255,.85)';
    ctx.lineWidth=1.6*DPR;
    ctx.setLineDash([6*DPR,4*DPR]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x,pts[0].y);
    for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Marcadores + nombres + restricción + ETO de los waypoints de la ruta
    ctx.font=`bold ${9*DPR}px Share Tech Mono,monospace`;
    ctx.textAlign='left';
    // ETO: hora estimada de paso por cada punto, acumulando la distancia
    // desde la posición actual de la aeronave hasta cada waypoint.
    let cumNM=0;
    for(let i=1;i<pts.length;i++){
      const w=a.route[start+i-1];
      const prev=(i===1)?{x:a.x,y:a.y}:a.route[start+i-2];
      cumNM+=Math.hypot(w.x-prev.x,w.y-prev.y);
      // Punto: rombo para fixes nombrados, círculo para el resto (THR / viraje)
      const nm=_wptName(w)||(w.rwy?'RWY '+w.rwy:(w.altTurn?'↰'+w.altTurn:null));
      const fx=pts[i].x,fy=pts[i].y,r=2.6*DPR;
      ctx.beginPath();
      if(nm&&!w.rwy){ctx.moveTo(fx,fy-r);ctx.lineTo(fx+r,fy);ctx.lineTo(fx,fy+r);ctx.lineTo(fx-r,fy);ctx.closePath();}
      else ctx.arc(fx,fy,2.0*DPR,0,Math.PI*2);
      ctx.fillStyle='rgba(0,230,255,.9)';ctx.fill();
      if(nm){
        // Restricción vertical publicada de la SID: «≥FL135», «4000'–9000'»…
        let cst='';
        if(w.altMin!=null&&w.altMax!=null)cst=_fmtAlt(w.altMin)+'–'+_fmtAlt(w.altMax);
        else if(w.altMin!=null)cst='≥'+_fmtAlt(w.altMin);
        else if(w.altMax!=null)cst='≤'+_fmtAlt(w.altMax);
        ctx.fillStyle='rgba(0,230,255,.92)';
        ctx.fillText(nm,pts[i].x+5*DPR,pts[i].y-3*DPR);
        if(cst){
          const wnm=ctx.measureText(nm).width;
          ctx.fillStyle='rgba(255,196,64,.95)';
          ctx.fillText(cst,pts[i].x+5*DPR+wnm+5*DPR,pts[i].y-3*DPR);
        }
        // ETO (hora absoluta del reloj simulado) bajo el nombre del punto
        const eto=etMinutes(a,cumNM);
        if(isFinite(eto)){
          ctx.fillStyle='rgba(160,245,190,.92)';
          ctx.fillText(fmtETAbs(eto),pts[i].x+5*DPR,pts[i].y+9*DPR);
        }
      }
    }
    ctx.restore();
  }
}
// Close popup on any click outside
document.addEventListener('click',e=>{
  const pop=document.getElementById('holdCtxPopup');
  if(pop.style.display==='block' && !pop.contains(e.target)){
    closeHoldCtx();
  }
  const lpop=document.getElementById('liveCtxPopup');
  if(lpop.style.display==='block' && !lpop.contains(e.target)){
    closeLiveCtx();
  }
  const rpop=document.getElementById('routeCtxPopup');
  if(rpop.style.display==='block' && !rpop.contains(e.target)){
    closeRouteCtx();
  }
  const rrpop=document.getElementById('rocRodMenu');
  if(rrpop.style.display==='block' && !rrpop.contains(e.target)){
    closeRocRod();
  }
  const cpop=document.getElementById('cflCtxPopup');
  if(cpop.style.display==='block' && !cpop.contains(e.target)){
    closeCflCtx();
  }
});
// Prevent popup from closing when interacting inside
document.getElementById('holdCtxPopup').addEventListener('click',e=>e.stopPropagation());
document.getElementById('liveCtxPopup').addEventListener('click',e=>e.stopPropagation());
document.getElementById('routeCtxPopup').addEventListener('click',e=>e.stopPropagation());
document.getElementById('rocRodMenu').addEventListener('click',e=>e.stopPropagation());
document.getElementById('cflCtxPopup').addEventListener('click',e=>e.stopPropagation());

// ════════════════════════════════════════════════════
//  POPUP CFL — picker de niveles por click derecho en el campo CFL
// ════════════════════════════════════════════════════
let _cflCtxIdx=-1;

/** ¿El punto (canvas px) cae en el SEGMENTO CFL de Row1 de la etiqueta `idx`?
 *  Geometría idéntica a drawLabel(): Row1 = 'FLxxx ±xx FLyyy' dibujada en
 *  (bx+PAD, by+BAR); el CFL es el tercer segmento. */
function lblCflAt(x,y,idx){
  const a=aircraft[idx];if(!a||a.landed)return false;
  const pos=acXY(a);
  const F0=14*DPR*labelScale,F1=11*DPR*labelScale,LH=F1*0.92,PAD=2.5*DPR*labelScale,BAR=F0*0.95;
  const bx=pos.x+(a.lblX||0)*DPR, by=pos.y+(a.lblY||0)*DPR-BAR*0.5;
  const rowY=by+BAR;
  if(y<rowY-2||y>rowY+LH+2)return false;
  // Mismo cálculo de texto que drawLabel() Row1
  const curFl=String(Math.round(a.alt/100)).padStart(3,'0');
  const vspd=Math.round(a.vSpd||0);
  let vsTxt=' 00';
  if(Math.abs(vspd)>=50){
    const s=Math.min(99,Math.max(0,Math.round(Math.abs(vspd)/100)));
    vsTxt=(vspd>0?'+':'-')+String(s).padStart(2,'0');
  }
  const _codeOn=(a.apprCode!=null&&isRwyCode(a.apprCode));
  const cfl=String(_codeOn?a.apprCode:(a.cfl||Math.round(a.alt/100))).padStart(3,'0');
  const prefix='FL'+curFl+' '+vsTxt+' ';
  const seg=_codeOn?cfl:('FL'+cfl);
  ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
  const x0=bx+PAD+ctx.measureText(prefix).width;
  const x1=x0+ctx.measureText(seg).width;
  return x>=x0-2&&x<=x1+2;
}

function showCflCtx(acIdx,clientX,clientY){
  const a=aircraft[acIdx];if(!a||a.landed)return;
  _cflCtxIdx=acIdx;
  closeHoldCtx(); // un solo popup a la vez
  document.getElementById('cflCtxLabel').textContent=a.id+' · CFL';
  // Lista desplegable — IDÉNTICA al panel de comandos (se clona de #flSelect
  // en cada apertura para mantenerse sincronizada si el panel cambia).
  const src=document.getElementById('flSelect');
  const selEl=document.getElementById('cflCtxSelect');
  if(src&&selEl){
    selEl.innerHTML=src.innerHTML;
    // Preseleccionar el nivel actual (mismo criterio que updateSB: selAlt si
    // existe como opción, si no cfl*100, si no queda en "— FL —")
    const cur1=String(a.selAlt||''), cur2=String((a.cfl||Math.round(a.alt/100))*100);
    selEl.value=(cur1&&selEl.querySelector('option[value="'+cur1+'"]'))?cur1:
                (selEl.querySelector('option[value="'+cur2+'"]')?cur2:'');
  }
  document.getElementById('cflCtxInput').value='';
  document.getElementById('cflCtxHint').textContent='';
  const pop=document.getElementById('cflCtxPopup');
  pop.style.display='block';
  const pw=pop.offsetWidth||206, ph=pop.offsetHeight||300;
  let px=Math.min(clientX,window.innerWidth-pw-8);
  let py=Math.min(clientY,window.innerHeight-ph-8);
  if(px<8)px=8;if(py<8)py=8;
  pop.style.left=px+'px';pop.style.top=py+'px';
}
function closeCflCtx(){
  const pop=document.getElementById('cflCtxPopup');
  if(pop)pop.style.display='none';
  _cflCtxIdx=-1;
}
/** Asigna el nivel (pies) a la aeronave del popup — misma rutina que el panel FL */
function setCflCtx(ft){
  const a=_cflCtxIdx>=0?aircraft[_cflCtxIdx]:null;
  if(!a){closeCflCtx();return;}
  const fl=Math.round(ft/100);
  if(isRwyCode(fl)){
    document.getElementById('cflCtxHint').textContent='001-005 = código, no nivel';
    return;
  }
  atcReact(a,'alt'); // el piloto inicia el ascenso/descenso tras el retardo
  a.tAlt=ft;a.locMode=false;a.gsMode=false;a.vectored=true;a.atcAlt=true;
  a.cfl=fl;a.assignedFL=fl;a.selAlt=ft;
  a.apprCode=null; // nivel real reemplaza al código de aproximación
  a.lastCmd='CFL FL'+String(fl).padStart(3,'0');
  sysLog(a.id+' ← CFL FL'+String(fl).padStart(3,'0')+' ('+ft+'ft) · picker en etiqueta');
  readback(a,levelDir(a,ft),fl);
  updateSB();forceRedraw();closeCflCtx();
}
/** Código de pista 001-005 desde el popup (lista o campo manual) — NO es nivel:
 *  no toca la altitud; guarda apprCode y ACCIONA la autorización (igual que applyFL). */
function applyCflCode(a,fl){
  sysLog(a.id+' ← CÓDIGO '+String(fl).padStart(3,'0')+' · '+RWY_CODES[fl]);
  a.apprCode=fl;
  const act=RWY_CODE_ACT[fl];
  apprAuth(a,act[0],act[1]);
  updateSB();forceRedraw();closeCflCtx();
}
/** Cambio en la lista desplegable del popup — MISMO comportamiento que
 *  applyFL() del panel de comandos (incluye códigos de pista 001-005 →
 *  autorizan aproximación en vez de asignar nivel). */
function applyCflSelCtx(){
  const a=_cflCtxIdx>=0?aircraft[_cflCtxIdx]:null;
  if(!a){closeCflCtx();return;}
  const v=parseInt(document.getElementById('cflCtxSelect').value);
  if(isNaN(v))return; // "— FL —": sin selección, no hace nada
  const fl=Math.round(v/100);
  if(isRwyCode(fl)){applyCflCode(a,fl);return;}
  setCflCtx(v); // nivel: misma rutina del panel
}
/** VALID / Enter: parsea el campo manual — FL### (1-450), "FL090", pies (≥1000)
 *  o CÓDIGOS DE PISTA 001-005 (accionan aproximación, no asignan nivel) */
function validCflCtx(){
  if(_cflCtxIdx<0){closeCflCtx();return;}
  const a=aircraft[_cflCtxIdx];
  const hint=document.getElementById('cflCtxHint');
  const raw=(document.getElementById('cflCtxInput').value||'').trim().toUpperCase().replace(/^FL/,'').replace(/\s/g,'');
  if(!raw){hint.textContent='ingrese un nivel';return;}
  const n=parseInt(raw,10);
  if(isNaN(n)||String(n)!==raw.replace(/^0+(?=\d)/,'')){hint.textContent='formato inválido';return;}
  // Códigos de pista 001-005 (aceptados como "3" o "003")
  if(isRwyCode(n)){applyCflCode(a,n);return;}
  let ft;
  if(n>=1000)ft=n;           // pies directos (ej: 15000)
  else if(n<=450)ft=n*100;   // nivel de vuelo (ej: 150 → FL150, 90 → FL090)
  else{hint.textContent='use FL 000-450, pies ≥1000 o 001-005';return;}
  ft=Math.round(ft/100)*100;
  if(ft<0||ft>45000){hint.textContent='máximo FL450';return;}
  setCflCtx(ft);
}
// ── Arrastre de la ventana por la barra de título ──
(function(){
  const pop=document.getElementById('cflCtxPopup'),hdr=document.getElementById('cflCtxTitle');
  if(!pop||!hdr)return;
  let dragging=false,ox=0,oy=0;
  hdr.addEventListener('mousedown',e=>{
    if(e.target&&e.target.textContent==='✕')return; // el ✕ cierra, no arrastra
    dragging=true;
    ox=e.clientX-pop.offsetLeft;oy=e.clientY-pop.offsetTop;
    e.preventDefault();
  });
  document.addEventListener('mousemove',e=>{
    if(!dragging)return;
    let px=e.clientX-ox,py=e.clientY-oy;
    px=Math.max(4,Math.min(px,window.innerWidth-pop.offsetWidth-4));
    py=Math.max(4,Math.min(py,window.innerHeight-pop.offsetHeight-4));
    pop.style.left=px+'px';pop.style.top=py+'px';
  });
  document.addEventListener('mouseup',()=>{dragging=false;});
})();

// ── Hold leg length según velocidad (OACI 1 min / 1.5 min) ──
function holdLeg(hp){
  return hp.alt>=14000 ? Math.round(hp.spd/40) : Math.round(hp.spd/60);
}

// Restaura la velocidad previa a la espera al abandonar el patrón.
// Si el ATC fijó una velocidad nueva durante la espera (a.atcSpd) se usa esa;
// si no, se vuelve a la velocidad que traía el avión antes de entrar al hold.
function _releaseHoldSpeed(a){
  if(!a)return;
  if(a.atcSpd){a.tSpd=iasToTas(a.atcSpd,a.alt);}
  else if(a._preHoldSpd!=null){a.tSpd=a._preHoldSpd;}
  delete a._preHoldSpd;
}

function updateHoldNav(a,sdt){
  if(!a.hold)return;
  const hp=HOLD_PATTERNS[a.hold];
  if(!hp){a.hold=null;a.holdPhase=null;return;}
  // Nivel: NO sobrescribir si el controlador lo ha reasignado manualmente
  // (el valor inicial se estableció en applyHold/applyHoldCtx; applyFL() lo cambia)
  // Reducir a velocidad de espera del patrón (máximo, el controlador puede poner menos)
  if(hp.spd && a.tSpd>hp.spd) a.tSpd=hp.spd;
  const fx=hp.fix.x, fy=hp.fix.y;
  const dx=fx-a.x, dy=fy-a.y;
  const d=Math.hypot(dx,dy);
  const inHdg=hp.inbound, outHdg=(inHdg+180)%360;
  const leg=hp.leg||holdLeg(hp);
  switch(a.holdPhase){
    case 'tofix':{
      if(!a.vectored){
        // STAR-guided to the fix — let updateRouteNav handle heading
        const fixIdx=a.route?a.route.indexOf(hp.fix):-1;
        const passed=fixIdx>=0&&a.routeIdx>fixIdx;
        if(passed||d<1.5){
          a.vectored=true;
          // Determinar tipo de entrada OACI
          determineHoldEntry(a,hp,inHdg);
        }
      }else{
        // Vectored: steer directly toward the fix
        a.tHdg=norm(Math.atan2(dx,dy)*180/Math.PI);
        if(d<1.8){
          // Determinar tipo de entrada OACI al llegar al fix
          determineHoldEntry(a,hp,inHdg);
        }
      }
      break;
    }
    // ── Procedimiento de entrada DIRECTA (OACI) ──
    case 'turn_out':{
      // Turn from inbound to outbound heading
      a.tHdg=outHdg;
      a.vectored=true;
      const hd=Math.abs(((a.hdg-outHdg+540)%360)-180);
      if(hd<8){
        a.holdPhase='outbound';
        a.holdDist=0;
      }
      break;
    }
    case 'outbound':{
      // Fly outbound for leg NM
      a.tHdg=outHdg;
      a.vectored=true;
      a.holdDist+=a.spd/3600*sdt;
      if(a.holdDist>=leg){
        a.holdPhase='turn_in';
      }
      break;
    }
    case 'turn_in':{
      // Turn from outbound back to inbound
      a.tHdg=inHdg;
      a.vectored=true;
      const hd=Math.abs(((a.hdg-inHdg+540)%360)-180);
      if(hd<8){
        a.holdPhase='tofix';
        a.holdDist=0;
      }
      break;
    }
    // ── Procedimiento de entrada DESPLAZADO (Teardrop) OACI ──
    case 'entry_teardrop':{
      if(a._tdMode==='south'){
        // SEDPA/TEGEB desde el SUR (gota de agua):
        //   rumbo norte → viraje DERECHA 30° → mantener 1 minuto
        //   → viraje izquierda de acercamiento (3°/s) → homing al fix
        a.vectored=true;
        if(a._tdStart===undefined){a._tdStart=0;a.tHdg=norm(a.hdg+30);}
        a._tdStart+=sdt;
        if(a._tdStart>=60){
          a.holdPhase='entry_teardrop_in';
          a.holdDist=0;delete a._tdStart;delete a._tdMode;
        }
        break;
      }
      // Volar 30° hacia el lado de viraje desde el recíproco del inbound
      const teardropHdg=norm(outHdg+(hp.turn==='right'?30:-30));
      a.tHdg=teardropHdg;
      a.vectored=true;
      a.holdDist+=a.spd/3600*sdt;
      if(a.holdDist>=leg){
        a.holdPhase='entry_teardrop_in';
        a.holdDist=0;
      }
      break;
    }
    case 'entry_teardrop_in':{
      // Establecer en interceptación, luego dirigir al fix
      const intHdg=norm(inHdg+(hp.turn==='right'?210:-210));
      if(!a._intAligned){
        a.tHdg=intHdg;
        a.vectored=true;
        const hd=Math.abs(((a.hdg-intHdg+540)%360)-180);
        if(hd<8) a._intAligned=true;
      } else {
        a.tHdg=norm(Math.atan2(dx,dy)*180/Math.PI);
        a.vectored=true;
      }
      if(d<1.8){
        a.holdPhase='turn_out';
        a.holdDist=0;
        delete a._intAligned;
      }
      break;
    }
    // ── Procedimiento de entrada GOTA DE AGUA (Parallel) OACI ──
    case 'entry_parallel':{
      // Volar en rumbo inbound (alejándose del fix) por leg NM
      a.tHdg=inHdg;
      a.vectored=true;
      a.holdDist+=a.spd/3600*sdt;
      if(a.holdDist>=leg){
        a.holdPhase='entry_parallel_in';
        a.holdDist=0;
      }
      break;
    }
    case 'entry_parallel_in':{
      // Virar de regreso al fix
      a.tHdg=norm(Math.atan2(dx,dy)*180/Math.PI);
      a.vectored=true;
      if(d<1.8){
        // Llegó al fix → iniciar patrón normal
        a.holdPhase='turn_out';
        a.holdDist=0;
      }
      break;
    }
    default: a.holdPhase='tofix';
  }
}
function determineHoldEntry(a,hp,inHdg){
  const outHdg=(inHdg+180)%360;
  // Ángulo entre la aproximación (rumbo actual) y el rumbo inbound
  const angle=Math.abs(((a.hdg-inHdg+540)%360)-180);
  // SEDPA/TEGEB: llegada desde el SUR (rumbo norte ≈ recíproco del inbound)
  // → entrada de GOTA DE AGUA (teardrop) específica:
  //   rumbo norte, viraje DERECHA 30° durante 1 min, viraje IZQUIERDA de
  //   acercamiento (3°/s), homing al fix e ingreso al patrón de espera.
  const southArrival=(hp.fix===WPT.SEDPA||hp.fix===WPT.TEGEB)&&
    Math.abs(((a.hdg-outHdg+540)%360)-180)<=45;
  if(angle<=70){
    a.holdPhase='turn_out';    // Directa
    delete a._tdMode;
  }else if(angle<=110){
    a.holdPhase='entry_teardrop';  // Desplazado (teardrop)
    delete a._tdMode;
  }else{
    if(southArrival){
      a.holdPhase='entry_teardrop';  // Gota de agua desde el sur (SEDPA/TEGEB)
      a._tdMode='south';
    }else{
      a.holdPhase='entry_parallel';  // Gota de agua (parallel)
      delete a._tdMode;
    }
  }
  a.holdDist=0;
  delete a._intAligned;
  // Reporte del piloto: SÓLO la primera vez que se establece en el patrón.
  // En las vueltas siguientes (mismo fix) NO se repite "establecido en espera".
  if(!a._heldRep){
    a._heldRep=true;
    sysLog(a.id+' entrada '+(angle<=70?'DIRECTA':angle<=110?'DESPLAZADO':'GOTA DE AGUA')+
      ' a HOLD '+a.hold+' (Δ'+Math.round(angle)+'°) · establecido en espera');
    readback(a,'inheld',a.hold);
  }
}

// ════════════════════════════════════════════════════
//  SIDEBAR UPDATE
// ════════════════════════════════════════════════════
function updateSB(){
  const a=cur();if(!a)return;
  document.getElementById('sb-cs').textContent=a.id;
  // ── Última instrucción ──
  const lastCmdEl=document.getElementById('sb-last-cmd');
  if(a.lastCmd){
    lastCmdEl.textContent=a.lastCmd;
    lastCmdEl.style.display='block';
  } else {
    lastCmdEl.textContent='';
    lastCmdEl.style.display='none';
  }
  const roleEl=document.getElementById('sb-role');
  const status=a.gsMode?'⬇ GS 3°':a.locMode?'◉ LOC '+(a.locRwy||'17L'):a.handedOff?'🗼 TWR 118.1':a.transferred?'APPR FINAL':a.role==='dep'?'SALIDA':'LLEGADA';
  roleEl.textContent=status+' · '+a.acType;
  roleEl.className='sb-role'+(a.gsMode||a.locMode?' active':'');
  document.getElementById('s-hdg').textContent=hdg3(a.hdg)+'°';
  document.getElementById('s-thdg').textContent=hdg3(a.tHdg)+'°';
  const ae=document.getElementById('s-alt');
  const altFl=Math.round(a.alt/100);
  ae.textContent=altFl>=50?'FL'+String(altFl).padStart(3,'0'):'F0'+String(altFl).padStart(2,'0');
  ae.className='sbt-v'+(a.alt<2000?' warn':'');
  document.getElementById('s-spd').textContent=Math.round(a.spd)+'kt';
  // ── MACH tile: muestra el Mach asignado (M.82) solo si hay instrucción Mach ──
  const machEl=document.getElementById('s-mach');
  if(machEl){
    if(a.machMode&&a.mach){machEl.textContent='M.'+String(Math.round(a.mach*100));machEl.className='sbt-v';}
    else{machEl.textContent='───';machEl.className='sbt-v';}
  }
  const tspdEl=document.getElementById('s-tspd');
  if(tspdEl)tspdEl.textContent=Math.round(tasToIas(a.tSpd,a.alt))+'kt IAS';
  document.getElementById('s-ssr').textContent=a.ssr||'----';
  document.getElementById('s-ias').textContent=Math.round(a.ias||tasToIas(a.spd,a.alt))+'kt';
  document.getElementById('s-cfl').textContent='FL'+String(a.cfl||Math.round(a.alt/100)).padStart(3,'0');
  // REQ FL (requested flight level from FLIGHTS modal)
  const reqEl=document.getElementById('s-reqfl');
  if(a.reqFL){reqEl.textContent='FL'+String(a.reqFL).padStart(3,'0');reqEl.className='sbt-v';}
  else{reqEl.textContent='───';reqEl.className='sbt-v';}
  const saFl=Math.round((a.selAlt||a.alt)/100);
  document.getElementById('s-selalt').textContent='FL'+String(saFl).padStart(3,'0');
  // STAR name
  const starEl=document.getElementById('s-star');
  if(a.starName){starEl.textContent=a.starName;starEl.className='sbt-v';}
  else{starEl.textContent='───';starEl.className='sbt-v';}
  const routeEl=document.getElementById('s-adsbroute');
  if(routeEl){
    const txt=a.routeText||_realRouteText(a.adsbRoute)||'───';
    routeEl.textContent=txt;routeEl.title=txt;routeEl.className='sbt-v';
  }
  const pv=document.getElementById('pv');
  if(pendingHdg!==null){pv.textContent=hdg3(pendingHdg)+'°';pv.className='pending-val';}
  else{pv.textContent='NINGUNO';pv.className='pending-val none';}
  const diff=locDiff(a.hdg);
  const isILS=a.locMode||a.gsMode;
  document.getElementById('s-locd').textContent=a.gsMode?'GS 3° · '+Math.round(ilsDist(a)*10)/10+'NM':a.locMode?'LOC ON':Math.round(diff)+'°';
  const fill=document.getElementById('loc-fill');
  fill.style.width=(isILS?100:Math.min(100,diff/LOC_MAX*100))+'%';
  fill.style.background=a.gsMode?'#ffb020':a.locMode?'#00ff88':diff<=LOC_MAX?'#00cfff':'#ff4444';
  // Per-runway LOC buttons: highlight the active one
  const lbL=document.getElementById('loc-btn-17l');
  const lbR=document.getElementById('loc-btn-17r');
  if(lbL)lbL.classList.toggle('on',isILS&&(a.locRwy||'17L')==='17L');
  if(lbR)lbR.classList.toggle('on',isILS&&a.locRwy==='17R');
  // ── HOLD display (panel HOLDING eliminado del sidebar; el readout queda opcional) ──
  const holdEl=document.getElementById('s-hold');
  if(holdEl){
    if(a.hold&&HOLD_PATTERNS[a.hold]){
      const hp=HOLD_PATTERNS[a.hold];
      holdEl.textContent=a.hold+'  '+hp.inbound+'° '+(hp.turn==='left'?'IZQ':'DER')+(a.expectAppr?'  · APPR '+a.expectAppr:'');
      holdEl.className='sbt-v';
    } else {
      holdEl.textContent='───';
      holdEl.className='sbt-v';
    }
  }
  // ── Hold ALT/SPD readout (if elements exist) ──
  const ha=document.getElementById('s-hold-alt');
  const hs=document.getElementById('s-hold-spd');
  if(ha) ha.textContent=(a.hold?'FL'+String(Math.round(a.tAlt/100)).padStart(3,'0'):'───');
  if(hs) hs.textContent=(a.hold?Math.round(tasToIas(a.tSpd,a.alt))+'kt':'───');
  // ── Redraw heading dial ──
  drawHdgDial();
  // ── Sync speed dropdown (IAS) ──
  const spdSel=document.getElementById('spdSelect');
  const targetIas=Math.round(tasToIas(a.tSpd,a.alt));
  if(spdSel) spdSel.value=String(Math.min(320,Math.max(120,targetIas)));
  // ── Sync FL dropdown (nivel autorizado) — igual que velocidad ──
  const flSel=document.getElementById('flSelect');
  if(flSel) flSel.value=String((a.cfl||Math.round(a.alt/100))*100);
  // ── ROC/ROD: reflejar el modo activo en los botones bajo RUMBO ──
  const rcB=document.getElementById('rocBtn'), rdB=document.getElementById('rodBtn');
  if(rcB){rcB.textContent='ROC'+(a.rocSel?' · '+a.rocSel.toUpperCase():'');rcB.classList.toggle('ok',!!a.rocSel);}
  if(rdB){rdB.textContent='ROD'+(a.rodSel?' · '+a.rodSel.toUpperCase():'');rdB.classList.toggle('ok',!!a.rodSel);}
}
function populateHoldSelect(){
  const sel=document.getElementById('holdSelectAC');
  if(!sel)return; // panel HOLDING eliminado del sidebar; el menú contextual usa ctxHoldSelect
  sel.innerHTML='<option value="">— SIN HOLD —</option>'+
    '<option value="LEAVE">✈ DEJAR HOLD (LEAVE HOLDING)</option>';
  Object.keys(HOLD_PATTERNS).forEach(name=>{
    const hp=HOLD_PATTERNS[name];
    const opt=document.createElement('option');
    opt.value=name;
    opt.textContent=name+' /'+hp.inbound+'° '+(hp.turn==='left'?'IZQ':'DER')+' '+hp.leg+'NM FL'+Math.round(hp.alt/100);
    sel.appendChild(opt);
  });
}
function populateSpdSelect(){
  const sel=document.getElementById('spdSelect');
  sel.innerHTML='<option value="">— SELECCIONE SPD (IAS) —</option>';
  for(let s=320;s>=120;s-=10){
    const opt=document.createElement('option');
    opt.value=s;
    opt.textContent=s+' kt';
    sel.appendChild(opt);
  }
}

// ════════════════════════════════════════════════════
//  LÍMITES DE VELOCIDAD
//  Performance de aeronaves comerciales: máx 300 kt IAS
//  (salvo que el ATC ordene otra velocidad, tope 320 kt IAS)
// ════════════════════════════════════════════════════
const PERF_MAX_IAS=300; // límite de performance (IAS)
const ATC_MAX_IAS=320;  // tope de instrucción ATC (IAS)

// ── Velocidad mínima IAS por altitud (performance) ──
// Puntos clave (altitud ft → IAS mínimo). Interpolación lineal entre puntos.
const PERF_MIN_PTS=[[0,160],[5000,160],[6000,180],[10000,210],[17000,230],[18000,250]];
function perfMinIas(alt){
  if(alt<=PERF_MIN_PTS[0][0])return PERF_MIN_PTS[0][1];
  for(let i=1;i<PERF_MIN_PTS.length;i++){
    const [a0,v0]=PERF_MIN_PTS[i-1],[a1,v1]=PERF_MIN_PTS[i];
    if(alt<=a1)return v0+(v1-v0)*(alt-a0)/(a1-a0);
  }
  return PERF_MIN_PTS[PERF_MIN_PTS.length-1][1];
}
// ── Velocidad máxima IAS por altitud (performance) ──
// Puntos clave (altitud ft → IAS máximo). Interpolación lineal entre puntos.
// 250 kt bajo FL100 (regla estándar), 300 kt sobre FL100 (performance).
const PERF_MAX_PTS=[[0,250],[10000,300]];
function perfMaxIas(alt){
  if(alt<=PERF_MAX_PTS[0][0])return PERF_MAX_PTS[0][1];
  for(let i=1;i<PERF_MAX_PTS.length;i++){
    const [a0,v0]=PERF_MAX_PTS[i-1],[a1,v1]=PERF_MAX_PTS[i];
    if(alt<=a1)return v0+(v1-v0)*(alt-a0)/(a1-a0);
  }
  return PERF_MAX_PTS[PERF_MAX_PTS.length-1][1];
}

// ════════════════════════════════════════════════════
//  IAS ↔ TAS — Atmósfera Estándar ISA
// ════════════════════════════════════════════════════
function iasToTas(ias,altFt){
  // σ = ρ/ρ0 = (1 - 0.0000068756·h)^4.256  (h<36089 ft)
  const h=Math.max(0,Math.min(36089,altFt));
  const sigma=Math.pow(1-0.0000068756*h,4.256);
  return ias/Math.sqrt(sigma);
}
function tasToIas(tas,altFt){
  const h=Math.max(0,Math.min(36089,altFt));
  const sigma=Math.pow(1-0.0000068756*h,4.256);
  return tas*Math.sqrt(sigma);
}

// ════════════════════════════════════════════════════
//  FRASEOLOGÍA RADAR — VELOCIDAD MACH / RAZÓN VERTICAL
// ════════════════════════════════════════════════════
// TAS = M × a(h), a(h)=661.5·√(1−0.0000068756·h) kt (ISA, h<36089 ft)
function machToTas(m,altFt){
  const h=Math.max(0,Math.min(36089,altFt));
  return m*661.5*Math.sqrt(1-0.0000068756*h);
}
function tasToMach(tas,altFt){
  const h=Math.max(0,Math.min(36089,altFt));
  return tas/(661.5*Math.sqrt(1-0.0000068756*h));
}
// Número en palabras ES para razones/altitudes ("1500"→"mil quinientos")
function spkNumEs(n){
  n=Math.round(Number(n)||0);
  if(n<0)return 'menos '+spkNumEs(-n);
  if(n===0)return 'cero';
  if(n<20)return ['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve'][n];
  if(n<100){
    const d=Math.floor(n/10),u=n%10;
    const decs=['','diez','veinte','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
    if(u===0)return decs[d];
    if(d===2)return 'veinti'+['','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve'][u];
    return decs[d]+' y '+['','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve'][u];
  }
  if(n<1000){
    const c=Math.floor(n/100),r=n%100;
    const cents=['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'];
    if(r===0)return cents[c];
    return cents[c]+' '+spkNumEs(r);
  }
  if(n<10000){
    const m=Math.floor(n/1000),r=n%1000;
    const mil=m===1?'mil':spkNumEs(m)+' mil';
    if(r===0)return mil;
    return mil+' '+spkNumEs(r);
  }
  return spkes(n);
}
// Número en palabras EN (espejo de spkNumEs): "1500"→"one thousand five hundred"
function spkNumEn(n){
  n=Math.round(Number(n)||0);
  if(n<0)return 'minus '+spkNumEn(-n);
  if(n===0)return 'zero';
  const E=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  const T=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  if(n<20)return E[n];
  if(n<100){const d=Math.floor(n/10),u=n%10;return T[d]+(u?' '+E[u]:'');}
  if(n<1000){const c=Math.floor(n/100),r=n%100;return E[c]+' hundred'+(r?' '+spkNumEn(r):'');}
  if(n<10000){const m=Math.floor(n/1000),r=n%1000;return(m===1?'one thousand':spkNumEn(m)+' thousand')+(r?' '+spkNumEn(r):'');}
  return spk(n);
}
// ── Puntos de alineación del circuito (eje de pista, en el FAF a 9.42 NM del umbral,
//    alt = senda de planeo 3° + elevación 1555 ft en el FAF ≈ 4554 ft → captura LOC+GS y aterriza) ──
const ALN17L={x:-0.549,y:10.495,alt:3000};
const ALN17R={x:-1.400,y:10.742,alt:3000};

/** "MANTENGA VELOCIDAD MACH PUNTO OCHO DOS" — asigna Mach, readback comparativo */
function setMach(ac,m){
  ac.machMode=true;ac.mach=m;
  atcReact(ac,'spd'); // el piloto cambia la velocidad tras el retardo de reacción
  ac.tSpd=machToTas(m,ac.alt);
  ac.atcSpd=null; // Mach es instrucción ATC de velocidad (no IAS)
  const curM=tasToMach(ac.spd,ac.alt);
  const cmd=Math.abs(m-curM)<0.01?'mach_mnt':(m>curM?'mach_inc':'mach_red');
  ac.lastCmd='MACH M.'+m.toFixed(2);
  sysLog(ac.id+' ← VOICE MACH M.'+m.toFixed(2)+' (TAS '+Math.round(ac.tSpd)+'kt)');
  readback(ac,cmd,Math.round(m*100));
  updateSB();forceRedraw();
}
/** "DESCIENDA/ASCIENDA A X PIES POR MINUTO" — razón vertical ATC */
function setVS(ac,dir,rate){
  ac.vsRate=(dir==='desc'?-1:1)*Math.max(200,Math.min(6000,rate));
  ac.lastCmd=(dir==='desc'?'DESC':'ASC')+' '+Math.abs(ac.vsRate)+' ft/min';
  sysLog(ac.id+' ← VOICE '+(dir==='desc'?'DESC':'ASC')+' '+Math.abs(ac.vsRate)+' ft/min');
  readback(ac,dir==='desc'?'vs_descend':'vs_climb',Math.abs(ac.vsRate));
  updateSB();forceRedraw();
}
/** "AUTORIZADO APROXIMACIÓN ILS/VISUAL PISTA 17L/17R"
 *  NORTE (y>0): directo al punto de alineación (eje de pista) → LOC → aterriza.
 *  SUR (y≤0): circuito BICEN(8000) → RENCA(3500) → base izquierda → alineación → aterriza. */
 function apprAuth(ac,type,rwy){
  // Aproximacion ILS por el norte: el tramo final arranca en SEDPA/TEGEB a 5000 ft.
  // Se arma el localizador (captura con anticipacion de viraje) y se fija la
  // altitud de interceptacion; el GP se captura en el FAF.
  const apprOp=String(ac.opcode||'').replace(/\s+/g,'').toUpperCase();
  // Aproximacion sur: no usar RENCA a 3500 como falso final. La aeronave
  // debe llegar al IAF a la altitud publicada; RX17R es la unica excepcion.
  const entry=(rwy==='17R'&&apprOp==='RX')?WPT.VUARI:(rwy==='17R'?WPT.SEDPA:WPT.TEGEB);
  const entryAlt=(rwy==='17R'&&apprOp==='RX')?4700:5000;
  // Ventana visual en el IAF: 5500-7500 ft. Si la aeronave ya esta dentro
  // de esa ventana, conserva su altitud; el valor nominal es 7000 ft.
  const visualAlt=(type==='VISUAL'&&ac.alt>=5500&&ac.alt<=7500)?ac.alt:7000;
  ac.visualEntryAlt=visualAlt;
  ac.apprInterceptAlt=type==='VISUAL'?visualAlt:entryAlt;
  ac.visualMode=type==='VISUAL';
  if(ac.visualMode)ac.rodSel='max';
  if(type==='ILS'&&ac.y>0){ac.vecFinal=rwy;ac.tAlt=entryAlt;ac._gsNoCap=false;ac._locNoConv=false;ac._locWaitIf=false;ac._locRoll=false;}  const aln=rwy==='17R'?ALN17R:ALN17L;
  ac.apprAuth={type:type,rwy:rwy};
  ac.locMode=false;ac.gsMode=false;ac.hold=null;ac.holdPhase=null;ac.holdDist=0;
  ac.expectAppr=null;
  ac.dctWpt=null;ac.vectored=false;ac.atcAlt=false;ac.turnDir=null;
  ac.routeIdx=-1;
  if(ac.y>0){
    const northEntry=Object.assign({},entry,{alt:type==='VISUAL'?visualAlt:entryAlt,name:entry===WPT.VUARI?'VUARI':(rwy==='17R'?'SEDPA':'TEGEB'),entryStrict:true});
    ac.route=[northEntry];
    sysLog(ac.id+' ← APPR '+type+' '+rwy+' · NORTE: directo al '+northEntry.name+' a '+northEntry.alt+' ft');
  }else{
    ac.route=[WPT.BICEN,Object.assign({},entry,{alt:type==='VISUAL'?visualAlt:entryAlt,name:entry===WPT.VUARI?'VUARI':(rwy==='17R'?'SEDPA':'TEGEB'),entryStrict:true})];
    sysLog(ac.id+' ← APPR '+type+' '+rwy+' · SUR: BICEN→'+(entry===WPT.VUARI?'VUARI':(rwy==='17R'?'SEDPA':'TEGEB'))+' a '+(type==='VISUAL'?visualAlt:entryAlt)+' ft');
  }
  ac.lastCmd='APPR '+type+' '+rwy;
  readback(ac,type==='ILS'?'appr_ils':'appr_visual',rwy);
  updateSB();forceRedraw();
}

/** RUTA RT17R (IAC 20 RNP T RWY 17R): VOVPO -> EL243 -> EL184 -> EL148 ->
 *  EL130 -> ARUKI (IF) -> EL069 -> NEGAG (FAP). Perfil vertical simulado
 *  (VOVPO 10000 ... NEGAG 3000): altitudes publicadas de IAC 20 por confirmar.
 *  Sin arcos RF: tramos rectos entre fixes publicados. */
function rt17rRoute(){
  const prof=[['VOVPO',10000],['EL243',8200],['EL184',6600],['EL148',5650],
              ['EL130',5200],['ARUKI',4700],['EL069',3650],['NEGAG',3050]];
  const out=[];
  prof.forEach(function(p,i){
    const w=_w(p[0],p[1]); if(!w)return;
    const q={x:w.x,y:w.y,alt:p[1],name:p[0]};
    if(i===prof.length-1)q.entryStrict=true; // FAP: alinear antes del LOC
    out.push(q);
  });
  return out;
}
/** OPCODE RT: llegada EROLO8A -> STAR EROLO2D (termina en VOVPO, unica
 *  union publicada con RT17R) y arma la aproximacion RT17R hasta NEGAG
 *  (FAP); desde alli la guia LOC/GS 17R completa la aproximacion. */
function applyOpcodeRT(a){
  if(!a||a.role!=='arr'){if(a)sysLog(a.id+' OPCODE RT: solo aplica a llegadas EROLO8A/EROLO2D');return;}
  if(a._rt17r){sysLog(a.id+' OPCODE RT: RT17R ya armado');return;}
  if(starApproachLink('EROLO2D_17R')!=='RT17R')return;
  const st=a.starName||'';
  if(!/^(?:EROLO8A|EROLO2D)/i.test(st)){sysLog(a.id+' OPCODE RT: requiere llegada EROLO8A o EROLO2D');return;}
  // VOVPO debe estar por delante: es el punto de union publicado EROLO2D->RT17R.
  let vi=-1;
  for(let i=Math.max(0,a.routeIdx+1);a.route&&i<a.route.length;i++){
    const w=a.route[i];if(!w)continue;
    if(w.name==='VOVPO'||Math.hypot(w.x-WPT.VOVPO.x,w.y-WPT.VOVPO.y)<0.05){vi=i;break;}
  }
  if(vi<0){sysLog(a.id+' OPCODE RT: ya paso VOVPO - EROLO2D/RT17R no aplica');return;}
  const fromE8=/^EROLO8A/i.test(st);
  a.route=a.route.slice(0,vi+1).concat(rt17rRoute().slice(1));
  a.routeIdx=vi-1;
  a.starName='EROLO2D_17R'; // EROLO2D es solo 17R (via RT17R)
  a.apprAuth={type:'ILS',rwy:'17R'};
  a.apprInterceptAlt=3000;
  a.apprCode=3; // 003: aproximacion IFR 17R (etiqueta C003)
  a._rt17r=true;
  a.locMode=false;a.gsMode=false;a.vecFinal=null;a.vectored=false;a.dctWpt=null;
  a.hold=null;a.holdPhase=null;a.holdDist=0;a.visualMode=false;a.atcAlt=false;
  a._locRoll=false;a._locRep=false;a._gsNoCap=false;
  // Autorizacion RT17R: acompaña el descenso con el primer tope publicado (VOVPO 10000).
  // Nunca asigna ascenso: si ya viene por debajo se mantiene el nivel actual.
  if(a.tAlt>10000)_setTAlt(a,10000);
  a.tSpd=Math.min(a.tSpd||250,210);
  a.lastCmd='RT17R 17R';
  sysLog(a.id+' OPCODE RT: '+(fromE8?'STAR EROLO8A -> EROLO2D':'STAR EROLO2D')+', RT17R armado (RNP T RWY 17R)');
  readback(a,'appr_ils','17R');
  updateSB();forceRedraw();
}
/** ── CAMBIO DE STAR EN VUELO ─────────────────────────────────────────
 *  El panel de comandos muestra la STAR de la aeronave seleccionada; al
 *  pulsarla se abre la lista con TODAS las STAR del simulador. Al elegir
 *  una, el vuelo retoma esa STAR volando SIEMPRE al punto de la STAR más
 *  cercano a su posición actual (no al inicio de la ruta), incluso si
 *  venía vectoriado, en espera o con aproximación autorizada. */
let _starPickAC=null;
function _starBase(key){return String(key||'').replace(/_\d{2}[LR]$/,'');}
function starKeysAll(){
  return Object.keys(STARS).sort(function(x,y){
    return _starBase(x).localeCompare(_starBase(y))||String(x).localeCompare(String(y));
  });
}
function openStarPicker(){
  const a=cur();
  if(!a){sysLog('CAMBIO STAR: selecciona primero un vuelo');return;}
  if(a.landed||a.landing){sysLog(a.id+' CAMBIO STAR: la aeronave ya aterrizó');return;}
  if(a.role!=='arr'){sysLog(a.id+' CAMBIO STAR: solo aplica a llegadas (las salidas vuelan SID)');return;}
  _starPickAC=a;
  const curKey=a.starName||'';
  const curBase=_starBase(curKey);
  const grid=document.getElementById('spGrid');
  grid.innerHTML=starKeysAll().map(function(k){
    const rwy=(/_\d{2}[LR]$/.exec(k)||[''])[0].replace('_','');
    const link=starApproachLink(k);
    const cur=(k===curKey)||(_starBase(k)===curBase);
    return '<div class="sp-item'+(cur?' cur':'')+'" onclick="applyStarChange(\''+k+'\')">'+
      '<div>'+_starBase(k)+'</div><div class="sp-rwy">'+(rwy||'—')+(link?' · '+link:'')+'</div></div>';
  }).join('');
  const info=document.getElementById('spInfo');
  info.innerHTML='Vuelo <b>'+a.id+'</b> · STAR actual <b>'+(curKey||'—')+'</b> · al elegir, vuela directo al punto más cercano de la nueva STAR';
  const cnt=document.getElementById('spCount');
  if(cnt)cnt.textContent=starKeysAll().length+' STARS disponibles';
  document.getElementById('starPickModal').style.display='block';
}
function closeStarPicker(){
  const m=document.getElementById('starPickModal');
  if(m)m.style.display='none';
}
function applyStarChange(starKey){
  const a=_starPickAC;
  closeStarPicker();
  if(!a)return;
  reassignStar(a,starKey);
}
function reassignStar(a,starKey){
  const wpts=STARS[starKey];
  if(!a||!wpts||!wpts.length){sysLog('CAMBIO STAR: STAR no disponible');return false;}
  if(a.landed||a.landing){sysLog(a.id+' CAMBIO STAR: la aeronave ya aterrizó');return false;}
  if(a.role!=='arr'){sysLog(a.id+' CAMBIO STAR: solo aplica a llegadas (las salidas vuelan SID)');return false;}
  // Aprobación vigente: se conserva solo si apunta a la misma pista que la STAR nueva
  const prevAppr=a.apprAuth?{type:a.apprAuth.type,rwy:a.apprAuth.rwy}:null;
  const prevInt=a.apprInterceptAlt,prevCode=a.apprCode;
  // 1) Cancelar vectores, espera, aproximación y guía final en curso
  a.vectored=false;a.dctWpt=null;a.vecFinal=null;a.turnDir=null;
  a.hold=null;a.holdPhase=null;a.holdDist=0;
  a.locMode=false;a.gsMode=false;a.visualMode=false;
  a._locRoll=false;a._locRep=false;a._locNoConv=false;a._locWaitIf=false;a._gsNoCap=false;
  a.expectAppr=null;a.locRwy=null;
  a.apprAuth=null;a.apprInterceptAlt=null;a.apprCode=null;a._rt17r=false;
  if(!a.route)a.route=wpts.slice();
  // 2) Ruta nueva: STAR (+ unión publicada RT17R cuando corresponde)
  let route=wpts.slice();
  const link=starApproachLink(starKey);
  const rwy=(/_\d{2}[LR]$/.exec(starKey)||[''])[0].replace('_','');
  if(link==='RT17R'){
    route=route.concat(rt17rRoute().slice(1));
    a.apprAuth={type:'ILS',rwy:'17R'};a.apprInterceptAlt=3000;a.apprCode=3;a._rt17r=true;
  }else if(prevAppr&&rwy&&prevAppr.rwy===rwy){
    a.apprAuth=prevAppr;a.apprInterceptAlt=prevInt;a.apprCode=prevCode;
  }
  a.route=route;
  a.starName=starKey;
  // 3) Punto más cercano de la STAR a la posición actual
  let bi=0,bd=Infinity;
  for(let i=0;i<wpts.length;i++){
    const d=Math.hypot(wpts[i].x-a.x,wpts[i].y-a.y);
    if(d<bd){bd=d;bi=i;}
  }
  a.routeIdx=bi-1;                       // próximo objetivo = punto más cercano
  const tgt=route[bi];
  a.tHdg=(Math.atan2(tgt.x-a.x,tgt.y-a.y)*180/Math.PI+360)%360;
  a.lastCmd='STAR '+_starBase(starKey);
  sysLog(a.id+' ⇄ STAR '+a.starName+' · directo al punto más cercano ('+Math.round(bd)+' NM, punto '+(bi+1)+'/'+wpts.length+')');
  readback(a,'resume',starKey);
  updateSB();forceRedraw();
  return true;
}

/** "VECTOR PARA EL LOCALIZADOR PISTA 17L/17R, VIRE IZQ/DER RUMBO XXX"
 *  Vira al rumbo + modo vector final: al interceptar el localizador captura automática. */
function vecFinal(ac,rwy,dir,hdg){
  ac.vecFinal=rwy;
  atcReact(ac,'hdg'); // el piloto inicia el viraje tras el retardo de reacción
  ac.tHdg=norm(hdg);ac.locMode=false;ac.gsMode=false;ac.vectored=true;
  ac.dctWpt=null;ac.hold=null;ac.holdPhase=null;ac.holdDist=0;
  ac.expectAppr=null;
  ac._locWaitIf=false;ac._locNoConv=false;ac._locRoll=false;
  ac.turnDir=dir==='left'?'left':'right';
  ac.lastCmd='VEC FINAL '+rwy+' HDG '+hdg3(hdg)+'°';
  sysLog(ac.id+'  VOICE VECTOR FINAL '+rwy+' HDG '+hdg3(hdg)+(locDiff(hdg)>LOC_MAX?'  (rumbo a '+Math.round(locDiff(hdg))+' grados del eje: fuera del margen '+LOC_MAX+', no captura)':''));
  const c=resolveCallsign(ac.id);
  const useEs=_speechLangForId(ac.id)==='es';
  const rwyTxt=rwy==='17R'?'17R':'17L';
  pilotSay(c+', '+(useEs?'vector al localizador pista '+rwyTxt+', rumbo '+spkHdgEs(hdg):'vector to the localizer runway '+rwyTxt+', heading '+spkHdgEn(hdg)),ac.id);
  updateSB();forceRedraw();
}
/** "CRUCE X A FL/ALTITUD O SUPERIOR" — solo readback (sin lógica de cumplimiento) */
function crossRestriction(ac,fix,val,isFL){
  ac.lastCmd='CRUCE '+fix+' '+(isFL?'FL'+val:val+'ft')+' O SUPERIOR';
  sysLog(ac.id+' ← VOICE CRUCE '+fix+' '+(isFL?'FL'+val:val+'ft')+' O SUPERIOR');
  const c=resolveCallsign(ac.id);
  const useEs=_speechLangForId(ac.id)==='es';
  const fixSpk=useEs?spkFixEs(fix):spkFix(fix);
  const valTxt=isFL?(useEs?spkCrossAlt(val*100):spkCrossAltEn(val*100)):(useEs?spkNumEs(val)+' pies':spkNumEs(val)+' feet');
  pilotSay(c+', '+(useEs?'cruzando '+fixSpk+' a '+valTxt+' o superior':'crossing '+fixSpk+' at '+valTxt+' or above'),ac.id);
  updateSB();forceRedraw();
}
/** "TRÁNSITO A LAS X, Y MILLAS, ALTITUD, TIPO" — respuesta aleatoria del piloto */
function trafficCall(ac){
  ac.lastCmd='TRÁFICO';
  sysLog(ac.id+' ← VOICE TRÁFICO');
  const c=resolveCallsign(ac.id);
  const useEs=_speechLangForId(ac.id)==='es';
  const r=Math.random();
  let txt;
  if(r<0.4)txt=useEs?'tráfico a la vista':'traffic in sight';
  else if(r<0.7)txt=useEs?'buscando tráfico':'looking for traffic';
  else txt=useEs?'sin tráfico a la vista':'no traffic in sight';
  pilotSay(c+', '+txt,ac.id);
  updateSB();
}
/** "NOTIFIQUE PASANDO X" — readback + reporte automático al pasar el fix (una vez) */
function reportPassing(ac,fix){
  ac.reportFix=fix;ac.reportFixDone=false;
  ac.lastCmd='NOTIFIQUE PASANDO '+fix;
  sysLog(ac.id+' ← VOICE NOTIFIQUE PASANDO '+fix);
  readback(ac,'reportfix',fix);
  updateSB();forceRedraw();
}
/** "NOTIFIQUE ESTABLECIDO EN PATRÓN DE ESPERA PUBLICADO" — readback (reporte ya es automático) */
function reportHoldReq(ac){
  ac.reportHoldReq=true;
  ac.lastCmd='NOTIFIQUE ESTABLECIDO EN ESPERA';
  sysLog(ac.id+' ← VOICE NOTIFIQUE ESTABLECIDO EN ESPERA');
  readback(ac,'reporthold','');
  updateSB();forceRedraw();
}
/** "NOTIFIQUE NIVEL" — reporte inmediato del nivel ACTUAL que cruza (etiqueta radar) */
function reportLevel(ac){
  const c=resolveCallsign(ac.id);
  const curFl=Math.round(ac.alt/100);
  const useEs=_speechLangForId(ac.id)==='es';
  ac.lastCmd='NOTIFIQUE NIVEL';
  sysLog(ac.id+' ← VOICE NOTIFIQUE NIVEL → FL'+String(curFl).padStart(3,'0'));
  pilotSay(c+', '+(useEs?spkCrossAlt(ac.alt):spkCrossAltEn(ac.alt)),ac.id);
  updateSB();
}

// ════════════════════════════════════════════════════
//  PHYSICS UPDATE
// ════════════════════════════════════════════════════
function getVertRate(a,da){
  // Razón vertical ATC explícita (vsRate): ascenso con la razón indicada hasta FL250,
  // descenso con la razón indicada hasta 10000 ft; fuera de esos tramos → razón normal
  if(a.vsRate){
    const distFactor=Math.min(1,Math.abs(da)/300);
    if(da>0&&a.alt<25000)return Math.abs(a.vsRate)*Math.max(0.12,distFactor);
    if(da<0&&a.alt>10000)return Math.abs(a.vsRate)*Math.max(0.12,distFactor);
  }
  // Regla especial SID 1: mantener 2500 ft/min hasta FL130.
  if(a.sidHighRoc&&da>0&&a.alt<a.sidHighRocTil){
    const distFactor=Math.min(1,Math.abs(da)/300);
    return a.sidHighRoc*Math.max(0.12,distFactor);
  }
  // Realistic altitude-dependent climb/descent rate using AC_PERF data
  if(!a.perf) return da>0?1500:1500;
  const alt=a.alt;
  if(da>0){
    // ── Modo ROC: razón de ascenso fija MIN/MAX (tabla BADA, elegida por el ATC) ──
    if(a.rocSel){
      const r=_rocRodRates('roc',a.perf);
      if(r){
        const distFactor=Math.min(1,Math.abs(da)/300);
        let rate=(a.rocSel==='min'?r.min:r.max)*Math.max(0.12,distFactor);
        // piso MNM Razón ASC de la SID publicada (no se puede volar por debajo)
        if(a.sidRoc&&alt<(a.sidRocTil||25000)){
          const need=a.sidRoc*Math.max(60,a.tSpd||250)/60;
          if(need>rate)rate=need;
        }
        return rate;
      }
    }
    // Climbing: rate decreases with altitude
    const ceiling=(a.perf.ceiling||400)*100;
    const altRatio=Math.min(1,alt/ceiling);
    const lowRate=a.perf.climb_ROC;
    const highRate=a.perf.machClimb_ROC||Math.round(lowRate*0.4);
    const baseRate=lowRate+(highRate-lowRate)*altRatio;
    // Smooth level-off within 300 ft of target
    const distFactor=Math.min(1,Math.abs(da)/300);
    let rate=baseRate*Math.max(0.12,distFactor);
    // ── MNM Razón ASC de la SID (FT/NM, nota de la carta) ──
    // la performance propia puede quedar por debajo al acelerar sobre FL100.
    if(a.sidRoc&&alt<(a.sidRocTil||25000)){
      const need=a.sidRoc*Math.max(60,a.tSpd||250)/60; // FT/NM × NM/min → FT/min
      if(need>rate)rate=need;
    }
    return rate;
  } else {
    // ── Modo ROD: razón de descenso fija MIN/MAX (tabla BADA, elegida por el ATC) ──
    if(a.rodSel){
      const r=_rocRodRates('rod',a.perf);
      if(r){
        const distFactor=Math.min(1,Math.abs(da)/300);
        return (a.rodSel==='min'?r.min:r.max)*Math.max(0.12,distFactor);
      }
    }
    // Descending: rate varies with altitude in 3 segments
    // High alt (≥FL240): desc_ROD   |  Mid (FL100–FL240): desc240_ROD  |  Low (<FL100): appr_ROD
    const highRate=a.perf.desc_ROD;
    const midRate=a.perf.desc240_ROD||highRate;
    const lowRate=a.perf.appr_ROD;
    let baseRate;
    if(alt>=24000){
      const t=Math.min(1,(alt-24000)/16000); // FL240→FL400
      baseRate=midRate+(highRate-midRate)*t;
    } else if(alt<=10000){
      baseRate=lowRate;
    } else {
      const t=(alt-10000)/14000; // FL100→FL240
      baseRate=lowRate+(midRate-lowRate)*t;
    }
    // Smooth level-off within 300 ft of target
    const distFactor=Math.min(1,Math.abs(da)/300);
    return baseRate*Math.max(0.12,distFactor);
  }
}
function update(dt){
  const sdt=dt*SIM_F;
  _simT+=sdt; // reloj simulado: base de los retardos de reacción (atcReact)
  const now=Date.now();
  // Procesar cola de reportes de entrada (sin interrupciones)
  processReportQueue(now);
  aircraft.forEach(a=>{
    if(a.landed||a.landing)return;
    _checkEntryReport(a); // primer llamado al entrar al área (distancia al wpt de entrada)
    if(a.route&&!a.locMode&&!a.gsMode&&!a.vectored)updateRouteNav(a,sdt);
    enforceSid7AAfterFL130(a);
    if(a.visualMode&&!a.locMode&&!a.gsMode)updateVisualApproach(a);
    if(a.hold&&!a.locMode&&!a.gsMode)updateHoldNav(a,sdt);
    // ── DCT tracking: actualiza rumbo continuamente hacia el waypoint ──
    if(a.vectored && a.dctWpt && !a.locMode && !a.gsMode){
      const dx=a.dctWpt.x-a.x, dy=a.dctWpt.y-a.y;
      if(Math.hypot(dx,dy)<0.5){
        // Alcanzó el waypoint DCT → mantener último rumbo
        sysLog(a.id+' DCT completado · rumbo '+hdg3(a.tHdg)+'°');
        a.dctWpt=null;
      } else {
        a.tHdg=Math.round((Math.atan2(dx,dy)*180/Math.PI+360)%360);
      }
    }
    if(a.locMode){
      const dist=ilsDist(a),lat=ilsLat(a);
      const MAX_CUT=30;
      // Tasa lateral real (NM/s): positiva si se aleja del eje.
      const latRate=(a.spd/3600)*Math.sin(d2r(a.hdg-ILS_HDG));
      if(a._locRoll){
        // Viraje de captura: volar el curso hasta alinear (viraje de regimen).
        a.tHdg=norm(ILS_HDG);
        if(Math.abs(((a.hdg-ILS_HDG+540)%360)-180)<1.5)a._locRoll=false;
      }else{
        // Ley de seguimiento: posicion + amortiguamiento de la tasa lateral.
        let corr=-(lat*LOC_KP + latRate*LOC_KD);
        if(corr>MAX_CUT)corr=MAX_CUT; else if(corr<-MAX_CUT)corr=-MAX_CUT;
        if(Math.abs(lat)<0.004&&Math.abs(latRate)<0.0002)corr=0;
        // Llegada por STAR ya alineada al LOC (SIMOK7B/UMKAL7C: el tramo final
        // de la STAR ES el rumbo del localizador ~177°). Si el rumbo ya está en
        // el curso (<=3°) y dentro del umbral de establecido (0.15 NM), NO
        // simular viraje de intercepción: mantener el curso del LOC.
        if(Math.abs(lat)<=0.15&&locDiff(a.hdg)<=3)corr=0;
        a.tHdg=norm(ILS_HDG+corr);
      }
      // Reporte del piloto: establecido en el localizador (una sola vez por interceptación)
      if(!a._locRep&&Math.abs(lat)<=0.15){a._locRep=true;readback(a,'estloc',a.locRwy);}
      // -- Vertical: 5000 ft hasta SEDPA/TEGEB, despues la senda de 3 grados --
      const dIF=ifLocDist(a.locRwy);
      if(!a.gsMode){
        // Mantener la altitud de interceptacion publicada hasta el FAF.
         const locIntAlt=a.apprInterceptAlt||ILS_INTERCEPT_ALT;
         if(dist>dIF+0.35&&Math.abs(a.tAlt-locIntAlt)>50)a.tAlt=locIntAlt;
        // La senda se captura EN el FAF o por dentro de el, desde la altitud de
        // interceptacion (captura desde abajo; no se persigue el GP desde arriba).
        const pAlt=gsAlt(dist);
        if(dist>0&&dist<=dIF+0.35&&a.alt<=pAlt+200&&a.alt>=pAlt-600){
          a.gsMode=true;a.tSpd=Math.min(a.tSpd,iasToTas(140,a.alt));
          sysLog(a.id+' GS 3 grados en '+a.locRwy+' a '+(Math.round(dist*10)/10)+' NM / '+Math.round(a.alt)+' ft');
        }else if(dist<dIF-0.3&&!a._gsNoCap){
          a._gsNoCap=true;
          sysLog(a.id+' no captura el GP: '+Math.round(a.alt)+' ft vs senda '+Math.round(pAlt)+' ft en el FAF - mantiene la altitud');
        }
      }
      if(a.gsMode&&dist>0){a.tAlt=gsAlt(dist);
        // Reducción gradual en la senda de planeo: 140 kt en el FAF → 130 kt al umbral
        const gsSpd=140-(140-130)*Math.max(0,Math.min(1,(FAF_DIST_NM-dist)/FAF_DIST_NM));
        a.tSpd=Math.min(a.tSpd,iasToTas(gsSpd,a.alt));}
      if(dist<0.12&&a.alt<=APT_ELEV+100&&a.gsMode){a.alt=0;a.spd=0;a.landing=true;
        setTimeout(()=>{const rmIdx=aircraft.indexOf(a);a.landed=true;aircraft=aircraft.filter(x=>!x.landed);
          if(selected===rmIdx)deselect();else if(selected>rmIdx)selected--;
          // Clean up RBLs that reference the removed aircraft or have stale indices
          _rbls=_rbls.filter(r=>r.idx1!==rmIdx&&r.idx2!==rmIdx);
          _rbls.forEach(r=>{if(r.idx1>rmIdx)r.idx1--;if(r.idx2>rmIdx)r.idx2--;});
          document.getElementById('tb-count').textContent=aircraft.filter(x=>!x.landed).length;},4000);return;}
    }
    // ── Vector final: captura automática del localizador al interceptar ──
    if(a.vecFinal&&!a.locMode&&!a.gsMode){
      const rwy=a.vecFinal;
      const lat=ilsLatFor(a,rwy);          // desviacion lateral respecto del eje de ESA pista
      const dLoc=ilsDistFor(a,rwy);
      const dIF=ifLocDist(rwy);
      const th=locDiff(a.tHdg);            // angulo rumbo asignado vs curso del LOC
      const above=dLoc>=dIF-0.25;          // en el IF (SEDPA/TEGEB) o al norte de el
      // 1) Rumbo fuera del margen de 60 grados: no es congruente con el LOC, no captura.
      if(th>LOC_MAX){
        if(!a._locNoConv){
          a._locNoConv=true;
          sysLog(a.id+' VEC FINAL: rumbo '+hdg3(a.tHdg)+' a '+Math.round(th)+' grados del eje (>'+LOC_MAX+') - NO captura; asigna rumbo dentro del margen');
        }
      // 2) Al sur del IF: mantiene el rumbo hasta cruzar el fix de inicio.
      }else if(!above){
        if(!a._locWaitIf){
          a._locWaitIf=true;
          sysLog(a.id+' VEC FINAL: al SUR de '+(rwy==='17R'?'SEDPA':'TEGEB')+' ('+dLoc.toFixed(1)+'/'+dIF.toFixed(1)+' NM) - mantiene rumbo hasta el IF');
        }
      // 3) Rumbo que se aleja del eje: tampoco hay interceptacion.
      }else if(!locConverging(a,rwy)){
        if(!a._locNoConv){
          a._locNoConv=true;
          sysLog(a.id+' VEC FINAL: rumbo '+hdg3(a.tHdg)+' no converge al eje - mantiene el vector');
        }
      // 4) Congruente: vuela el rumbo asignado hasta el punto de anticipacion y ahi
      //    inicia el viraje de regimen al curso, rodando sobre el eje.
      }else{
        const lead=locLeadNm(a,th);
        if(Math.abs(lat)<=lead){
          a.locRwy=rwy;a.locMode=true;a.gsMode=false;a._locRep=false;
          a._locRoll=true;a._locNoConv=false;a._locWaitIf=false;
          a.vecFinal=null;a.vectored=false;a.turnDir=null;
          a.tSpd=Math.min(a.tSpd,180);
          // Altitud de interceptacion publicada: 5000 ft hasta SEDPA/TEGEB.
          a.tAlt=ILS_INTERCEPT_ALT;a._gsNoCap=false;
          a.lastCmd='LOC '+rwy;
          sysLog(a.id+' VEC FINAL: captura LOC '+rwy+' con '+Math.round(th)+' grados de intercepcion (anticipacion '+lead.toFixed(2)+' NM)');
        }
      }
    }
    // ── Reporte "pasando X" (una sola vez al pasar el fix) ──
    if(a.reportFix&&!a.reportFixDone){
      const f=WPT[a.reportFix];
      if(f&&Math.hypot(a.x-f.x,a.y-f.y)<0.5){
        a.reportFixDone=true;
        const c=resolveCallsign(a.id);
        const useEs=_speechLangForId(a.id)==='es';
        const fl=Math.round(a.alt/100);
        pilotSay(c+', '+(useEs?'pasando '+spkFixEs(a.reportFix)+', '+spkCrossAlt(a.alt):'passing '+spkFix(a.reportFix)+', '+spkCrossAltEn(a.alt)),a.id);
        sysLog(a.id+' REPORTE: pasando '+a.reportFix+' FL'+String(fl).padStart(3,'0'));
      }
    }
    // ── Retardo de reacción del piloto (vida real) ──────────────────────
    // Si la última instrucción ATC aún está en espera, la física usa el
    // objetivo ANTERIOR (la aeronave sigue su maniobra previa); el nuevo
    // objetivo recién se ejecuta cuando expira el retardo.
    const _rH=a.rHdgAt!==undefined&&_simT<a.rHdgAt;
    const _rA=a.rAltAt!==undefined&&_simT<a.rAltAt;
    const _rS=a.rSpdAt!==undefined&&_simT<a.rSpdAt;
    const _tHdgE=_rH?a._oldTHdg:a.tHdg;
    const _tAltE=_rA?a._oldTAlt:a.tAlt;
    const _tSpdE=_rS?a._oldTSpd:a.tSpd;
    let dh=((_tHdgE-a.hdg+540)%360)-180;
    // Force turn direction during hold turn phases (left/right pattern)
    // (EXCEPTO la entrada teardrop sur de SEDPA/TEGEB: su viraje inicial
    //  es a la DERECHA aunque el patrón sea izquierdo)
    if(a.hold && (a.holdPhase==='turn_out'||a.holdPhase==='turn_in'||
       a.holdPhase==='entry_teardrop'||a.holdPhase==='entry_teardrop_in'||
       a.holdPhase==='entry_parallel'||a.holdPhase==='entry_parallel_in')){
      const hp=HOLD_PATTERNS[a.hold];
      const _southTd=(a.holdPhase==='entry_teardrop'&&a._tdMode==='south');
      if(hp && !_southTd && hp.turn==='right' && dh<0) dh+=360;
      if(hp && !_southTd && hp.turn==='left' && dh>0) dh-=360;
    }
    // Force turn direction from HDG assignment (botones LEFT/RIGHT del panel de rumbo)
    if(a.turnDir==='left'&&dh>0)dh-=360;
    else if(a.turnDir==='right'&&dh<0)dh+=360;
    if(!_rH&&Math.abs(dh)<0.5)a.turnDir=null; // viraje completado → sentido automático (no durante la espera de reacción)
    a.hdg=norm(a.hdg+Math.sign(dh)*Math.min(Math.abs(dh),TURN_RATE*sdt));
    // ── Vertical speed with inertia (gradual accel/decel) ──
    const da=_tAltE-a.alt;
    const VS_TC=4.0; // seconds to reach ~63% of target vertical rate
    // Captura del nivel asignado: a menos de 2000 ft del nivel autorizado la
    // tasa vertical objetivo se vuelve proporcional a la distancia restante y
    // la respuesta se acelera (TC 2s), de modo que la aeronave se asienta en
    // el nivel sin sobrepaso ni oscilación (asignación por panel o por voz).
    let targetVR;
    let vsTc=VS_TC;
    // Salidas con restricción de cruce intermedia (tAlt por debajo del nivel
    // autorizado): usar getVertRate (respeta MNM Razón ASC y performance) en
    // lugar del atajo da*1.75, que frena el ascenso 2000 ft antes y hace llegar
    // la aeronave por debajo del mínimo publicado (p. ej. GELUS5B/DILOK7B/NEBEG7C).
    const _depInterm=a.role==='dep'&&a.authLvl&&_tAltE<a.authLvl-100;
    // Aproximacion visual en tramo final: usar ROD real (no el atajo proporcional)
    // para garantizar cruce de umbral a 1550 ft.
    const _visFinal=a.visualMode&&a.apprAuth&&ilsDistFor(a,a.apprAuth.rwy)<6;
    if(Math.abs(da)<2000&&!_depInterm&&!_visFinal){
      targetVR=da*1.75;
      vsTc=2.0;
    }else{
      targetVR=Math.abs(da)>10?getVertRate(a,da)*Math.sign(da):0;
    }
    a.vSpd+=(targetVR-a.vSpd)*Math.min(1,sdt/vsTc);
    a.alt+=a.vSpd/60*sdt;
    // Captura final: a menos de 100 ft del nivel asignado la aeronave se
    // asienta exactamente en el nivel (salto invisible en la etiqueta radar)
    const daSnap=_tAltE-a.alt;
    if(Math.abs(daSnap)<100){a.alt=_tAltE;a.vSpd=0;}
    // ── Mach ATC: TAS derivada del Mach según altitud (se actualiza al cambiar altitud) ──
    if(a.machMode&&a.mach)a.tSpd=machToTas(a.mach,a.alt);
    // ── Performance limit: sin instrucción ATC ──
    //  · Límite superior: máx IAS por altitud (performance)
    //  · ASCENSO: acelerar a la velocidad de ascenso (250 kt bajo FL100,
    //    climb_IAS de performance sobre FL100) — evita ascensos lentos
    //  · Descenso/crucero: respetar el mín IAS por altitud
    if(!a.atcSpd&&!a.machMode){
      const maxTas=iasToTas(perfMaxIas(a.alt),a.alt);
      if(a.tSpd>maxTas) a.tSpd=maxTas;
      if(_tAltE>a.alt+10){
        const climbIas=Math.min(PERF_MAX_IAS,a.alt<10000?250:(a.perf.climb_IAS||290));
        const climbTas=iasToTas(climbIas,a.alt);
        if(a.tSpd<climbTas) a.tSpd=climbTas;
      } else {
        const minTas=iasToTas(perfMinIas(a.alt),a.alt);
        if(a.tSpd<minTas) a.tSpd=minTas;
      }
    }
    const ds=_tSpdE-a.spd;
    // Aceleración 2 kt/s; DESACELERACIÓN más lenta (1.2 kt/s) como en la vida real
    const _kSpd=ds<0?1.2:2;
    a.spd+=Math.sign(ds)*Math.min(Math.abs(ds),_kSpd*sdt);
    a.gspd=a.spd;a.ias=Math.round(tasToIas(a.spd,a.alt));
    const d=(a.spd/3600)*sdt;a.x+=Math.sin(d2r(a.hdg))*d;a.y+=Math.cos(d2r(a.hdg))*d;
    a._trailTime+=sdt;if(a._trailTime>=6){a.trail.unshift({x:a.x,y:a.y});if(a.trail.length>5)a.trail.pop();a._trailTime=0;}
    // IDENT flash countdown
    if(a.identFlash>0) a.identFlash--;
  });
  conflictPairs=[];const alive=aircraft.filter(a=>!a.landed&&!a.landing);
  for(let i=0;i<alive.length;i++)for(let j=i+1;j<alive.length;j++){
    const a=alive[i],b=alive[j];
    if(Math.hypot(a.x-b.x,a.y-b.y)<3&&Math.abs(a.alt-b.alt)<1000){
      const ai=aircraft.indexOf(a),bj=aircraft.indexOf(b);
      conflictPairs.push([ai,bj]);
    }
  }
  // ── STCA: campanilla de 4 tonos cortos al iniciarse el conflicto ──
  if(conflictPairs.length){
    const _now=performance.now();
    if(!_stcaActive||(_now-_stcaLastBell)>20000){_stcaBell();_stcaLastBell=_now;}
    _stcaActive=true;
  }else{_stcaActive=false;}
  document.getElementById('conflict-warn').style.display=conflictPairs.length?'inline':'none';
  // ── MSAW: vigilancia de mínimos de sector ──
  // En LOC/GS queda DESACTIVADO: la aeronave ya está en senda de planeo/LOC.
  msawPairs=[];
  alive.forEach(function(a){
    if(a.locMode||a.gsMode)return;
    const _min=_msawMinAt(a.x,a.y);
    if(_min!=null&&a.alt<_min-200)msawPairs.push(aircraft.indexOf(a));
  });
  document.getElementById('msaw-warn').style.display=msawPairs.length?'inline':'none';
  document.getElementById('tb-count').textContent=alive.length;
  if(selected>=0&&selected<aircraft.length)updateSB();
}

// ════════════════════════════════════════════════════
//  DRAW — ICONOGRAFÍA AIP CHILE
// ════════════════════════════════════════════════════

// ── Radar Background ───────────────────────────────
function drawBG(){
  // Negro absoluto opaco (alpha 1): nada se cuela por debajo y el contraste es máximo.
  // Se eliminaron el velo de scanlines cian y la viñeta radial: ambos añadían un
  // degradado/noise que apagaba el negro y lo hacía verse "mate" en vez de profundo.
  ctx.globalAlpha=1;
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,W,H);
}

// ── Grid + Range Rings (ICAO/AIP style) ────────────────
function drawGrid(){
  ctx.save();ctx.translate(CX,CY);
  // Se ocultan el circulo de alcance y el punto central: el zoom sigue
  // funcionando, pero la presentacion radar queda limpia.
  ctx.restore();
}

// ── Runways (AIP Chile style) ──────────────────────────
function drawRunways(){
  const rad=d2r(ILS_HDG),dx=Math.sin(rad),dy=Math.cos(rad);
  const px=-dy,py=dx;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);

  const t17L={x:THR17L_X,y:THR17L_Y};
  const t35R={x:THR35R_X,y:THR35R_Y};
  const t17R={x:THR17R_X,y:THR17R_Y};
  const t35L={x:THR35L_X,y:THR35L_Y};

  const p=(w)=>({x:w2x(w.x),y:w2y(w.y)});
  const p17L=p(t17L),p35R=p(t35R),p17R=p(t17R),p35L=p(t35L);

  // ── Runway physical dimensions (AIP ADC Chile) ──────────
  // 17L/35R (east): 3750m × 45m;  17R/35L (west): 3800m × 45m
  const RWY_WIDTH_NM=45/1852;               // 45 m → 0.0243 NM
  const STRIP_WIDTH_NM=150/1852;             // runway strip (graded) 150m total

  // Helper: draw one runway as filled polygon with strip
  const _drawRwyPoly=(south,north)=>{
    const hwNM=RWY_WIDTH_NM/2;                // half pavement width in NM
    const shwNM=STRIP_WIDTH_NM/2;             // half strip width in NM

    // ── 1. Runway strip (graded area) — dark background ──
    ctx.save();
    ctx.beginPath();
    [
      [south.x-px*shwNM, south.y+py*shwNM],
      [north.x-px*shwNM, north.y+py*shwNM],
      [north.x+px*shwNM, north.y-py*shwNM],
      [south.x+px*shwNM, south.y-py*shwNM],
    ].forEach(([x,y],i)=>i===0?ctx.moveTo(w2x(x),w2y(y)):ctx.lineTo(w2x(x),w2y(y)));
    ctx.closePath();
    ctx.fillStyle='rgba(8,18,25,.65)'; ctx.fill();
    ctx.strokeStyle='rgba(30,50,70,.4)'; ctx.lineWidth=0.8*DPR; ctx.stroke();
    ctx.restore();

    // ── 2. Pavement surface (white fill — per spec) ──
    ctx.save();
    ctx.beginPath();
    [
      [south.x-px*hwNM, south.y+py*hwNM],
      [north.x-px*hwNM, north.y+py*hwNM],
      [north.x+px*hwNM, north.y-py*hwNM],
      [south.x+px*hwNM, south.y-py*hwNM],
    ].forEach(([x,y],i)=>i===0?ctx.moveTo(w2x(x),w2y(y)):ctx.lineTo(w2x(x),w2y(y)));
    ctx.closePath();
    ctx.fillStyle='rgba(245,248,250,.92)'; ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.98)'; ctx.lineWidth=1.5*DPR; ctx.stroke();
    ctx.restore();

    // ── 3. Threshold bars (ICAO — white transverse stripes) ──
    // Positioned at the actual threshold, spanning the pavement width
    ctx.save();
    ctx.strokeStyle='rgba(255,255,255,.95)'; ctx.lineWidth=1.8*DPR;
    [-0.0004,-0.0002,0,0.0002,0.0004].forEach(offNM=>{
      [south,north].forEach(thr=>{
        const bx=thr.x-dx*offNM, by=thr.y-dy*offNM;
        ctx.beginPath();
        ctx.moveTo(w2x(bx-px*hwNM),w2y(by+py*hwNM));
        ctx.lineTo(w2x(bx+px*hwNM),w2y(by-py*hwNM));
        ctx.stroke();
      });
    });
    ctx.restore();

    // ── 4. (designation numbers removed — clutter)
  };

  // Draw both runways — no designation labels (cleaner videomap)
  _drawRwyPoly(t35R,t17L);  // east rwy
  _drawRwyPoly(t35L,t17R);  // west rwy

  // ── ILS extended centerlines — 17L→TEGEB, 17R→SEDPA (AIP Chile IAC1/IAC2)
  //    Celeste grey con ticks cada 1 NM (millas náuticas) ──
  ctx.save();
  const _clClr='rgba(170,200,210,.75)';
  function _drawCL(tx,ty,fx,fy){
    const dx=fx-tx,dy=fy-ty,dist=Math.sqrt(dx*dx+dy*dy);
    const nx=dx/dist,ny=dy/dist,px=-ny,py=nx;
    ctx.strokeStyle=_clClr;ctx.lineWidth=1.2*DPR;
    ctx.beginPath();ctx.moveTo(w2x(tx),w2y(ty));ctx.lineTo(w2x(fx),w2y(fy));ctx.stroke();
    ctx.lineWidth=.8*DPR;ctx.strokeStyle='rgba(170,200,210,.5)';
    for(let nm=1;nm<dist;nm+=1){
      const cx=tx+nx*nm,cy=ty+ny*nm;
      ctx.beginPath();ctx.moveTo(w2x(cx-px*.1),w2y(cy-py*.1));ctx.lineTo(w2x(cx+px*.1),w2y(cy+py*.1));ctx.stroke();
    }
  }
  _drawCL(THR17L_X,THR17L_Y,WPT.TEGEB.x,WPT.TEGEB.y);
  _drawCL(THR17R_X,THR17R_Y,WPT.SEDPA.x,WPT.SEDPA.y);
  ctx.restore();

  // ── Localizador RWY 17L (botón GEN: RWY17L) ──
  //   Desde THR 17L: lado este +2° y lado oeste −2° respecto al eje de pista,
  //   extendiéndose hasta 11.2 NM del umbral; desde el extremo de cada línea
  //   se dibuja directo al fix TEGEB (AIP SCEL IAC 17L).
  if(showRWY17L){
    ctx.save();
    const LOC_DEG=2, LOC_DIST_NM=11.2;
    const ax=WPT.TEGEB.x-THR17L_X, ay=WPT.TEGEB.y-THR17L_Y;
    const ang=Math.atan2(ax,ay);            // eje 17L→TEGEB (desde el norte)
    ctx.strokeStyle='rgba(0,255,110,.6)';ctx.lineWidth=1.1*DPR;
    [-LOC_DEG,LOC_DEG].forEach(off=>{
      const a=ang+d2r(off);
      const ex=THR17L_X+Math.sin(a)*LOC_DIST_NM, ey=THR17L_Y+Math.cos(a)*LOC_DIST_NM;
      ctx.beginPath();
      ctx.moveTo(w2x(THR17L_X),w2y(THR17L_Y));
      ctx.lineTo(w2x(ex),w2y(ey));
      ctx.lineTo(w2x(WPT.TEGEB.x),w2y(WPT.TEGEB.y));
      ctx.stroke();
    });
    ctx.restore();
  }

  // ── Localizador RWY 17R (botón GEN: RWY17R) ──
  //   Desde THR 17R: lado este +2° y lado oeste −2° respecto al eje de pista,
  //   extendiéndose hasta 11.4 NM del umbral; desde el extremo de cada línea
  //   se dibuja directo al fix SEDPA (AIP SCEL IAC 17R).
  if(showRWY17R){
    ctx.save();
    const LOC_DEG=2, LOC_DIST_NM=11.4;
    const ax=WPT.SEDPA.x-THR17R_X, ay=WPT.SEDPA.y-THR17R_Y;
    const ang=Math.atan2(ax,ay);            // eje 17R→SEDPA (desde el norte)
    ctx.strokeStyle='rgba(0,200,255,.6)';ctx.lineWidth=1.1*DPR;
    [-LOC_DEG,LOC_DEG].forEach(off=>{
      const a=ang+d2r(off);
      const ex=THR17R_X+Math.sin(a)*LOC_DIST_NM, ey=THR17R_Y+Math.cos(a)*LOC_DIST_NM;
      ctx.beginPath();
      ctx.moveTo(w2x(THR17R_X),w2y(THR17R_Y));
      ctx.lineTo(w2x(ex),w2y(ey));
      ctx.lineTo(w2x(WPT.SEDPA.x),w2y(WPT.SEDPA.y));
      ctx.stroke();
    });
    ctx.restore();
  }

  // ── IAC 20 / RNP T RWY 17R (AR) ─────────────────────
  // Trazado publicado: VOVPO (IAF) → EL243 → EL184 → EL148 →
  // EL130 → ARUKI (IF) → EL069 (RF) → NEGAG (FAP) → RW17R.
  // Se controla de forma independiente con el boton RT17R; el tramo
  // frustrada queda discontinuo.
  if(showRT17R){
    ctx.save();
    const rtLead=[WPT.VOVPO,WPT.EL243,WPT.EL184];
    const rtRF=[WPT.EL184,WPT.EL148,WPT.EL130,WPT.ARUKI,WPT.EL069];
    const rtFinal=[WPT.EL069,WPT.NEGAG,{x:THR17R_X,y:THR17R_Y,name:'RW17R'}];
    const miss=[{x:THR17R_X,y:THR17R_Y,name:'RW17R'},WPT.EL041,WPT.EL079,WPT.GENPO,WPT.TELAG];
    // EL997 es el centro RF de 4.26 NM publicado en IAC 20; su posicion se
    // obtiene geometricamente con los extremos ARUKI-EL069 y ese radio.
    const rf997={x:-5.5166,y:7.8807,name:'EL997'};
    const drawProc=(pts,style,dash,smooth)=>{
      if(smooth!=='points'){
        ctx.strokeStyle=style;ctx.lineWidth=1.4*DPR;ctx.setLineDash(dash?[5*DPR,4*DPR]:[]);
        ctx.beginPath();
        pts.forEach((q,i)=>{const x=w2x(q.x),y=w2y(q.y);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
        ctx.stroke();ctx.setLineDash([]);
      }
      ctx.setLineDash([]);
      pts.forEach((q,i)=>{
        const x=w2x(q.x),y=w2y(q.y);
        if(x<-20||x>W+20||y<-20||y>H+20)return;
        ctx.beginPath();ctx.arc(x,y,(i===pts.length-1?2.8:2.2)*DPR,0,Math.PI*2);
        ctx.fillStyle=style;ctx.fill();
        if(showFixNames&&q.name&&!HIDDEN_FIX_LABELS.has(q.name)){ctx.fillStyle=style;ctx.font=`${8*DPR*fixScale}px Share Tech Mono,monospace`;ctx.textAlign='left';ctx.textBaseline='bottom';ctx.fillText(q.name,x+4*DPR*fixScale,y-3*DPR*fixScale);}
      });
    };
    // Arcos RF publicados: cada tramo gira a la derecha alrededor del centro
    // indicado en IAC 20, en vez de unir los fixes con segmentos rectos.
    const drawRF=(a,b,c,style)=>{
      let t0=Math.atan2(a.y-c.y,a.x-c.x),t1=Math.atan2(b.y-c.y,b.x-c.x);
      while(t1>=t0)t1-=Math.PI*2;
      const r=Math.hypot(a.x-c.x,a.y-c.y),steps=Math.max(12,Math.ceil(Math.abs(t1-t0)*r*4));
      ctx.strokeStyle=style;ctx.lineWidth=1.4*DPR;ctx.beginPath();
      for(let i=0;i<=steps;i++){const t=t0+(t1-t0)*i/steps,x=c.x+Math.cos(t)*r,y=c.y+Math.sin(t)*r;i?ctx.lineTo(w2x(x),w2y(y)):ctx.moveTo(w2x(x),w2y(y));}
      ctx.stroke();
    };
    drawProc(rtLead,'rgba(70,220,255,.82)',false,false);
    drawProc(rtRF,'rgba(70,220,255,.82)',false,'points');
    drawRF(WPT.EL184,WPT.EL148,WPT.EL996,'rgba(70,220,255,.82)');
    drawRF(WPT.EL148,WPT.EL130,WPT.EL995,'rgba(70,220,255,.82)');
    drawRF(WPT.EL130,WPT.ARUKI,WPT.EL001,'rgba(70,220,255,.82)');
    drawRF(WPT.ARUKI,WPT.EL069,rf997,'rgba(70,220,255,.82)');
    drawProc(rtFinal,'rgba(70,220,255,.82)',false,false);
    drawProc(miss,'rgba(255,190,80,.72)',true);
    ctx.restore();
  }

  // (Círculos IAF 17L/17R removidos: dos círculos celestes a ~13.7 NM del umbral
  //  (IAF_DIST_NM−rwyLen = 15.70−2.03 ≈ 13.7) que solo ensuciaban el videomapa.
  //  FAF triangles 17L/17R también ocultos: símbolos blancos a ~7.2-7.4 NM del umbral)

}


// ── NAVAIDs (ICAO/AIP Chile standard symbology) ────────
function drawNAVAIDs(){
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);

  Object.values(NAVAIDS).forEach(n=>{
    const cx=w2x(n.x),cy=w2y(n.y);
    if(cx<-30||cx>W+30||cy<-30||cy>H+30)return;

    ctx.save();
    switch(n.type){
      case 'VORDME': {
        // AIP Chile ENR 4.1 — VOR/DME (todos los del país):
        //   hexágono por dentro + cuadrado por fuera que cubre sus bordes,
        //   en AMARILLO OPACO (menor desgaste visual en el videomapa)
        const YS='rgba(202,174,44,.85)'; // trazo
        const YF='rgba(202,174,44,.10)'; // relleno
        const YL='rgba(212,184,58,.95)'; // rótulo
        const rO=4.6*DPR;    // radio del hexágono (vértices)
        const s=2*rO*1.2;    // lado del cuadrado: cubre los bordes del hexágono
        // Cuadrado exterior
        ctx.strokeStyle=YS;ctx.fillStyle=YF;ctx.lineWidth=1.5*DPR;
        ctx.strokeRect(cx-s/2,cy-s/2,s,s);
        // Hexágono interior (plano, borde superior horizontal)
        ctx.beginPath();
        for(let i=0;i<6;i++){
          const a=d2r(i*60-60);
          i===0?ctx.moveTo(cx+Math.cos(a)*rO,cy+Math.sin(a)*rO):ctx.lineTo(cx+Math.cos(a)*rO,cy+Math.sin(a)*rO);
        }
        ctx.closePath();
        ctx.stroke();ctx.fill();
        // Rótulo
        ctx.fillStyle=YL;ctx.font=`bold ${8.5*DPR}px Share Tech Mono,monospace`;
        ctx.textAlign='left';ctx.textBaseline='bottom';
        if(showFixNames)ctx.fillText(n.name,cx+s/2+3*DPR,cy-s/2-1*DPR);
        break;
      }
      // Los NDB fueron desactivados (no figuran en el AIP ENR 4.1 vigente) y los
      // DME-only de umbral (IUEL/IMER) tampoco se dibujan: solo VOR/DME nacionales.
    }
    ctx.restore();
  });
}

// ── Aeródromos principales de la red (símbolo AD + indicativo) ──
function drawAD(){
  if(!showAD)return;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  ctx.save();
  const r=4.2*DPR;
  AD_PRINCIPALES.forEach(function(ad){
    const cx=w2x(ad.x),cy=w2y(ad.y);
    if(cx<-40||cx>W+40||cy<-40||cy>H+40)return;
    // Círculo con eje de pista y punto central: símbolo AD de la red
    ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);
    ctx.fillStyle='rgba(90,190,210,.10)';ctx.fill();
    ctx.strokeStyle='rgba(120,215,230,.85)';ctx.lineWidth=1.3*DPR;ctx.stroke();
    ctx.beginPath();ctx.moveTo(cx-r*.55,cy+r*.55);ctx.lineTo(cx+r*.55,cy-r*.55);
    ctx.strokeStyle='rgba(120,215,230,.7)';ctx.lineWidth=1*DPR;ctx.stroke();
    ctx.beginPath();ctx.arc(cx,cy,1.3*DPR,0,Math.PI*2);
    ctx.fillStyle='rgba(150,235,245,.95)';ctx.fill();
    ctx.font='bold '+(8.5*DPR)+'px Share Tech Mono,monospace';
    ctx.fillStyle='rgba(140,225,235,.9)';ctx.textAlign='left';ctx.textBaseline='bottom';
    ctx.fillText(ad.id,cx+r+2*DPR,cy-r-1*DPR);
  });
  ctx.restore();
}

// ── Restricted Zones (AIP Chile ENR 5.1 — Zonas P,R,D) ─
function drawRestrictedZones(){
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  ctx.save();
  // ── Draw RESTRICTED zones (SC-R27 only) ──────────
  Object.values(RESTRICTED).forEach(z=>{
    if(!z.vertices||z.vertices.length<3)return;
    if(z.name==='MRVAC'&&!showMRVAC)return;
    ctx.beginPath();
    z.vertices.forEach((v,i)=>{
      const px=w2x(v.x),py=w2y(v.y);
      if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    });
    ctx.closePath();
    ctx.fillStyle=z.fill;ctx.fill();
    ctx.setLineDash([4*DPR,3*DPR]);
    ctx.strokeStyle=z.stroke;ctx.lineWidth=2*DPR;ctx.stroke();
    ctx.setLineDash([]);
  });
  // ── Draw SECTOR_MIN boundaries (MINSECTOR) + rótulos (FLMINSEC) ──
  //   Línea continua (AIP Chile MRVAC)
  //   Límites: capa MSA (showMRVAC) · Nombres+mínimos: botón FLMINSEC
  //   (showFLMinSec) — los rótulos solo aparecen al presionar FLMINSEC.
  Object.values(SECTOR_MIN).forEach(z=>{
    if(!z.vertices||z.vertices.length<3)return;
    if(!showMRVAC&&!showFLMinSec)return;
    if(showMRVAC){
      const isOuter=z.name==='OUTER_BOUNDARY'||z.name==='OUTER_CHAPE'||z.name==='CHAPE';
      ctx.beginPath();
      z.vertices.forEach((v,i)=>{
        const px=w2x(v.x),py=w2y(v.y);
        if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      });
            ctx.closePath();
      // Línea continua (sin setLineDash)
      const _isOuterBoundary = z.name==='OUTER_BOUNDARY';
      ctx.strokeStyle = _isOuterBoundary ? 'rgba(255,122,26,0.95)' : SECTOR_MIN_STROKE;
      ctx.lineWidth = _isOuterBoundary ? 2.2*DPR : (isOuter?1.5*DPR:1.2*DPR);
      ctx.stroke();
    }
    if(showFLMinSec){
      // Etiqueta nombre+mínimo (cartilla MRVAC) en el centroide de cada sector
      let _cx=0,_cy=0; z.vertices.forEach(v=>{_cx+=v.x;_cy+=v.y;});
      _cx/=z.vertices.length; _cy/=z.vertices.length;
      const _lx=w2x(_cx),_ly=w2y(_cy);
      ctx.save();
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+(9*DPR)+'px monospace';
      ctx.fillStyle='rgba(120,220,160,.92)';
      ctx.fillText(z.name,_lx,_ly-6*DPR);
      ctx.font=(8*DPR)+'px monospace';
      ctx.fillStyle='rgba(150,195,165,.8)';
      ctx.fillText(z.alt||MRVAC_SECTOR_MINS[z.name]||'',_lx,_ly+5*DPR);
      ctx.restore();
    }
  });
  // ── Draw SECTORES de control (amarillo dorado, línea gruesa continua) ──
  //   Creados por el controlador en OFFLINE → SECTORES (persistidos en
  //   datos_offline.json). Capa general showSectores + toggle individual
  //   por sector (sectoresOn) desde el botón SECTORES de la barra GEN.
  if(showSectores){
    Object.values(SECTORES).forEach(z=>{
      if(!z.vertices||z.vertices.length<3)return;
      if(sectoresOn[z.name]===false)return;
      ctx.beginPath();
      z.vertices.forEach((v,i)=>{
        const px=w2x(v.x),py=w2y(v.y);
        if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      });
      ctx.closePath();
      ctx.fillStyle=z.fill||'rgba(245,220,96,.045)';ctx.fill();
      ctx.strokeStyle=z.stroke||'rgba(245,220,96,.95)';
      ctx.lineWidth=3*DPR;   // línea gruesa
      ctx.stroke();          // continua (sin setLineDash)
    });
  }
  ctx.restore();
}

// ── TMA SCIE (Concepción) — límites laterales del área terminal ──
// UNA sola línea cerrada y continua (sin cortes ni segmentos sueltos):
//   C →(arco DME 60 NM geodésico WGS84)→ 2 → 3 → 4 → 5 → 6 → A
//   →(arco DME 40 NM geodésico WGS84, por el oeste)→ B → C (cierre explícito).
// Sin relleno, sin radiales, sin ayudas: solo el contorno.
function drawTMA(){
  if(!showTMA)return;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  const T=TMA_SCIE;
  ctx.save();
  ctx.beginPath();
  // Inicio en C (vértice exacto)
  ctx.moveTo(w2x(T.pts.C.x),w2y(T.pts.C.y));
  // Arco DME 60 NM: puntos intermedios geodésicos cada 2° (C → 2)
  T.arc60.forEach(p=>ctx.lineTo(w2x(p.x),w2y(p.y)));
  // Líneas rectas 2 → 3 → 4 → 5 → 6 → A
  ['2','3','4','5','6','A'].forEach(k=>{
    const p=T.pts[k];ctx.lineTo(w2x(p.x),w2y(p.y));
  });
  // Arco DME 40 NM: puntos intermedios geodésicos cada 2° por el oeste (A → B)
  T.arc40.forEach(p=>ctx.lineTo(w2x(p.x),w2y(p.y)));
  // B → C (recta de cierre: la coordenada final es idéntica a la inicial)
  ctx.lineTo(w2x(T.pts.B.x),w2y(T.pts.B.y));
  ctx.lineTo(w2x(T.pts.C.x),w2y(T.pts.C.y));
  ctx.strokeStyle='rgba(37,77,168,.9)';ctx.lineWidth=2.2*DPR;   // azul marino
  ctx.stroke();
  // Etiqueta del TMA
  ctx.font=`bold ${11*DPR}px Share Tech Mono,monospace`;
  ctx.fillStyle='rgba(110,150,235,.95)';                        // azul marino claro (legible)
  ctx.textAlign='center';
  ctx.fillText('TMA SCIE',w2x(T.label.x),w2y(T.label.y));
  ctx.restore();
}

/** TMA SCSE (La Serena): DIBUJO DESACTIVADO (2026-10-15) — el contorno no quedó bien.
 *  Se redibujará cuando lleguen los nuevos datos (TMA_SCSE.pts). El botón #tmaScseBtn,
 *  toggleTMA_SCSE() y la capa showTMA_SCSE se conservan; mientras tanto no pinta nada. */
function drawTMA_SCSE(){
  if(!showTMA_SCSE)return;
  return; // ← sin dibujo pendiente de nuevos datos
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  const T=TMA_SCSE;
  ctx.save();
  ctx.beginPath();
  T.pts.forEach((p,i)=>{ if(i)ctx.lineTo(w2x(p[0]),w2y(p[1])); else ctx.moveTo(w2x(p[0]),w2y(p[1])); });
  ctx.closePath();                       // cierre explícito (el 1º y último punto ya coinciden)
  ctx.strokeStyle='rgba(37,77,168,.9)';  // azul marino
  ctx.lineWidth=2.2*DPR;
  ctx.stroke();                          // sin ctx.fill => sin relleno
  ctx.font=`bold ${11*DPR}px Share Tech Mono,monospace`;
  ctx.fillStyle='rgba(110,150,235,.95)'; // azul marino claro (legible)
  ctx.textAlign='center';
  ctx.fillText('TMA SCSE',w2x(T.label.x),w2y(T.label.y));
  ctx.restore();
}

// ── Holding Patterns (AIP Chile DGAC — Racetrack) ──
function drawHolds(){
  if(!showHolds)return;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  const SEG=10;  // segments per 180° arc

  const entries=selectedHold ? [[selectedHold, HOLD_PATTERNS[selectedHold]]] : Object.entries(HOLD_PATTERNS);
  if(!entries.length)return;

  ctx.save();
  entries.forEach(([key,h])=>{
    if(!h||!h.fix)return;
    const F=h.fix;
    const fx=F.x,fy=F.y;
    if(fx===undefined)return;
    const cx=w2x(fx),cy=w2y(fy);
    if(cx<-30||cx>W+30||cy<-30||cy>H+30)return;
    // Radio de viraje 3°/sim-seg según velocidad del patrón
    const R=(h.spd||220)/3600/(3*Math.PI/180);
    const θ=h.inbound*Math.PI/180;
    const sinθ=Math.sin(θ),cosθ=Math.cos(θ);
    const L=h.leg;
    const v_out=[-sinθ,-cosθ];
    const isRight=h.turn==='right';
    // Perpendicular right/left of inbound direction
    const per=isRight ? [cosθ,-sinθ] : [-cosθ,sinθ];
    // Turn centers
    const C1x=fx+R*per[0], C1y=fy+R*per[1];
    const Ostart_x=fx+2*R*per[0], Ostart_y=fy+2*R*per[1];
    const Oend_x=Ostart_x+L*v_out[0], Oend_y=Ostart_y+L*v_out[1];
    const C2x=C1x+L*v_out[0], C2y=C1y+L*v_out[1];
    const Ix=fx+L*v_out[0], Iy=fy+L*v_out[1];

    // Helper: generate arc points in data coords
    function arcPts(cx,cy,aStart,aEnd,cw,n){
      const p=[],step=(aEnd-aStart)/n;
      for(let i=0;i<=n;i++){
        const a=aStart+i*step;
        const ca=Math.cos(a),sa=Math.sin(a);
        p.push({x:cx+R*(cw?ca:ca), y:cy+R*(cw?-sa:sa)});
      }
      return p;
    }

    // Compute correct arc start angle: angle from turn center to the fix
    // arcPts(cw=true):  y = cy - R*sin(a)  → angle maps as (cosα, -sinα) = (dx, dy)
    // arcPts(cw=false): y = cy + R*sin(a)  → angle maps as (cosα,  sinα) = (dx, dy)
    // For left turn  (CCW): C1→F = (cosθ, -sinθ) → αFix = atan2(-sinθ,  cosθ)
    // For right turn (CW):  C1→F = (-cosθ, sinθ) → αFix = atan2(-sinθ, -cosθ)
    const αFix = Math.atan2(
      isRight ? -(fy - C1y) : (fy - C1y),
      fx - C1x
    );

    // Build racetrack polygon vertices in data coords → screen coords
    let rack=[];
    if(isRight){
      // Arc at fix: F → O_start (CW, 180°)
      arcPts(C1x,C1y,αFix,αFix+Math.PI,true,SEG).forEach(p=>rack.push([w2x(p.x),w2y(p.y)]));
      // Straight O_start → O_end
      for(let i=1;i<=SEG;i++){const t=i/SEG;
        rack.push([w2x(Ostart_x+t*(Oend_x-Ostart_x)), w2y(Ostart_y+t*(Oend_y-Ostart_y))]);
      }
      // Arc at outbound: O_end → I (CW, 180°)
      arcPts(C2x,C2y,αFix+Math.PI,αFix+2*Math.PI,true,SEG).forEach(p=>rack.push([w2x(p.x),w2y(p.y)]));
      // Straight I → F (skip last to avoid overlap with first)
      for(let i=0;i<SEG;i++){const t=i/SEG;
        rack.push([w2x(Ix+t*(fx-Ix)), w2y(Iy+t*(fy-Iy))]);
      }
    } else {
      // Arc at fix: F → O_start (CCW, 180°)
      arcPts(C1x,C1y,αFix,αFix+Math.PI,false,SEG).forEach(p=>rack.push([w2x(p.x),w2y(p.y)]));
      // Straight O_start → O_end
      for(let i=1;i<=SEG;i++){const t=i/SEG;
        rack.push([w2x(Ostart_x+t*(Oend_x-Ostart_x)), w2y(Ostart_y+t*(Oend_y-Ostart_y))]);
      }
      // Arc at outbound: O_end → I (CCW, 180°)
      arcPts(C2x,C2y,αFix+Math.PI,αFix+2*Math.PI,false,SEG).forEach(p=>rack.push([w2x(p.x),w2y(p.y)]));
      // Straight I → F
      for(let i=0;i<SEG;i++){const t=i/SEG;
        rack.push([w2x(Ix+t*(fx-Ix)), w2y(Iy+t*(fy-Iy))]);
      }
    }

    if(rack.length<3)return;

    // Draw filled polygon (subtle fill)
    ctx.beginPath();ctx.moveTo(rack[0][0],rack[0][1]);
    for(let i=1;i<rack.length;i++)ctx.lineTo(rack[i][0],rack[i][1]);
    ctx.closePath();
    const isSel=key===selectedHold;
    ctx.fillStyle=isSel?'rgba(0,220,255,.1)':'rgba(0,190,240,.06)';
    ctx.fill();
    // Draw outline (dashed for non-selected, solid for selected) — brighter
    ctx.setLineDash(isSel?[]:[4*DPR,3*DPR]);
    ctx.strokeStyle=isSel?'rgba(0,240,255,.95)':'rgba(0,220,240,.6)';
    ctx.lineWidth=isSel?1.5*DPR:1.1*DPR;
    ctx.stroke();
    ctx.setLineDash([]);

    // Label: fix name + altitude — brighter, larger (sin texto en TEGEB/SEDPA: ocupan mucho espacio)
    if(showFixNames && key!=='TEGEB' && key!=='SEDPA'){
      const isNorth=h.inbound<180||h.inbound>359;
      const lblOff=isSel?7*DPR:6*DPR;
      const labelY=cy-lblOff;
      ctx.fillStyle=isSel?'rgba(0,240,255,1)':'rgba(0,220,240,.85)';
      ctx.font=`bold ${isSel?11*DPR:10*DPR}px Share Tech Mono,monospace`;
      ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText(key+' /'+h.alt+"'",cx,labelY);
      // Direction arrow label — more visible
      ctx.font=`${9*DPR}px Share Tech Mono,monospace`;
      ctx.fillStyle='rgba(0,220,240,.55)';
      ctx.fillText('← '+h.inbound+'° '+(h.turn==='left'?'IZQ':'DER'),cx,labelY+13*DPR);
    }
  });
  ctx.restore();
}

// ── Waypoints (ICAO Annex 4 / AIP Chile GEN 2 symbols) ─
function drawWaypoints(){
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);

  // Named fixes (compulsory reporting points)
  const NAMED=new Set(['UMKAL','ASIMO',
    'EROLO','SIMOK','EL220','PUMAR','SUKSA',
    'SABLA','DILOK','GUVOL','GELUS','DONTI','NEBEG','ALBAL',
    'TEMUS','EL222',
    // SCSE fixes visibles con NAMES
    'ARSUS','ANDAK','KUGAP','KILIN',
    // ANKES: IAF de UMKAL7B/SIMOK6D/ASIMO5C/SABLA5A (el "ANKON" de las cartas)
    // Símbolo visible; su rótulo se oculta con HIDDEN_FIX_LABELS.
    'ANKES']);
  // Rótulos 50 % más grandes (pedido del usuario 2026-10-23): 5.6 → 8.4 px
  const NAMED_BIG=new Set(['UMKAL','NEBEG','ALBAL','EROLO','ANKES']);



  // ── Fixes a ~6-7 NM del eje de las pistas (rumbo 177°) — símbolos ocultos ──
  //   Distancia lateral al eje 17L/17R en [5.8,7.8] NM → TINGO, ANKES, EL273, SAFEL, EL570, TEPOK
  const AX17L=[-0.056,1.088],AX17R=[-0.907,1.335]; // THR 17L / 17R
  const AXU=0.99863,AXV=0.05234;                   // unit perpendicular al eje de pista
  const latToAxis=w=>{
    const dl=Math.abs(AXU*(w.x-AX17L[0])+AXV*(w.y-AX17L[1]));
    const dr=Math.abs(AXU*(w.x-AX17R[0])+AXV*(w.y-AX17R[1]));
    return Math.min(dl,dr);
  };

  // ── Draw waypoint symbols (ICAO/AIP Chile) ───────────
  Object.entries(WPT).forEach(([name,w])=>{
    const cx=w2x(w.x),cy=w2y(w.y);
    if(cx<-20||cx>W+20||cy<-20||cy>H+20)return;
    if(name==='TEMUS'||name==='PUMAR')return; // símbolos celestes removidos (solo ensucian)
    if(name==='BICEN')return; // Parque Bicentenario: punto de paso INVISIBLE
    // Filtro solo para zona SCEL (<60 NM del aeropuerto): evita ocultar fixes
    // lejanos (p.ej. ANDAK en SCSE, y=189) que caen por casualidad en la misma
    // banda perpendicular al eje prolongado 17.
    // ANKES queda EXENTO del filtro de símbolos: el punto sigue visible, pero su rótulo está oculto.
    if(name!=='ANKES'&&Math.hypot(w.x,w.y)<60&&latToAxis(w)>=5.8&&latToAxis(w)<=7.8)return;
    const isNamed=NAMED.has(name);

    if(name==='RENCA'){
      // Cerro Renca — V invertida AMARILLA (punto de referencia del circuito visual)
       const sz=3.4*DPR*fixScale;
      ctx.shadowColor='rgba(255,200,0,.25)';ctx.shadowBlur=5*DPR;
      ctx.beginPath();ctx.moveTo(cx,cy-sz*.6);
      ctx.lineTo(cx+sz*.9,cy+sz*.5);ctx.lineTo(cx-sz*.9,cy+sz*.5);ctx.closePath();
      ctx.fillStyle='rgba(255,200,0,.55)';ctx.fill();
      ctx.strokeStyle='rgba(255,215,0,.95)';ctx.lineWidth=2*DPR;ctx.stroke();
      ctx.shadowBlur=0;
      if(showFixNames&&!HIDDEN_FIX_LABELS.has(name)){
        ctx.fillStyle='rgba(255,220,80,1)';
         ctx.font=`bold ${5.6*DPR*fixScale}px Share Tech Mono,monospace`;ctx.textAlign='left';ctx.textBaseline='bottom';
         ctx.fillText('RENCA',cx+sz+3*DPR*fixScale,cy-1*DPR*fixScale);
      }
      return;
    }

    if(isNamed){
      // Compulsory reporting point: filled inverted triangle — brighter, larger
      // NARANJA (pedido del usuario 2026-10-07): mejor visualización sobre el mapa.
       const sz=3*DPR*fixScale;  // reduced 40 %
      ctx.shadowColor='rgba(255,150,30,.15)';ctx.shadowBlur=4*DPR;
      ctx.beginPath();ctx.moveTo(cx,cy-sz*.6);
      ctx.lineTo(cx+sz*.9,cy+sz*.5);ctx.lineTo(cx-sz*.9,cy+sz*.5);ctx.closePath();
      ctx.fillStyle='rgba(255,160,40,.6)';ctx.fill();
      ctx.strokeStyle='rgba(255,170,50,.95)';ctx.lineWidth=1.8*DPR;ctx.stroke();
      ctx.shadowBlur=0;
      if(showFixNames&&!HIDDEN_FIX_LABELS.has(name)){
        ctx.fillStyle='rgba(255,180,80,1)';
         const bigFs=(NAMED_BIG.has(name)?8.4:5.6)*fixScale; // ×1.5 para UMKAL/NEBEG/ALBAL/EROLO/ANKES
         ctx.font=`bold ${bigFs*DPR}px Share Tech Mono,monospace`;ctx.textAlign='left';ctx.textBaseline='bottom';
         ctx.fillText(name,cx+sz+3*DPR*fixScale,cy-1*DPR*fixScale);
      }
    } else {
      // Non-compulsory point: open inverted triangle (smaller) — more visible
       const sz=2.1*DPR*fixScale;  // reduced 40 %
      ctx.beginPath();ctx.moveTo(cx,cy-sz*.6);
      ctx.lineTo(cx+sz*.9,cy+sz*.5);ctx.lineTo(cx-sz*.9,cy+sz*.5);ctx.closePath();
      ctx.strokeStyle='rgba(255,150,40,.65)';ctx.lineWidth=1*DPR;ctx.stroke();
    }
  });

}

// ── Aircraft Data Blocks (Thales TopSky / ATC style) ───
function roundRect(c,x,y,w,h,r){
  c.beginPath();c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.arcTo(x+w,y,x+w,y+r,r);
  c.lineTo(x+w,y+h-r);c.arcTo(x+w,y+h,x+w-r,y+h,r);
  c.lineTo(x+r,y+h);c.arcTo(x,y+h,x,y+h-r,r);
  c.lineTo(x,y+r);c.arcTo(x,y,x+r,y,r);c.closePath();
}

function drawAC(){
  // Sort indices: southernmost (lower y) drawn last (= on top, matches lblAt reverse iteration)
  const order=[...aircraft.keys()].filter(i=>!aircraft[i].landed).sort((a,b)=>aircraft[a].y-aircraft[b].y);
  for(const idx of order){
    const a=aircraft[idx];
    const pos=acXY(a);
    const isSel=a.sel,isLoc=a.locMode,isGs=a.gsMode;
    const isConf=conflictPairs.some(p=>p.includes(idx));
    const isMsaw=msawPairs.includes(idx);
    // Color based on state — naranja NÍTIDO para TWR (handedOff)/APPR/GS (antes #853400 ilegible)
    const col=isGs?'#ff8c00':isLoc?'#00ff88':isSel?'#00e87a':(a.transferred||a.handedOff)?'#ff9d42':'#34a7e9';

    // ── HALO — verde intenso (click derecho): 5NM ≥FL250 / 3NM <FL250 ──
    if(a.showHalo){
      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x,pos.y,nmPx(haloRadiusNm(a)),0,Math.PI*2);
      ctx.strokeStyle='rgba(0,255,65,.95)';
      ctx.lineWidth=1.8*DPR;
      ctx.shadowColor='rgba(0,255,65,.6)';
      ctx.shadowBlur=10*DPR;
      ctx.stroke();
      ctx.restore();
    }

    // Trail (radar history squares) — 5 decreasing squares, 30 s total span
    if(showTrail&&a.trail.length>0){
      const tMax=(isSel?10.5*DPR:7.5*DPR)*0.40625;  // largest trail square = blip × 0.25 → +30% → +25%
      const tMin=tMax*0.2;                      // smallest
      // newest (closest to blip) is largest, oldest is smallest
      a.trail.forEach((p,ti)=>{
        const tp=acXY(p);
        const frac=ti/(a.trail.length-1||1); // 0=newest, 1=oldest
        const sz=tMax-(tMax-tMin)*frac;
        const hs=sz*0.5;
        ctx.strokeStyle='rgba(0,230,255,.8)';
        ctx.lineWidth=1.2*DPR;
        ctx.strokeRect(tp.x-hs,tp.y-hs,sz,sz);
      });
    }

    // ── LEADER VECTOR (sin flecha) — brighter ────
    const lnm=a.spd*vectorMinutes/60, sh=Math.sin(d2r(a.hdg)), ch=Math.cos(d2r(a.hdg));
    const lx=pos.x+sh*nmPx(lnm),ly=pos.y-ch*nmPx(lnm);
    ctx.save();
    ctx.strokeStyle=(a.transferred||a.handedOff)?'rgba(255,157,66,.9)':isSel?'rgba(0,240,120,.8)':'rgba(52,167,233,.75)';
    ctx.lineWidth=1.8*DPR;
    ctx.beginPath();ctx.moveTo(pos.x,pos.y);ctx.lineTo(lx,ly);ctx.stroke();
    ctx.restore();

    // Conflict ring
    if(isConf){
      ctx.beginPath();ctx.arc(pos.x,pos.y,9*DPR,0,Math.PI*2);
      ctx.strokeStyle='rgba(255,68,68,.65)';ctx.lineWidth=1.3*DPR;ctx.stroke();
    }
    // MSAW ring (ámbar discontinuo)
    if(isMsaw){
      ctx.save();ctx.setLineDash([2.5*DPR,2*DPR]);
      ctx.beginPath();ctx.arc(pos.x,pos.y,11*DPR,0,Math.PI*2);
      ctx.strokeStyle='rgba(255,184,32,.85)';ctx.lineWidth=1.3*DPR;ctx.stroke();ctx.restore();
    }

    // LOC/GS ring
    if(isLoc||isGs){
      ctx.beginPath();ctx.arc(pos.x,pos.y,7*DPR,0,Math.PI*2);
      ctx.strokeStyle=isGs?'rgba(255,140,0,.5)':'rgba(0,255,136,.4)';
      ctx.lineWidth=DPR;ctx.stroke();
    }

    // ── BLIP — Square with X, no fill (ATC standard) ──
    const bsz=isSel?10.5*DPR:7.5*DPR;
    const hs=bsz*0.5;
    // Square outline only — brighter
    ctx.strokeStyle=col;
    ctx.lineWidth=1.6*DPR;
    ctx.shadowBlur=0;
    ctx.strokeRect(pos.x-hs,pos.y-hs,bsz,bsz);
    // X inside (diagonal cross) — brighter
    ctx.beginPath();
    ctx.moveTo(pos.x-hs,pos.y-hs);ctx.lineTo(pos.x+hs,pos.y+hs);
    ctx.moveTo(pos.x+hs,pos.y-hs);ctx.lineTo(pos.x-hs,pos.y+hs);
    ctx.stroke();

    // Selection ring — brighter
    if(isSel){
      ctx.beginPath();ctx.arc(pos.x,pos.y,12*DPR,0,Math.PI*2);
      ctx.strokeStyle='rgba(0,240,120,.7)';ctx.lineWidth=1.4*DPR;
      ctx.shadowColor='rgba(0,240,120,.25)';ctx.shadowBlur=8*DPR;
      ctx.stroke();
      ctx.shadowBlur=0;
    }
    const lbx=pos.x+a.lblX*DPR,lby=pos.y+a.lblY*DPR;

    // ── Leader line from label to aircraft blip ─────────
    ctx.save();
    ctx.strokeStyle=isSel?'rgba(0,240,120,.25)':'rgba(52,167,233,.3)';
    ctx.lineWidth=0.8*DPR;
    ctx.beginPath();
    // Connect from a point just inside the label card to the aircraft position.
    // The label card is drawn on top, so the overlap is hidden.
    ctx.moveTo(lbx+10*DPR,lby+10*DPR);
    ctx.lineTo(pos.x,pos.y);
    ctx.stroke();
    ctx.restore();

    // ── Thales/TopSky style data block ──────────────────
    drawLabel(a,lbx,lby,isSel,isLoc||isGs,isConf,isMsaw,col);
  }
}

/**
 * Quinta línea del label para SALIDAS: solo el nombre de la SID.
 * Regla del usuario: visible únicamente mientras la aeronave esté a/bajo
 * 5000 ft — al cruzar 5000 ft ascendiendo, la línea queda SIN DATOS
 * (nombre vacío → la fila desaparece del label). Umbral: >5000 oculta,
 * ≤5000 muestra.
 */
function sidLabelText(a){
  if(a.role!=='dep'&&a.axisHdg==null)return'';
  if(a.alt>5000)return'';
  return(a.starName||'').replace(/_\d{2}[LR]$/,'');
}

function drawLabel(a,lbx,lby,isSel,isILS,isConf,isMsaw,col){
  const F0=14*DPR*labelScale,F1=11*DPR*labelScale,LH=F1*0.92,PAD=2.5*DPR*labelScale,BAR=F0*0.95;
  const isGs=a.gsMode;

  // ── Build 4-line TopSky label ───────────────────────
  // Row 0 (header): callsign + SSR
  const L0=a.id, L0r=a.ssr || '0000';

  // Row 1: current FL + climb/descent rate ±NN + cleared FL (target)
  const curFl=String(Math.round(a.alt/100)).padStart(3,'0');
  // ── Campo de nivel autorizado (3.ª cifra de Row 1) ──
  // Si el ATC asignó un CÓDIGO DE APROXIMACIÓN (001-005, codificación ATC que
  // identifica el procedimiento — NO es un nivel), el campo muestra SOLO los
  // dígitos ("001"…"005") sin letras "FL" ni ningún prefijo adicional.
  const _codeOn=(a.apprCode!=null&&isRwyCode(a.apprCode));
  const cfl=String(_codeOn?a.apprCode:(a.cfl||Math.round(a.alt/100))).padStart(3,'0');
  let vsTxt;
  const vspd=Math.round(a.vSpd||0);
  if(Math.abs(vspd)<50){ vsTxt=' 00'; }
  else {
    const s=Math.min(99,Math.max(0,Math.round(Math.abs(vspd)/100)));
    vsTxt=(vspd>0?'+':'-')+String(s).padStart(2,'0');
  }
  const L1='FL'+curFl+' '+vsTxt+' '+(_codeOn?cfl:('FL'+cfl));

  // Row 2: GS + heading° + acType/WTC
  const gs=Math.round(a.gspd||a.spd);
  const hdg=hdg3(a.hdg);
  const wtc=(a.wtc||'M');
  const act=a.acType||'B738';
  const L2=String(gs)+' '+hdg+'° '+act+'/'+wtc;

  // Row 3: I + IAS + M + heading + SA + selected FL
  const ias=String(Math.min(999,Math.max(100,a.ias||Math.round(a.spd*0.8)))).padStart(3,'0');
  const mhdg=hdg3(a.hdg);
  const sa=String(Math.min(999,Math.max(0,Math.round((a.selAlt||a.alt)/100)))).padStart(3,'0');
  const L3='I'+ias+' M'+mhdg+' SA'+sa;

  // Row 4: OPCODE (derecha de Row1) + TXT (última línea)
  const opcTxt=a.opcode||''; const txtTxt=a.txt||'';

// ── Row 4: SALIDA (SID) en amarillo dorado ────────────────
// Solo despegues y SOLO hasta 5000 ft (ver sidLabelText): al cruzar
// 5000 ft la quinta línea queda sin datos (la fila desaparece).
  const sidTxt=sidLabelText(a);

  // ── Measure ──────────────────────────────────────────
  ctx.font=`bold ${F0}px Share Tech Mono,monospace`;
  const w0=ctx.measureText(L0+'  '+L0r).width;
  ctx.font=`${F1}px Share Tech Mono,monospace`;
  const w1=ctx.measureText(L1).width;
  const w2=ctx.measureText(L2).width;
  const w3=ctx.measureText(L3).width;
  const wOpc=ctx.measureText(opcTxt).width;
  const wTxt=ctx.measureText(txtTxt).width;
  ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
  const wSid=ctx.measureText(sidTxt).width;
  const boxW=Math.max(w0,w1,w2,w3,wOpc+30*DPR,wTxt,wSid)+PAD*2.4;

  const hasOpc=!!opcTxt,hasTxt=!!txtTxt,hasSid=!!sidTxt;
  const extraRows=(hasOpc?1:0)+(hasTxt?1:0)+(hasSid?1:0);
  const boxH=BAR+LH*(3+extraRows)+PAD;
  const bx=lbx,by=lby-BAR*.5;

  // ── STCA / MSAW warning banners (above the label) ─────
  const _warnH=BAR*0.85;
  const _drawWarn=function(txt,y,fill,stroke){
    const w=boxW*1.15,x=bx-(w-boxW)/2;
    ctx.fillStyle=fill;roundRect(ctx,x,y,w,_warnH,1.5*DPR);ctx.fill();
    ctx.strokeStyle=stroke;ctx.lineWidth=0.8*DPR;
    roundRect(ctx,x,y,w,_warnH,1.5*DPR);ctx.stroke();
    ctx.fillStyle='#fff';ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(txt,x+w/2,y+_warnH/2);
  };
  if(isConf)_drawWarn('⚠ STCA',by-_warnH-1.5*DPR,'rgba(220,30,30,.95)','rgba(255,80,80,.8)');
  if(isMsaw)_drawWarn('⚠ MSAW',by-(isConf?2*_warnH+3*DPR:_warnH+1.5*DPR),'rgba(200,120,0,.95)','rgba(255,184,32,.85)');

  // ── Shadow for readability ────────────────────────────
  ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=3*DPR;
  if(isSel){ctx.shadowColor='rgba(0,240,120,.15)';ctx.shadowBlur=6*DPR;}

const _blinkOn=Math.floor(Date.now()/500)%2===0;
  const _pending=a.handoffPending===true;
  const _blink=_pending&&_blinkOn;
  const _pendBright=_blink?'rgba(255,157,66,.98)':'rgba(255,120,20,.55)';
  const _pendHex=_blink?'#ff9d42':'#b36a20';
  const _pendSoft=_blink?'rgba(255,157,66,.95)':'rgba(255,120,20,.5)';
  // ── Background card ───────────────────────────────────
  ctx.fillStyle=isSel?'rgba(8,26,44,.99)':'#000';
  ctx.strokeStyle=_pending?_pendBright:(isSel?'rgba(0,240,120,.9)':(a.transferred||a.handedOff)?'rgba(255,157,66,.85)':
    isGs?'rgba(255,157,66,.75)':isILS?'rgba(0,255,136,.7)':'rgba(52,167,233,.7)');
  ctx.lineWidth=(isSel?1.8:1.2)*DPR;
  roundRect(ctx,bx,by,boxW,boxH,1.5*DPR);ctx.fill();ctx.shadowBlur=0;

  // ── IDENT flash ────────────────────────────────────────
  if(a.identFlash>0){
    const op=a.identFlash/12;
    ctx.save();
    ctx.fillStyle=`rgba(255,220,0,${op.toFixed(2)})`;
    ctx.shadowBlur=18*DPR;ctx.shadowColor='rgba(255,220,0,.7)';
    roundRect(ctx,bx,by,boxW,boxH,1.5*DPR);ctx.fill();
    ctx.restore();
  }

  // ── Header bar tint ────────────────────────────────────
  ctx.fillStyle=_pending?(_blink?'rgba(255,160,70,.18)':'rgba(255,120,20,.07)'):(isSel?'rgba(0,240,120,.1)':(a.transferred||a.handedOff)?'rgba(255,160,70,.12)':
    isGs?'rgba(255,160,70,.1)':isILS?'rgba(0,255,136,.08)':'rgba(52,167,233,.12)');
  roundRect(ctx,bx,by,boxW,BAR,1.5*DPR);
  ctx.fill();

  // ── Row 0: Callsign (left) + SSR code (right) ────────
  // Despegue pendiente de aceptaci?n: parpadea NARANJO (otro sector); ACCEPT -> azul.
    ctx.textBaseline='top';
  ctx.font=`bold ${F0}px Share Tech Mono,monospace`;
  ctx.fillStyle=_pending?_pendHex:(isSel?'#00f08a':(isGs||a.transferred||a.handedOff)?'#ff9d42':isILS?'#00ff88':'#34a7e9');
  ctx.textAlign='left';ctx.fillText(L0,bx+PAD,by+1.2*DPR);
  // SSR code on the right side of header
  ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
  ctx.fillStyle=_pending?_pendBright:(isSel?'rgba(0,240,120,.8)':(a.transferred||a.handedOff)?'rgba(255,157,66,.85)':'rgba(52,167,233,.8)');
  ctx.textAlign='right';
  const ssrW=(a.cfl!==Math.round(a.alt/100)||Math.abs(a.tAlt-a.alt)>100)?'◈ '+L0r:L0r;
  ctx.fillText(ssrW,bx+boxW-PAD,by+1.5*DPR);

  // ── Row 1: FL ±± FL ────────────────────────────────────
  ctx.textAlign='left';
  ctx.fillStyle=_pending?_pendBright:(isSel?'rgba(0,240,120,.95)':(a.transferred||a.handedOff)?'rgba(255,157,66,.95)':'rgba(52,167,233,.95)');
  ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
  ctx.fillText(L1,bx+PAD,by+BAR);
  // OPCODE: a la derecha del nivel autorizado con 3 espacios
  if(opcTxt){
    ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
    ctx.fillStyle='#ffd86b';
    ctx.fillText('   '+opcTxt.toUpperCase(),bx+PAD+w1,by+BAR);
  }

  // ── Row 2: GS + heading + acType/WTC ──────────────────
  ctx.fillStyle=_pending?_pendHex:((isGs||a.transferred||a.handedOff)?'#ff9d42':isILS?'#00ff88':'#34a7e9');
  ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
  ctx.fillText(L2,bx+PAD,by+BAR+LH);

  // ── Row 3: I + IAS + M + heading + SA + selected FL ──
  // Naranja con contorno negro: resalta sin fatiga visual
  ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
  ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=2.6*DPR;
  ctx.strokeText(L3,bx+PAD,by+BAR+LH*2);
  ctx.fillStyle=_pending?_pendHex:(isSel?'#b87333':(a.transferred||a.handedOff)?'#ff9d42':'#ffb347');
  ctx.fillText(L3,bx+PAD,by+BAR+LH*2);
  // ── Row 4: SID de salida — QUINTA LÍNEA, amarillo dorado ──
  let row4=0;
  if(hasSid){
    ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
    ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=2.6*DPR;
    ctx.strokeText(sidTxt,bx+PAD,by+BAR+LH*3);
    ctx.fillStyle='#ffd84d';                 // amarillo dorado
    ctx.fillText(sidTxt,bx+PAD,by+BAR+LH*3);
    row4=1;
  }
  // ── Row 5: TXT (celeste grey) ────────────────────────────
  if(hasTxt){
    ctx.font=`${F1}px Share Tech Mono,monospace`;
    ctx.fillStyle='#80b0c0';ctx.fillText(txtTxt,bx+PAD,by+BAR+LH*(3+row4));
  }
}



// ════════════════════════════════════════════════════
//  COAST: Línea de Costa Chile (Natural Earth 1:10m)
// ════════════════════════════════════════════════════

// Coast data cleaner: removes backtracking loops (retrocesos)
// and simplifies the coastline at load time.
// ── Perpendicular distance from point p to line (a,b) ──
function cleanCoastData(){
  if(!COAST_XY||COAST_XY.length<6)return;
  // 2026-08: both the austral sector (y≤-15) and the northern sector (y>-15,
  // from VOR/DME DGO northward) are now pre-built from Natural Earth 1:10m
  // (densified, DP-simplified, no northward segments). The heuristics below
  // would REDUCE precision on clean data, so the whole coast is kept as-built.
  return;
}
function drawCoastline(){
  if(!showCOAST||!COAST_XY||COAST_XY.length<4)return;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  ctx.save();
  // Shadow glow behind coast line for better visibility
  ctx.shadowColor='rgba(0,0,0,.6)';
  ctx.shadowBlur=6*DPR;
  ctx.strokeStyle='rgba(255,210,70,.95)';
  ctx.lineWidth=2.4*DPR;
  ctx.beginPath();
  let needMove=true;
  let i=0;
  while(i<COAST_XY.length){
    const v=COAST_XY[i];
    // Null separator between chains → start a new segment
    if(v===null||v==='null'){ needMove=true; i+=1; continue; }
    const sx=w2x(v),sy=w2y(COAST_XY[i+1]);
    if(needMove){ ctx.moveTo(sx,sy); needMove=false; }
    else {
      // Gap >6 NM → new segment (real coastline break, not data gap)
      const dx=v-COAST_XY[i-2], dy=COAST_XY[i+1]-COAST_XY[i-1];
      if(dx*dx+dy*dy>36) ctx.moveTo(sx,sy);
      else ctx.lineTo(sx,sy);
    }
    i+=2;
  }
  ctx.stroke();
  ctx.restore();
}

// ════════════════════════════════════════════════════
//  LPI: Límite Político Internacional — blue bold border line
//  True Mercator projection.
// ════════════════════════════════════════════════════
function drawLPIBorder(){
  if(!showLPI||!BORDER_XY||BORDER_XY.length<4)return;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  ctx.save();

  // Blue bold LPI border line with gap detection (>8 NM = new segment)
  ctx.strokeStyle='rgba(70,160,240,.65)';
  ctx.lineWidth=3*DPR;
  ctx.beginPath();
  for(let i=0;i<BORDER_XY.length;i+=2){
    const sx=w2x(BORDER_XY[i]),sy=w2y(BORDER_XY[i+1]);
    if(i===0) ctx.moveTo(sx,sy);
    else {
      const dx=BORDER_XY[i]-BORDER_XY[i-2], dy=BORDER_XY[i+1]-BORDER_XY[i-1];
      if(dx*dx+dy*dy>64) ctx.moveTo(sx,sy);  // gap >8 NM → break
      else ctx.lineTo(sx,sy);
    }
  }
  ctx.stroke();
  ctx.restore();
}

// ════════════════════════════════════════════════════
//  AWY: Aerovías AIP Chile ENR 3.1 (CONVENCIONAL V)
//  Líneas MUY tenues (alpha .13) para no saturar la pantalla.
// ════════════════════════════════════════════════════
function awyFixXY(name){
  if(AWY_FIX_XY[name])return AWY_FIX_XY[name];
  if(NAVAIDS['VOR_'+name])return [NAVAIDS['VOR_'+name].x,NAVAIDS['VOR_'+name].y];
  if(WPT[name])return [WPT[name].x,WPT[name].y];
  return null;
}
function drawAirways(){
  if(!showAwy)return;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  ctx.save();
  ctx.strokeStyle='rgba(138,180,216,.18)'; // azul grisáceo, muy tenue pero perceptible
  ctx.lineWidth=0.7*DPR;                 // -30% respecto de 1*DPR
  ctx.font=(9*DPR)+'px monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const ids=Object.keys(AWY);
  for(const id of ids){
    const a=AWY[id];const pts=[];
    for(const f of (a.fixes||[])){const p=awyFixXY(f);if(p)pts.push(p);}
    if(pts.length<2)continue;
    ctx.beginPath();
    for(let i=0;i<pts.length;i++){
      const sx=w2x(pts[i][0]),sy=w2y(pts[i][1]);
      if(i===0)ctx.moveTo(sx,sy);else ctx.lineTo(sx,sy);
    }
    ctx.stroke();
    // designador de la aerovía, también muy tenue, al medio del trazado
    const mid=pts[Math.floor(pts.length/2)];
    ctx.fillStyle='rgba(138,180,216,.22)';
    ctx.fillText(id.charAt(0)+' '+id.slice(1),w2x(mid[0]),w2y(mid[1]));
  }
  ctx.restore();
}

// ════════════════════════════════════════════════════
//  AWY-SUP: Aerovias superiores
//  Todas continuas (UV/UL/UT/UQ): se distinguen por el designador, no por el trazo.
//  Grosor 1.4*DPR (30% menos) y azul alpha .55; AWY-INF queda en 0.7*DPR.
// ════════════════════════════════════════════════════
function supFixXY(name){
  if(AWY_SUP_FIX_XY[name])return AWY_SUP_FIX_XY[name];
  if(NAVAIDS['VOR_'+name])return [NAVAIDS['VOR_'+name].x,NAVAIDS['VOR_'+name].y];
  if(WPT[name])return [WPT[name].x,WPT[name].y];
  return null;
}
function drawAirwaysSup(){
  if(!showSup)return;
  const w2x=wx=>CX+(wx-panX)*nmPx(1);
  const w2y=wy=>CY-(wy-panY)*nmPx(1);
  ctx.save();

  // AWY-SUP solo FUERA del ?rea terminal SCEL (OUTER_BOUNDARY de SECTOR_MIN).
  // Se recorta con even-odd: rect?ngulo completo + pol?gono terminal => el interior queda fuera del clip.
  // Si no existe OUTER_BOUNDARY (datos offline editados), se usan todos los pol?gonos SECTOR_MIN.
  ctx.beginPath();
  ctx.rect(0,0,W,H);
  const _zones=[];
  if(typeof SECTOR_MIN!=='undefined' && SECTOR_MIN){
    if(SECTOR_MIN.OUTER_BOUNDARY && SECTOR_MIN.OUTER_BOUNDARY.vertices && SECTOR_MIN.OUTER_BOUNDARY.vertices.length>=3){
      _zones.push(SECTOR_MIN.OUTER_BOUNDARY);
    }else{
      Object.values(SECTOR_MIN).forEach(z=>{
        if(z && z.vertices && z.vertices.length>=3)_zones.push(z);
      });
    }
  }
  _zones.forEach(z=>{
    z.vertices.forEach((v,i)=>{
      const px=w2x(v.x),py=w2y(v.y);
      if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    });
    ctx.closePath();
  });
  ctx.clip('evenodd');

  ctx.strokeStyle='rgba(90,160,255,.55)'; // azul intenso (vs gris azulado de AWY-INF)
  ctx.lineWidth=1.4*DPR;                  // -30% respecto de 2*DPR
  ctx.font='bold '+(9*DPR)+'px monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const ids=Object.keys(AWY_SUP);
  for(const id of ids){
    const a=AWY_SUP[id];const pts=[];
    for(const f of (a.fixes||[])){const p=supFixXY(f);if(p)pts.push(p);}
    if(pts.length<2)continue;
    ctx.setLineDash([]);                    // todas las aerovias: trazo continuo
    ctx.beginPath();
    for(let i=0;i<pts.length;i++){
      const sx=w2x(pts[i][0]),sy=w2y(pts[i][1]);
      if(i===0)ctx.moveTo(sx,sy);else ctx.lineTo(sx,sy);
    }
    ctx.stroke();
    // designador UV al medio del trazado (tambi?n recortado fuera del ?rea terminal)
    const mid=pts[Math.floor(pts.length/2)];
    ctx.fillStyle='rgba(140,195,255,.75)';
    ctx.fillText(a.nombre,w2x(mid[0]),w2y(mid[1]));
  }
  ctx.restore();
}
// ── RBL (Range/Bearing Line) functions ──────────────────
const RBL_MAX=20; // Maximum simultaneous RBLs
/** Formato de tiempo estimado HH:MM a partir de minutos. */
function fmtET(mins){
  if(!isFinite(mins)||mins<0)return '--:--';
  const m=Math.round(mins);
  const h=Math.floor(m/60), mm=m%60;
  return String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}
/** ETO absoluto: hora del reloj simulado (Gorgy) + duración relativa (etMinutes).
 *  etMinutes está en MINUTOS SIMULADOS; _simTimeMs avanza ×SIM_F, así que la
 *  suma da la hora del reloj en la que la aeronave pasa por el punto. Consistente
 *  con el reloj de la cabecera (antes se mostraba solo la duración relativa). */
function fmtETAbs(etMin){
  if(!isFinite(etMin)||etMin<0)return '--:--';
  const d=new Date(_simTimeMs+etMin*60000);
  return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');
}
/** Tiempo estimado (min) hasta un punto, con perfil de aceleración realista.
 *  En una salida el avión arranca lento (~170 kt de rotación) y acelera durante
 *  el ascenso; el modelo anterior (gs plana) daba tiempos irreales. Aquí la gs
 *  rampa desde la gs actual del avión hacia la de crucero con la distancia. */
function etMinutes(a,nm){
  if(!isFinite(nm))return NaN;
  if(nm<=0)return 0;
  let gs=(a&&(a.gspd||a.spd))||0;
  if(!isFinite(gs)||gs<=0)gs=170;          // despegue: velocidad de rotación típica
  const GS_CRUISE=450, K_ACC=5;            // kt crucero · kt/NM de aceleración
  if(gs>=GS_CRUISE)return nm/gs*60;        // ya a crucero: tramo plano
  const dToCruise=(GS_CRUISE-gs)/K_ACC;    // NM hasta alcanzar crucero
  let t;
  if(nm<=dToCruise){
    t=60/K_ACC*Math.log((gs+K_ACC*nm)/gs); // rampa de aceleración (logarítmica)
  }else{
    t=60/K_ACC*Math.log(GS_CRUISE/gs)+60*(nm-dToCruise)/GS_CRUISE; // rampa + crucero
  }
  return t;
}
function createRbl(i1,i2){
  if(i1===i2)return;
  const a1=aircraft[i1],a2=aircraft[i2];
  if(!a1||!a2||a1.landed||a2.landed)return;
  if(_rbls.length>=RBL_MAX){sysLog('⚠ Máximo '+RBL_MAX+' RBLs alcanzado');return;}
  _rbls.push({type:'ac-ac', idx1:i1,idx2:i2,id1:a1.id,id2:a2.id});
  sysLog('RBL: '+a1.id+' ↔ '+a2.id+' · click medio para cancelar · '+_rbls.length+'/'+RBL_MAX);
  forceRedraw();
}
function createRblMapPt(acIdx,nmPt){
  const a=aircraft[acIdx];
  if(!a||a.landed)return;
  if(_rbls.length>=RBL_MAX){sysLog('⚠ Máximo '+RBL_MAX+' RBLs alcanzado');return;}
  _rbls.push({type:'ac-pt', idx1:acIdx, id1:a.id, x:nmPt.x, y:nmPt.y});
  const dist=Math.hypot(nmPt.x-a.x,nmPt.y-a.y);
  sysLog('RBL: '+a.id+' → punto mapa '+dist.toFixed(1)+'NM · click medio para cancelar · '+_rbls.length+'/'+RBL_MAX);
  forceRedraw();
}
function cancelRbl(rbl){
  const idx=_rbls.indexOf(rbl);
  if(idx>=0){_rbls.splice(idx,1);forceRedraw();sysLog('RBL cancelado');}
}
function rblRenderedPos(r){
  // Returns [p1, p2] screen coords for an RBL (both types)
  const a1=aircraft[r.idx1];
  if(!a1)return null;
  if(r.type==='ac-pt'){
    const p1=acXY(a1);
    const p2={x:CX+(r.x-panX)*nmPx(1), y:CY-(r.y-panY)*nmPx(1)};
    return [p1,p2];
  } else {
    const a2=aircraft[r.idx2];
    if(!a2)return null;
    return [acXY(a1),acXY(a2)];
  }
}
function rblHitTest(x,y){
  // Check if (x,y) is near any RBL line
  const threshold=8*DPR;
  for(const r of _rbls){
    const pp=rblRenderedPos(r);
    if(!pp)continue;
    const [p1,p2]=pp;
    // Perpendicular distance from point (x,y) to line segment p1-p2
    const dx=p2.x-p1.x, dy=p2.y-p1.y;
    const len2=dx*dx+dy*dy;
    if(len2<1)continue;
    const t=Math.max(0,Math.min(1,((x-p1.x)*dx+(y-p1.y)*dy)/len2));
    const px=p1.x+t*dx, py=p1.y+t*dy;
    const d=Math.hypot(x-px,y-py);
    if(d<threshold)return r;
  }
  return null;
}
// Handle completion of pending RBL when user clicks on another aircraft label/blip
function tryCompleteRbl(acIdx){
  if(_pendingRbl<0||acIdx===_pendingRbl)return false;
  _rblCursor=null;
  // Composite index = live aircraft → route to live RBL
  if(acIdx>=aircraft.length&&liveEnabled){
    const li=acIdx-aircraft.length;
    if(li>=0&&li<liveAircraft.length){
      const hex2=liveAircraft[li].hex;
      if(hex2&&_pendingRbl>=0&&_pendingRbl<aircraft.length){
        const hex1=aircraft[_pendingRbl].id; // use id as pseudo-hex
        createLiveRbl(hex1,hex2);
      }
    }
    _pendingRbl=-1;
    return true;
  }
  createRbl(_pendingRbl,acIdx);
  _pendingRbl=-1;
  return true;
}

// ─── LIVE RBL helpers ─────────────────────────────────────
const RBL_LIVE_MAX=12;
function createLiveRbl(hex1,hex2){
  if(hex1===hex2)return;
  if(!liveEnabled)return;
  if(_liveRbls.length>=RBL_LIVE_MAX){sysLog('⚠ Máximo '+RBL_LIVE_MAX+' RBLs LIVE alcanzado');return;}
  const a1=liveAircraft.find(a=>a.hex===hex1);
  const a2=liveAircraft.find(a=>a.hex===hex2);
  if(!a1||!a2)return;
  _liveRbls.push({type:'ac-ac',hex1,hex2,id1:a1.cs||hex1,id2:a2.cs||hex2});
  sysLog('RBL LIVE: '+a1.cs+' ↔ '+a2.cs+' · click medio para cancelar');
  forceRedraw();
}
function createLiveRblMapPt(hex1,nmPt){
  if(!liveEnabled)return;
  if(_liveRbls.length>=RBL_LIVE_MAX){sysLog('⚠ Máximo '+RBL_LIVE_MAX+' RBLs LIVE alcanzado');return;}
  const a1=liveAircraft.find(a=>a.hex===hex1);
  if(!a1)return;
  _liveRbls.push({type:'ac-pt',hex1,x:nmPt.x,y:nmPt.y,id1:a1.cs||hex1});
  const dist=Math.hypot(nmPt.x-a1.x,nmPt.y-a1.y);
  sysLog('RBL LIVE: '+a1.cs+' → punto mapa '+dist.toFixed(1)+'NM · click medio para cancelar');
  forceRedraw();
}
function cancelLiveRbl(rbl){
  const idx=_liveRbls.indexOf(rbl);
  if(idx>=0){_liveRbls.splice(idx,1);forceRedraw();sysLog('RBL LIVE cancelado');}
}
function liveRblHitTest(x,y){
  const threshold=8*DPR;
  for(const r of _liveRbls){
    const pp=liveRblRenderedPos(r);
    if(!pp)continue;
    const [p1,p2]=pp;
    const dx=p2.x-p1.x,dy=p2.y-p1.y,len2=dx*dx+dy*dy;
    if(len2<1)continue;
    const t=Math.max(0,Math.min(1,((x-p1.x)*dx+(y-p1.y)*dy)/len2));
    const px=p1.x+t*dx,py=p1.y+t*dy;
    if(Math.hypot(x-px,y-py)<threshold)return r;
  }
  return null;
}
function liveRblRenderedPos(r){
  const a1=liveAircraft.find(a=>a.hex===r.hex1);
  if(!a1)return null;
  const p1=acXY(a1);
  if(r.type==='ac-pt'){
    const p2={x:CX+(r.x-panX)*nmPx(1),y:CY-(r.y-panY)*nmPx(1)};
    return [p1,p2];
  }
  const a2=liveAircraft.find(a=>a.hex===r.hex2);
  if(!a2)return null;
  return [p1,acXY(a2)];
}

// ════════════════════════════════════════════════════
//  OVERLAY: VAR label + RANGE/BEARING measurement + RBLs
// ════════════════════════════════════════════════════
function drawOverlay(){
  // Magnetic variation label (bottom-left) — brighter
  ctx.fillStyle='rgba(0,230,255,.85)';ctx.font=`bold ${9*DPR}px Share Tech Mono,monospace`;
  ctx.textAlign='left';ctx.textBaseline='bottom';
  ctx.fillText('VAR '+MAG_VAR+'°E',8*DPR,H-8*DPR);

  // Range/bearing measurement line
  if(_measP1){
    const p1={x:CX+(_measP1.x-panX)*nmPx(1), y:CY-(_measP1.y-panY)*nmPx(1)};
    // Determine endpoint
    let p2=null,dist=0,brg=0;
    if(_measP2){
      p2={x:CX+(_measP2.x-panX)*nmPx(1), y:CY-(_measP2.y-panY)*nmPx(1)};
      dist=Math.hypot(_measP2.x-_measP1.x,_measP2.y-_measP1.y);
      brg=norm(Math.atan2(_measP2.x-_measP1.x,_measP2.y-_measP1.y)*180/Math.PI+180);
    }else if(_measCursor){
      p2={x:CX+(_measCursor.x-panX)*nmPx(1), y:CY-(_measCursor.y-panY)*nmPx(1)};
      dist=Math.hypot(_measCursor.x-_measP1.x,_measCursor.y-_measP1.y);
      brg=norm(Math.atan2(_measCursor.x-_measP1.x,_measCursor.y-_measP1.y)*180/Math.PI+180);
    }
    if(p2){
      const mx=(p1.x+p2.x)/2,my=(p1.y+p2.y)/2;
      // Line — BLANCO SIEMPRE (igual que las RBL de aeronaves) · grosor +50% (1.2→1.8 / 0.8→1.2)
      ctx.save();
      ctx.setLineDash([6*DPR,4*DPR]);
      ctx.strokeStyle=_measP2?'rgba(255,255,255,.75)':'rgba(255,255,255,.5)';
      ctx.lineWidth=_measP2?1.8*DPR:1.2*DPR;
      ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // Endpoint markers — blanco (mismo estilo que las RBL de aeronaves)
      ctx.fillStyle=_measP2?'rgba(255,255,255,.65)':'rgba(255,255,255,.5)';
      ctx.beginPath();ctx.arc(p1.x,p1.y,3*DPR,0,Math.PI*2);ctx.fill();
      if(_measP2){ctx.beginPath();ctx.arc(p2.x,p2.y,3*DPR,0,Math.PI*2);ctx.fill();}
      // Label: distancia + UN solo rumbo FROM-origen (hacia dónde apunta la línea)
      const fBrg=norm(brg+180); // brg guardado es recíproco; +180 = dirección hacia p2
      const lbl=dist.toFixed(1)+'NM  '+hdg3(fBrg)+'°';
      ctx.fillStyle=_measP2?'rgba(255,255,255,.95)':'rgba(255,255,255,.6)';
      ctx.font=`bold ${9*DPR}px Share Tech Mono,monospace`;
      ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText(lbl,mx,my-2*DPR);
    }
  }

  // ── Persistent RBL lines ──────────────────────────────────
  // Remove stale RBLs (landed/removed aircraft)
  _rbls=_rbls.filter(r=>{
    if(r.type==='ac-pt'){
      const a1=aircraft[r.idx1];
      return a1&&!a1.landed;
    }
    const a1=aircraft[r.idx1],a2=aircraft[r.idx2];
    return a1&&a2&&!a1.landed&&!a2.landed;
  });
  _rbls.forEach(r=>{
    const pp=rblRenderedPos(r);
    if(!pp)return;
    const [p1,p2]=pp;
    let nmDist,brg;
    if(r.type==='ac-pt'){
      nmDist=Math.hypot(r.x-aircraft[r.idx1].x,r.y-aircraft[r.idx1].y);
      brg=norm(Math.atan2(r.x-aircraft[r.idx1].x,r.y-aircraft[r.idx1].y)*180/Math.PI+180);
    } else {
      const a2=aircraft[r.idx2];
      nmDist=Math.hypot(aircraft[r.idx1].x-a2.x,aircraft[r.idx1].y-a2.y);
      brg=norm(Math.atan2(a2.x-aircraft[r.idx1].x,a2.y-aircraft[r.idx1].y)*180/Math.PI+180);
    }
    const mx=(p1.x+p2.x)/2,my=(p1.y+p2.y)/2;
    // Dashed line — blanco
    ctx.save();
    ctx.setLineDash([6*DPR,4*DPR]);
    ctx.strokeStyle='rgba(255,255,255,.75)';
    ctx.lineWidth=1.0*DPR;
    ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // Endpoint circles — blanco
    ctx.fillStyle='rgba(255,255,255,.65)';
    ctx.beginPath();ctx.arc(p1.x,p1.y,3*DPR,0,Math.PI*2);ctx.fill();
    if(r.type==='ac-ac'){
      ctx.beginPath();ctx.arc(p2.x,p2.y,3*DPR,0,Math.PI*2);ctx.fill();
    } else {
      // Map-point endpoint: small cross — blanco
      ctx.save();
      ctx.strokeStyle='rgba(255,255,255,.8)';
      ctx.lineWidth=1*DPR;
      const cs=4*DPR;
      ctx.beginPath();
      ctx.moveTo(p2.x-cs,p2.y-cs);ctx.lineTo(p2.x+cs,p2.y+cs);
      ctx.moveTo(p2.x+cs,p2.y-cs);ctx.lineTo(p2.x-cs,p2.y+cs);
      ctx.stroke();
      ctx.restore();
    }
    // Label: UN solo rumbo FROM-origen (hacia dónde apunta el RBL) + distancia + ETA en una sola línea
    const fBrg=norm(brg+180); // brg guardado es recíproco; +180 = dirección hacia donde apunta
    ctx.fillStyle='#fff';
    ctx.font=`bold ${12*DPR}px Share Tech Mono,monospace`; // 10→12 (+20%, legibilidad)
    ctx.textAlign='center';ctx.textBaseline='bottom';
    const _eta=etMinutes(aircraft[r.idx1],nmDist);
    const lbl=hdg3(fBrg)+'°  '+nmDist.toFixed(1)+'NM'+(isFinite(_eta)?'  T='+fmtET(_eta):'');
    ctx.fillText(lbl,mx,my-3*DPR);
  });

  // ── LIVE RBL lines ─────────────────────────────────────────
  if(liveEnabled&&_liveRbls.length){
    // Remove stale live RBLs (aircraft no longer in liveAircraft)
    const hexes=new Set(liveAircraft.map(a=>a.hex));
    _liveRbls=_liveRbls.filter(r=>{
      if(r.type==='ac-pt')return hexes.has(r.hex1);
      return hexes.has(r.hex1)&&hexes.has(r.hex2);
    });
    _liveRbls.forEach(r=>{
      const pp=liveRblRenderedPos(r);
      if(!pp)return;
      const [p1,p2]=pp;
      let nmDist,brg;
      if(r.type==='ac-pt'){
        const a1=liveAircraft.find(a=>a.hex===r.hex1);
        if(!a1)return;
        nmDist=Math.hypot(r.x-a1.x,r.y-a1.y);
        brg=norm(Math.atan2(r.x-a1.x,r.y-a1.y)*180/Math.PI+180);
      } else {
        const a1=liveAircraft.find(a=>a.hex===r.hex1);
        const a2=liveAircraft.find(a=>a.hex===r.hex2);
        if(!a1||!a2)return;
        nmDist=Math.hypot(a2.x-a1.x,a2.y-a1.y);
        brg=norm(Math.atan2(a2.x-a1.x,a2.y-a1.y)*180/Math.PI+180);
      }
      const mx=(p1.x+p2.x)/2,my=(p1.y+p2.y)/2;
      ctx.save();
      ctx.setLineDash([6*DPR,4*DPR]);
      ctx.strokeStyle='rgba(52,155,210,.45)';
      ctx.lineWidth=1.0*DPR;
      ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // Endpoints
      ctx.fillStyle='rgba(52,155,210,.35)';
      ctx.beginPath();ctx.arc(p1.x,p1.y,3*DPR,0,Math.PI*2);ctx.fill();
      if(r.type==='ac-ac'){
        ctx.beginPath();ctx.arc(p2.x,p2.y,3*DPR,0,Math.PI*2);ctx.fill();
      } else {
        ctx.save();ctx.strokeStyle='rgba(52,155,210,.5)';ctx.lineWidth=1*DPR;
        const cs=4*DPR;
        ctx.beginPath();ctx.moveTo(p2.x-cs,p2.y-cs);ctx.lineTo(p2.x+cs,p2.y+cs);
        ctx.moveTo(p2.x+cs,p2.y-cs);ctx.lineTo(p2.x-cs,p2.y+cs);ctx.stroke();ctx.restore();
      }
      const fBrg=norm(brg+180);
      ctx.fillStyle='rgba(52,155,210,.85)';
      ctx.font=`bold ${10.8*DPR}px Share Tech Mono,monospace`; // 9→10.8 (+20%)
      ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText(hdg3(fBrg)+'°  '+nmDist.toFixed(1)+'NM',mx,my-3*DPR);
    });
  }

  // ── Pending RBL preview line (mouse hover) ──────────────
  if(_pendingRbl<0)_rblCursor=null;
  if(_pendingRbl>=0&&_pendingRbl<aircraft.length&&_rblCursor){
    const a=aircraft[_pendingRbl];
    if(a&&!a.landed){
      const p1=acXY(a);
      const p2={x:CX+(_rblCursor.x-panX)*nmPx(1), y:CY-(_rblCursor.y-panY)*nmPx(1)};
      const nmDist=Math.hypot(_rblCursor.x-a.x,_rblCursor.y-a.y);
      ctx.save();
      ctx.setLineDash([4*DPR,3*DPR]);
      ctx.strokeStyle='rgba(200,160,50,.35)';
      ctx.lineWidth=0.8*DPR;
      ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // Distance label at midpoint + bearing
      const mx=(p1.x+p2.x)/2,my=(p1.y+p2.y)/2;
      const brg=norm(Math.atan2(_rblCursor.x-a.x,_rblCursor.y-a.y)*180/Math.PI+180);
      const fBrg=norm(brg+180);
      ctx.fillStyle='rgba(200,160,50,.5)';
      ctx.font=`${10*DPR}px Share Tech Mono,monospace`;
      ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText(hdg3(fBrg)+'°  '+nmDist.toFixed(1)+'NM',mx,my-3*DPR);
    }
  }

  // ── Pending RBL indicator ────────────────────────────────
  if(_pendingRbl>=0&&_pendingRbl<aircraft.length){
    const a=aircraft[_pendingRbl];
    if(a&&!a.landed){
      const p=acXY(a);
      ctx.save();
      ctx.strokeStyle='rgba(200,160,50,.5)';
      ctx.lineWidth=1.5*DPR;
      const r=16*DPR;
      ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x-r,p.y);ctx.lineTo(p.x+r,p.y);
      ctx.moveTo(p.x,p.y-r);ctx.lineTo(p.x,p.y+r);
      ctx.stroke();
      ctx.font=`${9.6*DPR}px Share Tech Mono,monospace`; // 8→9.6 (+20%)
      ctx.fillStyle='rgba(200,160,50,.6)';
      ctx.textAlign='center';ctx.textBaseline='top';
      ctx.fillText('RBL →',p.x,p.y+r+3*DPR);
      ctx.restore();
    }
  }

  // ── Pending LIVE RBL preview line ─────────────────────────
  if(!_pendingLiveRbl)_liveRblCursor=null;
  if(_pendingLiveRbl&&_liveRblCursor){
    const a1=liveAircraft.find(a=>a.hex===_pendingLiveRbl);
    if(a1){
      const p1=acXY(a1);
      const p2={x:CX+(_liveRblCursor.x-panX)*nmPx(1),y:CY-(_liveRblCursor.y-panY)*nmPx(1)};
      const nmDist=Math.hypot(_liveRblCursor.x-a1.x,_liveRblCursor.y-a1.y);
      ctx.save();
      ctx.setLineDash([4*DPR,3*DPR]);
      ctx.strokeStyle='rgba(52,155,210,.35)';
      ctx.lineWidth=0.8*DPR;
      ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      const mx=(p1.x+p2.x)/2,my=(p1.y+p2.y)/2;
      const brg=norm(Math.atan2(_liveRblCursor.x-a1.x,_liveRblCursor.y-a1.y)*180/Math.PI+180);
      const fBrg=norm(brg+180);
      ctx.fillStyle='rgba(52,155,210,.5)';
      ctx.font=`${9*DPR}px Share Tech Mono,monospace`;
      ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText(hdg3(fBrg)+'°  '+nmDist.toFixed(1)+'NM',mx,my-3*DPR);
    }
  }
}

// ════════════════════════════════════════════════════
//  ZOOM + CENTER
// ════════════════════════════════════════════════════
function updateRangeLabel(){document.getElementById('tb-range').textContent=Math.round(currentScale)+'NM';}
function zoomStep(dir){
  const steps=[5,8,10,15,20,25,30,40,50,60,80,100,120,160,200,250];
  let idx=steps.findIndex(s=>s>=currentScale);
  if(idx<0)idx=steps.length-1;
  idx=Math.max(0,Math.min(steps.length-1,idx+dir));
  currentScale=steps[idx];updateRangeLabel();
  sysLog('Alcance: '+currentScale+'NM');
  forceRedraw();
}
function toggleMRVAC(){
  showMRVAC=!showMRVAC;
  const btn=document.getElementById('minsectorBtn');
  btn.classList.toggle('on',showMRVAC);
  btn.classList.toggle('off',!showMRVAC);
  forceRedraw();
}
function toggleFLMinSec(){
  showFLMinSec=!showFLMinSec;
  const btn=document.getElementById('flminsecBtn');
  btn.classList.toggle('on',showFLMinSec);
  btn.classList.toggle('off',!showFLMinSec);
  forceRedraw();
}
function toggleAD(){
  showAD=!showAD;
  const btn=document.getElementById('adBtn');
  btn.classList.toggle('on',showAD);
  btn.classList.toggle('off',!showAD);
  forceRedraw();
}
function toggleCoast(){
  showCOAST=!showCOAST;
  const btn=document.getElementById('coastBtn');
  btn.classList.toggle('on',showCOAST);
  btn.classList.toggle('off',!showCOAST);
  forceRedraw();
}
function toggleLPI(){
  showLPI=!showLPI;
  const btn=document.getElementById('lpiBtn');
  btn.classList.toggle('on',showLPI);
  btn.classList.toggle('off',!showLPI);
  forceRedraw();
}
function toggleAwy(){
  showAwy=!showAwy;
  const btn=document.getElementById('awyBtn');
  btn.classList.toggle('on',showAwy);
  btn.classList.toggle('off',!showAwy);
  forceRedraw();
}
function toggleSup(){
  showSup=!showSup;
  const btn=document.getElementById('supBtn');
  btn.classList.toggle('on',showSup);
  btn.classList.toggle('off',!showSup);
  forceRedraw();
}

// ════════════════════════════════════════════════════
//  MAP: OpenStreetMap tiles overlay (TRUE Mercator)
// ════════════════════════════════════════════════════
const MAP_TILE_URL='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}.jpg';
const MAP_TILE_CACHE={};
let _mapRedrawPending=false;

// ── AIPMAP: abre el AIPMAP en una VENTANA nueva del navegador (Chrome) ──
// Se pasa una cadena de features a window.open (popup=yes, tamaño): eso abre
// una VENTANA independiente del navegador (no una pestaña). Si el navegador la
// bloquea, se intenta una pestaña nueva y, en último caso, la misma pestaña.
const AIPMAP_URL='https://sites.google.com/view/accs-2026/sid';
function openAIPMAP(){
  const btn=document.getElementById('aipmapBtn');
  if(btn){
    btn.classList.add('active');
    setTimeout(()=>btn.classList.remove('active'),600);
  }
  sysLog('AIPMAP · abriendo ventana del navegador');
  let w=null;
  // 1) Ventana independiente (features ⇒ window). Nombre fijo: al volver a
  //    pulsar se reutiliza la misma ventana en vez de abrir varias.
  try{ w=window.open(AIPMAP_URL,'aipmap_win','popup=yes,width=1320,height=900,left=60,top=40'); }catch(e){ w=null; }
  // 2) Fallback: pestaña nueva
  if(!w){ try{ w=window.open(AIPMAP_URL,'_blank'); }catch(e2){ w=null; } }
  // 3) Último recurso: navegar en la pestaña actual
  if(!w){ try{ location.href=AIPMAP_URL; }catch(e3){ sysLog('AIPMAP: no se pudo abrir el enlace'); } }
}

function toggleMap(){
  showMAP=!showMAP;
  const btn=document.getElementById('mapBtn');
  btn.classList.toggle('on',showMAP);
  btn.classList.toggle('off',!showMAP);
    if(showMAP){
      showCOAST=true;showLPI=true;
      const cb=document.getElementById('coastBtn');
      cb.classList.add('on');cb.classList.remove('off');
      const lb=document.getElementById('lpiBtn');
      lb.classList.add('on');lb.classList.remove('off');
    }
  forceRedraw();
}

function drawMapBackground(){
  if(!showMAP)return;

  // Tile zoom: ~4 tiles across viewport vertically
  const z=Math.max(6,Math.min(18,Math.round(Math.log2(43200/currentScale))));
  const n=Math.pow(2,z);

  // Viewport half-extents in NM
  const minDim=Math.min(W,H);
  const hw=currentScale*W/minDim;
  const hh=currentScale*H/minDim;

  // NM → tile coords. Every vector feature (runways, navaids, waypoints,
  // coast_xy, border) uses TRUE ground NM: x = Δlon·60·cos(lat), y = Δlat·60.
  // Tiles are re-projected onto that same true-NM grid — drawing them in raw
  // EPSG:3857 units previously caused a 1/cos(lat) ≈ 1.198 scale/offset
  // mismatch between the satellite imagery and the vector features at
  // SCEL's latitude (e.g. 17R appeared on the taxiway east of the real rwy).
  const NM_PER_DEG=60;                         // 1° of latitude = 60 NM
  const COSLAT=Math.cos(SCEL_LAT*Math.PI/180);
  function nmToTile(nx,ny){
    const lng=SCEL_LNG+nx/(NM_PER_DEG*COSLAT);
    const lat=SCEL_LAT+ny/NM_PER_DEG;
    const tx=Math.floor((lng+180)/360*n);
    const ty=Math.floor((1-Math.log(Math.tan(lat*Math.PI/360+Math.PI/4))/Math.PI)/2*n);
    return {tx,ty};
  }

  // Visible tile range
  const nw=nmToTile(panX-hw,panY+hh);
  const se=nmToTile(panX+hw,panY-hh);
  const minX=Math.max(0,Math.min(nw.tx,se.tx));
  const maxX=Math.min(n-1,Math.max(nw.tx,se.tx));
  const minY=Math.max(0,Math.min(nw.ty,se.ty));
  const maxY=Math.min(n-1,Math.max(nw.ty,se.ty));

  // Enqueue tile loads (async)
  for(let tx=minX;tx<=maxX;tx++){
    for(let ty=minY;ty<=maxY;ty++){
      const key=z+'/'+tx+'/'+ty;
      if(!MAP_TILE_CACHE[key]){
        const img=new Image();
        img.crossOrigin='anonymous';
        img.onload=()=>{
          if(!_mapRedrawPending){_mapRedrawPending=true;
            requestAnimationFrame(()=>{_mapRedrawPending=false;forceRedraw();});}
        };
        img.src=MAP_TILE_URL.replace('{z}',z).replace('{x}',tx).replace('{y}',ty);
        MAP_TILE_CACHE[key]=img;
      }
    }
  }

  // Draw loaded tiles
  ctx.save();
  ctx.globalAlpha=0.85;

  for(let tx=minX;tx<=maxX;tx++){
    for(let ty=minY;ty<=maxY;ty++){
      const key=z+'/'+tx+'/'+ty;
      const img=MAP_TILE_CACHE[key];
      if(!img||!img.complete||img.naturalWidth===0)continue;

      // Tile top-left lat/lng from Mercator
      const tlLng=tx/n*360-180;
      const tlLat=Math.atan(Math.sinh(Math.PI*(1-2*ty/n)))*180/Math.PI;
      const brLat=Math.atan(Math.sinh(Math.PI*(1-2*(ty+1)/n)))*180/Math.PI;

      // Tile top-left in true ground NM relative to SCEL (matches ll2xy convention)
      const nx=(tlLng-SCEL_LNG)*NM_PER_DEG*COSLAT;
      const ny=(tlLat-SCEL_LAT)*NM_PER_DEG;

      // Tile dimensions in true ground NM (always positive)
      const nmW=(360/n)*NM_PER_DEG*COSLAT;
      const nmH=(tlLat-brLat)*NM_PER_DEG;

      // Screen position
      const sx=CX+(nx-panX)*nmPx(1);
      const sy=CY-(ny-panY)*nmPx(1);
      const sw=nmW*nmPx(1);
      const sh=nmH*nmPx(1);

      ctx.drawImage(img,sx,sy,sw,sh);
    }
  }

  ctx.restore();
}

// ════════════════════════════════════════════════════
//  GMAP — OpenStreetMap street tiles (calles y avenidas)
// ════════════════════════════════════════════════════
const GMAP_TILE_URL='https://api.mapbox.com/styles/v1/mapbox/streets-v11/tiles/{z}/{x}/{y}?access_token=pk.eyJ1IjoicGNjaGlsZSIsImEiOiJjbXhpYnJleHkwOXlrMnlvaXRoY2V3aG41In0.5yFi1uOuydIxxBvuV0AJ_w';
const GMAP_SUBDOMAINS = ['a', 'b', 'c'];
const GMAP_TILE_CACHE={};
let _gmapRedrawPending=false;

function toggleGMAP(){
  showGMAP=!showGMAP;
  const btn=document.getElementById('gmapBtn');
  btn.classList.toggle('on',showGMAP);
  btn.classList.toggle('off',!showGMAP);
  if(showGMAP){
    showCOAST=true;showLPI=true;
    const cb=document.getElementById('coastBtn');
    cb.classList.add('on');cb.classList.remove('off');
    const lb=document.getElementById('lpiBtn');
    lb.classList.add('on');lb.classList.remove('off');
  }
  forceRedraw();
}

function drawGMAPBackground(){
  if(!showGMAP)return;

  // Tile zoom: ~4 tiles across viewport vertically
  const z=Math.max(6,Math.min(18,Math.round(Math.log2(43200/currentScale))));
  const n=Math.pow(2,z);

  // Viewport half-extents in NM
  const minDim=Math.min(W,H);
  const hw=currentScale*W/minDim;
  const hh=currentScale*H/minDim;

  // NM → tile coords (same projection as drawMapBackground)
  const NM_PER_DEG=60;
  const COSLAT=Math.cos(SCEL_LAT*Math.PI/180);
  function nmToTile(nx,ny){
    const lng=SCEL_LNG+nx/(NM_PER_DEG*COSLAT);
    const lat=SCEL_LAT+ny/NM_PER_DEG;
    const tx=Math.floor((lng+180)/360*n);
    const ty=Math.floor((1-Math.log(Math.tan(lat*Math.PI/360+Math.PI/4))/Math.PI)/2*n);
    return {tx,ty};
  }

  // Visible tile range
  const nw=nmToTile(panX-hw,panY+hh);
  const se=nmToTile(panX+hw,panY-hh);
  const minX=Math.max(0,Math.min(nw.tx,se.tx));
  const maxX=Math.min(n-1,Math.max(nw.tx,se.tx));
  const minY=Math.max(0,Math.min(nw.ty,se.ty));
  const maxY=Math.min(n-1,Math.max(nw.ty,se.ty));

  // Enqueue tile loads (async)
  for(let tx=minX;tx<=maxX;tx++){
    for(let ty=minY;ty<=maxY;ty++){
      const key=z+'/'+tx+'/'+ty;
      if(!GMAP_TILE_CACHE[key]){
        const img=new Image();
        img.crossOrigin='anonymous';
        img.onload=()=>{
          if(!_gmapRedrawPending){_gmapRedrawPending=true;
            requestAnimationFrame(()=>{_gmapRedrawPending=false;forceRedraw();});}
        };
        const s = GMAP_SUBDOMAINS[Math.floor(Math.random()*GMAP_SUBDOMAINS.length)];
        img.src = GMAP_TILE_URL.replace('{s}',s).replace('{z}',z).replace('{x}',tx).replace('{y}',ty);
        GMAP_TILE_CACHE[key]=img;
      }
    }
  }

  // Draw loaded tiles
  ctx.save();
  ctx.globalAlpha=0.70;

  for(let tx=minX;tx<=maxX;tx++){
    for(let ty=minY;ty<=maxY;ty++){
      const key=z+'/'+tx+'/'+ty;
      const img=GMAP_TILE_CACHE[key];
      if(!img||!img.complete||img.naturalWidth===0)continue;

      // Tile top-left lat/lng from Mercator
      const tlLng=tx/n*360-180;
      const tlLat=Math.atan(Math.sinh(Math.PI*(1-2*ty/n)))*180/Math.PI;
      const brLat=Math.atan(Math.sinh(Math.PI*(1-2*(ty+1)/n)))*180/Math.PI;

      // Tile top-left in true ground NM relative to SCEL
      const nx=(tlLng-SCEL_LNG)*NM_PER_DEG*COSLAT;
      const ny=(tlLat-SCEL_LAT)*NM_PER_DEG;

      // Tile dimensions in true ground NM
      const nmW=(360/n)*NM_PER_DEG*COSLAT;
      const nmH=(tlLat-brLat)*NM_PER_DEG;

      // Screen position
      const sx=CX+(nx-panX)*nmPx(1);
      const sy=CY-(ny-panY)*nmPx(1);
      const sw=nmW*nmPx(1);
      const sh=nmH*nmPx(1);

      ctx.drawImage(img,sx,sy,sw,sh);
    }
  }

  ctx.restore();
}
function toggleNames(){
  showFixNames=!showFixNames;
  const btn=document.getElementById('namesBtn');
  btn.classList.toggle('on',showFixNames);
  btn.classList.toggle('off',!showFixNames);
  forceRedraw();
}
/* ── Category GEN toggle ───────────────────────── */ function toggleCatGen(){
  const b=document.getElementById('catBodyGen');
  const h=document.querySelector('#catPanel .cat-hdr');
  b.classList.toggle('closed');h.classList.toggle('open');
}
/* ── Sim popup ──────────────────────────────────── */ function toggleSimPopup(){
  const pop=document.getElementById('simPopup');
  const btn=document.getElementById('simBtn');
  if(pop.style.display==='block'){
    pop.style.display='none';btn.classList.remove('active');
  }else{
    pop.style.display='block';btn.classList.add('active');
  }
}
function setSimSpeed(mult){
  const old=SIM_F;
  simMultiplier=mult;
  SIM_F=mult;
  // Al cambiar de cadencia, descartar reportes acumulados durante la
  // aceleracion; de lo contrario se reproducen despues a 1x aunque el vuelo
  // ya no este en presentacion radar.
  if(old!==mult){_reportQueue.length=0;_reportBusy=false;_entryReportMsg='';_entryReportId='';}
  document.getElementById('simLbl').textContent=mult+'×';
  document.getElementById('simPopup').style.display='none';
  document.getElementById('simBtn').classList.remove('active');
  // Highlight current speed in popup
  document.querySelectorAll('.sim-opt').forEach(el=>{
    el.classList.toggle('cur',+el.dataset.speed===mult);
  });
  sysLog('Simulación ×'+mult+' ('+SIM_F+'× real)');
}
// Close simPopup on outside click
document.addEventListener('click',function(e){
  const pop=document.getElementById('simPopup');
  const btn=document.getElementById('simBtn');
  if(pop.style.display==='block' && !pop.contains(e.target) && e.target!==btn && !btn.contains(e.target)){
    pop.style.display='none';btn.classList.remove('active');
  }
});
function setVector(v){vectorMinutes=+v;
  document.getElementById('vectorSelect').value=v;
  sysLog('Vector velocidad: '+v+' min');forceRedraw();}
function _ttsSpeedMult(){return Math.max(0.5,Math.min(2,ttsSpeedPct/100));}
function _saveTTSSpeed(){try{localStorage.setItem('ttsSpeedPct',String(ttsSpeedPct));}catch(e){}}
function setTTSSpeed(v){
  const n=Math.max(50,Math.min(200,Math.round(Number(v)||110)));
  ttsSpeedPct=n;
  const el=document.getElementById('ttsSpeedInput');
  if(el)el.value=String(n);
  const lab=document.getElementById('ttsSpeedPctLabel');
  if(lab)lab.textContent=n+'%';
  _saveTTSSpeed();
  sysLog('TTS speed: '+n+'%');
}
function adjustTTSSpeed(delta){setTTSSpeed(ttsSpeedPct+delta);}
function toggleTrail(){showTrail=!showTrail;
  const btn=document.getElementById('trailBtn');
  btn.className='tgl-btn '+(showTrail?'on':'off');
  btn.textContent=showTrail?'ON':'OFF';
  sysLog('History trail: '+(showTrail?'ON':'OFF'));forceRedraw();}
function toggleHolds(){
  showHolds=!showHolds;
  const btn=document.getElementById('holdBtn');
  btn.classList.toggle('on',showHolds);
  btn.classList.toggle('off',!showHolds);
  sysLog('Holding patterns: '+(showHolds?'ON':'OFF'));forceRedraw();}
/* ── Sectores de control ─────────────────────────── */
function toggleSectores(){
  // El botón SECTORES abre/cierra la sección con los botones de cada
  // sector. La capa general queda activa (showSectores=true): la
  // visibilidad de cada sector la controlan los botones individuales
  // (toggleSector) y TODOS/NINGUNO (sectAll).
  showSectores=true;
  const btn=document.getElementById('sectBtn');
  btn.classList.toggle('on',showSectores);
  btn.classList.toggle('off',!showSectores);
  const pop=document.getElementById('sectPopup');
  if(pop.style.display==='block'){pop.style.display='none';btn.classList.remove('active');}
  else{pop.style.display='block';btn.classList.add('active');_sectRender();}
  forceRedraw();
}
function toggleSector(name){
  if(!(name in sectoresOn))return;
  sectoresOn[name]=!sectoresOn[name];
  _sectRender();
  sysLog('Sector '+name+': '+(sectoresOn[name]?'ON':'OFF'));forceRedraw();
}
function sectAll(on){
  SECT_NAMES.forEach(n=>{sectoresOn[n]=on;});
  _sectRender();
  sysLog('Sectores: '+(on?'TODOS ON':'NINGUNO'));forceRedraw();
}
function toggleTMA(){
  showTMA=!showTMA;
  const btn=document.getElementById('tmaBtn');
  if(btn){btn.classList.toggle('on',showTMA);btn.classList.toggle('off',!showTMA);}
  if(showTMA){
    // Centrar la vista en el TMA SCIE (pan/zoom) para verlo completo.
    // El pan se deriva de la bbox REAL de TMA_SCIE: el valor hardcodeado
    // anterior (-95,-205) estaba calibrado con el VOR CAR proyectado con
    // cos(lat local) y quedó 15 NM al este tras corregir a cos(SCEL_LAT).
    const _a=[...Object.values(TMA_SCIE.pts),...TMA_SCIE.arc60,...TMA_SCIE.arc40];
    const _x=_a.map(p=>p.x),_y=_a.map(p=>p.y);
    panX=(Math.min(..._x)+Math.max(..._x))/2;
    panY=(Math.min(..._y)+Math.max(..._y))/2;
    currentScale=150;updateRangeLabel();
    sysLog('TMA SCIE: límites laterales del área terminal de Concepción (AIP Chile)');
  }else{
    sysLog('TMA SCIE: capa oculta');
  }
  forceRedraw();
}
function toggleTMA_SCSE(){
  showTMA_SCSE=!showTMA_SCSE;
  const btn=document.getElementById('tmaScseBtn');
  if(btn){btn.classList.toggle('on',showTMA_SCSE);btn.classList.toggle('off',!showTMA_SCSE);}
  const card=document.getElementById('devTmaScse');
  if(card)card.classList.toggle('on',showTMA_SCSE);
  if(showTMA_SCSE){
    // Centrar la vista en la bbox REAL de TMA_SCSE (185 puntos [x,y] NM).
    const _x=TMA_SCSE.pts.map(p=>p[0]),_y=TMA_SCSE.pts.map(p=>p[1]);
    panX=(Math.min(..._x)+Math.max(..._x))/2;
    panY=(Math.min(..._y)+Math.max(..._y))/2;
    currentScale=150;updateRangeLabel();
    sysLog('TMA SCSE: área terminal de La Serena (origen VOR SER 116.5, AIP Chile)');
  }else{
    sysLog('TMA SCSE: capa oculta');
  }
  forceRedraw();
}
function _sectRender(){
  const pop=document.getElementById('sectPopup');
  if(!pop)return;
  pop.querySelectorAll('.sect-opt').forEach(el=>{
    const name=el.getAttribute('onclick');
    const m=name&&name.match(/toggleSector\('(\w+)'\)/);
    if(m&&m[1] in sectoresOn)el.classList.toggle('on',sectoresOn[m[1]]);
  });
}
// Cerrar sectPopup al hacer clic fuera
document.addEventListener('click',function(e){
  const pop=document.getElementById('sectPopup');
  const btn=document.getElementById('sectBtn');
  if(pop&&pop.style.display==='block'&&!pop.contains(e.target)&&btn&&!btn.contains(e.target)){
    pop.style.display='none';btn.classList.remove('active');
  }
});
function toggleRWY17L(){
  showRWY17L=!showRWY17L;
  const btn=document.getElementById('rwy17lBtn');
  btn.classList.toggle('on',showRWY17L);
  btn.classList.toggle('off',!showRWY17L);
  sysLog('Localizador RWY 17L: '+(showRWY17L?'ON':'OFF'));forceRedraw();}
function toggleRWY17R(){
  showRWY17R=!showRWY17R;
  const btn=document.getElementById('rwy17rBtn');
  btn.classList.toggle('on',showRWY17R);
  btn.classList.toggle('off',!showRWY17R);
  sysLog('Localizador RWY 17R: '+(showRWY17R?'ON':'OFF'));forceRedraw();}
function toggleRT17R(){
  showRT17R=!showRT17R;
  const btn=document.getElementById('rt17rBtn');
  btn.classList.toggle('on',showRT17R);
  btn.classList.toggle('off',!showRT17R);
  sysLog('Aproximacion RT17R: '+(showRT17R?'ON':'OFF'));forceRedraw();}
function toggleCenterMode(){
  centerPickMode=!centerPickMode;
  const btn=document.getElementById('centerBtn');
  if(centerPickMode){btn.classList.add('picking');btn.textContent='✓ CONFIRMAR';
    sysLog('Modo CENTER: toca el punto que deseas centrar');}
  else{btn.classList.remove('picking');btn.textContent='⊕ CENTER';
    sysLog('Centro cancelado');}
}
function applyCenter(x,y){
  panX=panX+(x-CX)/nmPx(1);
  panY=panY-(y-CY)/nmPx(1);
  centerPickMode=false;
  document.getElementById('centerBtn').classList.remove('picking');
  document.getElementById('centerBtn').textContent='⊕ CENTER';
  sysLog('Nuevo centro establecido');
}

/* ── Category CONFIG toggle ────────────────────── */ function toggleCatConfig(){
  const b=document.getElementById('catBodyConfig');
  const h=document.querySelector('#configPanel .cat-hdr');
  b.classList.toggle('closed');h.classList.toggle('open');
}

/* ── LABEL size selector (CONFIG → LABEL) ──────── */
function toggleLabelPanel(){
  const p=document.getElementById('labelPanel');
  p.style.display=p.style.display==='none'?'block':'none';
}
function setLabelSize(n){
  n=parseInt(n);
  const v=document.getElementById('labelValid');
  if(isNaN(n)||n<1||n>5){
    v.textContent='INVÁLIDO';v.style.color='#ff4060';
    return;
  }
  // Incrementos de 20% desde el valor base: 1=100%, 2=120%, 3=140%, 4=160%, 5=180%
  labelScale=1+(n-1)*0.2;
  // Validador de selección: OK / VALID
  v.textContent=(n%2===0)?'VALID':'OK';
  v.style.color='#00d896';
  forceRedraw();
  sysLog('LABEL tamaño → '+n+' ('+Math.round(labelScale*100)+'%)');
}

/* ── FIXES size selector (GEN → FIXES) ────────────── */
function toggleFixesPanel(){
  const p=document.getElementById('fixesPanel');
  p.style.display=p.style.display==='none'?'block':'none';
}
function setFixSize(n){
  n=parseInt(n);
  const v=document.getElementById('fixesValid');
  if(isNaN(n)||n<1||n>5){v.textContent='INVÁLIDO';v.style.color='#ff4060';return;}
  fixScale=1+(n-1)*0.2;
  v.textContent=(n%2===0)?'VALID':'OK';v.style.color='#00d896';
  forceRedraw();
  sysLog('FIXES tamaño → '+n+' ('+Math.round(fixScale*100)+'%)');
}

/* ── BUTTON size selector (CONFIG → BUTTON) ──────── */
function toggleButtonPanel(){
  const p=document.getElementById('buttonPanel');
  p.style.display=p.style.display==='none'?'block':'none';
}
function setButtonSize(n){
  n=parseInt(n);
  const v=document.getElementById('buttonValid');
  if(isNaN(n)||n<1||n>5){
    v.textContent='INVÁLIDO';v.style.color='#ff4060';
    return;
  }
  // Incrementos de 20% desde la base ya aumentada 15%: 1=115%, 2=135%, 3=155%, 4=175%, 5=195%
  btnScale=1.15+(n-1)*0.2;
  document.documentElement.style.setProperty('--btn-scale',btnScale);
  // Validador de selección: OK / VALID
  v.textContent=(n%2===0)?'VALID':'OK';
  v.style.color='#00d896';
  sysLog('BUTTON tamaño → '+n+' ('+Math.round(btnScale*100)+'%)');
}

/* ── FRASES — edición didáctica de fraseología ──────── */
let _frasesData=null,_frasesTab='readbacks';
function toggleFrasesPanel(){
  const p=document.getElementById('frasesPanel');
  p.style.display=p.style.display==='none'?'block':'none';
}
function frasesOpen(tab){
  _frasesTab=tab;
  openFrasesModal();
}

// ════════════════════════════════════════════════════════════════
//  HELP — comandos permitidos por voz y por texto (referencia)
//  Catálogo alineado con processVoice()/nlpParse()/nlpAction().
// ════════════════════════════════════════════════════════════════
const HELP_CMDS=[
  {cat:'RUMBO',cmds:[
    {id:'hdg_turn',es:['LAN101, vire a la izquierda rumbo 240','LAN101, vire a la derecha rumbo 180'],en:['LAN101, turn left heading 240','LAN101, turn right heading 180'],note:'Números dígito a dígito: "dos cuatro cero" = 240. 360/000 = "tres seis cero".'},
    {id:'hdg_plain',es:['LAN101, rumbo 180','LAN101, proa 240'],en:['LAN101, heading 180','LAN101, fly heading 180','LAN101, hdg 180'],note:'Cancela DCT/HOLD en curso.'},
    {id:'hdg_hold',es:['LAN101, mantenga rumbo'],en:['LAN101, maintain heading','LAN101, hold heading'],note:'Fija el rumbo actual de la aeronave.'},
  ]},
  {cat:'NIVEL',cmds:[
    {id:'alt_climb',es:['LAN101, ascienda a nivel de vuelo 350','LAN101, suba a nivel 140'],en:['LAN101, climb to flight level 350'],note:'FL = número × 100 ("nivel de vuelo 350" = 35.000 ft).'},
    {id:'alt_descend',es:['LAN101, descienda a nivel de vuelo 140','LAN101, baje a nivel 140'],en:['LAN101, descend to flight level 140'],note:''},
    {id:'alt_intent',es:['LAN101, nivel 140'],en:['LAN101, level 140'],note:'Sin verbo: el piloto sube o baja según su altitud actual.'},
    {id:'alt_vs',es:['LAN101, ascienda a 1500 pies por minuto','LAN101, descienda a 2000 pies por minuto'],en:['LAN101, climb at 1500 feet per minute','LAN101, descend at 2000 feet per minute'],note:'Rango válido: 200–6000 ft/min.'},
    {id:'alt_cross',es:['LAN101, cruce UGOLA a nivel de vuelo 140 o superior'],en:['LAN101, cross UGOLA at or above flight level 140'],note:'Restricción de cruce sobre un waypoint.'},
  ]},
  {cat:'VELOCIDAD',cmds:[
    {id:'spd_red',es:['LAN101, reduzca velocidad a 250 nudos'],en:['LAN101, reduce speed to 250 knots'],note:'Validación por performance de la aeronave (rango según altitud).'},
    {id:'spd_inc',es:['LAN101, aumente velocidad a 280 nudos'],en:['LAN101, increase speed to 280 knots'],note:''},
    {id:'spd_mnt',es:['LAN101, mantenga 250 nudos'],en:['LAN101, maintain speed 250','LAN101, speed 250'],note:''},
    {id:'spd_mach',es:['LAN101, velocidad Mach punto 82'],en:['LAN101, Mach point 82'],note:'Rango válido: 0.60–0.90.'},
  ]},
  {cat:'DIRECTOS',cmds:[
    {id:'dct',es:['LAN101, directo UGOLA','LAN101, diríjase a UGOLA','LAN101, vaya directo UGOLA'],en:['LAN101, direct UGOLA','LAN101, proceed direct UGOLA','LAN101, go direct UGOLA'],note:'Tracking continuo al waypoint. Cancela HOLD en curso.'},
  ]},
  {cat:'ESPERAS',cmds:[
    {id:'hold_full',es:['LAN101, autorizado hasta UGOLA, mantenga patrón de espera publicado, prevea autorización de aproximación a las 15:30'],en:['LAN101, cleared to UGOLA, hold as published, expect approach clearance at 1530'],note:'Fraseología completa: fix + nivel + hora de expectativa.'},
    {id:'hold_short',es:['LAN101, hold UGOLA','LAN101, espere en UGOLA','LAN101, espera sobre UGOLA','LAN101, esperando en UGOLA'],en:['LAN101, hold UGOLA','LAN101, hold at UGOLA'],note:'Si falta nivel y/o hora, el piloto ejecuta la espera y pide confirmación en el readback.'},
    {id:'hold_level',es:['LAN101, espera sobre UGOLA nivel de vuelo 140'],en:['LAN101, hold UGOLA flight level 140'],note:'Nivel de ingreso al patrón.'},
    {id:'hold_expect',es:['LAN101, espera sobre UGOLA a las 15:30','LAN101, espera sobre UGOLA expect 1530'],en:['LAN101, hold UGOLA expect 1530'],note:'Hora prevista de autorización de aproximación.'},
    {id:'hold_leave',es:['LAN101, abandone espera','LAN101, abandone el patrón de espera'],en:['LAN101, leave hold','LAN101, cancel hold','LAN101, stop hold'],note:'También global sin callsign: "leave hold" (aeronave seleccionada).'},
    {id:'hold_resume',es:['LAN101, reanude STAR','LAN101, retome ruta'],en:['LAN101, resume STAR','LAN101, continue route'],note:'Retoma la navegación de la STAR.'},
  ]},
  {cat:'APROXIMACIÓN',cmds:[
    {id:'app_ils',es:['LAN101, autorizado aproximación ILS pista 17 derecha','LAN101, autorizado aproximación ILS pista 17 izquierda'],en:['LAN101, cleared ILS approach runway 17R','LAN101, cleared ILS approach runway 17L'],note:''},
    {id:'app_vis',es:['LAN101, autorizado aproximación visual pista 17 izquierda'],en:['LAN101, cleared visual approach runway 17L'],note:''},
    {id:'app_vec',es:['LAN101, vector para localizador pista 17 derecha, vire derecha rumbo 240'],en:['LAN101, vector to final runway 17R, turn right heading 240'],note:'Vector final: rumbo + dirección de viraje.'},
    {id:'app_loc',es:['LAN101, intercepte localizador pista 17','LAN101, localizador 17'],en:['LAN101, intercept localizer 17','LAN101, loc 17','LAN101, ils 17'],note:'Pista por defecto 17L; "17 derecha"/"17R" para 17R.'},
    {id:'app_switch',es:['LAN101, cambie a pista 17 izquierda'],en:['LAN101, switch runway 17L'],note:'Contingencia 17L↔17R — solo si la aeronave está en LOC/GS.'},
  ]},
  {cat:'TRANSFERENCIA',cmds:[
    {id:'twr',es:['LAN101, contacto Santiago Torre 118.1','LAN101, cambie a torre Santiago 118.1'],en:['LAN101, contact tower','LAN101, transfer to tower'],note:'Transfiere la aeronave a torre (hand-off).'},
  ]},
  {cat:'INFORMES',cmds:[
    {id:'rep_pass',es:['LAN101, notifique pasando UGOLA'],en:['LAN101, report passing UGOLA'],note:''},
    {id:'rep_hold',es:['LAN101, notifique establecido en patrón de espera publicado'],en:['LAN101, report established in the hold'],note:''},
    {id:'rep_level',es:['LAN101, notifique nivel'],en:['LAN101, report level'],note:''},
    {id:'rep_traffic',es:['LAN101, tránsito a las 12'],en:['LAN101, traffic at 12 o\'clock'],note:'Aviso de tráfico (12 en punto = proa).'},
  ]},
  {cat:'CONSULTAS',cmds:[
    {id:'ask_level',es:['LAN101, ¿qué nivel tienes?'],en:['LAN101, report level','LAN101, say altitude'],note:'El piloto responde su nivel actual.'},
    {id:'ask_hdg',es:['LAN101, ¿qué rumbo tienes?'],en:['LAN101, say heading'],note:''},
    {id:'ask_spd',es:['LAN101, ¿qué velocidad tienes?'],en:['LAN101, say speed'],note:''},
  ]},
  {cat:'GLOBALES',cmds:[
    {id:'g_leave',es:['leave hold','abandone espera'],en:['leave hold','cancel hold'],note:'Sin callsign: aplica a la aeronave seleccionada (o nombrada).'},
    {id:'g_pause',es:['pause','freeze','detener'],en:['pause','freeze'],note:'Pausa la simulación.'},
    {id:'g_resume',es:['resume','reanudar'],en:['resume','continue'],note:'Reanuda la simulación (no confundir con "resume STAR").'},
  ]},
];
let _helpTab='RUMBO';
function openHelpModal(){
  document.getElementById('helpModal').style.display='flex';
  _helpRender();
}
function closeHelpModal(){
  document.getElementById('helpModal').style.display='none';
}
function helpTab(t){_helpTab=t;_helpRender();}
function _helpRender(){
  const tb=document.getElementById('hpTabs');
  tb.innerHTML=HELP_CMDS.map(c=>'<div class="hp-tab'+(c.cat===_helpTab?' on':'')+'" onclick="helpTab(\''+c.cat+'\')">'+c.cat+'</div>').join('');
  const list=document.getElementById('hpList');
  const cat=HELP_CMDS.find(c=>c.cat===_helpTab);
  if(!cat){list.innerHTML='<div class="hp-empty">Sin comandos</div>';return;}
  list.innerHTML=cat.cmds.map(cmd=>{
    const es=(cmd.es||[]).map(e=>'<div class="hp-ex es"><span class="hp-tag">ES</span>'+_escHtml(e)+'</div>').join('');
    const en=(cmd.en||[]).map(e=>'<div class="hp-ex en"><span class="hp-tag">EN</span>'+_escHtml(e)+'</div>').join('');
    const note=cmd.note?'<div class="hp-note">'+_escHtml(cmd.note).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>')+'</div>':'';
    return '<div class="hp-card"><h4>'+cmd.id.toUpperCase()+'</h4>'+es+en+note+'</div>';
  }).join('');
}
function _escHtml(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function openFrasesModal(){
  document.getElementById('frasesModal').style.display='flex';
  _frasesLoad();
}
function closeFrasesModal(){
  document.getElementById('frasesModal').style.display='none';
}
function _frasesLoad(){
  const st=document.getElementById('frStatus');
  st.style.display='none';st.className='fr-status';
  // Cargar el JSON actual desde el servidor (fuente única)
  fetch('fraseologia_editada.json',{cache:'no-store'})
    .then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
    .then(d=>{_frasesData=d;_frasesRender();})
    .catch(e=>{
      // Sin servidor (file://) o JSON ausente: usar el respaldo embebido
      if(typeof FRASES_FALLBACK!=='undefined'&&FRASES_FALLBACK&&FRASES_FALLBACK.readbacks){
        _frasesData=FRASES_FALLBACK;
        _frasesRender();
        _frasesStatus('⚠ Sin conexión al JSON — usando fraseología embebida. Edita y usa GUARDAR (descarga el archivo) para guardar.',true);
      }else{
        // Último recurso: reconstruir desde NORM (lo que cargó el simulador)
        _frasesData=_frasesFromNORM();
        _frasesRender();
        _frasesStatus('⚠ fraseologia_editada.json no encontrado — mostrando estado actual del simulador. Usa GUARDAR para crearlo.',true);
      }
    });
}
function _frasesFromNORM(){
  const rb=[],dl=[],co=[],ins=[];
  Object.keys(NORM).forEach(k=>{
    const it=NORM[k];
    if(it.dilucion)dl.push({id:k,es:it.es||'',en:it.en||'',categoria:'confirmacion',variables:[],keywords:[]});
    else if(it.correccion)co.push({id:k,es:it.es||'',en:it.en||'',categoria:'correcciones',variables:[],keywords:[]});
    else if(it.instruccion)ins.push({id:k,es:it.es||'',en:it.en||'',categoria:'esperas',variables:[],keywords:[]});
    else rb.push({id:k,es:it.es||'',en:it.en||'',categoria:'',variables:[],keywords:[]});
  });
  const fx=Object.keys(FIX_PRON).map(f=>({fix:f,pron:FIX_PRON[f]}));
  const hp=Object.keys(HOLD_PATTERNS_NORM).map(h=>({nombre:h,inbound:HOLD_PATTERNS_NORM[h].inbound,turn:HOLD_PATTERNS_NORM[h].turn,alt:HOLD_PATTERNS_NORM[h].alt}));
  const lg={descripcion:'Lenguaje implícito (sinónimos por acción)',acciones:{}};
  LANG_KEYS.forEach(k=>{lg.acciones[k]=LANG_IMPLICITO[k].slice();});
  return {meta:{version:1},readbacks:rb,diluciones:dl,correcciones:co,instrucciones:ins,fixes_pron:fx,hold_patterns:hp,lenguaje:lg};
}
function _frasesRender(){
  const tabs=[['readbacks','READBACKS'],['lenguaje','LENGUAJE'],['diluciones','DILUCIONES'],['correcciones','CORRECCIONES'],['fixes','FIXES'],['esperas','ESPERAS'],['instrucciones','INSTRUCCIONES']];
  const tb=document.getElementById('frTabs');
  tb.innerHTML=tabs.map(t=>'<div class="fr-tab'+(t[0]===_frasesTab?' on':'')+'" onclick="frasesTab(\''+t[0]+'\')">'+t[1]+'</div>').join('');
  const list=document.getElementById('frList');
  const d=_frasesData||{};
  if(_frasesTab==='readbacks'){
    const items=d.readbacks||[];
    if(!items.length){list.innerHTML='<div class="fr-empty">Sin readbacks</div>';return;}
    list.innerHTML=items.map((it,i)=>_frasesCard(it,i,'readbacks')).join('');
  }else if(_frasesTab==='diluciones'){
    const items=d.diluciones||[];
    if(!items.length){list.innerHTML='<div class="fr-empty">Sin diluciones</div>';return;}
    list.innerHTML=items.map((it,i)=>_frasesCard(it,i,'diluciones')).join('');
  }else if(_frasesTab==='correcciones'){
    const items=d.correcciones||[];
    if(!items.length){list.innerHTML='<div class="fr-empty">Sin correcciones</div>';return;}
    list.innerHTML=items.map((it,i)=>_frasesCard(it,i,'correcciones')).join('');
  }else if(_frasesTab==='instrucciones'){
    const items=d.instrucciones||[];
    if(!items.length){list.innerHTML='<div class="fr-empty">Sin instrucciones</div>';return;}
    list.innerHTML=items.map((it,i)=>_frasesCard(it,i,'instrucciones')).join('');
  }else if(_frasesTab==='fixes'){
    const items=d.fixes_pron||[];
    if(!items.length){list.innerHTML='<div class="fr-empty">Sin fixes</div>';return;}
    list.innerHTML=items.map((it,i)=>'<div class="fr-card"><h4>FIX <span class="fr-id">'+it.fix+'</span></h4>'+
      '<div class="fr-row"><label>PRON</label><input type="text" class="fr-key" value="'+(it.pron||'')+'" data-fix="'+it.fix+'" onchange="frasesFixPron(this)"></div>'+
      '<div class="fr-hint">Pronunciación como palabra (no se deletrea). Ej: <b>UGOLA</b> → "ugola".</div></div>').join('');
  }else if(_frasesTab==='lenguaje'){
    const L=(d.lenguaje&&d.lenguaje.acciones)||{};
    const defs=[['hdg','RUMBO — virajes (vire/gire/turn/proa…)'],['climb','ASCENSO (suba/ascienda/climb…)'],['descend','DESCENSO (baje/descienda/descend…)'],['spd','VELOCIDAD (reduce/aumenta/speed…)'],['direct','DIRECTO (directo/vaya a/go to…)'],['hold','ESPERA (espera/hold/patrón de espera…)']];
    list.innerHTML=defs.map(x=>'<div class="fr-card"><h4>'+x[1]+'</h4>'+
      '<div class="fr-row"><label>KEY</label><input type="text" class="fr-key" value="'+_escAttr((L[x[0]]||[]).join(', '))+'" data-lang="'+x[0]+'" onchange="frasesLang(this)"></div>'+
      '<div class="fr-hint">Sinónimos separados por coma (se combinan con OR). Prefijos cortos cubren variantes: <b>gir</b> → gire/gira/girar. Acentos opcionales: <b>patrón</b> ≡ patron. Guarda y recarga la página para aplicar.</div></div>').join('');
  }else if(_frasesTab==='esperas'){
    const items=d.hold_patterns||[];
    if(!items.length){list.innerHTML='<div class="fr-empty">Sin patrones de espera</div>';return;}
    list.innerHTML=items.map((it,i)=>'<div class="fr-card"><h4>ESPERA <span class="fr-id">'+it.nombre+'</span></h4>'+
      '<div class="fr-row"><label>INB</label><input type="text" value="'+(it.inbound||'')+'" data-hp="'+it.nombre+'" data-f="inbound" onchange="frasesHold(this)"></div>'+
      '<div class="fr-row"><label>VIRAJE</label><input type="text" value="'+(it.turn||'')+'" data-hp="'+it.nombre+'" data-f="turn" onchange="frasesHold(this)"></div>'+
      '<div class="fr-row"><label>ALT</label><input type="text" value="'+(it.alt||'')+'" data-hp="'+it.nombre+'" data-f="alt" onchange="frasesHold(this)"></div>'+
      '<div class="fr-hint">Rumbo de entrada (<b>INB</b>), sentido de viraje (<b>left/right</b>) y altitud del patrón.</div></div>').join('');
  }
  // Botón guardar global
  list.insertAdjacentHTML('beforeend','<div style="text-align:center;margin-top:10px">'+
    '<button class="fr-btn save" onclick="frasesSave()">💾 GUARDAR fraseologia_editada.json</button></div>');
}
function frasesTab(t){_frasesTab=t;_frasesRender();}
function _frasesCard(it,i,section){
  const vars=(it.variables||[]).join(',');
  const keys=((it.keywords||[]).join(','));
  return '<div class="fr-card"><h4>'+(it.categoria?it.categoria.toUpperCase()+' · ':'')+section.toUpperCase()+' <span class="fr-id">'+it.id+'</span></h4>'+
    '<div class="fr-row"><label>ES</label><input type="text" value="'+_escAttr(it.es||'')+'" data-sec="'+section+'" data-i="'+i+'" data-f="es" onchange="frasesEdit(this)"></div>'+
    '<div class="fr-row"><label>EN</label><input type="text" value="'+_escAttr(it.en||'')+'" data-sec="'+section+'" data-i="'+i+'" data-f="en" onchange="frasesEdit(this)"></div>'+
    '<div class="fr-row"><label>VAR</label><input type="text" class="fr-var" value="'+_escAttr(vars)+'" data-sec="'+section+'" data-i="'+i+'" data-f="variables" onchange="frasesEdit(this)" title="Variables usadas en la frase (separadas por coma)"></div>'+
    '<div class="fr-row"><label>KEY</label><input type="text" class="fr-key" value="'+_escAttr(keys)+'" data-sec="'+section+'" data-i="'+i+'" data-f="keywords" onchange="frasesEdit(this)" title="Palabras clave para reconocimiento (separadas por coma)"></div>'+
    '<div class="fr-row"><button class="fr-btn play" onclick="frasesPlay('+i+',\''+section+'\')">▶ ESCUCHAR ES</button>'+
    '<button class="fr-btn play" onclick="frasesPlayEn('+i+',\''+section+'\')">▶ ESCUCHAR EN</button></div>'+
    '<div class="fr-hint">Placeholders: <b>{cs}</b> indicativo · <b>{val}</b> valor · <b>{fl}</b> nivel hablado · <b>{fix}</b> fix · <b>{star}</b> STAR. No los renombres: el simulador depende de ellos.</div></div>';
}
function _escAttr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function frasesEdit(inp){
  const sec=inp.dataset.sec,i=parseInt(inp.dataset.i),f=inp.dataset.f;
  const arr=_frasesData[sec];if(!arr||!arr[i])return;
  if(f==='variables')arr[i].variables=inp.value.split(',').map(s=>s.trim()).filter(Boolean);
  else if(f==='keywords')arr[i].keywords=inp.value.split(',').map(s=>s.trim()).filter(Boolean);
  else arr[i][f]=inp.value;
}
function frasesFixPron(inp){
  const fx=_frasesData.fixes_pron||[];
  const it=fx.find(x=>x.fix===inp.dataset.fix);
  if(it)it.pron=inp.value;
}
function frasesHold(inp){
  const hp=_frasesData.hold_patterns||[];
  const it=hp.find(x=>x.nombre===inp.dataset.hp);
  if(!it)return;
  const f=inp.dataset.f;
  it[f]=(f==='inbound'||f==='alt')?parseInt(inp.value)||0:inp.value;
}
function frasesLang(inp){
  const d=_frasesData;
  if(!d.lenguaje)d.lenguaje={descripcion:'',acciones:{}};
  if(!d.lenguaje.acciones)d.lenguaje.acciones={};
  d.lenguaje.acciones[inp.dataset.lang]=inp.value.split(',').map(s=>s.trim()).filter(Boolean);
}
function _frasesPreviewText(it,lang){
  let t=(lang==='en'?(it.en||''):(it.es||''));
  if(!t)return '';
  t=t.replace(/\{cs\}/g,'LAN112').replace(/\{val\}/g,'180').replace(/\{fl\}/g,'nivel de vuelo 140').replace(/\{fix\}/g,'UGOLA').replace(/\{star\}/g,'EROLO8A');
  return t;
}
function frasesPlay(i,section){
  const arr=_frasesData[section];if(!arr||!arr[i])return;
  const t=_frasesPreviewText(arr[i],'es');
  if(!t){_frasesStatus('Frase ES vacía',true);return;}
  sayReadback(t,true,false,'LAN112');
  _frasesStatus('▶ ES: '+t);
}
function frasesPlayEn(i,section){
  const arr=_frasesData[section];if(!arr||!arr[i])return;
  const t=_frasesPreviewText(arr[i],'en');
  if(!t){_frasesStatus('Frase EN vacía',true);return;}
  sayReadback(t,false,false,'LAN112');
  _frasesStatus('▶ EN: '+t);
}
function _frasesStatus(msg,isErr){
  const st=document.getElementById('frStatus');
  st.textContent=msg;
  st.className='fr-status'+(isErr?' err':'');
  st.style.display='block';
}
function frasesSave(){
  const st=document.getElementById('frStatus');
  st.style.display='none';
  fetch('/save/fraseologia',{
    method:'POST',
    headers:{'Content-Type':'application/json; charset=utf-8'},
    body:JSON.stringify(_frasesData)
  }).then(r=>r.json()).then(res=>{
    if(res.ok){
      _frasesStatus('💾 Guardado: '+res.archivo+' ('+res.readbacks+' readbacks). Recarga la página para aplicar.');
      sysLog('FRASES guardado → fraseologia_editada.json');
    }else{
      _frasesStatus('✗ Error: '+(res.error||'desconocido'),true);
    }
  }).catch(e=>{
    // Sin servidor (file://): descargar el JSON para reemplazar el archivo manualmente
    try{
      const blob=new Blob([JSON.stringify(_frasesData,null,2)],{type:'application/json'});
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='fraseologia_editada.json';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),1500);
      _frasesStatus('💾 Sin servidor: se descargó fraseologia_editada.json — reemplaza el archivo original con este y recarga la página.',false);
      sysLog('FRASES: sin servidor — JSON descargado para reemplazo manual');
    }catch(e2){
      _frasesStatus('✗ Error de red: '+e.message,true);
    }
  });
}

// ════════════════════════════════════════════════════
//  OFFLINE — Edición de datos (clave SIMOK7B @)
//  Sección protegida: FRASES, MRVAC, AWY, ZONAS, RWY, FIXES
//  Fuente única editable: datos_offline.json
// ════════════════════════════════════════════════════
const OFFLINE_KEY='SIMOK7B @';
let _offData=null,_offSection='',_mrvacSel=0;
// Conversión ARP SCEL ↔ lat/lon real (grados decimales)
const OFF_COS=Math.cos(SCEL_LAT*Math.PI/180);
function offXYToLL(x,y){return{lat:SCEL_LAT+(Number(y)||0)/60,lon:SCEL_LNG+(Number(x)||0)/(60*OFF_COS)};}
function offLLToXY(lat,lon){return{x:(Number(lon)-SCEL_LNG)*60*OFF_COS,y:(Number(lat)-SCEL_LAT)*60};}
/** Decimal → HHMMSS compacto: 332334S / 0704706W. */
function offToHMS(v,pos,neg,digits){
  const a=Math.abs(Number(v)||0);
  let d=Math.floor(a),m=Math.floor((a-d)*60),sec=Math.round(((a-d)*60-m)*60);
  if(sec>=60){sec=0;m++;if(m>=60){m=0;d++;}}
  return String(d).padStart(digits,'0')+String(m).padStart(2,'0')+String(sec).padStart(2,'0')+(Number(v)<0?neg:pos);
}
function offLLToHMS(lat,lon){return{lat:offToHMS(lat,'N','S',2),lon:offToHMS(lon,'E','W',3)};}
/** HHMMSS → decimal. Acepta 332334S, 33 23 34 S y 33°23'34"S. */
function offHMSToLL(latS,lonS){
  function one(s){
    const t=String(s||'').toUpperCase().replace(/[°º'"]/g,' ').replace(/\s+/g,' ').trim();
    const m=t.match(/^(\d{2,3})\s*(\d{2})\s*(\d{2})\s*([NSEW])?$/);
    if(!m)return NaN;
    const d=+m[1],mi=+m[2],se=+m[3],h=m[4]||'';
    if(mi>59||se>59)return NaN;
    let v=d+mi/60+se/3600;
    if(h==='S'||h==='W')v=-v;
    return v;
  }
  return{lat:one(latS),lon:one(lonS)};
}

const OFF_SCHEMAS={
  mrvac:{title:'MRVAC — MÍNIMOS DE SECTOR',key:'name',preview:true,fields:[
    {f:'name',label:'NOMBRE'},
    {f:'alt',label:'NIVEL MÍNIMO'},
    {f:'fill',label:'RELLENO (rgba)'},
    {f:'stroke',label:'BORDE (rgba)'},
    {f:'vertices',label:'COORDENADAS LAT/LON HHMMSS',type:'verts'}
  ]},
  zonas:{title:'ZONAS RESTRINGIDAS',key:'name',preview:true,fields:[
    {f:'name',label:'NOMBRE'},
    {f:'label',label:'ETIQUETA'},
    {f:'altLimit',label:'LÍMITE ALT'},
    {f:'fill',label:'RELLENO (rgba)'},
    {f:'stroke',label:'BORDE (rgba)'},
    {f:'vertices',label:'COORDENADAS x,y;x,y;…',type:'verts'}
  ]},
  sectores:{title:'SECTORES DE CONTROL',key:'name',preview:true,fields:[
    {f:'name',label:'NOMBRE'},
    {f:'fill',label:'RELLENO (rgba)'},
    {f:'stroke',label:'BORDE (rgba)'},
    {f:'vertices',label:'COORDENADAS x,y;x,y;…',type:'verts'}
  ]},
  awy:{title:'AEROVÍAS (AWY)',key:'id',fields:[
    {f:'id',label:'ID'},
    {f:'nombre',label:'NOMBRE'},
    {f:'fixes',label:'FIXES (coma)',type:'list'},
    {f:'nivel',label:'NIVEL'}
  ]},
  rwy:{title:'PISTAS (RWY)',key:'id',fields:[
    {f:'id',label:'ID'},
    {f:'largo_m',label:'LARGO (m)'},
    {f:'thr_x',label:'THR X (NM)'},
    {f:'thr_y',label:'THR Y (NM)'},
    {f:'ils',label:'ILS FREC'}
  ]},
  fixes:{title:'FIXES',key:'fix',fields:[
    {f:'fix',label:'FIX'},
    {f:'x',label:'X (NM)'},
    {f:'y',label:'Y (NM)'},
    {f:'alt',label:'ALT'},
    {f:'pron',label:'PRON'}
  ]},
  star:{title:'STARs — RUTAS DE LLEGADA',key:'id',preview:true,fields:[
    {f:'id',label:'ID (ej. SIMOK7B_17L)'},
    {f:'entry',label:'NIVEL ENTRADA (ft)'},
    {f:'wpts',label:'PUNTOS: FIX,ALT,SPDMIN,SPDMAX;…',type:'starpts'}
  ]}
};

function openOffline(){
  const k=prompt('SECCIÓN OFFLINE — INGRESE CLAVE:');
  if(k===null)return;
  if(k!==OFFLINE_KEY){alert('CLAVE INCORRECTA');return;}
  document.getElementById('offlineModal').style.display='flex';
}
function closeOfflineModal(){document.getElementById('offlineModal').style.display='none';}

function openOfflineEditor(section){
  const sch=OFF_SCHEMAS[section];
  if(!sch)return;
  _offSection=section;
  document.getElementById('offEditTitle').textContent='▸ OFFLINE — '+sch.title;
  document.getElementById('offEditModal').style.width=section==='mrvac'?'min(1180px,97vw)':'';
  _offLoad(section,()=>{
    _offRender();
    document.getElementById('offEditModal').style.display='flex';
  });
}
function closeOffEditModal(){document.getElementById('offEditModal').style.display='none';}

function _offLoad(section,cb){
  // Cargar datos_offline.json (asíncrono con timeout 3s); si no existe o
  // falta la sección, usar datos integrados. Nunca congela la app.
  let done=false;
  function finish(fromJson){
    if(done)return;done=true;
    if(fromJson&&Array.isArray(fromJson[section])&&fromJson[section].length){
      _offData=fromJson[section];
    }else{
      // Sección ausente o vacía → partir de los datos integrados
      _offData=_offFromBuiltins(section);
    }
    if(cb)cb();
  }
  try{
    const ctrl=new AbortController();
    const tid=setTimeout(()=>{try{ctrl.abort();}catch(e){}},3000);
    fetch('datos_offline.json',{signal:ctrl.signal,cache:'no-store'})
      .then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
      .then(d=>{clearTimeout(tid);finish(d);})
      .catch(e=>{clearTimeout(tid);finish(null);});
  }catch(e){finish(null);}
}
function _offFromBuiltins(section){
  if(section==='mrvac')return Object.values(SECTOR_MIN).map(z=>({name:z.name,alt:z.alt||'',altEdited:!!z.altEdited,fill:z.fill||'',stroke:z.stroke||'',vertices:z.vertices.map(v=>[+v.x.toFixed(3),+v.y.toFixed(3)])}));
  if(section==='zonas')return Object.values(RESTRICTED).map(z=>({name:z.name,label:z.label||'',altLimit:z.altLimit||'',fill:z.fill||'',stroke:z.stroke||'',vertices:z.vertices.map(v=>[+v.x.toFixed(3),+v.y.toFixed(3)])}));
  if(section==='sectores')return Object.values(SECTORES).map(z=>({name:z.name,fill:z.fill||'',stroke:z.stroke||'',vertices:z.vertices.map(v=>[+v.x.toFixed(3),+v.y.toFixed(3)])}));
  if(section==='fixes')return Object.keys(WPT).map(k=>({fix:k,x:+WPT[k].x.toFixed(3),y:+WPT[k].y.toFixed(3),alt:WPT[k].alt||0,pron:FIX_PRON[k]||''}));
  if(section==='awy')return Object.values(AWY).map(a=>({id:a.id,nombre:a.nombre||'',fixes:(a.fixes||[]).join(','),nivel:a.nivel||''}));
  if(section==='rwy')return Object.values(RWY).map(r=>({id:r.id,largo_m:r.largo_m||0,thr_x:r.thr_x||0,thr_y:r.thr_y||0,ils:r.ils||''}));
  if(section==='star')return Object.keys(STARS).map(k=>({
    id:k,
    entry:STAR_ENTRY_ALT[k]||0,
    wpts:(STARS[k]||[]).map(w=>{
      const nm=_wptNameByPos(w);
      return{fix:nm||(w.x+','+w.y),alt:w.alt||0,spdMin:w.spdMin||0,spdMax:w.spdMax||0};
    })
  }));
  return [];
}
function _wptNameByPos(w){
  for(const[k,v]of Object.entries(WPT)){
    if(Math.abs(v.x-w.x)<0.001&&Math.abs(v.y-w.y)<0.001)return k;
  }
  return null;
}
function _offRender(){
  const sch=OFF_SCHEMAS[_offSection];
  const list=document.getElementById('offEditList');
  const arr=_offData||[];
  if(_offSection==='mrvac'){_offRenderMrvac();return;}
  if(!arr.length){list.innerHTML='<div class="fr-empty">Sin entradas — usa ＋ AGREGAR</div>';}
  else{list.innerHTML=arr.map((it,i)=>_offCard(it,i,sch)).join('');}
  list.insertAdjacentHTML('beforeend','<div style="text-align:center;margin-top:10px">'+
    '<button class="fr-btn" onclick="offAdd()">＋ AGREGAR</button> '+
    '<button class="fr-btn save" onclick="offSave()">'+(_offSection==='mrvac'?'💾 GUARDAR EN ARCHIVO PRINCIPAL':'💾 GUARDAR datos_offline.json')+'</button></div>');
  // Vista previa gráfica del polígono (secciones con preview:true)
  if(sch.preview){
    list.querySelectorAll('canvas.off-prev').forEach(cv=>{
      const it=_offData[parseInt(cv.dataset.i)];
      if(it)_offPreview(cv,it);
    });
  }
}
/** Editor MRVAC: un solo sector, gráfico grande y coordenadas HHMMSS. */
function _offRenderMrvac(){
  const list=document.getElementById('offEditList');
  const arr=_offData||[];
  if(!arr.length){
    list.innerHTML='<div class="fr-empty">Sin sectores — usa ＋ AGREGAR SECTOR</div>'+
      '<div style="text-align:center;margin-top:10px"><button class="fr-btn" onclick="offAdd()">＋ AGREGAR SECTOR</button> '+
      '<button class="fr-btn save" onclick="offSave()">💾 GUARDAR EN ARCHIVO PRINCIPAL</button></div>';
    return;
  }
  if(_mrvacSel<0||_mrvacSel>=arr.length)_mrvacSel=0;
  const opts=arr.map((it,i)=>'<option value="'+i+'"'+(i===_mrvacSel?' selected':'')+'>'+_escAttr(it.name||('SECTOR '+(i+1)))+'</option>').join('');
  const it=arr[_mrvacSel];
  list.innerHTML=
    '<div class="fr-row mrvac-pick"><label>SECTOR A EDITAR</label>'+
      '<select id="mrvacSectorSel" onchange="offMrvacSelect(this.value)">'+opts+'</select></div>'+
    _offMrvacFields(it,_mrvacSel)+
    '<div class="mrvac-work"><div class="mrvac-canvas-wrap"><canvas id="mrvacBig" width="520" height="420"></canvas></div>'+
      '<div class="mrvac-coords">'+_offMrvacCoordTable(it,_mrvacSel)+'</div></div>'+
    '<div style="text-align:center;margin-top:10px"><button class="fr-btn" onclick="offAdd()">＋ AGREGAR SECTOR</button> '+
      '<button class="fr-btn save" onclick="offSave()">💾 GUARDAR EN ARCHIVO PRINCIPAL</button></div>';
  const cv=document.getElementById('mrvacBig');if(cv)_offMrvacDraw(cv,it);
}
function _offMrvacFields(it,i){
  const inp=(f,label,val)=>'<div class="fr-row"><label>'+label+'</label><input type="text" value="'+_escAttr(val==null?'':val)+'" data-i="'+i+'" data-f="'+f+'" onchange="offEdit(this)"></div>';
  return '<div class="fr-card"><h4>MRVAC <span class="fr-id">'+_escAttr(it.name||'')+'</span></h4>'+
    inp('name','NOMBRE',it.name)+inp('alt','NIVEL MÍNIMO',it.alt)+
    inp('fill','RELLENO (rgba)',it.fill)+inp('stroke','BORDE (rgba)',it.stroke)+
    '<div class="fr-row"><button class="fr-btn" style="color:#ff4060;border-color:rgba(255,64,96,.35)" onclick="offDel('+i+')">✕ ELIMINAR SECTOR</button></div></div>';
}
function _offMrvacCoordTable(it,i){
  const vs=it.vertices||[];
  const rows=vs.map((p,r)=>{
    const ll=offXYToLL(p[0],p[1]),h=offLLToHMS(ll.lat,ll.lon);
    const inp=(f,v,t)=>'<input type="text" value="'+_escAttr(v)+'" data-i="'+i+'" data-r="'+r+'" data-f="'+f+'" onchange="offMrvacVertEdit(this)" title="'+t+'">';
    return '<tr><td class="mrvac-n">'+(r+1)+'</td>'+
      '<td>'+inp('latH',h.lat,'LAT HHMMSS, ej. 332334S')+'</td>'+
      '<td>'+inp('lonH',h.lon,'LON HHMMSS, ej. 0704706W')+'</td>'+
      '<td style="width:30px"><button class="fr-btn" style="color:#ff4060;border-color:rgba(255,64,96,.35)" onclick="offMrvacVertDel('+r+')">✕</button></td></tr>';
  }).join('');
  return '<div class="mrvac-coord-head">COORDENADAS · HHMMSS</div>'+
    '<div class="off-vt-note">Solo LAT/LON en HHMMSS (grados/minutos/segundos + hemisferio). La conversión interna a NM del ARP SCEL es automática.</div>'+
    '<table class="mrvac-ct"><thead><tr><th>#</th><th>LAT</th><th>LON</th><th></th></tr></thead><tbody>'+rows+'</tbody></table>'+
    '<button class="fr-btn" onclick="offMrvacVertAdd()">＋ VÉRTICE</button>';
}
function _offMrvacDraw(cv,it){
  const ctx=cv.getContext('2d'),W=cv.width,H=cv.height;
  ctx.clearRect(0,0,W,H);
  ctx.fillStyle='rgba(4,12,22,.75)';ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='rgba(240,192,64,.07)';ctx.lineWidth=1;
  for(let x=40;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=40;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  ctx.fillStyle='#8a6a20';ctx.font='11px monospace';
  ctx.fillText(String(it.name||'SECTOR')+'  ·  '+(it.alt||'SIN MÍNIMO'),12,18);
  const vs=it.vertices||[];
  if(!vs.length){ctx.fillStyle='#2a6080';ctx.font='12px monospace';ctx.fillText('sin vértices — pulsa ＋ VÉRTICE',12,H/2);return;}
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  vs.forEach(v=>{minX=Math.min(minX,v[0]);maxX=Math.max(maxX,v[0]);minY=Math.min(minY,v[1]);maxY=Math.max(maxY,v[1]);});
  const padL=54,padR=28,padT=34,padB=34;
  const spanX=(maxX-minX)||1,spanY=(maxY-minY)||1;
  const scale=Math.min((W-padL-padR)/spanX,(H-padT-padB)/spanY);
  const ox=padL+((W-padL-padR)-spanX*scale)/2,oy=padT+((H-padT-padB)-spanY*scale)/2;
  const px=v=>ox+(v[0]-minX)*scale,py=v=>H-oy-(v[1]-minY)*scale;
  ctx.beginPath();
  vs.forEach((v,i)=>{const X=px(v),Y=py(v);if(i===0)ctx.moveTo(X,Y);else ctx.lineTo(X,Y);});
  ctx.closePath();
  ctx.fillStyle=it.fill||'rgba(0,180,90,.10)';ctx.fill();
  ctx.strokeStyle=it.stroke||'rgba(0,200,100,.65)';ctx.lineWidth=2;ctx.stroke();
  vs.forEach((v,i)=>{
    const X=px(v),Y=py(v);
    ctx.beginPath();ctx.arc(X,Y,4,0,Math.PI*2);ctx.fillStyle='#f0c040';ctx.fill();
    ctx.strokeStyle='#02090f';ctx.lineWidth=1;ctx.stroke();
    const label=String(i+1);
    ctx.font='bold 13px monospace';ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.9)';
    ctx.strokeText(label,X-22,Y+4);ctx.fillStyle='#ffe08a';ctx.fillText(label,X-22,Y+4);
  });
}
function offMrvacSelect(v){
  const i=parseInt(v,10);
  if(Number.isFinite(i)){_mrvacSel=i;_offRender();}
}
function offMrvacVertEdit(inp){
  const i=parseInt(inp.dataset.i,10),r=parseInt(inp.dataset.r,10),f=inp.dataset.f;
  const it=_offData[i];if(!it||!it.vertices||!it.vertices[r])return;
  if(f!=='latH'&&f!=='lonH')return;
  const p=it.vertices[r];
  const ll0=offXYToLL(p[0],p[1]),cur=offLLToHMS(ll0.lat,ll0.lon);
  const parsed=offHMSToLL(f==='latH'?inp.value:cur.lat,f==='lonH'?inp.value:cur.lon);
  if(!Number.isFinite(parsed.lat)||!Number.isFinite(parsed.lon)){_offStatus('HHMMSS inválido — usa 332334S / 0704706W',true);return;}
  const xy=offLLToXY(parsed.lat,parsed.lon);p[0]=xy.x;p[1]=xy.y;
  const tr=inp.closest('tr');
  const ll=offXYToLL(p[0],p[1]),h=offLLToHMS(ll.lat,ll.lon);
  const set=(k,val)=>{const el=tr.querySelector('input[data-f="'+k+'"]');if(el)el.value=val;};
  set('latH',h.lat);set('lonH',h.lon);
  const cv=document.getElementById('mrvacBig');if(cv)_offMrvacDraw(cv,it);
}
function offMrvacVertAdd(){
  const it=_offData[_mrvacSel];if(!it)return;
  const vs=it.vertices||(it.vertices=[]),last=vs[vs.length-1]||[0,0];
  vs.push([last[0],last[1]]);_offRender();
}
function offMrvacVertDel(r){
  const it=_offData[_mrvacSel];if(!it||!it.vertices)return;
  it.vertices.splice(r,1);_offRender();
}
function _offCard(it,i,sch){
  const rows=sch.fields.map(f=>{
    if(_offSection==='mrvac'&&f.f==='vertices')return _offVertTable(it,i);
    let v=it[f.f];
    if(f.type==='verts')v=(v||[]).map(p=>p.join(',')).join(';');
    if(f.type==='list')v=(v||[]).join(',');
    if(f.type==='starpts')v=(v||[]).map(p=>[p.fix,p.alt||0,p.spdMin||0,p.spdMax||0].join(',')).join(';');
    return '<div class="fr-row"><label>'+f.label+'</label><input type="text" value="'+_escAttr(v==null?'':v)+'" data-i="'+i+'" data-f="'+f.f+'" onchange="offEdit(this)"></div>';
  }).join('');
  const prev=sch.preview?'<div class="fr-row"><label>VISTA PREVIA</label><canvas class="off-prev" data-i="'+i+'" width="150" height="110" style="border:1px solid rgba(240,192,64,.2);border-radius:3px;background:rgba(4,12,22,.6)"></canvas></div>':'';
  return '<div class="fr-card"><h4>'+sch.title.split(' — ')[0]+' <span class="fr-id">'+(it[sch.key]||'')+'</span></h4>'+rows+prev+
    '<div class="fr-row"><button class="fr-btn" style="color:#ff4060;border-color:rgba(255,64,96,.35)" onclick="offDel('+i+')">✕ ELIMINAR</button></div></div>';
}
function _offPreview(cv,it){
  const ctx=cv.getContext('2d');
  const W=cv.width,H=cv.height;
  ctx.clearRect(0,0,W,H);
  // Ruta (STAR): polilínea a través de los puntos
  if(it.wpts){
    const pts=it.wpts.map(p=>{
      if(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(p.fix)){
        const xy=p.fix.split(',').map(Number);return{x:xy[0],y:xy[1]};
      }
      const w=WPT[p.fix];return w?{x:w.x,y:w.y}:null;
    }).filter(Boolean);
    if(!pts.length){ctx.fillStyle='#2a6080';ctx.font='8px monospace';ctx.fillText('sin puntos',8,55);return;}
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    pts.forEach(v=>{minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y);});
    const pad=10;
    const spanX=(maxX-minX)||1,spanY=(maxY-minY)||1;
    const scale=Math.min((W-2*pad)/spanX,(H-2*pad)/spanY);
    ctx.beginPath();
    pts.forEach((v,i)=>{
      const px=pad+(v.x-minX)*scale,py=H-pad-(v.y-minY)*scale;
      if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    });
    ctx.strokeStyle='rgba(240,192,64,.8)';ctx.lineWidth=1.2;ctx.stroke();
    ctx.fillStyle='#f0c040';ctx.font='7px monospace';
    pts.forEach((v,i)=>{
      const px=pad+(v.x-minX)*scale,py=H-pad-(v.y-minY)*scale;
      ctx.beginPath();ctx.arc(px,py,2,0,Math.PI*2);ctx.fill();
      ctx.fillText(String(i+1),px+3,py-3);
    });
    return;
  }
  // Polígono (MRVAC/ZONAS)
  const verts=it.vertices||[];
  if(!verts.length){ctx.fillStyle='#2a6080';ctx.font='8px monospace';ctx.fillText('sin coordenadas',8,55);return;}
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  verts.forEach(v=>{minX=Math.min(minX,v[0]);maxX=Math.max(maxX,v[0]);minY=Math.min(minY,v[1]);maxY=Math.max(maxY,v[1]);});
  const pad=10;
  const spanX=(maxX-minX)||1,spanY=(maxY-minY)||1;
  const scale=Math.min((W-2*pad)/spanX,(H-2*pad)/spanY);
  ctx.beginPath();
  verts.forEach((v,i)=>{
    const px=pad+(v[0]-minX)*scale,py=H-pad-(v[1]-minY)*scale;
    if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  });
  ctx.closePath();
  ctx.fillStyle=it.fill||'rgba(0,180,90,.15)';ctx.fill();
  ctx.strokeStyle=it.stroke||'rgba(0,200,100,.6)';ctx.lineWidth=1;ctx.stroke();
  // vértices numerados
  ctx.fillStyle='#f0c040';ctx.font='7px monospace';
  verts.forEach((v,i)=>{
    const px=pad+(v[0]-minX)*scale,py=H-pad-(v[1]-minY)*scale;
    ctx.fillText(String(i+1),px+2,py-2);
  });
}
function offEdit(inp){
  const i=parseInt(inp.dataset.i),f=inp.dataset.f;
  const it=_offData[i];if(!it)return;
  const fd=OFF_SCHEMAS[_offSection].fields.find(x=>x.f===f);
  if(fd&&fd.type==='verts')it[f]=inp.value.split(';').map(p=>p.split(',').map(Number)).filter(p=>p.length===2&&p.every(n=>Number.isFinite(n)));
  else if(fd&&fd.type==='list')it[f]=inp.value.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
  else if(fd&&fd.type==='starpts')it[f]=inp.value.split(';').map(p=>{
    const c=p.split(',').map(s=>s.trim());
    if(c.length<1||!c[0])return null;
    return{fix:c[0].toUpperCase(),alt:parseInt(c[1])||0,spdMin:parseInt(c[2])||0,spdMax:parseInt(c[3])||0};
  }).filter(Boolean);
  else it[f]=inp.value;
  if(_offSection==='mrvac'&&f==='alt')it.altEdited=true;
  // refrescar vista previa si la sección la tiene
  if(_offSection==='mrvac'){
    const cv=document.getElementById('mrvacBig');if(cv)_offMrvacDraw(cv,it);
    if(f==='name'){
      const opt=document.querySelector('#mrvacSectorSel option[value="'+i+'"]');
      if(opt)opt.textContent=it.name||('SECTOR '+(i+1));
    }
  }else if(OFF_SCHEMAS[_offSection].preview){
    const cv=document.querySelector('canvas.off-prev[data-i="'+i+'"]');
    if(cv)_offPreview(cv,it);
  }
}
function offAdd(){
  const sch=OFF_SCHEMAS[_offSection];
  if(_offSection==='mrvac'){
    const def='NUEVO'+( _offData.length+1);
    const name=prompt('NOMBRE DEL NUEVO SECTOR MRVAC:',def);
    if(name===null)return;
    const it={name:String(name).trim().toUpperCase()||def,alt:'',altEdited:false,
      fill:'rgba(0,180,90,.02)',stroke:'rgba(0,200,100,.35)',vertices:[]};
    _offData.push(it);_mrvacSel=_offData.length-1;_offRender();return;
  }
  const it={};sch.fields.forEach(f=>{it[f.f]=f.type==='verts'?[]:(f.type==='list'?[]:(f.type==='starpts'?[]:''));});
  _offData.push(it);_offRender();
}
function offDel(i){
  _offData.splice(i,1);
  if(_offSection==='mrvac'){
    if(_mrvacSel>=_offData.length)_mrvacSel=_offData.length-1;
    if(_mrvacSel<0)_mrvacSel=0;
  }
  _offRender();
}
function _offStatus(msg,isErr){
  const st=document.getElementById('offEditStatus');
  st.textContent=msg;st.className='fr-status'+(isErr?' err':'');st.style.display='block';
}
function _offFullData(cb){
  const full={mrvac:[],zonas:[],sectores:[],awy:[],rwy:[],fixes:[],star:[]};
  let exists=false;
  function finish(){
    if(!exists){
      // Primer guardado: capturar TODAS las secciones desde los datos integrados
      full.mrvac=_offFromBuiltins('mrvac');
      full.zonas=_offFromBuiltins('zonas');
      full.sectores=_offFromBuiltins('sectores');
      full.awy=_offFromBuiltins('awy');
      full.rwy=_offFromBuiltins('rwy');
      full.fixes=_offFromBuiltins('fixes');
      full.star=_offFromBuiltins('star');
    }
    full[_offSection]=_offData;
    cb(full);
  }
  // Carga asíncrona con timeout (3s): nunca congela la app
  try{
    const ctrl=new AbortController();
    const tid=setTimeout(()=>{try{ctrl.abort();}catch(e){}},3000);
    fetch('datos_offline.json',{signal:ctrl.signal,cache:'no-store'})
      .then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
      .then(d=>{clearTimeout(tid);exists=true;
        full.mrvac=d.mrvac||[];full.zonas=d.zonas||[];full.sectores=d.sectores||[];full.awy=d.awy||[];full.rwy=d.rwy||[];full.fixes=d.fixes||[];full.star=d.star||[];
        finish();})
      .catch(e=>{clearTimeout(tid);finish();});
  }catch(e){finish();}
}
function offSave(){
  _offFullData(full=>{
    const total=full.mrvac.length+full.zonas.length+full.sectores.length+full.awy.length+full.rwy.length+full.fixes.length+full.star.length;
    fetch('/save/datos_offline',{
      method:'POST',
      headers:{'Content-Type':'application/json; charset=utf-8'},
      body:JSON.stringify(full)
    }).then(r=>r.json()).then(res=>{
      if(res.ok){
        sysLog('OFFLINE guardado → datos_offline.json');
        if(_offSection==='mrvac'){
          _offStatus('💾 Guardado datos_offline.json ('+total+' entradas). Grabando SECTOR_MIN en el archivo principal…');
          return offSaveMain();
        }
        _offStatus('💾 Guardado: '+res.archivo+' ('+total+' entradas). Recarga la página para aplicar.');
      }else{
        _offStatus('✗ Error: '+(res.error||'desconocido'),true);
      }
    }).catch(e=>{
      // Sin servidor (file://): descargar el JSON para reemplazar el archivo manualmente
      try{
        const blob=new Blob([JSON.stringify(full,null,2)],{type:'application/json'});
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);
        a.download='datos_offline.json';
        document.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),1500);
        _offStatus('💾 Sin servidor: se descargó datos_offline.json — reemplaza el archivo original con este y recarga la página.',false);
        sysLog('OFFLINE: sin servidor — JSON descargado para reemplazo manual');
      }catch(e2){
        _offStatus('✗ Error de red: '+e.message,true);
      }
    });
  });
}

/** Graba el bloque SECTOR_MIN editado dentro de SCEL_ATC_Radar.html. */
function offSaveMain(){
  if(_offSection!=='mrvac')return Promise.resolve();
  return fetch('/save/mrvac_html',{
    method:'POST',
    headers:{'Content-Type':'application/json; charset=utf-8'},
    body:JSON.stringify({mrvac:_offData})
  }).then(r=>r.json()).then(res=>{
    if(res.ok){
      _offStatus('💾 Guardado: datos_offline.json + '+res.archivo+' ('+res.sectores+' sectores MRVAC). Recarga la página para aplicar.');
      sysLog('OFFLINE MRVAC → SECTOR_MIN grabado en SCEL_ATC_Radar.html');
    }else{
      _offStatus('✗ Error al grabar el HTML principal: '+(res.error||'desconocido'),true);
    }
  }).catch(e=>{
    _offStatus('💾 JSON guardado. Para grabar en el HTML principal inicia el servidor local (servir.bat).',false);
    sysLog('OFFLINE MRVAC: sin servidor — HTML principal no actualizado');
  });
}

// ════════════════════════════════════════════════════
//  FLIGHTS MODAL — Crear vuelos de simulación
// ════════════════════════════════════════════════════
const _FLIGHT_FIELD_IDS=['ffHora','ffCallsign','ffTipo','ffStar','ffFlAct','ffFlCcl','ffFlReq','ffIdioma'];
function _fillStarDatalist(){
  const dl=document.getElementById('starList');
  if(!dl)return;
  dl.innerHTML='';
  Object.keys(STARS).forEach(k=>{
    const base=k.replace(/_(?:17L|17R)$/,'');
    const o=document.createElement('option');
    o.value=base;
    o.label=k;
    dl.appendChild(o);
  });
}
function openFlightsModal(){
  document.getElementById('flightsModal').style.display='block';
  document.getElementById('fmResult').textContent='';
  _fillStarDatalist();
  const f=document.getElementById('ffHora');
  // Sugerir la hora ACTUAL del reloj simulado (editable; no toca el reloj)
  if(f){if(!f.value)f.value=getCurrentTimeHHMM();f.focus();}
  // Estado del planificador: programados vs. ya creados
  const fmc=document.getElementById('fmCount');
  if(fmc)fmc.textContent=scenarioState?(scenarioState.spawned+'/'+scenarioState.total+' programados · reloj '+getCurrentTimeHHMM()):'Sin vuelos programados · reloj '+getCurrentTimeHHMM();
}
function closeFlightsModal(){
  document.getElementById('flightsModal').style.display='none';
}
function _planEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function _planFixRoute(route){return (route||[]).map(w=>w&&w.name||w&&w.rwy||'').filter(Boolean).join(' → ');}
function _planSid(key){return String(key||'').replace(/_17[LR]$/,'');}
function _planRows(){
  const rows=[];const seen=new Set();
  const scheduled=scenarioState&&scenarioState.flights||[];
  scheduled.forEach(f=>{
    const dep=!!SIDS[f.starKey],route=_planFixRoute(f.routeWpts||[]),sid=_planSid(f.starKey);
    rows.push({id:f.callsign,ssr:'—',type:f.tipo||'—',spd:f.spd||'—',origin:dep?'SCEL':(route.split(' → ')[0]||'—'),dest:dep?(route.split(' → ').pop()||'—'):'SCEL',time:f.time||'—',route,sid,status:f.spawned?'ACTIVO':'PROGRAMADO'});seen.add(f.callsign);
  });
  aircraft.filter(a=>a&&!a.landed&&a.role==='dep'&&!seen.has(a.id)).forEach(a=>{
    const route=_planFixRoute(a.route||[]);rows.push({id:a.id,ssr:a.ssr||'—',type:a.acType||'—',spd:Math.round(a.ias||a.spd||0),origin:'SCEL',dest:route.split(' → ').pop()||'—',time:a.entryTime||getCurrentTimeHHMM(),route,sid:_planSid(a.starName),status:'EN RADAR'});
  });
  return rows;
}
function _planMarkup(){
  const rows=_planRows();
  if(!rows.length)return '<div class="plan-empty">No hay vuelos programados ni salidas activas.</div>';
  let h='<div class="plan-row head"><div>ID / SSR<br>TIPO·VEL</div><div>ORG→DST</div><div>HORA</div><div>RUTA</div><div>SID / ESTADO</div></div>';
  rows.forEach(r=>{h+='<div class="plan-row"><div class="plan-main"><b>'+_planEsc(r.id)+'</b> '+_planEsc(r.ssr)+'<div class="plan-sub">'+_planEsc(r.type)+' · '+_planEsc(r.spd)+'kt</div></div><div>'+_planEsc(r.origin)+'→'+_planEsc(r.dest)+'</div><div class="plan-time">'+_planEsc(r.time)+'</div><div class="plan-route" title="'+_planEsc(r.route)+'">'+_planEsc(r.route)+'</div><div>'+_planEsc(r.sid)+'<div class="plan-status">'+_planEsc(r.status)+'</div></div></div>';});
  return h;
}
function openPlanPopup(){const p=document.getElementById('planPopup');if(!p)return;p.style.display='block';renderPlanPopup();}
function closePlanPopup(){const p=document.getElementById('planPopup');if(p)p.style.display='none';}
function renderPlanPopup(){const l=document.getElementById('planList');if(l)l.innerHTML=_planMarkup();}
function togglePlanCollapse(){
  const p=document.getElementById('planPopup'); if(!p)return;
  const c=p.classList.toggle('collapsed');
  const b=document.getElementById('planCollapseBtn'); if(b)b.textContent=c?'▸':'▾';
}
function openPlanSecondary(){
  const w=window.open('','SCEL_PLAN','width=1100,height=700,resizable=yes,scrollbars=yes');
  if(!w)return;
  w.document.open();w.document.write('<!doctype html><html><head><title>SCEL PLANIFICACION</title><style>body{margin:0;background:#06101a;color:#c6dce7;font:12px Segoe UI,Arial}h3{margin:0;padding:12px;background:#12324a;color:#bfeeff;letter-spacing:2px}table{width:100%;border-collapse:collapse}th,td{padding:8px;border-bottom:1px solid #234458;text-align:left}th{color:#67c8e8;background:#0d2435}td:nth-child(3){color:#f0d36b;font-weight:bold}</style></head><body><h3>SCEL — PLANIFICACION DE VUELOS</h3><table><thead><tr><th>IDENTIFICACION / SSR / TIPO / VELOCIDAD</th><th>PROCEDENCIA → DESTINO</th><th>HORA PREVISTA</th><th>RUTA</th><th>SID / ESTADO</th></tr></thead><tbody>');
  _planRows().forEach(r=>w.document.write('<tr><td>'+_planEsc(r.id)+' / '+_planEsc(r.ssr)+'<br>'+_planEsc(r.type)+' · '+_planEsc(r.spd)+' kt</td><td>'+_planEsc(r.origin)+' → '+_planEsc(r.dest)+'</td><td>'+_planEsc(r.time)+'</td><td>'+_planEsc(r.route)+'</td><td>'+_planEsc(r.sid)+'<br>'+_planEsc(r.status)+'</td></tr>'));
  w.document.write('</tbody></table></body></html>');w.document.close();
}
(function(){const p=document.getElementById('planPopup'),h=document.getElementById('planHdr');if(!p||!h)return;let drag=false,ox=0,oy=0;h.addEventListener('mousedown',e=>{if(e.target&&e.target.tagName==='BUTTON')return;drag=true;ox=e.clientX-p.offsetLeft;oy=e.clientY-p.offsetTop;e.preventDefault();});document.addEventListener('mousemove',e=>{if(!drag)return;p.style.left=Math.max(4,Math.min(window.innerWidth-p.offsetWidth-4,e.clientX-ox))+'px';p.style.top=Math.max(4,Math.min(window.innerHeight-p.offsetHeight-4,e.clientY-oy))+'px';});document.addEventListener('mouseup',()=>{drag=false;});})();
function clearFlightFields(){
  _FLIGHT_FIELD_IDS.forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  document.getElementById('fmResult').textContent='';
  const f=document.getElementById('ffHora');
  if(f)f.focus();
}
// Listen for input changes + keyboard
document.addEventListener('DOMContentLoaded',function(){
  // Cargar voces TTS al iniciar (proactivo — evita que el primer readback salga en inglés)
  if(window.speechSynthesis){
    _refreshVoices();
    _findTTSVoice('latam');
  }
  const ttsInput=document.getElementById('ttsSpeedInput');
  if(ttsInput)ttsInput.value=String(ttsSpeedPct);
  const ttsLab=document.getElementById('ttsSpeedPctLabel');
  if(ttsLab)ttsLab.textContent=String(ttsSpeedPct)+'%';
  // Flight fields: Enter (or Ctrl+Enter) creates; Escape closes modal
  _FLIGHT_FIELD_IDS.forEach(id=>{
    const el=document.getElementById(id);
    if(!el)return;
    el.addEventListener('keydown',function(e){
      if(e.key==='Enter'){e.preventDefault();addFlightFromFields();}
      if(e.key==='Escape'){closeFlightsModal();}
    });
  });
  // Escape closes modal
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){
      const m=document.getElementById('flightsModal');
      if(m&&m.style.display==='block')closeFlightsModal();
      const sp=document.getElementById('starPickModal');
      if(sp&&sp.style.display==='block')closeStarPicker();
    }
  });
});

/** Parse a single flight line: HORA,CALLSIGN,TIPO,STAR,FL_ACT,FL_CCL,FL_REQ */
function parseFlightLine(line){
  const parts=line.split(',').map(s=>s.trim());
  if(parts.length<5)return{error:'Se requieren al menos 5 campos (HORA,CALLSIGN,TIPO,STAR,FL_ACT)'};
  const[hora,callsign,tipo,starRaw,flAct,flCcl,flReq,idioma]=parts;
  if(!callsign)return{error:'CALLSIGN vacío'};
  if(!tipo)return{error:'TIPO vacío'};
  if(!starRaw)return{error:'STAR vacía'};

  // Validar y normalizar la HORA (formato estricto HH:MM — evita horas "raras")
  if(!/^\d{1,2}:\d{2}$/.test(hora||''))return{error:'HORA inválida "'+(hora||'')+'" — formato HH:MM (ej: 14:00)'};
  const _hm=hora.split(':'),_hh=parseInt(_hm[0],10),_mm=parseInt(_hm[1],10);
  if(_hh>23||_mm>59)return{error:'HORA fuera de rango ('+hora+') — usa 00:00 a 23:59'};
  const horaOK=String(_hh).padStart(2,'0')+':'+String(_mm).padStart(2,'0');

  // Find STAR in STARS dictionary — user may provide partial name
  const starKey=findStarKey(starRaw);
  if(!starKey)return{error:'STAR "'+starRaw+'" no encontrada. Disponibles: '+Object.keys(STARS).join(', ')};
  const routeWpts=STARS[starKey];
  if(!routeWpts||!routeWpts.length)return{error:'STAR "'+starKey+'" sin waypoints'};

  // Parse flight levels → feet
  const alt=parseFL(flAct);
  const ccl=parseFL(flCcl)||alt;
  const req=parseFL(flReq)||ccl;

  return{hora:horaOK,callsign:callsign.toUpperCase(),tipo:tipo.toUpperCase(),starKey,routeWpts,alt,ccl,req,
         lang:_normSpeechLang(idioma)};
}

/** Find a STAR key by partial match. E.g. 'EROLO8A' → 'EROLO8A_17L' */
function findStarKey(raw){
  const u=raw.toUpperCase().replace(/[_ ]/g,'');
  // Exact match (with or without _17L)
  for(const k of Object.keys(STARS)){
    if(k.toUpperCase().replace(/[_ ]/g,'')===u)return k;
    if(k.toUpperCase()===u)return k;
  }
  // EROLO2D existe solo para 17R (via RT17R): una referencia heredada tipo
  // EROLO2D_17L se resuelve a EROLO2D_17R sin reintroducir ninguna ruta a 17L.
  if(u.indexOf('EROLO2D')===0&&STARS['EROLO2D_17R'])return 'EROLO2D_17R';
  // Partial match — start of key
  for(const k of Object.keys(STARS)){
    if(k.toUpperCase().startsWith(u))return k;
  }
  // Contains match
  for(const k of Object.keys(STARS)){
    if(k.toUpperCase().includes(u))return k;
  }
  return null;
}

/** Idioma del vuelo: ""=(auto por callsign) · "es" · "en" */
function _normSpeechLang(v){
  const t=String(v==null?'':v).trim().toUpperCase();
  if(!t||t==='AUTO'||t==='-')return '';
  if(/^(ES|ESP|SPA|CAST|ESPANOL|ESPAÑOL|SPANISH)$/.test(t))return 'es';
  if(/^(EN|ENG|ING|INGLES|INGLÉS|ENGLISH)$/.test(t))return 'en';
  return '';
}
/** Etiqueta para el mensaje de creación del vuelo */
function _langTag(lang){return lang==='es'?' · IDIOMA ES':lang==='en'?' · IDIOMA EN':'';}
/** Parse FL notation: 'F300'/'FL150'/'300' → 30000/15000/30000, '10000' → 10000 */
function parseFL(s){
  if(!s)return 0;
  s=s.toUpperCase().trim();
  if(s.startsWith('FL'))s=s.slice(2);        // 'FL150' → '150' (antes NaN)
  else if(s.startsWith('F'))s=s.slice(1);    // 'F300'  → '300'
  const n=parseInt(s);
  if(isNaN(n))return 0;
  if(n<1000)return n*100; // FL format
  return n; // already feet
}

/** Create a flight from the labeled field inputs */
function addFlightFromFields(){
  const result=document.getElementById('fmResult');
  const v=id=>{const el=document.getElementById(id);return el?el.value.trim():'';};
  const hora=v('ffHora'),callsign=v('ffCallsign'),tipo=v('ffTipo'),star=v('ffStar'),
        flAct=v('ffFlAct'),flCcl=v('ffFlCcl'),flReq=v('ffFlReq'),idioma=v('ffIdioma');

  // Validate required fields
  if(!hora||!callsign||!tipo||!star){
    result.innerHTML='<span class="err">Completa HORA, CALLSIGN, TIPO y STAR</span>';
    return;
  }

  // Reuse the line parser (HORA,CALLSIGN,TIPO,STAR,FL_ACT,FL_CCL,FL_REQ)
  const line=[hora,callsign,tipo,star,flAct,flCcl,flReq,idioma].join(',');
  const parsed=parseFlightLine(line);
  if(parsed.error){
    result.innerHTML='<span class="err">'+parsed.error+'</span>';
    return;
  }

  // Programar el vuelo a su HORA contra el reloj SIMULADO (por defecto 12:00:00;
  // la hora del PC no interviene y CREAR UN VUELO NO MOVERÁ el reloj). Si la HORA
  // ya pasó en el reloj simulado, el vuelo aparece de inmediato; si es futura,
  // aparece cuando el reloj (corriendo) alcance esa hora.
  const sched={
    time:parsed.hora,   // HORA normalizada HH:MM por el parser
    callsign:parsed.callsign,
    tipo:parsed.tipo,
    starKey:parsed.starKey,
    routeWpts:parsed.routeWpts,
    alt:parsed.alt,
    ccl:parsed.ccl,
    req:parsed.req,
    lang:parsed.lang,
    spd:250,
    spawned:false
  };
  if(!scenarioState){
    scenarioState={name:'Manual',flights:[],spawned:0,total:0};
  }
  scenarioState.flights.push(sched);
  scenarioState.total=scenarioState.flights.length;
  updateScenarioBar();
  tickScenario();   // spawnea ya si la HORA <= reloj simulado

  // Update display
  document.getElementById('tb-count').textContent=aircraft.filter(x=>!x.landed).length;
  forceRedraw();

  // Resultado: creado (hora ya alcanzada) o programado (hora futura)
  clearFlightFields();
  const _langSel=document.getElementById('ffIdioma');if(_langSel)_langSel.value=idioma;
  const fmc=document.getElementById('fmCount');
  if(fmc)fmc.textContent=scenarioState.spawned+'/'+scenarioState.total+' programados · reloj '+getCurrentTimeHHMM();
  if(sched.spawned){
    result.innerHTML='✓ '+parsed.callsign+' ('+parsed.tipo+') STAR '+parsed.starKey+' FL'+Math.round(parsed.alt/100)+'→CCL FL'+Math.round(parsed.ccl/100)+' creado'+_langTag(parsed.lang);
    sysLog('✈ '+parsed.callsign+' ('+parsed.tipo+') STAR '+parsed.starKey+' FL'+Math.round(parsed.alt/100)+'→CCL FL'+Math.round(parsed.ccl/100)+_langTag(parsed.lang));
  } else {
    result.innerHTML='⏱ '+parsed.callsign+' programado para las '+parsed.hora+' (reloj simulado '+getCurrentTimeHHMM()+')';
    sysLog('✈ '+parsed.callsign+' programado a las '+parsed.hora+' (reloj simulado '+getCurrentTimeHHMM()+')');
  }
}

// ════════════════════════════════════════════════════
//  SCENARIO MODULE — Ejercicios programados por reloj
// ════════════════════════════════════════════════════
//  XML format:
//  <scenario name="Ejercicio 1">
//    <flight time="14:00" callsign="LXP201" type="A321" star="EROLO8A"
//           flAct="F300" flCcl="F260" flReq="F100" lang="es" />
//  </scenario>

let scenarioState=null; // {name, flights:[{time,entry},...], spawned:0, total:0}

/** Handle file selection from the hidden input */
function handleScenarioFile(evt){
  const file=evt.target.files[0];
  if(!file)return;
  const reader=new FileReader();
  reader.onload=function(e){
    try{
      const xml=e.target.result;
      parseAndLoadScenario(xml,file.name);
    }catch(err){
      sysLog('✕ ERROR parsing scenario: '+err.message);
    }
  };
  reader.readAsText(file);
  // Reset input so same file can be loaded again
  evt.target.value='';
}

/** Parse XML scenario and load into scheduler */
function parseAndLoadScenario(xmlStr,fileName){
  const parser=new DOMParser();
  const doc=parser.parseFromString(xmlStr,'text/xml');

  // Check for parse errors
  const parseErr=doc.querySelector('parsererror');
  if(parseErr){
    sysLog('✕ XML parse error: '+parseErr.textContent.substring(0,100));
    alert('Error al parsear XML:\n'+parseErr.textContent.substring(0,200));
    return;
  }

  const scenarioEl=doc.querySelector('scenario');
  if(!scenarioEl){
    sysLog('✕ XML missing <scenario> root element');
    alert('El archivo XML no contiene un elemento <scenario>');
    return;
  }

  const scenarioName=scenarioEl.getAttribute('name')||fileName.replace(/\.xml$/i,'');
  const flightEls=doc.querySelectorAll('flight');

  if(!flightEls.length){
    sysLog('✕ Scenario "'+scenarioName+'" has no flights');
    alert('El escenario no contiene vuelos (<flight>)');
    return;
  }

  // Parse all flights
  const flights=[];
  let errors=[];
  flightEls.forEach((el,i)=>{
    const time=el.getAttribute('time');
    const callsign=el.getAttribute('callsign');
    const tipo=el.getAttribute('type')||el.getAttribute('acType')||'B738';
    const starRaw=el.getAttribute('star');
    const flAct=el.getAttribute('flAct')||el.getAttribute('alt')||'';
    const flCcl=el.getAttribute('flCcl')||flAct;
    const flReq=el.getAttribute('flReq')||flCcl;
    const idioma=el.getAttribute('lang')||el.getAttribute('idioma')||'';

    if(!time||!callsign||!starRaw){
      errors.push('Flight '+(i+1)+': missing time/callsign/star');
      return;
    }

    // Validar y normalizar la HORA del vuelo (formato estricto HH:MM)
    if(!/^\d{1,2}:\d{2}$/.test(time)){
      errors.push('Flight '+(callsign||i+1)+': hora inválida "'+time+'" — formato HH:MM (ej: 14:00)');
      return;
    }
    const _thm=time.split(':'),_th=parseInt(_thm[0],10),_tm=parseInt(_thm[1],10);
    if(_th>23||_tm>59){
      errors.push('Flight '+(callsign||i+1)+': hora fuera de rango "'+time+'" (00:00–23:59)');
      return;
    }
    const timeN=String(_th).padStart(2,'0')+':'+String(_tm).padStart(2,'0');

    const starKey=findStarKey(starRaw);
    if(!starKey){
      errors.push('Flight '+callsign+': STAR "'+starRaw+'" not found');
      return;
    }

    const routeWpts=STARS[starKey];
    const alt=parseFL(flAct)||15000;
    const ccl=parseFL(flCcl)||alt;
    const req=parseFL(flReq)||ccl;

    flights.push({
      time:timeN,
      callsign:callsign.toUpperCase(),
      tipo:tipo.toUpperCase(),
      starKey:starKey,
      routeWpts:routeWpts,
      alt:alt,
      ccl:ccl,
      req:req,
      lang:_normSpeechLang(idioma),
      spawned:false
    });
  });

  if(errors.length){
    sysLog('✕ Scenario errors: '+errors.join('; '));
    alert('Errores en el escenario:\n'+errors.join('\n'));
    if(!flights.length)return;
  }

  // Sort by time
  flights.sort((a,b)=>{
    const[ah,am]=a.time.split(':').map(Number);
    const[bh,bm]=b.time.split(':').map(Number);
    return(ah*60+am)-(bh*60+bm);
  });

  // Store scenario state. El escenario puede definir su hora de inicio (startTime);
  // si no, se usa la hora del primer vuelo. El reloj simulado se fija ahí (no al PC).
  scenarioState={
    name:scenarioName,
    flights:flights,
    spawned:0,
    total:flights.length
  };
  let startTime=scenarioEl.getAttribute('startTime')||flights[0].time;
  // Defensa: un startTime mal formado nunca debe mover el reloj a una hora "rara"
  if(!/^\d{1,2}:\d{2}$/.test(startTime)||parseInt(startTime.split(':')[0],10)>23||parseInt(startTime.split(':')[1],10)>59){
    startTime=flights[0].time;
  }
  setSimClockHHMM(startTime);
  updateScenarioBar();
  tickScenario();   // spawnea los vuelos en/bajo la hora de inicio
  sysLog('✓ Escenario "'+scenarioName+'" cargado: '+flights.length+' vuelos · reloj simulado '+startTime+' · horarios '+flights[0].time+'-'+flights[flights.length-1].time);
}

/** Update the scenario status bar */
function updateScenarioBar(){
  const bar=document.getElementById('scenarioBar');
  const nameEl=document.getElementById('scenarioName');
  const progEl=document.getElementById('scenarioProgress');

  if(!scenarioState){
    bar.style.display='none';
    return;
  }

  bar.style.display='flex';
  nameEl.textContent=scenarioState.name;
  progEl.textContent=scenarioState.spawned+'/'+scenarioState.total;
}

/** Set the simulated clock to a scenario-defined HH:MM (UTC, today's date).
 *  La hora de simulación la define el ESCENARIO, no el reloj del PC. */
function setSimClockHHMM(hhmm){
  const parts=String(hhmm).split(':');
  const h=parseInt(parts[0],10)||0, m=parseInt(parts[1],10)||0;
  const d=new Date();
  d.setUTCHours(h,m,0,0);
  _simTimeMs=d.getTime();
  _clockLastReal=performance.now();   // reancla el delta del reloj Gorgy
}

/** Get current SIMULATED UTC time as HH:MM string (reloj del escenario, no del PC) */
function getCurrentTimeHHMM(){
  const d=new Date(_simTimeMs);
  return d.getUTCHours().toString().padStart(2,'0')+':'+d.getUTCMinutes().toString().padStart(2,'0');
}

/** Get current SIMULATED UTC time as minutes since midnight */
function getCurrentMinutes(){
  const d=new Date(_simTimeMs);
  return d.getUTCHours()*60+d.getUTCMinutes();
}

/** Convert HH:MM to minutes since midnight */
function timeToMinutes(t){
  const[h,m]=t.split(':').map(Number);
  return h*60+m;
}

/** Load a set of scheduled flights as the active scenario.
 *  Fija el reloj simulado a la hora del primer vuelo (el escenario define el tiempo)
 *  y spawnea de inmediato los vuelos que ya están en esa hora o antes. */
function _scheduleFlights(name,flights){
  flights=flights.filter(Boolean);
  if(!flights.length){scenarioState=null;updateScenarioBar();return;}
  flights.sort((a,b)=>timeToMinutes(a.time)-timeToMinutes(b.time));
  scenarioState={name:name,flights:flights,spawned:0,total:flights.length};
  setSimClockHHMM(flights[0].time);   // escenario define la hora simulada (no el PC)
  updateScenarioBar();
  tickScenario();                      // spawn de vuelos en/bajo la hora de inicio
  sysLog('✓ Escenario "'+name+'": '+flights.length+' vuelos · reloj simulado '+flights[0].time+'–'+flights[flights.length-1].time);
}

/** Convert an ARR template (with optional overrides) to a scheduled flight. */
function _tmplToScheduledFlight(t,overrides){
  overrides=overrides||{};
  const routeWpts=STARS[t.star];
  if(!routeWpts)return null;
  const alt=overrides.alt!=null?overrides.alt:t.alt;
  return {
    time:overrides.time||t.t||'14:00',
    callsign:t.id,
    tipo:t.acType,
    starKey:t.star,
    routeWpts:routeWpts,
    alt:alt,
    ccl:0,            // las plantillas no llevan CCL → spawnFlight omite el bloque CCL
    req:alt,
    spd:t.spd||250,
    spawned:false
  };
}

/** Check scenario scheduler — called every second */
function tickScenario(){
  if(!scenarioState||!scenarioState.flights)return;

  const nowMin=getCurrentMinutes();

  scenarioState.flights.forEach(f=>{
    if(f.spawned)return;
    const flightMin=timeToMinutes(f.time);
    // Spawn when clock reaches the flight time
    if(nowMin>=flightMin){
      spawnFlight(f);
      f.spawned=true;
      scenarioState.spawned++;
      updateScenarioBar();
      if(document.getElementById('planPopup')?.style.display==='block')renderPlanPopup();
      sysLog('✈ '+f.callsign+' aparece (escenario: '+scenarioState.name+')');
    }
  });

  // All flights spawned?
  if(scenarioState.spawned>=scenarioState.total&&!scenarioState.doneLogged){
    scenarioState.doneLogged=true;
    sysLog('✓ Escenario "'+scenarioState.name+'" completado — todos los vuelos activos');
  }
}

/** Spawn a single flight from scenario data */

/** Vuelos iniciales al arranque de la simulación (solicitados). */
function spawnInitialFlights(){
  if(liveMode) return;
  const defs=[
    {id:'CACIQUE', acType:'C130', star:'UMKAL7C', alt:28000, ccl:24000, req:24000},
    {id:'SKU235',  acType:'A321', star:'SUKSA2A_17R', alt:31000, ccl:15000, req:15000},
    // LAN800 llega por EROLO8A a FL250: el ATC decide en ruta. OPCODE RT -> EROLO2D + RT17R (17R).
    {id:'LAN800',  acType:'A321', star:'EROLO8A', alt:29000, ccl:25000, req:12000},
  ];
  defs.forEach(function(d){
    if(aircraft.some(function(a){return a.id===d.id;})) return;
    const starKey=findStarKey(d.star);
    if(!starKey||!STARS[starKey]){ sysLog('Init: STAR no encontrada '+d.star); return; }
    const a=mkACwithRoute({id:d.id,star:starKey,spd:250,alt:d.alt,acType:d.acType}, STARS[starKey]);
    if(d.ccl){
      a.atcAlt=true;
      const cclAlt=starCclAlt(starKey,d.ccl);
      a.tAlt=cclAlt; a.cfl=Math.round(cclAlt/100); a.assignedFL=Math.round(cclAlt/100); a.selAlt=cclAlt;
    }
    a.reqFL=Math.round((d.req||d.ccl||d.alt)/100);
    a.entryTime=getCurrentTimeHHMM();
    aircraft.push(a);
  });
  const tb=document.getElementById('tb-count'); if(tb) tb.textContent=aircraft.filter(function(x){return !x.landed;}).length;
  forceRedraw();
  sysLog('Vuelos iniciales: CACIQUE C130 UMKAL7C FL280>240, SKU235 A321 SUKSA2A FL310>150, LAN800 A321 EROLO8A FL290>250 RFL120 (ATC decide EROLO2D/RT17R)');
}

function spawnFlight(f){
  const tmpl={
    id:f.callsign,
    star:f.starKey,
    spd:f.spd||250,
    alt:f.alt,
    acType:f.tipo
  };
  const a=mkACwithRoute(tmpl,f.routeWpts);

  // Apply ATC-assigned level
  if(f.ccl){
    a.atcAlt=true;
    const cclAlt=starCclAlt(f.starKey,f.ccl);
    a.tAlt=cclAlt;
    a.cfl=Math.round(cclAlt/100);
    a.assignedFL=Math.round(cclAlt/100);
    a.selAlt=cclAlt;
  }
  a.reqFL=Math.round(f.req/100);
  if(f.lang){a.speechLang=f.lang;_setSpeechLangOverride(a.id,f.lang);}
  a.entryTime=f.time;

  aircraft.push(a);
  document.getElementById('tb-count').textContent=aircraft.filter(x=>!x.landed).length;
  forceRedraw();
}

/** Unload current scenario */
function unloadScenario(){
  scenarioState=null;
  updateScenarioBar();
  sysLog('Escenario descargado');
}

// Tick scenario scheduler every second
setInterval(tickScenario,1000);

// ════════════════════════════════════════════════════
//  LIVE ADS-B — Tráfico en tiempo real
// ════════════════════════════════════════════════════
let liveEnabled=false, liveTimer=null, liveAircraft=[];
let liveFetchBusy=false; // evita solapes al refrescar cada 1s en modo LIVE
let _liveSelected=-1; // index into liveAircraft for selection highlight
const SIM_LIVE_REFRESH_MS=15000; // 15s simulación — server cache 40s, no rate limit risk
const LIVE_REFRESH_MS=1000;      // 1s modo LIVE — posición renovada cada 1s (presentación fluida)
const LIVE_STALE_REMOVE=120000; // 2min sin dato → eliminar
const liveHistory=new Map();   // hex → [{x,y},...] trail
const liveMap=new Map();       // hex → aeronave persistente entre refreshes
const liveDebug={calls:0,ok:0,fail:0,cacheHits:0,lastLog:0};
let liveStatus='OFF'; // Estado visible: OFF / CONNECTING / OK / ERROR / NO-PROXY
let liveSource=''; // 'FR24' or 'adsb' — last successful source

// 3 puntos estratégicos — radio amplio cubre todo Chile
// Solo adsb.lol via proxy (airplanes.live retorna 403 — muerto)
// adsb.lol rate limit: ~10 req/min → 3 pts × 20s = 9 req/min (safe)
const LIVE_POINTS=[
  {n:'Santiago',    lat:-33.45,lon:-70.66, r:750},  // Central Chile + ocean
  {n:'Arica',       lat:-18.48,lon:-70.30, r:750},  // Norte: Peru/Bolivia border
  {n:'Punta Arenas',lat:-53.16,lon:-70.91, r:750},  // Sur: Magallanes
  {n:'Valparaíso',  lat:-33.00,lon:-78.00, r:600}   // West Pacific approaches (Easter Is. corridor)
];
const LIVE_RADIUS=750; // Default radius (NM) — overridden per point

// ── adsb.fi: cobertura complementaria 250 NM N/S de SCEL ──
// Se consulta por separado y se deduplica por hex con adsb.lol/OpenSky/AirNav.
// Límite público: ~1 req/s (se usa caché de servidor y 3 puntos cada 40 s).
const ADSBFI_POINTS=[
  {n:'SCEL-250',lat:-33.45,lon:-70.66,r:250},
  {n:'N-250',   lat:-29.28,lon:-70.66,r:250},  // 250 NM al norte de SCEL
  {n:'S-250',   lat:-37.62,lon:-70.66,r:250}   // 250 NM al sur de SCEL
];
function _adsbfiUrl(p){return 'https://opendata.adsb.fi/api/v3/lat/'+p.lat+'/lon/'+p.lon+'/dist/'+(p.r||250);}

// Detectar proxy CORS (solo con servidor local)
const LIVE_PROXY=(location.protocol==='http:'||location.protocol==='https:')?'/proxy/':'';
const LIVE_FR24=(location.protocol==='http:'||location.protocol==='https:')?'/live/fr24':'';
const LIVE_CHILE=(location.protocol==='http:'||location.protocol==='https:')?'/live/chile':'';
const LIVE_OSKY=(location.protocol==='http:'||location.protocol==='https:')?'/live/opensky':'';
const LIVE_AIRNAV=(location.protocol==='http:'||location.protocol==='https:')?'/live/airnav':'';
const LIVE_ADSBFI=(location.protocol==='http:'||location.protocol==='https:')?'/live/adsbfi':'';
const LIVE_FFM=(location.protocol==='http:'||location.protocol==='https:')?'/live/ffm':'';

  console.log('[LIVE] LIVE_PROXY='+(LIVE_PROXY||'(empty)')+' LIVE_FR24='+(LIVE_FR24||'(empty)')+' LIVE_CHILE='+(LIVE_CHILE||'(empty)')+' LIVE_OSKY='+(LIVE_OSKY||'(empty)')+' LIVE_AIRNAV='+(LIVE_AIRNAV||'(empty)')+' LIVE_ADSBFI='+(LIVE_ADSBFI||'(empty)')+'  protocol='+location.protocol);

// Convert lat/lon → radar x,y (NM desde centro SCEL)
function ll2xy(lat,lon){
  const dLat=(lat-SCEL_LAT), dLon=(lon-SCEL_LNG);
  const x=dLon*60*Math.cos(SCEL_LAT*Math.PI/180);
  const y=dLat*60;
  return{x,y};
}

// Normalizer: adsb.lol
function _normAC(ac){
  return{
    hex:(ac.hex||'').toLowerCase(),
    cs:(ac.flight||'').trim(),
    reg:ac.r||'', tipo:ac.t||'',
    alt:ac.alt_baro||ac.alt_baro_geom||ac.altitude||0,
    altGeom:ac.alt_geom||0,
    spd:ac.gs||ac.tas||ac.ias||0,
    gs:ac.gs||0, tas:ac.tas||0, ias:ac.ias||0,
    hdg:ac.track||ac.heading||ac.true_heading||0,
    track:ac.track||0, trueHeading:ac.true_heading||0,
    lat:ac.lat, lon:ac.lon,
    squawk:ac.squawk||'', category:ac.category||'',
    navQnh:ac.nav_qnh||0, navAltitudeMcp:ac.nav_altitude_mcp||0, navAltitudeFms:ac.nav_altitude_fms||0,
    baroRate:ac.baro_rate||0, geomRate:ac.geom_rate||0,
    emergency:ac.emergency||'', seen:ac.seen||0, seenPos:ac.seen_pos||0,
    messages:ac.messages||0, rssi:ac.rssi||0, dst:ac.dst||0, dir:ac.dir||0,
    ownOp:ac.ownOp||'', year:ac.year||'',
    raw:ac,
    lblX:24, lblY:-42, // draggable label offset (larger match simulated)
    lastUpdate:Date.now()
  };
}

// Rate-limit backoff: which APIs are temporarily banned
const _banMap=new Map(); // label → banUntil timestamp
function _isBanned(label){return _banMap.has(label)&&Date.now()<_banMap.get(label);}
function _ban(label,ms){_banMap.set(label,Date.now()+ms);console.warn('[LIVE] banned '+label+' for '+Math.round(ms/1000)+'s');}

// ─── Free public CORS proxies for ADSB (no Python server needed) ───
// corsproxy.io ahora pide API key → no se usa. cors.lol es el primario.
const _CORS_PROXIES = [
  'https://api.cors.lol/?url=',
  'https://api.allorigins.win/raw?url=',
  'https://api.codetabs.com/v1/proxy?quest='
];
/** Parse JSON directo o envuelto por r.jina.ai */
function _parseAdsbText(txt){
  try{return JSON.parse(txt);}catch(e){}
  const m=String(txt).match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if(m){try{return JSON.parse(m[1]);}catch(e2){}}
  return null;
}
/** Try to fetch ADSB data directly from browser using public CORS proxies. */
async function _tryFetchADSB(url, label, timeoutMs=15000, attempts){
  if(_isBanned('direct-'+label)){return[];}
  for(const attempt of (attempts||['jina','direct',..._CORS_PROXIES])){
    if(attempt!=='direct' && _isBanned(label+attempt)) continue;
    try{
      const ctrl=new AbortController();
      const tid=setTimeout(()=>ctrl.abort(),timeoutMs);
      const fetchUrl=attempt==='direct'?url:(attempt==='jina'?('https://r.jina.ai/'+url):attempt+encodeURIComponent(url));
      const r=await fetch(fetchUrl,{signal:ctrl.signal,mode:'cors',credentials:'omit'});
      clearTimeout(tid);
      if(r.ok){
        const txt=await r.text();
        const j=_parseAdsbText(txt);
        const list=j?(j.ac||j.aircraft||j.states||[]):[];
        if(list.length>0){
          console.log(`[LIVE] ${attempt} ${label}: ${list.length} aircraft`);
          return list;
        }
      }
    }catch(e){
      if(attempt!=='direct'){_ban(label+attempt,30000);}
      console.log(`[LIVE] ${attempt} ${label}: ${e.message}`);
    }
  }
  _ban('direct-'+label,30000);
  return[];
}

// Response cache: url → {data, ts}
const _cache=new Map();
const CACHE_TTL=60000; // 60s cache — reduce API calls to stay within rate limit

// ─── Fetch via proxy (adsb.lol only) ───
async function _fetchViaProxy(url,label){
  try{
    // Check backoff
    if(_isBanned(label)){liveDebug.cacheHits++;return[];}
    // Check cache
    const cached=_cache.get(url);
    if(cached&&Date.now()-cached.ts<CACHE_TTL){liveDebug.cacheHits++;return cached.data;}
    // Build proxy URL
    if(!LIVE_PROXY){
      console.warn('[LIVE] Sin proxy — no se puede fetch '+label);
      return[];
    }
    const fetchUrl=LIVE_PROXY+encodeURIComponent(url);
    console.log('[LIVE] fetch → '+label+' url='+fetchUrl);
    const ctrl=new AbortController();
    const tid=setTimeout(()=>ctrl.abort(),15000);
    const r=await fetch(fetchUrl,{signal:ctrl.signal,mode:'same-origin'});
    clearTimeout(tid);
    console.log('[LIVE] '+label+' response: HTTP '+r.status);
    if(r.status===429){
      console.warn('[LIVE]'+label+' RATE LIMITED (429) — backing off 60s');
      _ban(label,60000);
      liveDebug.fail++;
      return[];
    }
    if(!r.ok){
      console.warn('[LIVE]'+label+' HTTP'+r.status);
      liveDebug.fail++;
      return[];
    }
    const text=await r.text();
    let j;
    try{j=JSON.parse(text);}catch(pe){
      console.error('[LIVE]'+label+' JSON parse error. Response starts with: '+text.substring(0,100));
      liveDebug.fail++;
      return[];
    }
    const list=j.ac||j.aircraft||j.states||[];
    console.log('[LIVE]'+label+' → '+list.length+' aircraft');
    // Cache successful response
    _cache.set(url,{data:list,ts:Date.now()});
    liveDebug.ok++;
    return list;
  }catch(e){
    liveDebug.fail++;
    console.error('[LIVE]'+label+' fetch error:',e.message||e);
    return[];
  }
}

// Fetch 1 point: adsb.lol via proxy (primary) + OpenSky via proxy (fallback)
// Merge y dedup por hex
// Helper: fetch one URL and merge into map, return true if any aircraft found
async function _fetchAndMerge(url, label, merged, signal){
  try{
    const r=await fetch(url,{signal,mode:'same-origin'});
    if(!r.ok){console.warn('[LIVE] '+label+' HTTP '+r.status);return 0;}
    const j=await r.json();
    const acList=j.ac||[];
    console.log('[LIVE] '+label+' → '+acList.length+' aircraft');
    let added=0;
    acList.forEach(ac=>{
      const n=_normAC(ac);
      if(n.hex&&n.lat!=null&&n.lon!=null&&!merged.has(n.hex)){merged.set(n.hex,n);added++;}
    });
    return added;
  }catch(e){
    if(e.name!=='AbortError')console.error('[LIVE] '+label+' error:',e.message||e);
    return 0;
  }
}

async function fetchLiveAll(){
  if(liveFetchBusy)return; // refresco 1s: saltar si la petición anterior sigue en curso
  liveFetchBusy=true;
  liveDebug.calls++;
  if(liveMap.size===0)liveStatus='CONNECTING';
  try{
    const merged=new Map();
    const ctrl=new AbortController();
    const tid=setTimeout(()=>ctrl.abort(),35000); // total timeout
    
    // ── Fetch ALL sources in parallel for maximum coverage ──
    const fetches=[];
    
    // 1) FR24 (if available)
    if(LIVE_FR24){
      fetches.push(_fetchAndMerge(LIVE_FR24,'FR24',merged,ctrl.signal));
    }
    // 2) adsb.lol multi-point via server
    if(LIVE_CHILE){
      for(const pt of LIVE_POINTS){
        const url=LIVE_CHILE+'?lat='+pt.lat+'&lon='+pt.lon+'&r='+(pt.r||LIVE_RADIUS);
        fetches.push(_fetchAndMerge(url,'adsb.lol-'+pt.n,merged,ctrl.signal));
      }
    }
    // 2b) adsb.fi: 250 NM centro/norte/sur de SCEL (cobertura complementaria)
    if(LIVE_ADSBFI){
      for(const pt of ADSBFI_POINTS){
        const url=LIVE_ADSBFI+'?lat='+pt.lat+'&lon='+pt.lon+'&r='+pt.r;
        fetches.push(_fetchAndMerge(url,'adsb.fi-'+pt.n,merged,ctrl.signal));
      }
    }
    // 3) OpenSky via server
    if(LIVE_OSKY){
      fetches.push(_fetchAndMerge(LIVE_OSKY,'OpenSky',merged,ctrl.signal));
    }
    // 4) AirNav RadarBox via server (full Chile coverage, gRPC-web)
    if(LIVE_AIRNAV){
      fetches.push(_fetchAndMerge(LIVE_AIRNAV,'AirNav',merged,ctrl.signal));
    }
    // 5) FreeFlightMap 250 NM (free key; aggregates adsb.lol/adsb.fi)
    if(LIVE_FFM){
      fetches.push(_fetchAndMerge(LIVE_FFM+'?lat=-33.45&lon=-70.66&r=250','FreeFlightMap',merged,ctrl.signal));
    }
    
    // Wait for all fetches to complete
    await Promise.allSettled(fetches);
    clearTimeout(tid);
    
    // Determine source label
    if(merged.size>0){
      liveDebug.ok++;
      liveSource='multi';
      console.log('[LIVE] fetchLiveAll #'+liveDebug.calls+' → TOTAL='+merged.size+' unique aircraft');
    } else {
      liveDebug.fail++;
      liveSource='';
      
      // ── LAST RESORT: direct browser ADSB (no Python/server) ──
      liveSource='direct';
      const directPoints=[
        {n:'scel',lat:-33.45,lon:-70.66,r:750},
        {n:'norte',lat:-25.0,lon:-70.0,r:750}
      ];
      for(const pt of directPoints){
        const url='https://api.adsb.lol/v2/point/'+pt.lat+'/'+pt.lon+'/'+pt.r;
        const list=await _tryFetchADSB(url,pt.n);
        for(const ac of list){
          const n=_normAC(ac);
          if(n.hex&&n.lat!=null&&n.lon!=null&&!merged.has(n.hex)) merged.set(n.hex,n);
        }
        if(merged.size>0){console.log('[LIVE] direct adsb.lol → '+merged.size+' unique');break;}
      }
      // 2b) Fallback directo adsb.fi (sin servidor): cors.lol primero, luego jina.
      if(merged.size===0){
        for(const pt of ADSBFI_POINTS){
          const list=await _tryFetchADSB(_adsbfiUrl(pt),'fi-'+pt.n,20000,['https://api.cors.lol/?url=','jina','direct']);
          for(const ac of list){
            const n=_normAC(ac);
            if(n.hex&&n.lat!=null&&n.lon!=null&&!merged.has(n.hex)) merged.set(n.hex,n);
          }
          if(merged.size>0){console.log('[LIVE] direct adsb.fi → '+merged.size+' unique');break;}
        }
      }
      if(merged.size===0){
        const osUrl='https://opensky-network.org/api/states/all?lamin=-56&lamax=-17&lomin=-76&lomax=-64';
        const osList=await _tryFetchADSB(osUrl,'opensky-chile',20000);
        osList.forEach(sv=>{
          if(!Array.isArray(sv)||sv.length<11)return;
          const ac={hex:(sv[0]||'').toLowerCase(),flight:(sv[1]||'').trim(),
            lat:sv[6],lon:sv[5],alt_baro:sv[7]||0,gs:sv[9]||0,track:sv[10]||0,
            squawk:sv[14]||'',r:'',t:''};
          const n=_normAC(ac);
          if(n.hex&&n.lat!=null&&n.lon!=null&&!merged.has(n.hex)) merged.set(n.hex,n);
        });
        if(merged.size>0) console.log('[LIVE] direct OpenSky → '+merged.size+' unique');
      }
      if(merged.size>0) liveDebug.ok++; else liveDebug.fail++;
    }

    const now=Date.now();
    const seenHexes=new Set();
    const hadFreshData=merged.size>0;

    // Actualizar posiciones desde datos frescos → persistir en liveMap
    merged.forEach((ac)=>{
      const p=ll2xy(ac.lat,ac.lon);
      // Show aircraft within 800NM (wider than fetch radius for overlap)
      if(Math.hypot(p.x,p.y)<800){
        seenHexes.add(ac.hex);
        const prev=liveMap.get(ac.hex);
        liveMap.set(ac.hex,{
          x:p.x, y:p.y,
          cs:ac.cs||ac.hex.toUpperCase(),
          hex:ac.hex, alt:ac.alt||0, hdg:ac.hdg||0, spd:ac.spd||0,
          squawk:ac.squawk||'', tipo:ac.tipo||'',
          lastUpdate:now,
          lblX:prev?prev.lblX:24, lblY:prev?prev.lblY:-42
        });
      }
    });

    // Si no hubo datos frescos, preservar liveMap (no borrar por API timeout)
    if(hadFreshData){
      // Eliminar aeronaves sin dato por >60s
      for(const[hex,ac]of liveMap){
        if(!seenHexes.has(hex)){
          if(now-ac.lastUpdate>LIVE_STALE_REMOVE)liveMap.delete(hex);
        }
      }
      liveStatus=liveMap.size>0?'OK':'EMPTY';
    }else{
      liveStatus=liveDebug.fail>0?'ERROR':'EMPTY';
      console.warn('[LIVE] Sin datos frescos — manteniendo posiciones anteriores');
    }

    // Reconstruir liveAircraft desde liveMap
    liveAircraft=Array.from(liveMap.values());
    console.log('[LIVE] liveAircraft='+liveAircraft.length+' liveMap='+liveMap.size+' status='+liveStatus);

    // Actualizar history trails
    for(const a of liveAircraft){
      let trail=liveHistory.get(a.hex);
      if(!trail){trail=[];liveHistory.set(a.hex,trail);}
      const last=trail[trail.length-1];
      if(!last||Math.hypot(a.x-last.x,a.y-last.y)>0.05){
        trail.push({x:a.x,y:a.y});
        if(trail.length>5)trail.shift();
      }
    }
    for(const[hex]of liveHistory){
      if(!liveMap.has(hex))liveHistory.delete(hex);
    }

    // Log diagnóstico cada 30s
    if(now-liveDebug.lastLog>30000){
      liveDebug.lastLog=now;
      const cache=liveDebug.cacheHits||0;
      const info='[LIVE] fetch#'+liveDebug.calls+' → '+liveAircraft.length+' aviones | ok:'+liveDebug.ok+' fail:'+liveDebug.fail+' cache:'+cache;
      sysLog(info);
      console.log(info);
    }

    // Badge
    const badge=document.getElementById('liveBadge');
    if(liveEnabled&&liveAircraft.length>0){
      badge.textContent=liveAircraft.length;
      badge.style.display='flex';
    }else{badge.style.display='none';}
    forceRedraw();
  }catch(e){
    liveStatus='ERROR';
    console.error('[LIVE] fetchLiveAll error:',e);
  }
  liveFetchBusy=false;
}


// ════════════════════════════════════════════════════
//  REAL — captura única MODE S → ejercicio simulado
// ════════════════════════════════════════════════════
let _realBusy=false;
let _realLoadPoint=1;
const REAL_LOAD_POINTS=[
  {id:'SCEL',n:'SCEL',lat:-33.45,lon:-70.66,r:250},
  {id:'COSTA',n:'COSTA',lat:-33.0,lon:-78.0,r:600},
  {id:'CONCEPCION',n:'CONCEPCIÓN',lat:-36.8,lon:-73.1,r:300},
  {id:'LA_SERENA',n:'LA SERENA',lat:-29.9,lon:-71.25,r:300},
  {id:'SANTIAGO',n:'SANTIAGO',lat:-33.45,lon:-70.66,r:450}
];
const REAL_ROUTE_LOOKUPS_PER_LOAD=6;
const _realRouteCache=new Map();
function _realNextPoint(){
  const p=REAL_LOAD_POINTS[_realLoadPoint%REAL_LOAD_POINTS.length];
  _realLoadPoint=(_realLoadPoint+1)%REAL_LOAD_POINTS.length;
  return p;
}
function _realPointUrl(p){return 'https://api.adsb.lol/v2/point/'+p.lat+'/'+p.lon+'/'+p.r;}
function _realRoutePlace(p){
  if(!p)return '';
  const code=p.icao||p.iata||'';
  const iata=p.iata&&p.iata!==code?'/'+p.iata:'';
  const name=p.municipality||p.name||p.country||'';
  return (code+iata+(name?' '+name:'')).trim();
}
function _realRouteText(fr){
  if(!fr)return '';
  const o=_realRoutePlace(fr.origin),d=_realRoutePlace(fr.destination);
  return o&&d?o+' → '+d:'';
}
async function _realFetchRoute(callsign){
  const cs=String(callsign||'').trim().toUpperCase();
  if(!cs)return null;
  if(_realRouteCache.has(cs))return _realRouteCache.get(cs);
  let fr=null;
  try{
    const url='https://r.jina.ai/https://api.adsbdb.com/v0/callsign/'+encodeURIComponent(cs);
    const ctrl=new AbortController();const tid=setTimeout(()=>ctrl.abort(),12000);
    const r=await fetch(url,{signal:ctrl.signal,mode:'cors',credentials:'omit'});clearTimeout(tid);
    if(r.ok){
      const j=_parseAdsbText(await r.text());
      const rf=j&&j.response&&j.response.flightroute;
      if(rf)fr={origin:rf.origin||null,destination:rf.destination||null,airline:rf.airline||null,raw:rf};
    }
  }catch(e){}
  _realRouteCache.set(cs,fr);
  if(fr)console.log('[REAL] RUTA '+cs+' → '+_realRouteText(fr));
  else console.log('[REAL] RUTA '+cs+' sin datos de ruta');
  return fr;
}
/** Tipo de aeronave: usa el dato Mode S si viene; si no, infiere de la categoría. */
function _realAcType(l){
  const t=String(l.tipo||'').trim().toUpperCase();
  if(t)return t;
  const c=String(l.category||'').toUpperCase();
  if(/A4|H/.test(c))return 'B77W';
  if(/A3/.test(c))return 'A321';
  if(/A2/.test(c))return 'B738';
  if(/A1/.test(c))return 'C172';
  if(/A5|R/.test(c))return 'EC35';
  return 'B738';
}
/** STAR del ejercicio REAL por zona geográfica respecto de SCEL:
 *  - sur de SCEL (y < 0)                         → EROLO8A
 *  - norte de SCEL y este de UGOLA (UMKAL/UGOLA) → UMKAL7C
 *  - norte de SCEL y oeste de UGOLA (SIMOK/UGOLA)→ SIMOK7B
 *  Las coordenadas x/y están en NM desde el ARP SCEL, igual que WPT.
 */
function _realStarFor(x,y,hdg){
  const G=WPT.UGOLA||{x:-1.28,y:28.50};
  let key;
  if(y<0)key='EROLO8A_17L';
  else if(x>=G.x)key='UMKAL7C_17L';
  else key='SIMOK7B_17L';
  return findStarKey(key);
}
/** Captura Mode S UNA VEZ desde la web pública — sin servidor local ni servir.bat. */
async function fetchRealModeS(point,fast){
  const pt=point||REAL_LOAD_POINTS[0];
  const attempts=fast?['jina','direct']:null;
  const tmo=fast?9000:20000;
  liveStatus='CONNECTING';liveSource='MODE-S-WEB';
  liveDebug.calls++;
  liveMap.clear();liveHistory.clear();_cache.clear();_banMap.clear();liveAircraft=[];
  const merged=new Map();
  const addAds=list=>{
    (list||[]).forEach(ac=>{
      const n=_normAC(ac);
      if(n.hex&&n.lat!=null&&n.lon!=null&&!merged.has(n.hex))merged.set(n.hex,n);
    });
  };
  // 1) Una sola petición principal sobre el punto solicitado — jina.ai primero.
  addAds(await _tryFetchADSB(_realPointUrl(pt),'real-'+pt.id,tmo,attempts));
  // 2) Solo si no hay tráfico, ampliar hacia la costa.
  if(merged.size===0&&pt.id!=='COSTA'){
    addAds(await _tryFetchADSB(_realPointUrl(REAL_LOAD_POINTS[1]),'real-COSTA',tmo,attempts));
  }
  // 2b) adsb.fi: complemento 250 NM centro/norte/sur. Solo en captura inicial.
  if(!fast){
    const fiAttempts=['https://api.cors.lol/?url=','jina','direct'];
    addAds(await _tryFetchADSB(_adsbfiUrl(ADSBFI_POINTS[0]),'real-fi-SCEL',12000,fiAttempts));
    if(merged.size===0){
      for(let i=1;i<ADSBFI_POINTS.length;i++){
        addAds(await _tryFetchADSB(_adsbfiUrl(ADSBFI_POINTS[i]),'real-fi-'+ADSBFI_POINTS[i].n,12000,fiAttempts));
        if(merged.size>0)break;
      }
    }
  }
  // 3) Último recurso: OpenSky (rectángulo Chile central). Solo en la captura inicial.
  if(merged.size===0&&!fast){
    const osUrl='https://opensky-network.org/api/states/all?lamin=-35&lamax=-32&lomin=-72&lomax=-69';
    const states=await _tryFetchADSB(osUrl,'real-opensky',20000);
    states.forEach(sv=>{
      if(!Array.isArray(sv)||sv.length<11)return;
      const ac={hex:(sv[0]||'').toLowerCase(),flight:(sv[1]||'').trim(),
        lat:sv[6],lon:sv[5],alt_baro:sv[7]||0,gs:sv[9]||0,track:sv[10]||0,
        squawk:sv[14]||'',r:'',t:''};
      addAds([ac]);
    });
  }
  const now=Date.now();
  merged.forEach(ac=>{
    const p=ll2xy(ac.lat,ac.lon);
    if(Math.hypot(p.x,p.y)<800){
      liveMap.set(ac.hex,Object.assign({},ac,{
        x:p.x,y:p.y,cs:ac.cs||ac.hex.toUpperCase(),hex:ac.hex,
        alt:ac.alt||0,hdg:ac.hdg||0,spd:ac.spd||0,
        squawk:ac.squawk||'',tipo:ac.tipo||'',lastUpdate:now,lblX:24,lblY:-42
      }));
    }
  });
  liveAircraft=Array.from(liveMap.values());
  liveStatus=liveAircraft.length?'OK':'EMPTY';
  const badge=document.getElementById('liveBadge');if(badge)badge.style.display='none';
  forceRedraw();
  console.log('[REAL] MODE-S-WEB → '+liveAircraft.length+' aircraft (sin servidor)');
  return liveAircraft.length;
}
/** Captura Mode S UNA VEZ y convierte cada vuelo en tráfico simulado completo. */
async function startRealExercise(){
  if(_realBusy)return;_realBusy=true;
  const lab=document.getElementById('loadAdsbBtn');if(lab){lab.disabled=true;lab.textContent='CARGANDO…';}
  try{
    if(liveEnabled)toggleLive();
    liveDebug.calls=0;liveDebug.ok=0;liveDebug.fail=0;liveDebug.cacheHits=0;liveDebug.lastLog=0;
    sysLog('REAL · MODE S · detectando tráfico (una sola vez, sin servidor)…');
    await fetchRealModeS();
    _realLoadPoint=1; // el siguiente LOAD ADSB buscará otro punto
    const snapshot=liveAircraft.slice();
    // Cortar cualquier refresco LIVE: el ejercicio ya NO se actualiza del exterior.
    if(liveTimer){clearInterval(liveTimer);liveTimer=null;}
    liveEnabled=false;liveAircraft=[];liveMap.clear();liveHistory.clear();_banMap.clear();_cache.clear();
    const badge=document.getElementById('liveBadge');if(badge)badge.style.display='none';
    const lb=document.getElementById('liveBtn');if(lb){lb.classList.remove('on');lb.classList.add('off');}
    if(!snapshot.length){
      sysLog('REAL · MODE S · sin tráfico detectado — el ejercicio no se inició');
      alert('REAL: no se detectó tráfico Mode S. Revisa la conexión a internet y vuelve a intentar (no necesita servidor).');
      return;
    }
    const now=new Date();
    const hhmm=String(now.getUTCHours()).padStart(2,'0')+':'+String(now.getUTCMinutes()).padStart(2,'0');
    setSimClockHHMM(hhmm);setSimSpeed(1);
    aircraft=[];selected=-1;_liveSelected=-1;
    const used=new Set(),flights=[];let routeLookups=0;
    for(const l of snapshot){
      const alt=Number(l.alt)||0;if(alt<1500)continue;
      const hex=String(l.hex||'').toLowerCase();if(!hex)continue;
      let cs=String(l.cs||hex.toUpperCase()).trim().toUpperCase().replace(/\s+/g,'');
      if(!cs)cs=hex.toUpperCase()||'REAL';
      if(used.has(cs))cs=cs+'-'+hex.slice(-4).toUpperCase();
      used.add(cs);
      const starKey=_realStarFor(l.x,l.y,l.hdg||0);
      if(!starKey||!STARS[starKey])continue;
      const gs=Math.max(120,Number(l.spd)||240);
      const a=mkAC(cs,l.x,l.y,l.hdg||0,gs,alt,'arr');
      a.acType=_realAcType(l);a.wtc=parseWtc(a.acType);a.perf=AC_PERF[a.acType]||AC_PERF._;
      a.ssr=/^\d{4}$/.test(l.squawk||'')?l.squawk:genSsr();
      a.hex=hex;a.realCaptured=true;a.adsb=Object.assign({},l);a.adsbLastUpdate=Date.now();
      a.starName=starKey;a.route=STARS[starKey].slice();a.routeIdx=0;a.vectored=false;
      a.cfl=Math.round(alt/100);a.assignedFL=a.cfl;a.selAlt=alt;a.tAlt=alt;
      a.reqFL=a.cfl;a.entryTime=hhmm;
      a.spd=gs;a.gspd=gs;a.tSpd=gs;a.ias=Math.round(tasToIas(gs,alt));
      if(routeLookups<REAL_ROUTE_LOOKUPS_PER_LOAD&&!/^[0-9A-F]{6}$/.test(cs)){
        routeLookups++;const fr=await _realFetchRoute(cs);
        if(fr){a.adsbRoute=fr;a.routeText=_realRouteText(fr);}
      }
      aircraft.push(a);
      flights.push({time:hhmm,callsign:cs,tipo:a.acType,starKey:starKey,alt:alt,spawned:true,hex:hex});
    }
    scenarioState={name:'REAL · MODE S '+hhmm,flights:flights,spawned:flights.length,total:flights.length,doneLogged:true};
    updateScenarioBar();
    const tb=document.getElementById('tb-count');if(tb)tb.textContent=aircraft.length;
    forceRedraw();
    sysLog('REAL · MODE S · '+aircraft.length+' vuelos capturados una sola vez SIN SERVIDOR · '+hhmm+'Z · STAR por zona: sur→EROLO8A · UMKAL/UGOLA→UMKAL7C · SIMOK/UGOLA→SIMOK7B · ATC toma el control');
  }catch(e){
    console.error('[REAL]',e);sysLog('REAL · MODE S · error: '+e.message);
  }finally{
    _realBusy=false;
    const lab=document.getElementById('loadAdsbBtn');if(lab){lab.disabled=false;lab.textContent='LOAD ADSB';}
  }
}
/** Carga MÁS vuelos ADS-B en modo REAL sin reiniciar la simulación ni repetir vuelos. */
async function loadMoreAdsb(){
  if(!realMode){sysLog('LOAD ADSB disponible solo en modo REAL');return;}
  if(_realBusy){sysLog('LOAD ADSB: hay una carga en curso');return;}
  _realBusy=true;
  const btn=document.getElementById('loadAdsbBtn');
  if(btn){btn.disabled=true;btn.textContent='CARGANDO…';}
  try{
    const pt=_realNextPoint();
    sysLog('LOAD ADSB · buscando más vuelos en '+pt.n+' (sin repetir ni reiniciar ATC)…');
    await fetchRealModeS(pt,true);
    const snapshot=liveAircraft.slice();
    liveEnabled=false;liveAircraft=[];liveMap.clear();liveHistory.clear();_banMap.clear();_cache.clear();
    liveStatus='OFF';liveSource='';
    const badge=document.getElementById('liveBadge');if(badge)badge.style.display='none';
    const lb=document.getElementById('liveBtn');if(lb){lb.classList.remove('on');lb.classList.add('off');}
    if(!snapshot.length){
      sysLog('LOAD ADSB · '+pt.n+' · sin tráfico detectado — la simulación sigue igual');
      console.log('[REAL] LOAD ADSB '+pt.n+' → sin tráfico');
      forceRedraw();updateSB();return;
    }
    if(!scenarioState)scenarioState={name:'REAL · ADSB '+getCurrentTimeHHMM(),flights:[],spawned:0,total:0,doneLogged:true};
    const byHex=new Map(),byCs=new Map();
    aircraft.forEach(function(a){
      if(a&&a.hex)byHex.set(String(a.hex).toLowerCase(),a);
      if(a&&a.id)byCs.set(String(a.id).toUpperCase(),a);
    });
    let added=0,updated=0,routeLookups=0;
    for(const l of snapshot){
      const alt=Number(l.alt)||0;if(alt<1500)continue;
      const hex=String(l.hex||'').toLowerCase();if(!hex)continue;
      const cs=String(l.cs||hex.toUpperCase()).trim().toUpperCase().replace(/\s+/g,'')||hex.toUpperCase();
      let a=byHex.get(hex)||byCs.get(cs);
      if(a){
        a.adsb=Object.assign({},a.adsb||{},l);
        a.adsbLastUpdate=Date.now();
        if(!a.routeText&&routeLookups<REAL_ROUTE_LOOKUPS_PER_LOAD&&!/^[0-9A-F]{6}$/.test(cs)){
          routeLookups++;const fr=await _realFetchRoute(cs);
          if(fr){a.adsbRoute=fr;a.routeText=_realRouteText(fr);}
        }
        updated++;continue;
      }
      const starKey=_realStarFor(l.x,l.y,l.hdg||0);
      if(!starKey||!STARS[starKey])continue;
      const gs=Math.max(120,Number(l.spd)||240);
      const na=mkAC(cs,l.x,l.y,l.hdg||0,gs,alt,'arr');
      na.acType=_realAcType(l);na.wtc=parseWtc(na.acType);na.perf=AC_PERF[na.acType]||AC_PERF._;
      na.ssr=/^\d{4}$/.test(l.squawk||'')?l.squawk:genSsr();
      na.hex=hex;na.realCaptured=true;na.adsb=Object.assign({},l);na.adsbLastUpdate=Date.now();
      na.starName=starKey;na.route=STARS[starKey].slice();na.routeIdx=0;na.vectored=false;
      na.cfl=Math.round(alt/100);na.assignedFL=na.cfl;na.selAlt=alt;na.tAlt=alt;na.reqFL=na.cfl;
      na.entryTime=getCurrentTimeHHMM();
      na.spd=gs;na.gspd=gs;na.tSpd=gs;na.ias=Math.round(tasToIas(gs,alt));
      if(routeLookups<REAL_ROUTE_LOOKUPS_PER_LOAD&&!/^[0-9A-F]{6}$/.test(cs)){
        routeLookups++;const fr=await _realFetchRoute(cs);
        if(fr){na.adsbRoute=fr;na.routeText=_realRouteText(fr);}
      }
      aircraft.push(na);byHex.set(hex,na);byCs.set(cs,na);
      scenarioState.flights.push({time:na.entryTime,callsign:cs,tipo:na.acType,starKey:starKey,alt:alt,spawned:true,hex:hex});
      scenarioState.total=scenarioState.flights.length;scenarioState.spawned=scenarioState.total;scenarioState.doneLogged=true;
      added++;
    }
    updateScenarioBar();
    const tb=document.getElementById('tb-count');if(tb)tb.textContent=aircraft.filter(function(x){return !x.landed;}).length;
    forceRedraw();updateSB();
    if(document.getElementById('planPopup')?.style.display==='block')renderPlanPopup();
    sysLog('LOAD ADSB · '+pt.n+' · '+added+' nuevos vuelos · '+updated+' actualizados · ATC continúa sin reinicio');
    console.log('[REAL] LOAD ADSB '+pt.n+' → +'+added+' nuevos / '+updated+' actualizados / '+aircraft.length+' total');
  }catch(e){
    console.error('[REAL] LOAD ADSB',e);sysLog('LOAD ADSB · error: '+e.message);
  }finally{
    _realBusy=false;
    if(btn){btn.disabled=false;btn.textContent='LOAD ADSB';}
  }
}
// ─── Draw LIVE aircraft ───
function drawLiveAircraft(){
  if(!liveEnabled)return;
  try{
  // Draw status overlay even if no aircraft
  drawLiveStatusOverlay();
  if(!liveAircraft.length)return;

  const vLo=screenToNM(0,H), vHi=screenToNM(W,0);
  const vMinX=Math.min(vLo.x,vHi.x)-20, vMaxX=Math.max(vLo.x,vHi.x)+20;
  const vMinY=Math.min(vLo.y,vHi.y)-20, vMaxY=Math.max(vLo.y,vHi.y)+20;
  // Etiqueta compacta LIVE: Chakra Petch (look Thales/Indra) + interlineado amplio
  // LH=BAR=1.6×F1 evita que las filas se superpongan; F0/F1=10.8px = +20% sobre 9px
  // SIN shadow en la tarjeta → etiqueta nítida (el blur venía del shadowBlur difuso)
  const F0=10.8*DPR, F1=10.8*DPR, LH=1.6*F1, PAD=2.7*DPR, BAR=1.6*F0;
  const now=Date.now();

  for(const a of liveAircraft){
    if(a.x<vMinX||a.x>vMaxX||a.y<vMinY||a.y>vMaxY)continue;

    const age=now-a.lastUpdate;
    let alpha=1;
    if(age>20000)alpha=0.6;
    if(age>40000)alpha=0.35;

    const pos=acXY(a);
    if(!isFinite(pos.x)||!isFinite(pos.y))continue;
    ctx.save();
    ctx.globalAlpha=alpha;

    // History trail
    const trail=liveHistory.get(a.hex);
    if(trail&&trail.length>1){
      const tMax=4.5*DPR;
      for(let i=0;i<trail.length-1;i++){
        const tp=acXY(trail[i]);
        const frac=i/(trail.length-1||1);
        const sz=tMax-(tMax*0.6)*frac;
        const hs=sz*0.5;
        ctx.strokeStyle='rgba(0,232,122,.35)';
        ctx.lineWidth=0.8*DPR;
        ctx.strokeRect(tp.x-hs,tp.y-hs,sz,sz);
      }
    }

    // Velocity vector — mismo estilo que simulación PC (leader vector sin flecha)
    if(a.spd>0&&a.hdg>0){
      const vnm=a.spd*vectorMinutes/60;
      const sh=Math.sin(d2r(a.hdg)), ch=Math.cos(d2r(a.hdg));
      const vx=pos.x+sh*nmPx(vnm), vy=pos.y-ch*nmPx(vnm);
      ctx.strokeStyle=a.sel?'rgba(0,240,120,.8)':'rgba(52,167,233,.75)';
      ctx.lineWidth=1.8*DPR;
      ctx.beginPath();ctx.moveTo(pos.x,pos.y);ctx.lineTo(vx,vy);ctx.stroke();
    }

    // Airplane symbol — igual al blip de simulación PC: cuadrado con X, sin relleno
    const col=a.sel?'#00e87a':'#34a7e9';
    const bsz=a.sel?10.5*DPR:7.5*DPR;
    const hs=bsz*0.5;
    ctx.strokeStyle=col;
    ctx.lineWidth=1.6*DPR;
    ctx.shadowBlur=0;
    ctx.strokeRect(pos.x-hs,pos.y-hs,bsz,bsz);
    ctx.beginPath();
    ctx.moveTo(pos.x-hs,pos.y-hs);ctx.lineTo(pos.x+hs,pos.y+hs);
    ctx.moveTo(pos.x+hs,pos.y-hs);ctx.lineTo(pos.x-hs,pos.y+hs);
    ctx.stroke();

    // Selection ring for selected LIVE aircraft
    if(a.sel){
      ctx.beginPath();ctx.arc(pos.x,pos.y,12*DPR,0,Math.PI*2);
      ctx.strokeStyle='rgba(0,240,120,.7)';ctx.lineWidth=1.4*DPR;
      ctx.shadowColor='rgba(0,240,120,.25)';ctx.shadowBlur=8*DPR;
      ctx.stroke();ctx.shadowBlur=0;
    }

    // ── Etiqueta LIVE compacta: 3 líneas — 1) identificación 2) nivel+velocidad 3) tipo (sin rumbo) ──
    const fl=a.alt>0?'FL'+String(Math.round(a.alt/100)).padStart(3,'0'):'---';
    const gs=a.spd>0?String(Math.round(a.spd))+' kt':'---';
    const tipo=a.tipo||'';
    const lblX=pos.x+a.lblX*DPR, lblY=pos.y+a.lblY*DPR;
    const staleMark=age>40000?' ?':'';
    const t0=(a.cs||'---')+staleMark;
    const t1=fl+' '+gs;
    const t2=tipo;

    // Leader line from label to aircraft blip — fina
    ctx.strokeStyle='rgba(52,167,233,.28)';
    ctx.lineWidth=1.08*DPR;
    ctx.beginPath();
    ctx.moveTo(lblX+5.4*DPR,lblY+BAR*0.3);
    ctx.lineTo(pos.x,pos.y);
    ctx.stroke();

    // Measure widths — tipografía radar (Chakra Petch, estilo Thales/Indra)
    const FONT='Chakra Petch,Share Tech Mono,monospace';
    ctx.font=`bold ${F0}px ${FONT}`;
    const w0=ctx.measureText(t0).width;
    ctx.font=`${F1}px ${FONT}`;
    const w1=ctx.measureText(t1).width;
    const w2=ctx.measureText(t2).width;
    const boxW=Math.max(w0,w1,w2)+PAD*2.4;
    const boxH=BAR+LH*2+PAD;
    const bx=lblX-2.88*DPR, by=lblY-BAR*0.5;

    // ── Background card — negro sólido SIN sombra (nítido), borde cyan ──
    ctx.fillStyle='rgba(0,0,0,.93)';
    roundRect(ctx,bx,by,boxW,boxH,1.8*DPR);ctx.fill();
    ctx.strokeStyle='rgba(52,167,233,.65)';
    ctx.lineWidth=1.44*DPR;
    roundRect(ctx,bx,by,boxW,boxH,1.8*DPR);ctx.stroke();

    // ── Header bar tint — cyan ──
    ctx.fillStyle='rgba(52,167,233,.08)';
    roundRect(ctx,bx,by,boxW,BAR,1.8*DPR);ctx.fill();

    // ── Row 0: Callsign (header) — bold cyan ──
    ctx.textBaseline='top';
    ctx.font=`bold ${F0}px ${FONT}`;
    ctx.fillStyle='#34a7e9';
    ctx.textAlign='left';
    ctx.fillText(t0,bx+PAD,by+2.16*DPR);

    // ── Row 1: FL + GS + HDG — bright cyan ──
    ctx.font=`bold ${F1}px ${FONT}`;
    ctx.fillStyle='rgba(52,167,233,.95)';
    ctx.fillText(t1,bx+PAD,by+BAR);

    // ── Row 2: Aircraft type — dimmer cyan ──
    ctx.fillStyle='rgba(52,155,210,.7)';
    ctx.fillText(t2,bx+PAD,by+BAR+LH);

    ctx.restore();
  }
  }catch(e){
    console.error('[LIVE] drawLiveAircraft:',e);
    try{ctx.restore();}catch(_){}
  }
}

// ─── Status overlay: shows LIVE diagnostics on screen ───
function drawLiveStatusOverlay(){
  if(!liveEnabled)return;
  try{
    const sz=11*DPR, pad=4*DPR;
    const x=W-220*DPR, y=H-60*DPR;
    ctx.save();
    ctx.globalAlpha=0.85;
    ctx.fillStyle='rgba(0,0,0,.8)';
    ctx.fillRect(x,y,210*DPR,52*DPR);
    ctx.strokeStyle='rgba(0,232,122,.4)';
    ctx.lineWidth=0.8*DPR;
    ctx.strokeRect(x,y,210*DPR,52*DPR);
    ctx.textAlign='left';ctx.textBaseline='top';
    ctx.font='bold '+sz+'px Share Tech Mono,monospace';
    const color=liveStatus==='OK'?'#00e87a':liveStatus==='EMPTY'?'#808080':'#ffa030';
    ctx.fillStyle=color;
    ctx.fillText('LIVE ADS-B: '+liveStatus,x+pad,y+pad);
    ctx.font=(sz-1)+'px Share Tech Mono,monospace';
    ctx.fillStyle='rgba(255,180,180,.7)';
    ctx.fillText('Aviones: '+liveAircraft.length+'  Source: '+liveSource,x+pad,y+pad+sz+2*DPR);
    ctx.fillText('OK:'+liveDebug.ok+' Fail:'+liveDebug.fail+' Ref#'+liveDebug.calls,x+pad,y+pad+(sz+2*DPR)*2);
    ctx.restore();
  }catch(e){}
}

function toggleLive(){
  liveEnabled=!liveEnabled;
  const btn=document.getElementById('liveBtn');
  btn.classList.toggle('on',liveEnabled);
  btn.classList.toggle('off',!liveEnabled);
  if(liveEnabled){
    liveDebug.calls=0;liveDebug.ok=0;liveDebug.fail=0;liveDebug.cacheHits=0;liveDebug.lastLog=0;
    if(!LIVE_PROXY){
      liveStatus='NO-PROXY';
      sysLog('LIVE ADS-B: activado SIN SERVIDOR — usando cors.lol + adsb.lol + OpenSky');
      console.warn('[LIVE] ═══ SIN SERVIDOR ═══ usando CORS proxies públicos');
    }else{
      liveStatus='CONNECTING';
      sysLog('LIVE ADS-B: activado — Flightradar24 scraper via server | '+location.href.substring(0,40));
    }
    fetchLiveAll();
    liveTimer=setInterval(fetchLiveAll, liveMode?LIVE_REFRESH_MS:SIM_LIVE_REFRESH_MS);
  }else{
    sysLog('LIVE ADS-B: desactivado');
    liveStatus='OFF';
    if(liveTimer){clearInterval(liveTimer);liveTimer=null;}
    liveAircraft=[];
    liveMap.clear();
    liveHistory.clear();
    _banMap.clear();
    _cache.clear();
    const badge=document.getElementById('liveBadge');
    badge.style.display='none';
    forceRedraw();
  }
}

// ════════════════════════════════════════════════════
//  HIT TESTS
// ════════════════════════════════════════════════════
function blipAt(x,y,thresh){
  let best=-1,bd=thresh;
  aircraft.forEach((a,i)=>{if(a.landed)return;
    const p=acXY(a),d=Math.hypot(p.x-x,p.y-y);
    if(d<bd){bd=d;best=i;}});
  // Also check live aircraft blips (return aircraft.length+i for live)
  if(liveEnabled)liveAircraft.forEach((a,i)=>{
    const p=acXY(a),d=Math.hypot(p.x-x,p.y-y);
    if(isFinite(d)&&d<bd){bd=d;best=aircraft.length+i;}
  });
  return best;
}
function lblAt(x,y,pad){
  // pad>0 amplía el área táctil sin mover la etiqueta dibujada
  pad=Number(pad)||0;
  // Must match drawAC() draw order: southmost (lower y) last = on top
  const order=[...aircraft.keys()].filter(i=>!aircraft[i].landed).sort((a,b)=>aircraft[a].y-aircraft[b].y);
  for(let oi=order.length-1;oi>=0;oi--){
    const i=order[oi];
    const pos=acXY(aircraft[i]),a=aircraft[i];
    // MUST match drawLabel() exactly: F0=14, F1=11, all bold
    const F0=14*DPR*labelScale,F1=11*DPR*labelScale,LH=F1*0.92,PAD=2.5*DPR*labelScale,BAR=F0*0.95;
    const lbx=pos.x+a.lblX*DPR, lby=pos.y+a.lblY*DPR;
    const bx=lbx-pad, by=lby-BAR*0.5-pad;
    // Measure approximate label width to match drawLabel's boxW
    ctx.font=`bold ${F0}px Share Tech Mono,monospace`;
    const callsign=a.id||'';
    const ssrCode=(a.ssr||'0000');
    const w0=ctx.measureText(callsign+'  '+ssrCode).width;
    ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
    const w1=ctx.measureText('FL000 +00 FL000').width;
    const w2=ctx.measureText('000 000° A320/M').width;
    const w3=ctx.measureText('I000 M000 SA000').width;
    // Row 4: SID de salida (solo despegues, ≤5000 ft) + TXT → filas extra
    const _sid=sidLabelText(a);
    const wSid=_sid?ctx.measureText(_sid).width:0;
    const wTxt=a.txt?ctx.measureText(a.txt).width:0;
    const boxW=Math.max(w0,w1,w2,w3,wSid,wTxt,(a.opcode?ctx.measureText(a.opcode).width+30*DPR:0))+PAD*2.4;
    const extraRows=((a.opcode||a.txt)?1:0)+(_sid?1:0);
    const boxH=BAR+LH*(3+extraRows)+PAD;
    if(x>=bx&&x<=bx+boxW+pad*2&&y>=by&&y<=by+boxH+pad*2)return i;
  }return -1;
}
// LIVE label hit test — match drawLiveAircraft label box
function liveLblAt(x,y,pad){
  pad=Number(pad)||0;
  if(!liveEnabled||!liveAircraft.length)return-1;
  const F0=12*DPR, F1=12*DPR, LH=F1*1.05, PAD=3*DPR, BAR=F0*0.95;
  const FONT='JetBrains Mono,Share Tech Mono,monospace';
  for(let i=liveAircraft.length-1;i>=0;i--){
    const a=liveAircraft[i],pos=acXY(a);
    if(!isFinite(pos.x)||!isFinite(pos.y))continue;
    const lblX=pos.x+a.lblX*DPR, lblY=pos.y+a.lblY*DPR;
    ctx.font=`bold ${F0}px ${FONT}`;
    const w0=ctx.measureText((a.cs||'---')).width;
    ctx.font=`bold ${F1}px ${FONT}`;
    const w1=ctx.measureText('FL000   000 kt   000°').width;
    const w2=ctx.measureText(a.tipo||'').width;
    const boxW=Math.max(w0,w1,w2)+PAD*2.4;
    const boxH=BAR+LH*2+PAD;
    const bx=lblX-2*DPR-pad, by=lblY-BAR*0.5-pad;
    if(x>=bx&&x<=bx+boxW+pad*2&&y>=by&&y<=by+boxH+pad*2)return i;
  }return -1;
}
function _touchLabelPad(){return 12*DPR*Math.max(1,_touchBoost);}
// Calibración táctil (corrige offset/escala en tablets con zoom/DPR raro)
const TOUCHCAL_KEY='scel_touch_cal_v1';
const TOUCHCAL_SKIP_KEY='scel_touch_cal_skip_v1';
let _touchCal={dx:0,dy:0,sx:1,sy:1,ok:false,ts:0};
let _touchCalSkipUntil=0,_tcHadOk=false;
let _touchSeenAt=0;          // última vez que el navegador entregó un touchstart real
let _touchMissCount=0;       // toques sin objetivo (para autocomprobación)
let _tcPoints=[],_tcTargets=[],_tcStage=null;
function _loadTouchCal(){
  try{
    const raw=localStorage.getItem(TOUCHCAL_KEY);
    if(!raw)return;
    const o=JSON.parse(raw);
    if(o&&Number.isFinite(o.dx)&&Number.isFinite(o.dy)){
      _touchCal={dx:+o.dx||0,dy:+o.dy||0,sx:+o.sx||1,sy:+o.sy||1,ok:!!o.ok,ts:+o.ts||0};
    }
  }catch(e){}
}
function _saveTouchCal(){try{localStorage.setItem(TOUCHCAL_KEY,JSON.stringify(_touchCal));}catch(e){}}
function _resetTouchCal(){_touchCal={dx:0,dy:0,sx:1,sy:1,ok:false,ts:Date.now()};_saveTouchCal();}
_loadTouchCal();
try{_touchCalSkipUntil=Number(localStorage.getItem(TOUCHCAL_SKIP_KEY)||0)||0;}catch(e){}
function _isTouchEvent(e){
  return !!(e&&(e.changedTouches||e.touches||e.pointerType==='touch'||e.sourceCapabilities&&e.sourceCapabilities.firesTouchEvents));
}
function _rawCanvasXY(clientX,clientY){
  let rect=RC.getBoundingClientRect();
  // Si el canvas aún no tiene layout (selector de dispositivo visible),
  // usa el viewport como referencia: #app es fixed inset:0.
  if(rect.width<2||rect.height<2){
    rect={left:0,top:0,width:window.innerWidth||1,height:window.innerHeight||1};
  }
  // Mapea coordenadas CSS -> píxeles reales del canvas. Usar width/rect.width
  // (no DPR fijo) absorbe zoom de navegador, visualViewport y escalado de GPU.
  const sx=RC.width/(rect.width||1);
  const sy=RC.height/(rect.height||1);
  return{x:(clientX-rect.left)*sx,y:(clientY-rect.top)*sy};
}
function canvasXY(e){
  const t=(e.changedTouches&&e.changedTouches[0])||(e.touches&&e.touches[0])||e;
  let p=_rawCanvasXY(t.clientX,t.clientY);
  // La calibración se aplica SOLO a entradas táctiles; el mouse conserva la
  // correspondencia 1:1 de siempre.
  if(_isTouchEvent(e)&&_touchCal.ok){
    p={x:(p.x-_touchCal.dx)*(_touchCal.sx||1),
       y:(p.y-_touchCal.dy)*(_touchCal.sy||1)};
  }
  return p;
}
function _touchCapable(){
  return (navigator.maxTouchPoints||0)>0 || ('ontouchstart' in window);
}
function _touchCalIsStale(){
  if(_touchCalSkipUntil>Date.now())return false;
  const maxAge=45*24*60*60*1000; // 45 días
  return !_touchCal.ok || (Date.now()-(_touchCal.ts||0))>maxAge;
}
function _tcSetMsg(t){const el=document.getElementById('tcMsg');if(el)el.textContent=t;}
function _tcPlaceTargets(){
  const stage=document.getElementById('tcStage');
  if(!stage)return;
  _tcStage=stage;
  _tcTargets=[...stage.querySelectorAll('.tc-target')];
  const pos=[[0.22,0.28],[0.78,0.72]];
  _tcTargets.forEach((el,i)=>{
    el.style.left=(pos[i][0]*100)+'%';
    el.style.top=(pos[i][1]*100)+'%';
    el.classList.remove('done');
    el.textContent=String(i+1);
  });
}
function _tcTargetCenter(el){
  const r=el.getBoundingClientRect();
  return{x:r.left+r.width/2,y:r.top+r.height/2};
}
function _tcRecordPoint(clientX,clientY,el){
  const idx=Number(el.dataset.i);
  if(_tcPoints.some(p=>p.i===idx))return;
  const c=_tcTargetCenter(el);
  const raw=_rawCanvasXY(clientX,clientY);
  const exp=_rawCanvasXY(c.x,c.y);
  _tcPoints.push({i:idx,raw,exp});
  el.classList.add('done');
  _tcSetMsg('Punto '+(idx+1)+' registrado. '+( _tcPoints.length<2?'Toca el otro círculo.':'Calculando…'));
  if(_tcPoints.length>=2)_tcFinishCal();
}
function _tcFinishCal(){
  const a=_tcPoints.find(p=>p.i===0),b=_tcPoints.find(p=>p.i===1);
  if(!a||!b){_tcSetMsg('Faltan puntos. Reinicia la calibración.');return;}
  const ex=b.exp.x-a.exp.x, ey=b.exp.y-a.exp.y;
  const rx=b.raw.x-a.raw.x, ry=b.raw.y-a.raw.y;
  if(Math.abs(ex)<30||Math.abs(ey)<30){_tcSetMsg('No se pudo medir. Reinicia y toca los centros.');return;}
  const sx=rx/ex, sy=ry/ey;
  if(!isFinite(sx)||!isFinite(sy)||sx<0.55||sx>1.8||sy<0.55||sy>1.8){
    _tcSetMsg('Calibración fuera de rango. Reinicia y toca los centros con precisión.');
    return;
  }
  const dx=a.raw.x-a.exp.x/sx;
  const dy=a.raw.y-a.exp.y/sy;
  _touchCal={dx,dy,sx,sy,ok:true,ts:Date.now()};
  _saveTouchCal();
  _tcSetMsg('✓ Calibración aplicada · escala '+sx.toFixed(2)+'× / '+sy.toFixed(2)+'×');
  try{sysLog('TÁCTIL · calibrado · escala '+sx.toFixed(2)+'× / '+sy.toFixed(2)+'×');}catch(e){}
  setTimeout(()=>closeTouchCal(),850);
}
function closeTouchCal(){
  const cal=document.getElementById('touchCal');
  if(cal){cal.style.display='none';cal.setAttribute('aria-hidden','true');}
  // Si se omite sin calibrar, no volver a abrir automáticamente por 24 h.
  if(!_tcHadOk&&!_touchCal.ok){
    _touchCalSkipUntil=Date.now()+24*60*60*1000;
    try{localStorage.setItem(TOUCHCAL_SKIP_KEY,String(_touchCalSkipUntil));}catch(e){}
  }
  _tcPoints=[];forceRedraw();
}
function startTouchCal(showAnyway){
  const cal=document.getElementById('touchCal');
  if(!cal)return;
  _tcHadOk=_touchCal.ok;
  // Al calibrar desde el selector de dispositivo el canvas aún está oculto;
  // _rawCanvasXY usa el viewport como respaldo para que la medición sea válida.
  _tcPoints=[];_tcPlaceTargets();
  _tcSetMsg('Toca con el dedo el centro de cada círculo (2 puntos).');
  cal.style.display='flex';cal.setAttribute('aria-hidden','false');
  requestAnimationFrame(()=>{_tcPlaceTargets();});
  try{sysLog(showAnyway?'TÁCTIL · calibración manual · toca los 2 círculos':'TÁCTIL · autocalibración · toca los 2 círculos');}catch(e){}
}
function _tcBind(){
  const stage=document.getElementById('tcStage');
  if(!stage||stage.dataset.bound)return;
  stage.dataset.bound='1';
  const handler=e=>{
    const el=e.target.closest&&e.target.closest('.tc-target');
    if(!el)return;
    e.preventDefault();e.stopPropagation();
    const t=(e.changedTouches&&e.changedTouches[0])||e;
    _tcRecordPoint(t.clientX,t.clientY,el);
  };
  if('onpointerdown' in window)stage.addEventListener('pointerdown',handler,{passive:false});
  else stage.addEventListener('touchstart',handler,{passive:false});
}
_tcBind();
function _autoTouchCal(){
  if(!_touchCapable())return;
  if(_touchCalIsStale()){
    setTimeout(()=>startTouchCal(false),650);
  }
}

// ════════════════════════════════════════════════════
//  INPUT HANDLERS
// ════════════════════════════════════════════════════
// Mouse
RC.addEventListener('mousedown',e=>{
  const{x,y}=canvasXY(e);
  // Right-click on label → show context popup
  if(e.button===2){
    const li=lblAt(x,y);
    if(li>=0){
      // Click derecho en el CAMPO DE NIVEL (CFL, 3.er segmento de Row1)
      // → picker emergente de niveles; en el resto de la etiqueta → menú contextual
      if(lblCflAt(x,y,li)){showCflCtx(li,e.clientX,e.clientY);return;}
      showHoldCtx(li,e.clientX,e.clientY);return;
    }
    if(liveEnabled){
      const lli=liveLblAt(x,y);
      if(lli>=0){showLiveCtx(lli,e.clientX,e.clientY);return;}
    }
    // Click derecho sobre el símbolo de posición radar → pestaña ROUTE
    const bi=blipAt(x,y,30*DPR);
    if(bi>=0&&bi<aircraft.length&&!aircraft[bi].landed){showRouteCtx(bi,e.clientX,e.clientY);return;}
    return;
  }
  // If a pending RBL is waiting, intercept left-click
  if(_pendingRbl>=0&&e.button===0){
    const bi=blipAt(x,y,30*DPR);
    if(bi>=0){tryCompleteRbl(bi);return;}
    // Click on map (no blip) → create persistent RBL from aircraft to this point
    createRblMapPt(_pendingRbl,screenToNM(x,y));
    _pendingRbl=-1;_rblCursor=null;
    return;
  }
  // If a pending LIVE RBL is waiting, intercept left-click
  if(_pendingLiveRbl&&e.button===0){
    const bi=blipAt(x,y,30*DPR);
    if(bi>=aircraft.length){
      const li=bi-aircraft.length;
      if(li>=0&&li<liveAircraft.length){
        const hex2=liveAircraft[li].hex;
        if(hex2&&hex2!==_pendingLiveRbl){
          createLiveRbl(_pendingLiveRbl,hex2);
          _pendingLiveRbl=null;_liveRblCursor=null;
          forceRedraw();return;
        }
      }
    }
    // Click on map (no live blip) → create RBL from LIVE aircraft to map point
    createLiveRblMapPt(_pendingLiveRbl,screenToNM(x,y));
    _pendingLiveRbl=null;_liveRblCursor=null;
    return;
  }
  // If measuring: left button (0) completes the measurement
  if(_measP1&&!_measP2&&e.button===0){
    _measP2=screenToNM(x,y);forceRedraw();return;
  }
  // Cancel measurement on any click if already complete
  if(_measP1&&_measP2){_measP1=null;_measP2=null;_measCursor=null;forceRedraw();}
  if(centerPickMode){applyCenter(x,y);return;}
  // LIVE label drag
  if(liveEnabled){
    const lli=liveLblAt(x,y);
    if(lli>=0){_liveDragging=lli;const p=acXY(liveAircraft[lli]);_liveDragOX=x-(p.x+liveAircraft[lli].lblX*DPR);_liveDragOY=y-(p.y+liveAircraft[lli].lblY*DPR);return;}
  }
  const li=lblAt(x,y);
  if(li>=0){_dragging=li;const p=acXY(aircraft[li]);_dragOX=x-(p.x+aircraft[li].lblX*DPR);_dragOY=y-(p.y+aircraft[li].lblY*DPR);return;}
  const bi=blipAt(x,y,30*DPR);
  if(bi>=0){selectAC(bi);return;}
  deselect();
});
// Middle mouse button → RBL on blip, else measurement
RC.addEventListener('auxclick',e=>{if(e.button!==1)return;e.preventDefault();
  const{x,y}=canvasXY(e);
  // Check for RBL hit first (cancel existing RBL)
  const hitRbl=rblHitTest(x,y);
  if(hitRbl){cancelRbl(hitRbl);return;}
  // Check for LIVE RBL hit
  if(liveEnabled){
    const lr=liveRblHitTest(x,y);
    if(lr){cancelLiveRbl(lr);return;}
  }
  // Middle-click on a radar blip → start RBL creation
  const bi=blipAt(x,y,30*DPR);
  if(bi>=0){
    if(bi<aircraft.length&&!aircraft[bi].landed){
      // Simulated aircraft blip
      if(_pendingRbl===bi){
        _pendingRbl=-1;_rblCursor=null;sysLog('RBL cancelado');
      } else {
        _pendingRbl=bi;_rblCursor=null;
        sysLog('RBL: '+aircraft[bi].id+' → clic izquierdo en otro BLIP para completar');
      }
      forceRedraw();return;
    } else if(liveEnabled){
      // LIVE aircraft blip (composite index)
      const li=bi-aircraft.length;
      if(li>=0&&li<liveAircraft.length){
        const hex=liveAircraft[li].hex;
        if(!hex){}else if(_pendingLiveRbl===hex){
          _pendingLiveRbl=null;_liveRblCursor=null;sysLog('RBL LIVE cancelado');
        } else {
          _pendingLiveRbl=hex;_liveRblCursor=null;
          sysLog('RBL LIVE: '+(liveAircraft[li].cs||hex)+' → clic izquierdo en otro LIVE BLIP para completar');
        }
        forceRedraw();return;
      }
    }
  }
  // Else: measurement point
  if(_measP2){_measP1=null;_measP2=null;_measCursor=null;forceRedraw();return;}
  _measP1=screenToNM(x,y);_measP2=null;_measCursor=null;
  sysLog('MEDIDA: clic izquierdo para fijar destino');forceRedraw();});
RC.addEventListener('mousemove',e=>{
  const{x,y}=canvasXY(e);
  // Show measurement preview line
  if(_measP1&&!_measP2){
    _measCursor=screenToNM(x,y);forceRedraw();return;
  }
  // Show pending RBL preview line
  if(_pendingRbl>=0&&!_measP1){
    const nm=screenToNM(x,y);
    if(!_rblCursor||_rblCursor.x!==nm.x||_rblCursor.y!==nm.y){
      _rblCursor=nm;forceRedraw();
    }
    return;
  }
  // Show pending LIVE RBL preview line
  if(_pendingLiveRbl&&!_measP1){
    const nm=screenToNM(x,y);
    if(!_liveRblCursor||_liveRblCursor.x!==nm.x||_liveRblCursor.y!==nm.y){
      _liveRblCursor=nm;forceRedraw();
    }
    return;
  }
  // LIVE label drag
  if(_liveDragging>=0){
    const p=acXY(liveAircraft[_liveDragging]);
    liveAircraft[_liveDragging].lblX=(x-_liveDragOX-p.x)/DPR;
    liveAircraft[_liveDragging].lblY=(y-_liveDragOY-p.y)/DPR;
    forceRedraw();return;
  }
  if(_dragging<0)return;
  const p=acXY(aircraft[_dragging]);
  aircraft[_dragging].lblX=(x-_dragOX-p.x)/DPR;
  aircraft[_dragging].lblY=(y-_dragOY-p.y)/DPR;forceRedraw();});
RC.addEventListener('mouseup',()=>{_dragging=-1;_liveDragging=-1;});
RC.addEventListener('mouseleave',()=>{_dragging=-1;_liveDragging=-1;});
RC.addEventListener('contextmenu',e=>{e.preventDefault();}); // prevent native context menu
RC.addEventListener('wheel',e=>{e.preventDefault();
  currentScale=Math.max(SCALE_MIN,Math.min(SCALE_MAX,currentScale*(e.deltaY>0?1.14:.88)));
  updateRangeLabel();forceRedraw();},{passive:false});

// Touch
// Marca que el navegador SÍ está entregando eventos táctiles reales.
RC.addEventListener('touchstart',()=>{_touchSeenAt=performance.now();},{capture:true,passive:true});
RC.addEventListener('touchstart',e=>{e.preventDefault();
  if(e.touches.length>=2){
    // Don't enter pinch mode immediately — could be a two-finger tap
    _twoTouchActive=true;_isPinching=false;_dragging=-1;_liveDragging=-1;_tapBlipIdx=-1;
    _pinchDist0=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,
      e.touches[0].clientY-e.touches[1].clientY);_pinchScale0=currentScale;
    // Average position for tap detection
    _twoTouchPos={x:(e.touches[0].clientX+e.touches[1].clientX)/2,y:(e.touches[0].clientY+e.touches[1].clientY)/2};
    return;
  }
  _twoTouchActive=false;_isPinching=false;_tapMoved=false;_dragging=-1;_liveDragging=-1;_tapBlipIdx=-1;
  const{x,y}=canvasXY(e);_tapSX=x;_tapSY=y;
  if(centerPickMode){applyCenter(x,y);return;}
  // Mismo orden que el mouse: etiqueta LIVE → etiqueta simulada → símbolo radar.
  const pad=_touchLabelPad();
  if(liveEnabled){
    const lli=liveLblAt(x,y,pad);
    if(lli>=0){_liveDragging=lli;const p=acXY(liveAircraft[lli]);_liveDragOX=x-(p.x+liveAircraft[lli].lblX*DPR);_liveDragOY=y-(p.y+liveAircraft[lli].lblY*DPR);return;}
  }
  const li=lblAt(x,y,pad);
  if(li>=0){_dragging=li;const p=acXY(aircraft[li]);_dragOX=x-(p.x+aircraft[li].lblX*DPR);_dragOY=y-(p.y+aircraft[li].lblY*DPR);return;}
  _tapBlipIdx=blipAt(x,y,40*DPR*_touchBoost);},{passive:false});
RC.addEventListener('touchmove',e=>{e.preventDefault();
  if(e.touches.length>=2){
    const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,
      e.touches[0].clientY-e.touches[1].clientY);
    if(!_isPinching && Math.abs(d-_pinchDist0)>5){_isPinching=true;_twoTouchActive=false;}
    if(_isPinching){
      if(_pinchDist0>0){currentScale=Math.max(SCALE_MIN,
        Math.min(SCALE_MAX,_pinchScale0*(_pinchDist0/d)));updateRangeLabel();forceRedraw();}
    }
    return;
  }
  if(_isPinching&&e.touches.length<2){_isPinching=false;return;}
  const{x,y}=canvasXY(e);if(Math.hypot(x-_tapSX,y-_tapSY)>7*DPR*_touchBoost)_tapMoved=true;
  // LIVE label drag (touch move)
  if(_liveDragging>=0){const p=acXY(liveAircraft[_liveDragging]);liveAircraft[_liveDragging].lblX=(x-_liveDragOX-p.x)/DPR;liveAircraft[_liveDragging].lblY=(y-_liveDragOY-p.y)/DPR;forceRedraw();}
  if(_dragging>=0){const p=acXY(aircraft[_dragging]);aircraft[_dragging].lblX=(x-_dragOX-p.x)/DPR;aircraft[_dragging].lblY=(y-_dragOY-p.y)/DPR;forceRedraw();}},{passive:false});
RC.addEventListener('touchend',e=>{e.preventDefault();
  // Two-finger tap?
  if(_twoTouchActive && !_isPinching){
    _twoTouchActive=false;
    const tp=canvasXY({clientX:_twoTouchPos.x,clientY:_twoTouchPos.y,pointerType:'touch'});
    const tx=tp.x,ty=tp.y;
    const pad=_touchLabelPad();
    const li=lblAt(tx,ty,pad);
    if(li>=0){showHoldCtx(li,_twoTouchPos.x,_twoTouchPos.y);return;}
    if(liveEnabled){
      const lli=liveLblAt(tx,ty,pad);
      if(lli>=0){showLiveCtx(lli,_twoTouchPos.x,_twoTouchPos.y);return;}
    }
    // Two-finger tap on blip → RBL start
    const bi=blipAt(tx,ty,40*DPR*_touchBoost);
    if(bi>=0&&bi<aircraft.length&&!aircraft[bi].landed){
      if(_pendingRbl===bi){_pendingRbl=-1;_rblCursor=null;sysLog('RBL cancelado');}
      else{_pendingRbl=bi;_rblCursor=null;sysLog('RBL: '+aircraft[bi].id+' → toca otro BLIP para completar');}
  forceRedraw();clock();
      return;
    }
    return;
  }
  if(_isPinching){_isPinching=false;_twoTouchActive=false;_dragging=-1;_liveDragging=-1;_tapBlipIdx=-1;return;}
  const wasDrag=(_dragging>=0||_liveDragging>=0);_dragging=-1;_liveDragging=-1;
  if(wasDrag&&_tapMoved){_tapBlipIdx=-1;return;}if(_tapMoved){_tapBlipIdx=-1;return;}
  // Pending RBL completion with tap
  if(_pendingRbl>=0){
    if(_tapBlipIdx>=0&&_tapBlipIdx<aircraft.length){tryCompleteRbl(_tapBlipIdx);_tapBlipIdx=-1;return;}
    const{x,y}=canvasXY(e);
    const bi=blipAt(x,y,40*DPR*_touchBoost);if(bi>=0){tryCompleteRbl(bi);return;}
    // Tap on map → persistent RBL from aircraft to this point
    createRblMapPt(_pendingRbl,screenToNM(x,y));
    _pendingRbl=-1;_rblCursor=null;
    return;
  }
  if(_tapBlipIdx>=0){selectAC(_tapBlipIdx);_tapBlipIdx=-1;return;}
  _tapBlipIdx=-1;const{x,y}=canvasXY(e);
  const li=lblAt(x,y,_touchLabelPad());if(li>=0){selectAC(li);return;}
  const bi=blipAt(x,y,40*DPR*_touchBoost);if(bi>=0){selectAC(bi);return;}
  // Autocomprobación: si el usuario toca 3 veces y no engancha ningún blip/
  // etiqueta, probablemente el mapeo táctil está desviado. Abrir calibración.
  if(!_touchCal.ok&&_touchCapable()){
    _touchMissCount++;
    if(_touchMissCount>=3){_touchMissCount=0;setTimeout(()=>startTouchCal(false),180);}
  }
  deselectLive();
  deselect();},{passive:false});
// La tablet puede cancelar el gesto (llamada, notificación, cambio de app):
// limpiar todos los estados para que la próxima pulsación no arrastre una etiqueta fantasma.
RC.addEventListener('touchcancel',e=>{e.preventDefault();
  _dragging=-1;_liveDragging=-1;_tapBlipIdx=-1;_twoTouchActive=false;_isPinching=false;
  forceRedraw();},{passive:false});

// Respaldo Pointer Events: algunos tablets/navegadores embebidos entregan
// pointerdown/pointerup pero NO touchstart (o lo cancelan). Si en 350 ms no
// hubo touch real, procesamos el toque como un tap normal.
let _ptrTap=null;
RC.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch')return;
  _ptrTap={x:e.clientX,y:e.clientY,at:performance.now()};
},{passive:true});
RC.addEventListener('pointerup',e=>{
  if(e.pointerType!=='touch'||!_ptrTap)return;
  const st=_ptrTap;_ptrTap=null;
  if(Math.hypot(e.clientX-st.x,e.clientY-st.y)>14)return;
  const cx=e.clientX,cy=e.clientY;
  setTimeout(()=>{
    // Si el navegador sí entregó touchstart, el camino táctil ya lo resolvió.
    if(_touchSeenAt>=st.at-40)return;
    if(performance.now()-_touchSeenAt<600)return;
    const{x,y}=canvasXY({clientX:cx,clientY:cy,pointerType:'touch'});
    const pad=_touchLabelPad();
    if(liveEnabled){
      const lli=liveLblAt(x,y,pad);
      if(lli>=0){selectAC(aircraft.length+lli);return;}
    }
    const li=lblAt(x,y,pad);if(li>=0){selectAC(li);return;}
    const bi=blipAt(x,y,40*DPR*_touchBoost);if(bi>=0){selectAC(bi);return;}
    deselectLive();deselect();
  },350);
},{passive:true});

// Inline edit
const inpEl=document.getElementById('inlineInput');let _editIdx=-1;
RC.addEventListener('dblclick',e=>{const{x,y}=canvasXY(e);
  aircraft.forEach((a,i)=>{const pos=acXY(a);
    // MUST match drawLabel() exactly: F0=14, F1=11, all bold
    const F0=14*DPR*labelScale,F1=11*DPR*labelScale,LH=F1*0.92,PAD=2.5*DPR*labelScale,BAR=F0*0.95;
    const lbx=pos.x+a.lblX*DPR,lby=pos.y+a.lblY*DPR;
    const bx=lbx,by=lby-BAR*0.5;
    // Estimate box width from callsign text
    ctx.font=`bold ${F0}px Share Tech Mono,monospace`;
    const w0=ctx.measureText(a.id+'  '+(a.ssr||'0000')).width;
    ctx.font=`bold ${F1}px Share Tech Mono,monospace`;
    const w1=ctx.measureText('FL000 +00 FL000').width;
    const _sid2=sidLabelText(a);
    const wSid=_sid2?ctx.measureText(_sid2).width:0;
    const boxW=Math.max(w0,w1,ctx.measureText('I000 M000 SA000').width,wSid)+PAD*2.4;
    // Row 2 (GS line): y from by+BAR+LH to by+BAR+LH*2
    if(x>=bx&&x<=bx+boxW&&y>=by+BAR+LH&&y<=by+BAR+LH*2){_editIdx=i;
      inpEl.value=Math.round(a.tSpd).toString();inpEl.style.display='block';
      inpEl.style.left=(e.clientX-24)+'px';inpEl.style.top=(e.clientY-12)+'px';
      inpEl.focus();inpEl.select();}});});
inpEl.addEventListener('keydown',e=>{if(e.key==='Enter'){const v=parseInt(inpEl.value);
  if(!isNaN(v)&&_editIdx>=0){const vv=Math.max(100,Math.min(350,v));
    const _a=aircraft[_editIdx],_minIas=perfMinIas(_a.alt),_maxIas=perfMaxIas(_a.alt);
    const _ias=Math.round(tasToIas(vv,_a.alt));
    if(_ias<_minIas||_ias>_maxIas){
      sysLog(_a.id+' ✗ '+_ias+'kt fuera de rango performance ('+Math.round(_minIas)+'-'+Math.round(_maxIas)+'kt)');
      readback(_a,'perf_reject',_ias);
    }else{
      atcReact(_a,'spd'); // edición manual = instrucción con retardo de reacción
      _a.tSpd=vv;_a.atcSpd=_ias; // edición manual = instrucción
      sysLog(_a.id+' SPD→'+v+'kt');readback(_a,spdReadbackCmd(_a,_ias),_ias);
    }
  }inpEl.style.display='none';_editIdx=-1;}
  if(e.key==='Escape'){inpEl.style.display='none';_editIdx=-1;}});
inpEl.addEventListener('blur',()=>{inpEl.style.display='none';});

// ════════════════════════════════════════════════════
//  VOICE — READBACK + RECOGNITION
// ════════════════════════════════════════════════════
const vBtn=document.getElementById('voiceBtn');
const vPopup=document.getElementById('voicePopup');
const vText=document.getElementById('voiceText');
const vFbk=document.getElementById('voiceFeedback');
const vHint=document.getElementById('voiceHint');
let recog=null,voiceActive=false;
let _micStream=null,_micPermAsked=false;
// Contadores de reintento de voz (declarados: el script corre en modo estricto "use strict")
let _recogLangTry=0,_noSpeechTries=0;
// _pendingEs/_pendingNeutral: variante del readback pendiente · _spkIcao: ICAO del último hablante NLP
let _ttsUnlocked=false,_pendingReadback='',_pendingEs=true,_pendingNeutral=false,_pendingSeed='',_spkIcao='';
let _entryReportSpeaking=false; // true si el TTS está hablando un reporte de entrada
let _entryReportMsg=''; // mensaje del reporte de entrada que está hablando (para reprogramar si se interrumpe)
let _entryReportEs=true,_entryReportId=''; // idioma + aeronave del reporte (para reprogramarlo con su voz)
// Desbloquear TTS en cualquier interacción del usuario (click/tecla/touch)
// Caché de voces + recarga (getVoices() puede llegar vacío hasta que cargan)
let _ttsVoices=[];
function _refreshVoices(){
  try{_ttsVoices=window.speechSynthesis?(window.speechSynthesis.getVoices()||[]):[];}catch(e){_ttsVoices=[];}
  return _ttsVoices;
}
if(window.speechSynthesis){
  _refreshVoices();
  window.speechSynthesis.onvoiceschanged=()=>{_refreshVoices();console.log('[TTS] voces cargadas:',_ttsVoices.length);};
}
function _unlockTTS(){
  if(_ttsUnlocked||!window.speechSynthesis)return;
  try{window.speechSynthesis.getVoices();}catch(e){}
  // Cargar voces español ANTES de hablar (evita que el "OK" de desbloqueo salga con acento incorrecto)
  _findTTSVoice('latam');
  // AudioContext del squelch VHF (nace en el primer gesto del usuario)
  try{if(!_sfxCtx){const AC=window.AudioContext||window.webkitAudioContext;if(AC)_sfxCtx=new AC();}
    if(_sfxCtx&&_sfxCtx.state==='suspended')_sfxCtx.resume();}catch(e){}
  // Frase corta real: algunos navegadores requieren audio real para desbloquear
  const u=new SpeechSynthesisUtterance('OK');u.volume=0;u.rate=2;u.lang='es-419';
  const sv=_ttsSpanishVoice||_refreshVoices().find(v=>LATAM_ES_LANG.test(v.lang))||
    _refreshVoices().find(v=>/^es/i.test(v.lang)&&!/es[-_]ES/i.test(v.lang));
  if(sv)u.voice=sv;
  try{window.speechSynthesis.speak(u);_ttsUnlocked=true;
    console.log('[TTS] ✓ Desbloqueado · voces:',_refreshVoices().length,
      '· voz ES:',sv?sv.name+' ('+sv.lang+')':'ninguna');
    const b=document.getElementById('readbackBanner');
    if(b){b.textContent='🔊 Voz habilitada';b.style.opacity='1';clearTimeout(b._t);b._t=setTimeout(()=>b.style.opacity='0',3000);}
  }catch(e){console.warn('[TTS] desbloqueo falló:',e);}
}
document.addEventListener('click',_unlockTTS,{once:false});
document.addEventListener('keydown',_unlockTTS,{once:false});
document.addEventListener('touchstart',_unlockTTS,{once:false});
document.addEventListener('pointerdown',_unlockTTS,{once:false});

// Dígitos en inglés PLANO (no alfabeto fonético ICAO): "one eight zero", no "wun tree zero"
// (el usuario pidió fraseología aeronáutica estándar: heading one eight zero)
const DIGEN={'0':'zero','1':'one','2':'two','3':'three','4':'four',
  '5':'five','6':'six','7':'seven','8':'eight','9':'nine'};
const DIGES={'0':'cero','1':'uno','2':'dos','3':'tres','4':'cuatro',
  '5':'cinco','6':'seis','7':'siete','8':'ocho','9':'nueve'};
function spk(n){return String(n).split('').map(d=>DIGEN[d]||d).join(' ');}
function spkes(n){return String(Math.round(n)).split('').map(d=>DIGES[d]||d).join(' ');}
// Dígitos desde STRING (conserva ceros a la izquierda)
function spkesS(s){return String(s).split('').map(d=>DIGES[d]||d).join(' ');}
// Rumbo para habla/display: 0 ≡ 360 (aviación); SIEMPRE 3 dígitos con ceros
// ("010"→"cero uno cero", "020"→"cero dos cero", "000"/"360"→"tres seis cero")
function hdg3(n){let h=Math.round(Number(n)||0)%360;if(h===0)h=360;return String(h).padStart(3,'0');}
// Nivel/valor de 3 dígitos con ceros (FL090 → "090")
function num3(n){return String(Math.round(Number(n)||0)).padStart(3,'0');}
function spkHdgEs(n){return spkesS(hdg3(n));}
function spkHdgEn(n){return hdg3(n).split('').map(d=>DIGEN[d]||d).join(' ');}
// Fixes/waypoints: se leen como palabras, NO se deletrean ("ugola" no "U G O L A")
// Usa pronunciación de normativa.xml si existe, si no lowercase genérico
function spkFix(s){
  const up=String(s||'').toUpperCase();
  if(FIX_PRON[up])return FIX_PRON[up];
  return String(s||'').toLowerCase();
}
function spkFixEs(s){return spkFix(s);}

// ════════════════════════════════════════════════════
//  LECTURA DE STAR/SID — "EROLO8A" → "EROLO OCHO ALFA"
//  El nombre del waypoint se lee tal cual (no se deletrea),
//  el número en español, y la letra en alfabeto aeronáutico.
// ════════════════════════════════════════════════════
const ICAO_ALPHA={'A':'ALFA','B':'BRAVO','C':'CHARLIE','D':'DELTA','E':'ECHO','F':'FOXTROT',
  'G':'GOLF','H':'HOTEL','I':'INDIA','J':'JULIET','K':'KILO','L':'LIMA','M':'MIKE',
  'N':'NOVEMBER','O':'OSCAR','P':'PAPA','Q':'QUEBEC','R':'ROMEO','S':'SIERRA',
  'T':'TANGO','U':'UNIFORM','V':'VICTOR','W':'WHISKEY','X':'XRAY','Y':'YANKEE','Z':'ZULU'};
/** Lee una STAR/SID: nombre tal cual + número en español + letra en alfabeto aeronáutico.
 *  "EROLO8A_17L" → "EROLO OCHO ALFA" · "SIMOK7B_17L" → "SIMOK SIETE BRAVO"
 *  "ANDES1_17L" → "ANDES UNO" (sin letra final)
 *  El nombre del waypoint se lee como palabra (no se deletrea). */
function spkStar(s){
  const up=String(s||'').toUpperCase();
  // Quitar sufijo de pista (ej: _17L, _17R)
  const base=up.split('_')[0];
  // Caso 1: nombre + número + letra (ej: EROLO8A)
  let m=base.match(/^([A-Z]+)(\d+)([A-Z])$/);
  if(m){
    const name=m[1],num=m[2],letter=m[3];
    return spkFixEs(name)+' '+spkesS(num)+' '+(ICAO_ALPHA[letter]||letter);
  }
  // Caso 2: nombre + número sin letra (ej: ANDES1, BAYOS9, KODVO6)
  m=base.match(/^([A-Z]+)(\d+)$/);
  if(m){
    const name=m[1],num=m[2];
    return spkFixEs(name)+' '+spkesS(num);
  }
  // Sin número/letra: leer como palabra
  return spkFixEs(base);
}

// ════════════════════════════════════════════════════
//  VARIANTE EN — misma regla que spkStar pero TODO en inglés:
//  número en dígitos EN y alfabeto ICAO inglés (ALPHA/BRAVO/…).
//  "EROLO8A_17L" → "EROLO eight ALPHA" · evita mezclar ES/EN en la SID.
// ════════════════════════════════════════════════════
const ICAO_ALPHA_EN={'A':'ALPHA','B':'BRAVO','C':'CHARLIE','D':'DELTA','E':'ECHO','F':'FOXTROT',
  'G':'GOLF','H':'HOTEL','I':'INDIA','J':'JULIET','K':'KILO','L':'LIMA','M':'MIKE',
  'N':'NOVEMBER','O':'OSCAR','P':'PAPA','Q':'QUEBEC','R':'ROMEO','S':'SIERRA',
  'T':'TANGO','U':'UNIFORM','V':'VICTOR','W':'WHISKEY','X':'XRAY','Y':'YANKEE','Z':'ZULU'};
/** Lee una STAR/SID en INGLÉS: nombre tal cual + número en inglés + letra ICAO EN. */
function spkStarEn(s){
  const up=String(s||'').toUpperCase();
  const base=up.split('_')[0];
  let m=base.match(/^([A-Z]+)(\d+)([A-Z])$/);
  if(m)return spkFix(m[1])+' '+spk(m[2])+' '+(ICAO_ALPHA_EN[m[3]]||m[3]);
  m=base.match(/^([A-Z]+)(\d+)$/);
  if(m)return spkFix(m[1])+' '+spk(m[2]);
  return spkFix(base);
}

// Detectar voz española para TTS según variante:
//   mode 'latam'   → español latinoamericano preferido (sin acento de España)
//   mode 'neutral' → español latino suave para IBE, sin acento regional de España
let _ttsSpanishVoice=null,_ttsSpanishNeutral=null;
const LATAM_COUNTRIES=new Set(['AR','BO','BR','CL','CO','CR','CU','DO','EC','GT','HN','MX','NI','PA','PE','PY','SV','UY','VE','PR']);
function _callsignCountry(id){
  const s=String(id||'').toUpperCase();
  const m4=CS_META[s.substring(0,4)], m3=CS_META[s.substring(0,3)];
  return ((m4&&m4.country)||(m3&&m3.country))||'';
}
// ES (Iberia) = español de España; CL/MX/resto LATAM = español latinoamericano
const SPANISH_COUNTRIES=new Set([...LATAM_COUNTRIES,'ES']);
// Excepciones: carriers con country LATAM pero que SIEMPRE hablan inglés (ej: TAM/BRA pilots en SCEL)
const FORCE_EN_CARRIERS=new Set(['TAM','UAL','BAW','DAL','AAL']);
// ── IDIOMA ELEGIDO EN FLIGHTS ────────────────────────────────────────
// El generador permite forzar ESPAÑOL o ENGLISH por vuelo. El override
// manda sobre la deducción por prefijo ICAO; sin override no cambia nada.
function _speechLangMap(){
  if(!window._speechLangOv)window._speechLangOv=Object.create(null);
  return window._speechLangOv;
}
function _setSpeechLangOverride(callsign,lang){
  const k=String(callsign||'').toUpperCase();if(!k)return;
  const m=_speechLangMap();
  if(lang==='es'||lang==='en')m[k]=lang;else delete m[k];
}
function _getSpeechLangOverride(id){
  return _speechLangMap()[String(id||'').toUpperCase()]||'';
}
function _speechVoiceModeForId(id){
  const ov=_getSpeechLangOverride(id);
  const icao=String(id||'').substring(0,3).toUpperCase();
  if(ov==='en')return 'en';
  if(ov==='es'){
    const cs=_callsignCountry(id);
    if(cs==='CL')return 'cl';
    if(cs==='MX')return 'mx';
    if(cs==='ES')return 'es';
    return 'latam';
  }
  if(FORCE_EN_CARRIERS.has(icao))return 'en';
  const c=_callsignCountry(id);
  if(c==='CL')return 'cl';
  if(c==='MX')return 'mx';
  if(c==='ES')return 'es';
  if(LATAM_COUNTRIES.has(c))return 'latam';
  return 'en';
}
function _speechLangForId(id){
  const ov=_getSpeechLangOverride(id);
  if(ov)return ov;
  const icao=String(id||'').substring(0,3).toUpperCase();
  if(FORCE_EN_CARRIERS.has(icao))return 'en';
  const c=_callsignCountry(id);
  return SPANISH_COUNTRIES.has(c)?'es':'en';
}
const LATAM_ES_LANG=/^es[-_](?:419|CL|MX|AR|CO|PE|UY|EC|BO|PY|CR|PA|DO|GT|HN|SV|NI)/i;
function _voiceSeed(id){return String(id||'').toUpperCase();}
function _voiceIndex(seed,pool){
  if(!pool||!pool.length)return 0;
  let h=0,s=String(seed||'');
  for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;
  return h%pool.length;
}
// ── VOZ ESTABLE POR HABLANTE (continuidad del diálogo) ──────────────
// getVoices() puede cambiar de orden/contenido entre mensajes: sin caché, el
// mismo callsign recibía otra voz CADA vez → acentos y géneros que saltaban
// (latino↔España, hombre↔mujer). Reglas:
//  (1) pool ordenado de forma DETERMINISTA (por voiceURI) antes del hash;
//  (2) la voz elegida se cachea por hablante ('es:<CALLSIGN>'/'en:<CALLSIGN>')
//      y se reutiliza durante toda la sesión;
//  (3) solo se re-elige si esa voz desaparece del sistema.
const _ttsVoiceCache={};
function _byVoiceUri(a,b){const x=String(a.voiceURI||a.name||a.lang),y=String(b.voiceURI||b.name||b.lang);return x<y?-1:x>y?1:0;}
function _stableVoice(pool,key){
  if(!pool||!pool.length)return null;
  const sorted=pool.slice().sort(_byVoiceUri);
  const cached=_ttsVoiceCache[key];
  if(cached){const hit=sorted.find(v=>v.voiceURI===cached||((v.name||'')+'|'+v.lang)===cached);if(hit)return hit;}
  const v=sorted[_voiceIndex(key,sorted)]||sorted[0];
  _ttsVoiceCache[key]=v.voiceURI||((v.name||'')+'|'+v.lang);
  return v;
}
function _voiceGender(v){
  const s=String((v&&v.name)||(v&&v.voiceURI)||'').toLowerCase();
  if(/\b(female|woman|femen|femenino|mujer)\b/.test(s))return 'f';
  if(/\b(male|man|mascul|masculino|hombre)\b/.test(s))return 'm';
  if(/\b(catalina|aria|jenny|ana|marta|clara|sofia|soledad|elena|paula|carmen|lucia|natalia|samantha|alexa|eva|victoria|patricia|lorena|rosa|antonia|elvira|dalia|paulina|carla|renata|zira|hazel|susan|ava|emma|michelle|kimberly|monica|sara|nora|alicia|veronica|helena|isabel|julia|lola|celia|irene|zoe|maria|laura)\b/.test(s))return 'f';
  if(/\b(lorenzo|guy|george|mark|david|jorge|pablo|carlos|javier|diego|andres|alejandro|rafael|fernando|ignacio|mateo|lucas|martin|daniel|alex|ryan|brian|kevin|steve|michael|robert|john|james|william|richard|thomas|peter|paul|jose|manuel|antonio|francisco|juan|pedro|luis|miguel|julio|alberto)\b/.test(s))return 'm';
  return '';
}
function _nativeFemale(v){return _voiceGender(v)==='f';}
// Género ALEATORIO por piloto, fijado la primera vez que habla y reutilizado
// durante toda la simulación. La semilla es el callsign, no el mensaje.
const _pilotGenderCache=Object.create(null);
function _pilotGender(seed){
  const k=String(seed||'').toUpperCase()||'DEFAULT';
  if(_pilotGenderCache[k])return _pilotGenderCache[k];
  const g=Math.random()<0.5?'f':'m';
  _pilotGenderCache[k]=g;
  console.log('[TTS-GENDER] '+k+' → '+(g==='f'?'MUJER':'HOMBRE'));
  return g;
}
/** Voz estable del género ya asignado al piloto, dentro del pool permitido. */
function _pickGenderVoice(pool,gender,key){
  if(!pool||!pool.length)return null;
  const ranked=_rankVoices(pool);
  const match=ranked.all.filter(v=>_voiceGender(v)===gender);
  const use=match.length?match:ranked.all; // si el sistema no etiqueta género, usar el mejor disponible
  return _stableVoice(use,key)||ranked.all[0]||null;
}
function _findTTSVoice(mode){
  const vv=_refreshVoices();
  const esNative=v=>LATAM_ES_LANG.test(v.lang)&&!/es[-_]?ES/i.test(v.lang)&&!/ga/i.test(v.lang);
  const female=v=>_voiceGender(v)==='f';
  const pickLatam=()=>
    vv.find(v=>/^es[-_]419/i.test(v.lang)&&female(v))||
    vv.find(v=>/^es[-_]419/i.test(v.lang))||
    vv.find(v=>/^es[-_]MX/i.test(v.lang)&&female(v))||
    vv.find(v=>/^es[-_]MX/i.test(v.lang))||
    vv.find(v=>/^es[-_]CL/i.test(v.lang)&&female(v))||
    vv.find(v=>/^es[-_]CL/i.test(v.lang))||
    vv.find(v=>esNative(v)&&female(v))||
    vv.find(v=>esNative(v));
  if(mode==='neutral'){
    _ttsSpanishNeutral=pickLatam();
    return _ttsSpanishNeutral;
  }
  if(mode==='es'){
    // IBE/ES: SIEMPRE voz latina (hombre o mujer), NUNCA es-ES
    _ttsSpanishNeutral=pickLatam();
    return _ttsSpanishNeutral;
  }
  if(mode==='cl' || mode==='mx' || mode==='latam'){
    _ttsSpanishVoice=pickLatam();
    return _ttsSpanishVoice;
  }
  return null;
}

// ══════════════════════════════════════════════════════════════════════
//  VOCES MÁS NATURALES — selección por CALIDAD + prosodia por frases
//  · _voiceScore: prefiere voces "Natural/Neural" y online (Google/Edge)
//    y huye de las TTS5 antiguas (Sabina/Carlos → robóticas).
//  · _splitChunks: parte el readback en frases cortas (comas) y las
//    encadena con pausas reales + tono descendente al final (como RT).
//  · _radioClick: squelch VHF (WebAudio) antes/después de la llamada.
// ══════════════════════════════════════════════════════════════════════
function _hashStr(s){let h=0;s=String(s||'');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h;}
function _voiceScore(v){
  const n=String((v&&v.name)||''),l=String((v&&v.lang)||'');
  let s=0;
  if(/natural|neural/i.test(n))s+=50;              // voces naturales Win10/11 / Edge
  if(/google/i.test(n))s+=30;                       // voces online de Google (fluidas)
  if(/online/i.test(n))s+=15;
  if(v&&v.localService===false)s+=10;               // online > motor local antiguo
  if(/pablo|elvira|dalia|jorge|paulina|carla|renata/i.test(n))s+=12; // voces modernas es
  if(/sabina|carlos/i.test(n))s-=40;                // TTS5 viejo (robótico)
  if(/^es[-_](MX|CL)/i.test(l))s+=16;               // acento MX/CL preferido
  else if(/^es[-_]419/i.test(l))s+=12;
  else if(/^es[-_](AR|CO|PE|UY|EC|BO|PY|CR|PA|DO|GT|HN|SV|NI)/i.test(l))s+=8;
  else if(/^es/i.test(l))s+=4;
  if(/es[-_]ES/i.test(l))s-=80;                     // nunca España (policy del sim)
  if(/^ga/i.test(l))s-=100;
  if(/^en[-_]GB/i.test(l))s-=100;                   // nunca inglés UK
  return s;
}
/** Pool ordenado por calidad + "top tier" (las mejores, para elegir entre ellas). */
function _rankVoices(pool){
  const arr=(pool||[]).map(v=>({v:v,s:_voiceScore(v)}));
  arr.sort((a,b)=>{if(b.s!==a.s)return b.s-a.s;
    const x=String(a.v.voiceURI||a.v.name||''),y=String(b.v.voiceURI||b.v.name||'');
    return x<y?-1:x>y?1:0;});
  const all=arr.map(o=>o.v);
  const top=arr.length?arr.filter(o=>o.s>=arr[0].s-12).map(o=>o.v):all;
  return {all:all,top:top.length?top:all};
}
/** Parte el readback en frases naturales (comas/punto y coma). Frases de
 *  1 palabra se fusionan con la anterior (evita trozos sueltos). Máx 6. */
function _splitChunks(text){
  const parts=String(text||'').replace(/\s+/g,' ').trim().split(/\s*[,;·]\s*/);
  const out=[];
  for(let i=0;i<parts.length;i++){
    const p=parts[i].trim();
    if(!p)continue;
    if(p.split(' ').length<2&&out.length){out[out.length-1]+=', '+p;}
    else out.push(p);
  }
  if(!out.length)out.push(String(text||'').trim());
  return out.slice(0,6);
}
// ── Squelch VHF (WebAudio): click de pulsar/soltar el PTT ─────────────
let _sfxCtx=null;
function _radioClick(vol){
  try{
    if(!_sfxCtx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;_sfxCtx=new AC();}
    if(_sfxCtx.state==='suspended')_sfxCtx.resume();
    const ctx=_sfxCtx,dur=0.045,sr=ctx.sampleRate;
    const buf=ctx.createBuffer(1,Math.max(1,Math.ceil(sr*dur)),sr);
    const d=buf.getChannelData(0);
    for(let i=0;i<d.length;i++){const t=i/d.length;d[i]=(Math.random()*2-1)*(1-t)*(1-t);}
    const src=ctx.createBufferSource();src.buffer=buf;
    const bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1800;bp.Q.value=0.8;
    const g=ctx.createGain();g.gain.value=Math.max(0,Math.min(1,vol||0.4))*0.22;
    src.connect(bp);bp.connect(g);g.connect(ctx.destination);src.start();
  }catch(e){}
}
// ── Campanilla STCA: cuatro tonos cortos (WebAudio, sin archivos) ──
let _stcaActive=false,_stcaLastBell=0;
function _stcaBell(){
  try{
    if(!_sfxCtx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;_sfxCtx=new AC();}
    if(_sfxCtx.state==='suspended')_sfxCtx.resume();
    const c=_sfxCtx,t0=c.currentTime+0.01;
    for(let i=0;i<4;i++){
      const t=t0+i*0.17;
      // Dos parciales con decaimiento exponencial = timbre de campanilla
      [[880,0.16],[1760,0.055]].forEach(function(p){
        const o=c.createOscillator(),g=c.createGain();
        o.type='sine';o.frequency.setValueAtTime(p[0],t);
        g.gain.setValueAtTime(0.0001,t);
        g.gain.exponentialRampToValueAtTime(p[1],t+0.006);
        g.gain.exponentialRampToValueAtTime(0.0001,t+0.115);
        o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+0.12);
      });
    }
  }catch(e){}
}

// ¿Hay una cadena TTS en curso (hablando o entre frases)? Para no solapar
// reportes de entrada con los 110 ms de pausa entre chunks.
let _ttsChainActive=false;
function _ttsBusy(){
  if(_ttsChainActive)return true;
  try{const s=window.speechSynthesis;return !!(s&&(s.speaking||s.pending));}catch(e){return false;}
}

function showReadback(text){
  const b=document.getElementById('readbackBanner');
  if(!b)return;b.textContent='📻 '+text;b.style.opacity='1';
  clearTimeout(b._t);b._t=setTimeout(()=>b.style.opacity='0',8000);
}
let _ttsGen=0; // generación: solo el readback más reciente puede hablar/reintentar
function _ttsSpeakSystem(text,spanish,_retry,neutral,seedId){
  if(!text||!window.speechSynthesis)return;
  const synth=window.speechSynthesis;
  try{synth.cancel();}catch(e){}
  const vv=_refreshVoices();
  const spd=_ttsSpeedMult();
  const speakerKey=seedId||_spkIcao||'DEFAULT';
  const seed=_voiceSeed(speakerKey);
  const seedH=_hashStr(seed);
  // Prosodia estable POR HABLANTE: cada piloto suena distinto (timbre/rutina)
  // pero siempre igual en toda la sesión.
  const spkRateVar=0.94+(seedH%11)/100;       // 0.94 – 1.04
  const spkPitchVar=0.90+((seedH>>>4)%15)/100; // 0.90 – 1.04
  const esPool=vv.filter(v=>/^es/i.test(v.lang)&&!/ga/i.test(v.lang)&&!/es[-_]ES/i.test(v.lang)); // español SIN voces de España (nunca es-ES)
  const esLatamPool=esPool.filter(v=>LATAM_ES_LANG.test(v.lang)&&!/ga/i.test(v.lang));
  const enPool=vv.filter(v=>/^en[-_]US/i.test(v.lang));
  let sv=null,pv=null,baseRate,basePitch,lang;
  if(spanish){
    const vMode=_speechVoiceModeForId(speakerKey);
    // SIEMPRE español latinoamericano (es-419/CL/MX/LATAM), hombre o mujer.
    // NUNCA voces de España (es-ES): también para carriers ES (IBE) → misma voz LATAM.
    // Acentos: primero México/Chile, luego es-419 y el resto de Latinoamérica.
    const preferred=esLatamPool.filter(v=>/^es[-_](MX|CL)/i.test(v.lang));
    const pool=preferred.length?preferred:(esLatamPool.length?esLatamPool:esPool);
    const gender=_pilotGender(seed);
    const ranked=_rankVoices(pool);
    // La preferencia manual del panel solo se respeta si coincide con el género
    // ya asignado al piloto; nunca puede forzar es-ES ni cambiar su voz.
    const prefEs=VOZ.pref('es'),prefV=prefEs?vv.find(x=>String(x.voiceURI||x.name)===prefEs&&LATAM_ES_LANG.test(x.lang)&&_voiceGender(x)===gender):null;
    sv=prefV||_pickGenderVoice(pool,gender,'es:'+seed+':'+gender)||_findTTSVoice(vMode==='cl'?'cl':vMode==='mx'?'mx':'latam')||ranked.all[0];
    if(!sv){console.warn('[TTS] sin voz latina disponible (MX/CL/419/LATAM) · voces es sin es-ES='+esPool.length);return;}
    lang='es-419';
    baseRate=(neutral?0.95:0.93)*spd*spkRateVar;
    basePitch=0.95+(spkPitchVar-0.97); // rango ~0.90–1.02
    console.log('[TTS-VOICE] ESPAÑOL ('+vMode+' · '+(gender==='f'?'MUJER':'HOMBRE')+') → voice="'+(sv.name||sv.lang)+'" lang="'+sv.lang+'" score='+_voiceScore(sv));
  }else{
    // Internacional: SOLO inglés US nativo (nunca en-GB), por calidad y género.
    const gender=_pilotGender(seed);
    const ranked=_rankVoices(enPool);
    const prefEn=VOZ.pref('en'),prefEnV=prefEn?vv.find(x=>String(x.voiceURI||x.name)===prefEn&&/^en[-_]US/i.test(x.lang)&&_voiceGender(x)===gender):null;
    pv=prefEnV||_pickGenderVoice(enPool,gender,'en:'+seed+':'+gender)||ranked.all[0];
    if(!pv){console.warn('[TTS] sin voz inglesa US nativa disponible');return;}
    lang='en-US';
    // Ingles ATC: cadencia serena y articulada, sin volverlo lento.
    // El 0.89 compensa el multiplicador global de velocidad (normalmente 1.10).
    baseRate=0.89*spd*spkRateVar;
    basePitch=0.92+(spkPitchVar-0.97);
    console.log('[TTS-VOICE] INGLÉS ('+(gender==='f'?'MUJER':'HOMBRE')+') → voice="'+(pv.name||pv.lang)+'" lang="'+pv.lang+'" score='+_voiceScore(pv));
  }
  const uttVoice=sv||pv;
  const chunks=_splitChunks(text);
  const gen=++_ttsGen;
  _ttsChainActive=true;
  const n=chunks.length;
  const doSpeak=()=>{
    if(gen!==_ttsGen){return;} // llegó un readback más nuevo → este se descarta
    // Si no hay voz cargada aún, esperar a que onvoiceschanged dispare y reintentar
    if(spanish&&!uttVoice&&_refreshVoices().length===0){
      setTimeout(doSpeak,100);return;
    }
    let i=0;
    const step=()=>{
      if(gen!==_ttsGen){return;}
      if(i>=n){_ttsChainActive=false;_radioClick(0.35);return;} // soltar PTT
      const u=new SpeechSynthesisUtterance(chunks[i]);
      u.voice=uttVoice;u.lang=(uttVoice&&uttVoice.lang)||lang;u.volume=1;
      const isFirst=i===0,isLast=i===n-1;
      // Jitter determinista por chunk (misma semilla → misma cadencia siempre):
      //  · primer chunk (callsign) un poco más lento y grave (se identifica)
      //  · último chunk con tono DESCENDENTE (fin de frase natural)
      const jit=((_hashStr(seed+':'+i)%9)-4)/100; // -0.04 … +0.04
       u.rate=Math.max(0.6,Math.min(1.6,baseRate+(isFirst?-0.04:isLast?0: jit*0.6)));
      u.pitch=Math.max(0.6,Math.min(1.6,basePitch+(isFirst?0.03:isLast?-0.05:jit)));
      let done=false;
       const next=()=>{if(done||gen!==_ttsGen)return;done=true;i++;setTimeout(step,n>1?(spanish?110:145):0);};
      u.onend=next;
      u.onerror=(e)=>{console.warn('[TTS] chunk onerror:',(e&&e.error)||e);next();};
      if(isFirst)_radioClick(0.5); // PTT: click al empezar la transmisión
      try{synth.speak(u);}catch(e){console.warn('[TTS] speak falló:',e);next();}
      // Watchdog: si este chunk no arrancó en 600 ms (bug de colas de Chrome
      // o audio bloqueado), saltar al siguiente en vez de trabar la cadena.
      setTimeout(()=>{
        if(done||gen!==_ttsGen)return;
        if(!synth.speaking&&!synth.pending)next();
      },600);
    };
    step();
    // FIX Chrome/Edge: speak() inmediatamente después de cancel() se "traga" el audio.
    // Verificar que realmente empezó y reintentar la cadena UNA vez.
    setTimeout(()=>{
      if(gen!==_ttsGen)return; // otro readback lo reemplazó → NO reintentar
      if(!synth.speaking&&!synth.pending&&!synth.paused){
        if(!_retry){console.log('[TTS] sin audio → reintentando…');_ttsChainActive=false;_ttsSpeakSystem(text,spanish,true,neutral,seedId);}
        else{_ttsChainActive=false;console.warn('[TTS] SIN AUDIO tras reintento — revisa volumen del sistema o voces instaladas');}
      }
    },400);
  };
  setTimeout(doSpeak,60);
}
// ══════════════════════════════════════════════════════════════════════
//  MOTOR DE VOZ CONMUTABLE (voces · 2026-10)
//   · 'system' (por defecto) → Web Speech del navegador: offline y gratis.
//     La calidad es la de las voces instaladas: Edge en Windows trae las
//     "Natural/Neural" (es-CL-Catalina…) que _voiceScore ya pone primero.
//   · 'azure' → Azure Speech neuronal (es-CL-CatalinaNeural / LorenzoNeural,
//     en-US Aria/Guy): voz chilena real, ~300-900 ms por readback. Requiere
//     clave del nivel gratuito F0 (500.000 caracteres/mes) y conexión.
//     La clave se guarda SOLO en localStorage de este navegador: nunca al repo.
//   · Si Azure falla (sin red, 401, 429, cuota) cae al motor del sistema.
//   · El motor neuronal local evaluado (Kokoro 82M en WASM) se descartó:
//     mide 11-16 s por frase y bloquea la interfaz (INFORME cap. 38).
// ══════════════════════════════════════════════════════════════════════
const VOZ=(function(){
  const LSKEY='scel_voz_motor_v1';
  const st={engine:'system',key:'',region:'brazilsouth',es:'',en:''};
  try{const o=JSON.parse(localStorage.getItem(LSKEY)||'{}');if(o&&typeof o==='object')Object.assign(st,o);}catch(e){}
  const AZ={es:{m:'es-CL-LorenzoNeural',f:'es-CL-CatalinaNeural'},
            en:{m:'en-US-GuyNeural',f:'en-US-AriaNeural'}};
  let audio=null,gen=0;
  const save=()=>{try{localStorage.setItem(LSKEY,JSON.stringify(st));}catch(e){}};
  function status(txt){
    const el=document.getElementById('vozStatus');
    if(el)el.textContent=txt;
    return txt;
  }
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  function ssml(text,spanish,rate,voice){
    const r=Math.round((rate-1)*100);
    return "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='"+(spanish?'es-CL':'en-US')+"'>"+
      "<voice name='"+voice+"'><prosody rate='"+(r>=0?'+':'')+r+"%' pitch='-3%'>"+esc(text)+"</prosody></voice></speak>";
  }
  async function speakAzure(text,spanish,seedId){
    if(!st.key)throw new Error('falta la clave Azure');
    const gender=_pilotGender(seedId||'');
    const voice=AZ[spanish?'es':'en'][gender];
    const rate=Math.max(0.75,Math.min(1.35,_ttsSpeedMult()));
    const my=++gen,t0=performance.now();
    const res=await fetch('https://'+st.region+'.tts.speech.microsoft.com/cognitiveservices/v1',{method:'POST',
      headers:{'Ocp-Apim-Subscription-Key':st.key,'Content-Type':'application/ssml+xml',
               'X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3'},
      body:ssml(text,spanish,rate,voice)});
    if(!res.ok){
      const why=res.status===401?'clave inválida (401)':res.status===403?'clave/recurso sin permiso (403)':
                res.status===429?'cuota agotada (429)':'HTTP '+res.status;
      throw new Error(why);
    }
    const blob=await res.blob();
    if(my!==gen)return true;                       // llegó otro readback: se descarta
    if(audio){try{audio.pause();}catch(e){}}
    const url=URL.createObjectURL(blob);
    audio=new Audio(url);
    audio.onended=()=>{_radioClick(0.35);try{URL.revokeObjectURL(url);}catch(e){}};
    _radioClick(0.5);                              // PTT al empezar a transmitir
    await audio.play();
    const ms=Math.round(performance.now()-t0);
    console.log('[VOZ] azure '+voice+' · '+ms+'ms · '+Math.round(blob.size/1024)+'KB · '+text.slice(0,48));
    status('Azure · '+voice.replace(/Neural$/,'')+' · '+ms+' ms');
    return true;
  }
  return {
    engine:()=>st.engine, hasKey:()=>!!st.key, key:()=>st.key, region:()=>st.region,
    pref:k=>st[k]||'', ssml:ssml, speakAzure:speakAzure, status:status,
    setEngine(e){st.engine=(e==='azure'?'azure':'system');save();vozPaint();},
    setKey(v){st.key=String(v||'').trim();save();vozPaint();},
    setRegion(v){st.region=String(v||'').trim()||'brazilsouth';save();vozPaint();},
    setPref(k,v){st[k]=String(v||'');save();}
  };
})();
/** Botón de motor activo + estado del panel. */
function vozPaint(){
  const s=document.getElementById('vozEngSystem'),a=document.getElementById('vozEngAzure');
  const az=VOZ.engine()==='azure';
  if(s){s.style.color=az?'':'#00d896';s.style.borderColor=az?'':'rgba(0,220,150,.45)';}
  if(a){a.style.color=az?'#00d896':'';a.style.borderColor=az?'rgba(0,220,150,.45)':'';}
  const vv=(_refreshVoices()||[]);
  const n=vv.length;
  const neur=vv.filter(v=>/natural|neural/i.test(String(v.name||''))).length;
  const hint=neur?('· '+neur+' neuronales'):(n?'· sin neuronales — en Edge hay gratis (Catalina/Lorenzo)':'· sin voces en este navegador');
  VOZ.status(az
    ? (VOZ.hasKey()?'Azure neuronal · '+(VOZ.region()||'brazilsouth')+' · clave guardada'
                  :'Azure seleccionado pero SIN clave → se usa el sistema')
    : ('Sistema · '+n+' voces '+hint));
}
function vozRefresh(){
  const vv=(typeof _refreshVoices==='function'?(_refreshVoices()||[]):[]);
  const fill=(sel,re,cur)=>{
    if(!sel)return;
    const list=vv.filter(v=>re.test(String(v.lang||''))&&
      (sel.id!=='vozSelEs'||LATAM_ES_LANG.test(String(v.lang||''))))
      .sort((x,y)=>_voiceScore(y)-_voiceScore(x));
    const best=list[0];
    sel.innerHTML='<option value="">AUTO — '+(best?String(best.name||best.lang||'').replace(/</g,'&lt;'):'mejor disponible')+'</option>'+list.map(v=>{
      const id=String(v.voiceURI||v.name||'');
      const nm=String(v.name||v.lang||'')+' · '+String(v.lang||'');
      return '<option value="'+id.replace(/"/g,'&quot;')+'">'+nm.replace(/</g,'&lt;')+' ['+_voiceScore(v)+']</option>';
    }).join('');
    sel.value=cur||'';
  };
  fill(document.getElementById('vozSelEs'),/^es[-_]/i,VOZ.pref('es'));
  fill(document.getElementById('vozSelEn'),/^en[-_]/i,VOZ.pref('en'));
}
function toggleVozPanel(){
  const p=document.getElementById('vozPanel');if(!p)return;
  const on=(p.style.display==='none');
  p.style.display=on?'block':'none';
  if(on){
    const k=document.getElementById('vozKey');if(k)k.value=VOZ.key();
    const r=document.getElementById('vozRegion');if(r)r.value=VOZ.region();
    vozRefresh();vozPaint();
  }
}
function vozSetEngine(e){VOZ.setEngine(e);if(e==='azure'&&!VOZ.hasKey())VOZ.status('Azure sin clave: pega la clave del portal y pulsa ▶ ESCUCHAR');}
function vozSetPref(k,v){VOZ.setPref(k,v);vozPaint();}
function vozSetKey(v){VOZ.setKey(v);}
function vozSetRegion(v){VOZ.setRegion(v);}
function vozTest(){
  _ttsUnlocked=true; // la prueba del panel no necesita gesto adicional: viene de un click
  _ttsSpeak('LAN uno cero uno, autorizado ascenso para nivel de vuelo uno siete cero',true,false,false,'LAN101');
}
/** Enrutador: Azure si está activo y hay clave; si no, voces del sistema. */
function _ttsSpeak(text,spanish,_retry,neutral,seedId){
  if(!text)return;
  if(VOZ.engine()==='azure'&&VOZ.hasKey()){
    VOZ.speakAzure(text,spanish,seedId||_spkIcao||'').catch(err=>{
      console.warn('[VOZ] Azure no pudo hablar ('+err.message+') → motor del sistema');
      VOZ.status('Azure: '+err.message+' → sistema');
      _ttsSpeakSystem(text,spanish,_retry,neutral,seedId);
    });
    return;
  }
  _ttsSpeakSystem(text,spanish,_retry,neutral,seedId);
}
function sayReadback(text,spanish,neutral,seedId){
  // Si un reporte de entrada está hablando y el ATC da una instrucción,
  // reprogramar el reporte para que no se pierda. El ATC tiene prioridad.
  if(_entryReportSpeaking&&_entryReportMsg){
    _reportQueue.unshift({msg:_entryReportMsg,es:_entryReportEs,id:_entryReportId,ts:0});
    _entryReportSpeaking=false;
    _entryReportMsg='';
  }
  _pendingReadback=text;_pendingEs=!!spanish;_pendingNeutral=!!neutral;_pendingSeed=seedId||'';showReadback(text);if(_ttsUnlocked){_ttsSpeak(text,spanish,false,neutral,seedId);_pendingReadback='';}
}
function resolveCallsign(id,en){
  // `en` omitido → autodetectar por carrier: el número del callsign se habla
  // SIEMPRE en el idioma del piloto (LAN200 → "LAN dos cero cero" en español,
  // DAL123 → "DELTA one two three" en inglés) — nunca mezclar idiomas.
  if(en===undefined)en=(_speechLangForId(id)!=='es');
  if(!id)return id;
  // Prefijo de 4 letras primero (FACH400 → "FACH"), luego el de 3 (LAN200).
  const p4=id.substring(0,4).toUpperCase(), p3=id.substring(0,3).toUpperCase();
  const cs4=CS_MAP[p4];
  const cs=cs4||CS_MAP[p3]|| (p3==='IBE'?'IBERIA':'');
  if(cs){const num=id.substring(cs4?4:3).trim();
    // Número de vuelo SIEMPRE dígito a dígito ("IBERIA111" → "IBERIA uno uno uno",
    // nunca "ciento once" / "doscientos once"). IBE se pronuncia "IBERIA111" junto.
    const numSpoken=/^\d+$/.test(num)?(en?spk(num):spkes(num)):num;
    return cs+(num?(' '+numSpoken):'');}
  // Sin entrada en CS_MAP: dígito a dígito igual (ej. tráfico LIVE)
  const m=id.match(/^([A-Za-z]{2,})(\d+)$/);
  if(m&&m[1].toUpperCase()==='IBE')return 'IBERIA '+(en?spk(m[2]):spkes(m[2]));
  if(m)return m[1].toUpperCase()+' '+(en?spk(m[2]):spkes(m[2]));
  return id;
}
/** Determine speed readback command by comparing current IAS with assigned IAS.
 *  Returns: 'spd_inc' if speeding up, 'spd_red' if slowing down, 'spd_mnt' if same. */
function spdReadbackCmd(ac,assignIas){
  const curIas=Math.round(ac.ias||tasToIas(ac.spd,ac.alt));
  const diff=assignIas-curIas;
  if(diff>3) return 'spd_inc';
  if(diff<-3) return 'spd_red';
  return 'spd_mnt';
}
// Colacion especifica de aproximacion: 001=17L y 003=17R. El OPCODE
// identifica la IAC y no se lee como un nivel de vuelo.
const APPR_OPCODE_ES={
  1:{V17:'autorizado aproximacion VOR pista uno siete izquierda',
     IY:'autorizado aproximacion ILS YANQUI pista uno siete izquierda',
     IZ:'autorizado aproximacion ILS ZULU pista uno siete izquierda',
     IX:'autorizado aproximacion ILS EXREY pista uno siete izquierda',
     IT:'autorizado aproximacion ILS TANGO pista uno siete izquierda',
     RX:'autorizado aproximacion RNP EXREY pista uno siete izquierda',
     IW:'autorizado aproximacion ILS WHISKY pista uno siete izquierda',
     RY:'autorizado aproximacion RNP YANQUI pista uno siete izquierda'},
  3:{V17:'autorizado aproximacion VOR pista uno siete derecha',
     IY:'autorizado aproximacion ILS YANQUI pista uno siete derecha',
     IZ:'autorizado aproximacion ILS ZULU pista uno siete derecha',
     IX:'autorizado aproximacion ILS EXREY pista uno siete derecha',
     RX:'autorizado aproximacion RNP EXREY pista uno siete derecha',
     RT:'autorizado aproximacion RNP TANGO pista uno siete derecha',
     RY:'autorizado aproximacion RNP YANQUI pista uno siete derecha',
     RZ:'autorizado aproximacion RNP ZULU pista uno siete derecha'}
};
function readback(ac,cmd,val,opts){const c=resolveCallsign(ac.id);
  // Códigos de pista 001-005 (aproximación/VFR especial): NO son niveles y el
  // piloto NO los colaciona como nivel — sin readback de climb/descend/level
  // por ninguna vía (selector, pasos FL +/-, voz/NLP). La autorización de
  // aproximación que ACCIONA el código sí se colaciona (appr_ils/appr_visual).
  if((cmd==='climb'||cmd==='descend'||cmd==='level')&&isRwyCode(val))return;
  // Readback del piloto: PRIMERO el callsign, LUEGO la instrucción.
  // Números siempre dígito a dígito (spkes/spk).
  const ph={    hdg_left_es:c+', virando izquierda rumbo '+spkHdgEs(val),
    hdg_right_es:c+', virando derecha rumbo '+spkHdgEs(val),
    hdg_es:c+', rumbo '+spkHdgEs(val),
    climb_es:c+', autorizado ascenso para '+spkCrossAlt(val*100),
    descend_es:c+', autorizado descenso para '+spkCrossAlt(val*100),
    level_es:c+', manteniendo '+spkCrossAlt(val*100),
    spd_red_es:c+', reduciendo a '+spkes(val)+' nudos',
    spd_inc_es:c+', aumentando a '+spkes(val)+' nudos',
    spd_mnt_es:c+', manteniendo '+spkes(val)+' nudos',
    loc_es:c+', interceptando localizador pista uno siete '+(val==='17R'?'derecha':'izquierda'),
    estloc_es:c+', establecido en localizador pista uno siete '+(val==='17R'?'derecha':'izquierda'),
    switch_es:c+', cambio a pista uno siete '+(val==='17R'?'derecha':'izquierda'),
    appr_ils_es:c+', autorizado aproximación ILS pista uno siete '+(val==='17R'?'derecha':'izquierda'),
    appr_visual_es:c+', autorizado aproximación visual pista uno siete '+(val==='17R'?'derecha':'izquierda'),
    vs_climb_es:c+', ascendiendo a '+spkNumEs(val)+' pies por minuto',
    vs_descend_es:c+', descendiendo a '+spkNumEs(val)+' pies por minuto',
    direct_es:c+', directo '+spkFixEs(val),
    hold_es:c+', sobre '+spkFixEs(val)+' ingreso a patrón de espera publicado',
    inheld_es:c+', establecido en espera sobre '+spkFixEs(val),
    twr_es:c+', contacto Santiago Torre uno uno ocho coma uno',
    leave_es:c+', abandonando patrón de espera sobre '+spkFixEs(val)+', reanudo '+(ac.starName?spkStar(ac.starName):'ruta')+' o volando directo a '+spkFixEs(val),
    resume_es:c+', reanudando STAR',
    ident_es:c+', ident',
    hdg_left:c+', turning left heading '+spkHdgEn(val),
    hdg_right:c+', turning right heading '+spkHdgEn(val),
    hdg:c+', heading '+spkHdgEn(val),
    climb:c+', cleared to climb to '+spkCrossAltEn(val*100),
    descend:c+', cleared to descend to '+spkCrossAltEn(val*100),
    level:c+', maintaining '+spkCrossAltEn(val*100),
    spd_red:c+', reducing speed to '+spk(val)+' knots',
    spd_inc:c+', increasing speed to '+spk(val)+' knots',
    spd_mnt:c+', maintaining '+spk(val)+' knots',
    loc:c+', intercepting the ILS runway one seven '+(val==='17R'?'right':'left'),
    estloc:c+', established on the ILS runway one seven '+(val==='17R'?'right':'left'),
    switch:c+', runway change confirmed, runway one seven '+(val==='17R'?'right':'left'),
    appr_ils:c+', cleared ILS approach runway one seven '+(val==='17R'?'right':'left'),
    appr_visual:c+', cleared visual approach runway one seven '+(val==='17R'?'right':'left'),
    vs_climb:c+', climbing at '+spkNumEn(val)+' feet per minute',
    vs_descend:c+', descending at '+spkNumEn(val)+' feet per minute',
    direct:c+', proceeding direct '+spkFix(val),
    hold:c+', at '+spkFix(val)+' entering the published hold',
    inheld:c+', established holding at '+spkFix(val),
    twr:c+', contact Santiago Tower one one eight decimal one',
    leave:c+', leaving the hold at '+spkFix(val)+', resuming '+(ac.starName?spkStarEn(ac.starName):'route')+' or flying direct to '+spkFix(val),
    resume:c+', resuming the STAR',
    ident:c+', ident',};
  // Rechazo por performance (fuera del rango de velocidad permitido)
  ph.perf_reject_es=c+', no es posible cumplir por performance de aeronave';
  ph.perf_reject=c+', unable to comply due to aircraft performance';
  // España/LATAM → español (con acento según carrier); EEUU/resto internacional → inglés.
  const _icao=(ac.id||'').substring(0,3).toUpperCase();
  const useEs=(_speechLangForId(ac.id)==='es');
  const _apprCode=Number(ac.apprCode),_apprOpc=String(ac.opcode||'').replace(/\s+/g,'').toUpperCase();
  const _apprOpcText=useEs&&(_apprCode===1||_apprCode===3)&&
    APPR_OPCODE_ES[_apprCode]&&APPR_OPCODE_ES[_apprCode][_apprOpc];
  if(_apprOpcText&&(cmd==='appr_ils'||cmd==='appr_visual')){
    const txt=c+', '+_apprOpcText;
    console.log('[TTS-ES] '+ac.id+' opcode='+_apprOpc+' → '+txt);
    sayReadback(txt,true,false,ac.id);
    return;
  }
  // Priorizar frases de normativa.xml (fraseología establecida DAP-11);
  // si no existen, usar el diccionario local (ph).
  // IMPORTANTE: {val} se convierte a dígitos hablados (nunca número crudo)
  // para evitar que el motor TTS lea "180" en inglés dentro de texto español.
  // RUMBOS: SIEMPRE 3 dígitos vía hdg3() — "010"→"cero uno cero", "000"≡"360"
  // →"tres seis cero" (nunca "uno cero"/"cero"/"zero"; EN igual: "zero one zero").
  const _isHdgCmd=/hdg/.test(cmd);
  const _fmt=(tpl)=>{if(!tpl)return null;
    const valSpk=_isHdgCmd?(useEs?spkHdgEs(val):spkHdgEn(val))
                          :(useEs?spkesS(String(val)):spk(String(val)));
    const flSpk=useEs?spkesS(num3(val)):spk(num3(val));
    // {nivel}: colación del nivel autorizado con la regla de tres rangos
    // (050→"cinco mil pies" ... 100→"diez mil pies", 110+→"nivel de vuelo").
    const nivelSpk=useEs?spkCrossAlt(val*100):spkCrossAltEn(val*100);
    const fixSpk=useEs?spkFixEs(val):spkFix(val);
    const starSpk=ac.starName?(useEs?spkStar(ac.starName):spkStarEn(ac.starName)):(useEs?'ruta':'route');
    return tpl.replace(/\{cs\}/g,c).replace(/\{val\}/g,valSpk).replace(/\{fix\}/g,fixSpk).replace(/\{fl\}/g,flSpk).replace(/\{nivel\}/g,nivelSpk).replace(/\{star\}/g,starSpk);};
  if(useEs){
    if(NORM[cmd]&&NORM[cmd].es){const txt=_fmt(NORM[cmd].es);console.log('[TTS-ES] '+ac.id+' cmd='+cmd+' → '+txt);sayReadback(txt,true,false,ac.id);}
    else if(ph[cmd+'_es']){console.log('[TTS-ES] '+ac.id+' cmd='+cmd+' (ph) → '+ph[cmd+'_es']);sayReadback(ph[cmd+'_es'],true,false,ac.id);}
  }else{
    if(NORM[cmd]&&NORM[cmd].en){const txt=_fmt(NORM[cmd].en);console.log('[TTS-EN] '+ac.id+' cmd='+cmd+' → '+txt);sayReadback(txt,false,false,ac.id);}
    else if(ph[cmd]){console.log('[TTS-EN] '+ac.id+' cmd='+cmd+' (ph) → '+ph[cmd]);sayReadback(ph[cmd],false,false,ac.id);}
  }
  // Hora de expectativa de aproximación (si la instrucción de espera la incluyó)
  if(cmd==='hold'){
    if(ac.expectAppr){
      const t=ac.expectAppr;
      const expTxt=useEs
        ?c+', preveo autorización de aproximación a las '+spkesS(t.slice(0,2))+' '+spkesS(t.slice(3,5))
        :c+', expect approach clearance at '+spk(t.slice(0,2))+' '+spk(t.slice(3,5));
      sayReadback(expTxt,useEs,false,ac.id);
    }
    // Instrucción de espera INCOMPLETA → el piloto pide confirmación de lo que falta:
    // nivel de ingreso al patrón de espera y/o hora prevista de abandono de la espera.
    if(opts&&(opts.noLevel||opts.noExpect)){
      const asks=[];
      if(opts.noLevel)asks.push(useEs?'confirme nivel de ingreso al patrón de espera':'confirm holding level');
      if(opts.noExpect)asks.push(useEs?'confirme hora prevista de abandono de la espera':'confirm expected time of leaving the hold');
      sayReadback(c+', '+asks.join(useEs?' y ':' and '),useEs,false,ac.id);
    }
  }
}
function matchCS(t){let s=t.toLowerCase();
  // NATO phonetic (inglés)
  const n={'alpha':'a','bravo':'b','charlie':'c','delta':'d','echo':'e','foxtrot':'f',
    'golf':'g','hotel':'h','india':'i','juliet':'j','kilo':'k','lima':'l','mike':'m',
    'november':'n','oscar':'o','papa':'p','quebec':'q','romeo':'r','sierra':'s',
    'tango':'t','uniform':'u','victor':'v','whiskey':'w','xray':'x','yankee':'y','zulu':'z',
    'zero':'0','one':'1','two':'2','three':'3','four':'4','fower':'4','five':'5','fife':'5',
    'six':'6','seven':'7','eight':'8','nine':'9','niner':'9','tree':'3'};
  // Español: números hablados
  const es={'cero':'0','uno':'1','una':'1','dos':'2','tres':'3','cuatro':'4','cinco':'5',
    'seis':'6','siete':'7','ocho':'8','nueve':'9'};
  Object.entries(n).forEach(([k,v])=>{s=s.replace(new RegExp('\\b'+k+'\\b','g'),v);});
  Object.entries(es).forEach(([k,v])=>{s=s.replace(new RegExp('\\b'+k+'\\b','g'),v);});
  const flat=s.replace(/\s+/g,'');
  for(let i=0;i<aircraft.length;i++){const id=aircraft[i].id.toLowerCase();
    if(flat.includes(id)||flat.includes(id.slice(0,3))||s.includes(id.slice(0,3)))return i;}
  // Fallback difuso: callsign mal escuchado por voz (p. ej. "LAM 101" por "LAN 101").
  // Solo si la parte numérica coincide EXACTAMENTE y el prefijo difiere en ≤1 carácter
  // (evita falsos positivos: "LAN 102" nunca resuelve a LAN101 por esta vía).
  const hm=flat.match(/([a-z]{2,4})(\d{2,4})/);
  if(hm){
    for(let i=0;i<aircraft.length;i++){
      const id=aircraft[i].id.toLowerCase();
      const im=id.match(/^([a-z]+)(\d+)$/);
      if(im&&im[2]===hm[2]&&_lev(hm[1],im[1])<=1)return i;
    }
  }
  return -1;
}
// Distancia de Levenshtein (para el fallback difuso de callsign)
function _lev(a,b){
  if(a===b)return 0;
  const m=a.length,n=b.length;
  if(!m)return n;if(!n)return m;
  const dp=Array.from({length:m+1},(_,i)=>[i,...Array(n).fill(0)]);
  for(let j=0;j<=n;j++)dp[0][j]=j;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)
    dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  return dp[m][n];
}

// ════════════════════════════════════════════════════════════════════
//  PILOTO NLP LOCAL — IA por aeronave (nivel 1, sin red, sin LLM)
//  Cada aeronave entiende llamados del controlador en lenguaje libre
//  (español/inglés), valida, responde con fraseología ATC real y ejecuta.
// ════════════════════════════════════════════════════════════════════
let _nlpGuard=false; // evita recursión al re-ejecutar un canonical

// Palabras numéricas ES/EN (unidades, decenas y centenas)
const _NUMS_ALL={
  cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,
  diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,
  dieciseis:16,dieciséis:16,diecisiete:17,dieciocho:18,diecinueve:19,
  veinte:20,veintiun:21,veintiuno:21,veintiuna:21,veintidos:22,veintidós:22,
  veintitres:23,veintitrés:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintiséis:26,
  veintisiete:27,veintiocho:28,veintinueve:29,
  treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,
  cien:100,ciento:100,doscientos:200,doscientas:200,trescientos:300,trescientas:300,
  cuatrocientos:400,cuatrocientas:400,quinientos:500,quinientas:500,
  seiscientos:600,seiscientas:600,setecientos:700,setecientas:700,
  ochocientos:800,ochocientas:800,novecientos:900,novecientas:900,mil:1000,
  zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,
  ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,
  seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,
  sixty:60,seventy:70,eighty:80,ninety:90,hundred:100,thousand:1000};
function _sum(a){return a.reduce((x,y)=>x+y,0);}
// ¿Es un token "dígito" (0-9) o década exacta (10,20,...,90) para lectura ATC dígito-a-dígito?
function _isDigitTok(n){return n<10||(n%10===0&&n<100);}
/** Convierte una secuencia de palabras numéricas a un valor entero. */
function _wordsValue(words,hadY){
  let total=0,stack=[];
  for(const w of words){
    const n=_NUMS_ALL[w];
    if(w==='mil'||w==='thousand'){total+=(stack.length?_sum(stack)*1000:1000);stack=[];}
    else stack.push(n);
  }
  total+=_sum(stack);
  // Lectura ATC dígito-a-dígito: "dos cuarenta"→240 · "tres cinco cero"→350 ·
  // solo si NO había "y" y todos son dígitos/décadas y hay al menos 2 tokens.
  if(!hadY&&stack.length>=2&&stack.every(_isDigitTok)){
    total=0;let s='';
    for(const n of stack)s+=String(n);
    total=parseInt(s);
  }
  return total;
}
/** Encuentra todos los números (dígitos o hablados) con su posición. */
function nlpNumbers(t){
  const out=[];
  let m;const re=/(\d+)/g;
  while((m=re.exec(t)))out.push({v:parseInt(m[1]),s:m.index,e:m.index+m[1].length});
  // Secuencias de palabras numéricas consecutivas (aunque haya "y" o espacios)
  const parts=t.split(/(\s+)/);
  let seq=[],seqStart=-1,seqEnd=-1,hadY=false;
  for(const p of parts){
    if(/^\s+$/.test(p)||p==='')continue;
    const tok=p.toLowerCase().replace(/[^a-záéíóúñ]/g,'');
    if(_NUMS_ALL[tok]!==undefined){
      if(seq.length===0)seqStart=t.indexOf(p);
      seq.push(tok);seqEnd=seqStart+p.length;
      if(tok==='y'||tok==='and')hadY=true;
    }else if(seq.length>0){
      const v=_wordsValue(seq,hadY);
      out.push({v,s:seqStart,e:seqEnd,words:seq.slice()});
      seq=[];hadY=false;
    }
  }
  if(seq.length>0){const v=_wordsValue(seq,hadY);out.push({v,s:seqStart,e:seqEnd,words:seq.slice()});}
  out.sort((a,b)=>a.s-b.s);
  return out;
}
// Números hablados inverso (para reportes del piloto)
const _SMALL=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince'];
function _decEs(d){
  if(d<16)return _SMALL[d]||String(d);
  if(d<20)return {16:'dieciséis',17:'diecisiete',18:'dieciocho',19:'diecinueve'}[d];
  const t={20:'veinte',30:'treinta',40:'cuarenta',50:'cincuenta',60:'sesenta',70:'setenta',80:'ochenta',90:'noventa'}[Math.floor(d/10)*10];
  return d%10===0?t:t+' y '+_SMALL[d%10];
}
// ── Regex de acción compartidos (nlpAction + splitInstructions) ──────────────
// Se construyen dinámicamente desde LANG_IMPLICITO (sección "lenguaje" de
// fraseologia_editada.json, editable en FRASES → LENGUAJE) por _buildLangRegexes().
// Estilo prefijo (sin \b final): "gir" matchea "gire/gira/girar", "sub" matchea "suba/subir".
// Valor numérico MÁS CERCANO a la palabra de acción (independiente del orden de palabras):
// "240 a la izquierda" → 240; "nivel 140 ascienda" → 140; "vire a la izquierda rumbo 240 a nivel 140" → 240.
function _valFor(lo,nums,kw){
  const m=lo.match(kw);
  if(!m)return nums.length?nums[nums.length-1].v:null;
  const after=nums.filter(n=>n.s>=m.index+m[0].length);
  if(after.length)return after[0].v;
  const before=nums.filter(n=>n.s<m.index);
  return before.length?before[before.length-1].v:null;
}
// Detección de acción (sinónimos ES/EN, orden importa para desambiguar)
function nlpAction(lo){
  if(/\b(leave|cancel|stop|abort|abandon)\s+(hold|espera)/i.test(lo)||/\b(abandon(?:a|ar)?|leave)\s+(?:la\s+)?espera\b/i.test(lo))return{action:'leave'};
  // Transferencia a torre (antes que otros: "contacto torre" no es saludo ni rumbo)
  if(/\b(?:contact(?:ar|o)?|transfer|traspas[oa]r?|cambi[oa])\s+(?:a\s+|to\s+)?(?:santiago\s+)?(?:torre|tower)\b/i.test(lo))return{action:'twr'};
  if(/\b(pause|freeze|detener)\b/i.test(lo))return{action:'pause'};
  if(/\b(?:unpause|reanud(?:a|ar)|retom(?:a|ar))\b/i.test(lo)&&/star|ruta|route|navegac/i.test(lo))return{action:'resume'};
  if(/\b(?:mant(?:én|enga|ener|enera)\s+rumbo|maintain\s+heading|hold\s+heading|keep\s+heading)\b/i.test(lo))return{action:'holdhdg'};
  // ── Fraseología radar (nuevos comandos) — antes de loc/climb/descend/hold ──
  if(/\bautoriz(?:ado|aci[oó]n)?\s+aproximaci[oó]n\s+(?:ils|visual)\s+pista\s+17/i.test(lo))return{action:'appr'};
  if(/\bvector\b[^\d]*(?:localizador|loc)[^\d]*pista\s+17/i.test(lo))return{action:'vecfinal'};
  if(/\bmach\b/i.test(lo))return{action:'mach'};
  if(/\b(?:ascienda|suba|climb|descienda|baje|descend)\b.*\b(?:por|per)\s+(?:minuto|minute)\b/i.test(lo))return{action:'vsrate'};
  if(/\bcruce\s+[a-z0-9]{3,6}\s+(?:a\s+|en\s+)?(?:nivel\s+de\s+vuelo\s+)?\d{3,5}\s+o\s+superior/i.test(lo))return{action:'cross'};
  if(/\btr[aá]nsito\s+a\s+las?\b/i.test(lo))return{action:'traffic'};
  if(/\bnotif\w*\s+pasando\s+[a-z0-9]{3,6}\b/i.test(lo))return{action:'reportpass'};
  if(/\bnotif\w*\s+establecido\s+(?:en\s+)?patr[oó]n\s+de\s+espera/i.test(lo))return{action:'reporthold'};
  if(/\bnotif\w*\s+nivel\b/i.test(lo))return{action:'reportlevel'};
  if(/\b(localiz|ils|intercept)/i.test(lo)||/\bloc\b/i.test(lo))return{action:'loc'};
  if(/\bident(?:ify|ifique)?\b/i.test(lo))return{action:'ident'};
  let dir=null;
  if(/\b(izquierd|left|derech|right)/.test(lo))dir=/\b(izquierd|left)/.test(lo)?'left':'right';
  if(_RE_HDG.test(lo))return{action:'hdg',dir};
  if(_RE_CLIMB.test(lo))return{action:'climb',dir};
  if(_RE_DESCEND.test(lo))return{action:'descend',dir};
  if(_RE_SPD.test(lo))return{action:'spd',dir};
  if(_RE_DIRECT.test(lo))return{action:'direct',dir};
  if(_RE_HOLD.test(lo))return{action:'hold',dir};
  // "240 a la izquierda" → viraje implícito (dirección + número, sin verbo)
  if(dir&&/\b\d{1,3}\b/.test(lo))return{action:'hdg',dir};
  if(/\b(report|reporta|informa|dime|di|say|qu[eé]\s+(?:nivel|altitud|rumbo|velocidad|heading|altitude|speed))\b/i.test(lo))return{action:'report'};
  if(/\b(cambi[oa]?r?\s+(?:de\s+)?pista|switch\s+(?:to\s+)?runway|change\s+(?:to\s+)?runway)\b/i.test(lo))return{action:'switch'};
  // Corrección: el controlador corrige una desviación de fraseología
  if(/\b(corrige|corrija|error|equivocaci[oó]|correcci[oó]n|correction)\b/i.test(lo)){
    if(/\b(rumbo|heading|hdg)/i.test(lo))return{action:'correccion',tipo:'hdg'};
    if(/\b(nivel|altitud|flight\s+level|fl)/i.test(lo))return{action:'correccion',tipo:'fl'};
    if(/\b(velocidad|speed|nudos|knots)/i.test(lo))return{action:'correccion',tipo:'spd'};
    if(/\b(directo|direct|fix|punto)/i.test(lo))return{action:'correccion',tipo:'fix'};
    return{action:'correccion',tipo:'readback'};
  }
  // Diluciones: preguntas de confirmación del piloto
  if(/\b(confirma|confirme|verifica|verifique|¿me\s+confirma|confirm)\b/i.test(lo)){
    if(/\b(espera|hold|patr[oó]n)/i.test(lo))return{action:'dilucion',tipo:'hold'};
    if(/\b(nivel|altitud|flight\s+level|fl\s*\d)/i.test(lo))return{action:'dilucion',tipo:'level'};
    if(/\b(rumbo|heading|hdg)/i.test(lo))return{action:'dilucion',tipo:'hdg'};
    if(/\b(velocidad|speed|nudos|knots)/i.test(lo))return{action:'dilucion',tipo:'spd'};
    if(/\b(directo|direct)/i.test(lo))return{action:'dilucion',tipo:'direct'};
    if(/\b(pista|runway)/i.test(lo))return{action:'dilucion',tipo:'rwy'};
    if(/\b(torre|torre|tower)/i.test(lo))return{action:'dilucion',tipo:'twr'};
    return{action:'dilucion',tipo:'clarify'};
  }
  return null;
}
// Respuesta hablada del piloto (banner + TTS según región)
function pilotSay(text,acId){
  vFbk.textContent='🎙 '+text;vFbk.style.color='var(--ok)';
  sayReadback(text,_speechLangForId(acId)==='es',false,acId);
}
// Dilución: pregunta de confirmación del piloto usando frases de normativa.xml
// Ej: "¿me confirma autorizado a ugola patrón de espera publicado, nivel de vuelo 280?"
function dilucion(ac,tipo,val,extra){
  const c=resolveCallsign(ac.id);
  const useEs=(_speechLangForId(ac.id)==='es');
  const _fmt=(tpl)=>{if(!tpl)return null;
    // Rumbos (dil_hdg): 3 dígitos con cero inicial — "010"→"cero uno cero"
    const _n=parseInt(val,10);
    const _v=(tipo==='hdg'&&String(val)!==''&&!isNaN(_n))?(useEs?spkHdgEs(_n):spkHdgEn(_n))
              :(useEs?spkesS(String(val)):spk(String(val)));
    const flSpk=useEs?spkesS(num3(val)):spk(num3(val));
    const fixSpk=useEs?spkFixEs(val):spkFix(val);
    return tpl.replace(/\{cs\}/g,c).replace(/\{val\}/g,_v).replace(/\{fix\}/g,fixSpk).replace(/\{fl\}/g,flSpk);};
  const key='dil_'+tipo;
  if(useEs&&NORM[key]&&NORM[key].es){
    const txt=_fmt(NORM[key].es);
    if(txt){pilotSay(txt,ac.id);return true;}
  }else if(NORM[key]&&NORM[key].en){
    const txt=_fmt(NORM[key].en);
    if(txt){pilotSay(txt,ac.id);return true;}
  }
  return false;
}
// Corrección: el controlador corrige una desviación de fraseología
// Usa frases de normativa.xml (correccion > item)
function correccion(ac,instr,wrong,tipo){
  const c=resolveCallsign(ac.id);
  const useEs=(_speechLangForId(ac.id)==='es');
  const _fmt=(tpl)=>{if(!tpl)return null;
    // Rumbos (corr_hdg): el valor se habla dígito a dígito con 3 dígitos
    // ("rumbo cero uno cero") — igual que el readback de rumbo. {instr} (solo
    // en corr_readback/corr_negate, tipo≠hdg) queda crudo como hasta ahora.
    const _wn=parseInt(wrong,10);
    const wSpk=(tipo==='hdg'&&String(wrong).trim()!==''&&!isNaN(_wn))
      ?(useEs?spkHdgEs(_wn):spkHdgEn(_wn)):wrong;
    return tpl.replace(/\{cs\}/g,c).replace(/\{instr\}/g,instr).replace(/\{wrong\}/g,wSpk).replace(/\{val\}/g,wSpk).replace(/\{correct\}/g,wSpk);};
  const key='corr_'+tipo;
  if(useEs&&NORM[key]&&NORM[key].es){
    const txt=_fmt(NORM[key].es);
    if(txt){pilotSay(txt,ac.id);return true;}
  }else if(NORM[key]&&NORM[key].en){
    const txt=_fmt(NORM[key].en);
    if(txt){pilotSay(txt,ac.id);return true;}
  }
  return false;
}
// Aeronave destino: callsign explícito, o selección si hay referencia
function nlpResolveAc(lo){
  let idx=matchCS(lo);
  if(idx<0&&selected>=0&&(/\b(ese|esta|usted|vos|tr[aá]fico|avi[oó]n)\b/i.test(lo)||aircraft.length===1))idx=selected;
  return idx;
}
// Modo de nivel: interpretación FL vs pies
function nlpAltValue(v,lo,nums){
  // "nivel de vuelo 350" / "flight level 350" → FL directo
  if(/nivel\s+de\s+vuelo|flight\s+level|\bfl\b/i.test(lo))return v>=1000?Math.round(v/100):v;
  // "a 10000" o mayor → pies→FL
  if(v>=10000)return Math.round(v/100);
  // "a dos mil / ocho mil / mil quinientos" → pies→FL
  if(/mil|thousand|pies|feet/i.test(lo)&&v<10000)return Math.round(v/100);
  return v; // "sube a 350" = FL350 (ATC)
}
/** Extracción robusta del fix de espera (ES/EN, variaciones no literales).
 *  Acepta: "espere en UGOLA", "hold at UGOLA", "espera sobre UGOLA",
 *  "mantenga patrón de espera publicado", "autorizado hasta UGOLA, mantenga
 *  patrón de espera publicado", "cleared to UGOLA, hold as published",
 *  "ingrese a patrón de espera en UGOLA", "espere en el patrón de espera de UGOLA".
 *  Devuelve el primer candidato que EXISTA en HOLD_PATTERNS (o null). */
function nlpHoldFix(lo){
  const cands=[];
  const push=(m)=>{if(m&&m[1])cands.push(m[1].toUpperCase());};
  // 1) Fix DESPUÉS de la palabra de espera (preposición opcional: "hold UGOLA" y "espere en UGOLA")
  push(lo.match(/\b(?:espera|espere|esperando|hold|holding)\s+(?:(?:en|sobre|a|al|hacia|para|de|del|at|over|in|to|the)\s+)?([a-z0-9]{3,6})\b/));
  push(lo.match(/\b(?:patr[oó]n\s+de\s+espera|holding\s+pattern)\s+(?:publicado\s+)?(?:en|sobre|at|over|de|del|the)?\s*([a-z0-9]{3,6})\b/));
  push(lo.match(/\b(?:ingrese|entre|entrar)\s+(?:a|al|en|el)\s+(?:patr[oó]n\s+de\s+)?espera\s+(?:en|sobre|at|over)?\s*([a-z0-9]{3,6})\b/));
  push(lo.match(/\b(?:mantenga|mantener|maintain)\s+(?:el\s+)?patr[oó]n\s+de\s+espera\s+(?:publicado\s+)?(?:en|sobre|at|over)?\s*([a-z0-9]{3,6})\b/));
  push(lo.match(/\bhold\s+as\s+published\s+(?:at|over)?\s*([a-z0-9]{3,6})\b/));
  // 2) Fix ANTES (fraseología "autorizado hasta X, mantenga patrón de espera publicado")
  if(/\b(?:espera|espere|esperando|hold|holding|patr[oó]n\s+de\s+espera)\b/.test(lo)){
    push(lo.match(/\b(?:autorizad[oa]|cleared)\s+(?:hasta|a|para|to)\s+([a-z0-9]{3,6})\b/));
    push(lo.match(/\b(?:directo|direct)\s+(?:a|to|hacia)?\s*([a-z0-9]{3,6})\b/));
  }
  for(const c of cands){if(HOLD_PATTERNS[c])return c;}
  return null;
}
// Normalización de números hablados dígito a dígito (fraseología ATC real):
// "rumbo uno ocho cero" → "rumbo 180", "nivel de vuelo uno cuatro cero" → "nivel de vuelo 140",
// "velocidad dos cinco cero" → "velocidad 250", "one eight zero" → "180".
// Solo colapsa secuencias de 2+ palabras de dígito único (0-9); los números compuestos
// ("ciento cuarenta", "mil quinientos") los maneja nlpNumbers. No colapsa tras un
// marcador de hora ("a las uno cinco" = 01:05 lo resuelve el fallback de hora hablada).
function _normSpoken(lo){
  const d={'cero':'0','uno':'1','dos':'2','tres':'3','cuatro':'4','cinco':'5',
    'seis':'6','siete':'7','ocho':'8','nueve':'9',
    'zero':'0','one':'1','two':'2','three':'3','four':'4','fower':'4','five':'5','fife':'5',
    'six':'6','seven':'7','eight':'8','nine':'9','niner':'9','tree':'3'};
  const w='(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|zero|one|two|three|four|fower|five|fife|six|seven|eight|nine|niner|tree)';
  let s=lo.replace(new RegExp('\\b'+w+'\\b(?:\\s+'+w+'\\b)+','gi'),(m,off)=>{
    const pre=lo.slice(0,off).trim().toLowerCase();
    if(/\b(?:a\s+las?|at|expect|prevea|hora|time)\s*$/.test(pre))return m;
    return m.trim().split(/\s+/).map(x=>d[x.toLowerCase()]).join('');
  });
  // Palabras de relleno (cortesía) que no aportan instrucción → se eliminan
  s=s.replace(/\b(?:por\s+favor|porfa|please|amablemente|si\s+es\s+tan\s+amable|si\s+es\s+tan\s+gentil|cortesmente|gracias|thank\s+you|thanks)\b/gi,' ');
  return s.replace(/\s+/g,' ').trim();
}
/** Analiza el llamado completo. Devuelve:
 *  {reply} → respuesta directa del piloto (pregunta/rechazo/reporte)
 *  {canonical} → instrucción canónica que ejecuta processVoice (sintaxis clásica)
 *  null → no entendió (cae al parser clásico)
 */
function nlpParse(raw){
  const t=(raw||'').trim();
  if(!t)return null;
  const lo=_normSpoken(t.toLowerCase());
  const idx=nlpResolveAc(lo);
  if(idx<0)return null; // sin aeronave → parser clásico (muestra su hint)
  const ac=aircraft[idx];
  const cs=ac.id;
  const useEs=(_speechLangForId(ac.id)==='es');
  const pt=(es,en)=>useEs?es:en;
  // Callsign HABLADO (compañía + número dígito a dígito) para respuestas de voz.
  // Nota: los canonical siguen usando cs crudo para que matchCS resuelva la aeronave.
  const csS=resolveCallsign(ac.id);
  // Texto sin el callsign: evita que "LAN101" contamine números ("101") o acciones
  const csEsc=cs.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const tNoCS=t.replace(new RegExp(csEsc,'gi'),'');
  const loNoCS=_normSpoken(tNoCS.toLowerCase());
  const act=nlpAction(loNoCS);
  const nums=nlpNumbers(_normSpoken(tNoCS));
  const val=nums.length?nums[nums.length-1].v:null;

  // ── Solo llamada / reportes de estado ──────────────────────
  if(!act){
    // "nivel NNN" sin verbo de dirección → inferir subir/bajar según altitud actual
    if(/\b(?:nivel\s+de\s+vuelo|flight\s+level|nivel|altitud|altitude|\bfl\b)\b/i.test(loNoCS)&&val!=null){
      const fl=nlpAltValue(val,loNoCS,nums);
      if(fl>=10&&fl<=410){
        const cur=Math.round(ac.alt/100);
        return{canonical:cs+' '+(fl>cur?'climb ':'descend ')+fl};
      }
    }
    if(/^(?:call|llam|contact|adelante|al\s+habla|over)\b/i.test(lo)||!nums.length){
      pilotSay(csS+', '+pt('adelante','go ahead'),ac.id);
      return{reply:true,answered:true};
    }
    return null;
  }
  if(act.action==='report'){
    const q=loNoCS;
    let reply=null;
    if(/nivel|altitud|altitude/i.test(q)){
      // Reporte de nivel con la misma regla de tres rangos del resto de informes:
      // si el ATC asigno nivel (atcAlt+cfl) se reporta ese nivel; si no, la altitud actual.
      const vFl=(ac.atcAlt&&ac.cfl)?ac.cfl:Math.round(ac.alt/100);
      reply=csS+', '+(vFl>=110
        ? pt('manteniendo nivel de vuelo','maintaining flight level')+' '+(useEs?spkes(vFl):spk(vFl))
        : (useEs?'manteniendo '+spkCrossAlt(vFl*100):'maintaining '+spkCrossAltEn(vFl*100)));
    }
    else if(/rumbo|heading/i.test(q))reply=csS+', '+pt('rumbo','heading')+' '+(useEs?spkHdgEs(ac.hdg):spkHdgEn(ac.hdg));
    else if(/velocidad|speed/i.test(q))reply=csS+', '+(useEs?spkes(ac.spd||ac.tSpd||0)+' nudos':spk(ac.spd||ac.tSpd||0)+' knots');
    if(reply){pilotSay(reply,ac.id);return{reply:true,answered:true};}
    return null;
  }

  // ── Comandos globales ──────────────────────────────────────
  if(act.action==='leave')return{canonical:cs+' leave hold'};
  if(act.action==='twr')return{canonical:cs+' contact tower'};
  if(act.action==='pause')return{canonical:'pause'};
  if(act.action==='resume')return{canonical:cs+' resume STAR'};
  if(act.action==='holdhdg'){
    if(val!=null&&val<=360)return{canonical:cs+' heading '+val}; // "mantenga rumbo 240" (360 ≡ 000 válido)
    return{canonical:cs+' maintain heading'};
  }
  if(act.action==='loc'){
    const rwy=/\b17\s?(?:derech|r|right)/i.test(loNoCS)?'17R':'17L';
    return{canonical:cs+' loc '+rwy};
  }
  if(act.action==='switch'){
    const rwy=/\b17\s?(?:derech|r|right)|17r/i.test(loNoCS)?'17R':'17L';
    return{canonical:cs+' loc '+rwy};
  }
  if(act.action==='ident')return{canonical:cs+' ident'};

  // ── Fraseología radar (nuevos comandos) ───────────────────
  if(act.action==='appr'){
    const rwy=/\b17\s?(?:derech|r|right)/i.test(loNoCS)?'17R':'17L';
    const vis=/\bvisual\b/i.test(loNoCS);
    return{canonical:cs+' autorizado aproximacion '+(vis?'visual ':'ils ')+'pista 17 '+(rwy==='17R'?'derecha':'izquierda')};
  }
  if(act.action==='vecfinal'){
    const rwy=/\b17\s?(?:derech|r|right)/i.test(loNoCS)?'17R':'17L';
    const dir=/\b(izquierd|left)/i.test(loNoCS)?'izquierda':'derecha';
    if(val==null||val>360)return{reply:csS+', '+pt('¿a qué rumbo?','what heading?')};
    return{canonical:cs+' vector localizador pista 17 '+(rwy==='17R'?'derecha':'izquierda')+' vire '+dir+' rumbo '+String(val%360).padStart(3,'0')};
  }
  if(act.action==='mach'){
    if(val==null)return{reply:csS+', '+pt('¿qué Mach?','what Mach?')};
    const m=val/100;
    if(m<0.6||m>0.9)return{reply:csS+', '+pt('repita el Mach — no válido','repeat Mach — invalid')+', '+csS};
    return{canonical:cs+' mach punto '+String(Math.round(m*100))};
  }
  if(act.action==='vsrate'){
    if(val==null)return{reply:csS+', '+pt('¿a qué razón?','at what rate?')};
    if(val<200||val>6000)return{reply:csS+', '+pt('razón no válida — entre doscientos y seis mil pies por minuto','invalid rate — between two hundred and six thousand feet per minute')+', '+csS};
    const dir=/\b(ascienda|suba|climb)/i.test(loNoCS)?'ascienda':'descienda';
    return{canonical:cs+' '+dir+' '+val+' pies por minuto'};
  }
  if(act.action==='cross'){
    const m=loNoCS.match(/\bcruce\s+([a-z0-9]{3,6})\b/i);
    const fix=m?m[1].toUpperCase():null;
    if(!fix)return{reply:csS+', '+pt('¿qué punto de cruce?','which crossing fix?')};
    if(!WPT[fix])return{reply:csS+', '+spkFixEs(fix)+' '+pt('no está en mi base de datos','is not in my database')+', '+csS};
    if(val==null)return{reply:csS+', '+pt('¿a qué nivel?','at what level?')};
    const isFL=/nivel\s+de\s+vuelo|flight\s+level/i.test(loNoCS)||(val>=100&&val<1000);
    return{canonical:cs+' cruce '+fix+' a '+(isFL?'nivel de vuelo '+val:val+' pies')+' o superior'};
  }
  if(act.action==='traffic')return{canonical:cs+' tráfico a las doce'};
  if(act.action==='reportpass'){
    const m=loNoCS.match(/\bnotif\w*\s+pasando\s+([a-z0-9]{3,6})\b/i);
    const fix=m?m[1].toUpperCase():null;
    if(!fix)return{reply:csS+', '+pt('¿qué punto?','which fix?')};
    if(!WPT[fix])return{reply:csS+', '+spkFixEs(fix)+' '+pt('no está en mi base de datos','is not in my database')+', '+csS};
    return{canonical:cs+' notifique pasando '+fix};
  }
  if(act.action==='reporthold')return{canonical:cs+' notifique establecido en patrón de espera'};
  if(act.action==='reportlevel')return{canonical:cs+' notifique nivel'};

  // ── Valores y validación por acción ────────────────────────
  if(act.action==='hdg'){
    const hv=_valFor(loNoCS,nums,_RE_HDG);
    if(hv==null)return{reply:csS+', '+pt('¿a qué rumbo?','what heading?')};
    if(hv>360)return{reply:csS+', '+pt('repita el rumbo — no válido','repeat heading — invalid')+', '+csS};
    const dir=act.dir?' '+act.dir:'';
    return{canonical:cs+' turn'+dir+' heading '+String(hv%360).padStart(3,'0')};
  }
  if(act.action==='climb'||act.action==='descend'){
    const cv=_valFor(loNoCS,nums,act.action==='climb'?_RE_CLIMB:_RE_DESCEND);
    if(cv==null)return{reply:csS+', '+pt('¿a qué nivel?','what flight level?')};
    const fl=nlpAltValue(cv,loNoCS,nums);
    // Edge: altitudes <2000 pies → ejecución directa (el parser clásico no las soporta)
    if(/mil|thousand|pies|feet/i.test(loNoCS)&&cv<2000){
      const alt=cv;aAltDirect(ac,act.action,alt);
      return{reply:true,answered:true};
    }
    if(fl<10)return{reply:csS+', '+pt('imposible — nivel por debajo de mínimos','unable — below minimums')+', '+csS};
    if(fl>410)return{reply:csS+', '+pt('nivel por encima del techo — repita','above ceiling — repeat')+', '+csS};
    return{canonical:cs+' '+(act.action==='climb'?'climb ':'descend ')+fl};
  }
  if(act.action==='spd'){
    const sv=_valFor(loNoCS,nums,_RE_SPD);
    if(sv==null)return{reply:csS+', '+pt('¿a qué velocidad?','what speed?')};
    if(sv<100)return{reply:csS+', '+pt('velocidad demasiado baja','speed too low')+', '+csS};
    let v=Math.min(ATC_MAX_IAS,sv);
    if(sv>ATC_MAX_IAS)pilotSay(csS+', '+pt('no puedo — limito a tres dos cero nudos','unable — limiting to three two zero knots')+', '+csS,ac.id);
    // Rechazo por performance: velocidad fuera del rango permitido para la altitud
    const minIas=perfMinIas(ac.alt),maxIas=perfMaxIas(ac.alt);
    if(v<minIas||v>maxIas){
      return{reply:csS+', '+pt('no es posible cumplir por performance de aeronave','unable to comply due to aircraft performance')+', '+csS};
    }
    if(/\b(reduce|reduzc|disminu|slow)/i.test(loNoCS))return{canonical:cs+' reduce speed '+v};
    if(/\b(aument|increase|aceler|sube\s+velocidad)/i.test(loNoCS))return{canonical:cs+' increase speed '+v};
    return{canonical:cs+' speed '+v};
  }
  if(act.action==='direct'){
    let m=loNoCS.match(/\b(directo|dir[ií]jase|dir[ií]gete|direct|proceed\s+direct|go\s+direct|vaya\s+directo|ve\s+directo|vaya|ve\s+a|go\s+to)\s+(?:a\s+|to\s+|hacia\s+|hacía\s+)?([a-z0-9]{3,6})\b/i);
    let wptName=m?m[2].toUpperCase():null;
    if(!wptName){
      // Fallback: cualquier fix de la base de datos presente en la frase ("a UGOLA directo")
      const fm=loNoCS.match(/\b([a-z]{3,6})\b/gi);
      if(fm){for(const f of fm){const u=f.toUpperCase();if(WPT[u]&&u!==ac.id.substring(0,3)){wptName=u;break;}}}
    }
    if(!wptName){
      // "vaya a la izquierda" → intención de viraje sin rumbo
      if(/\b(izquierd|left|derech|right)\b/i.test(loNoCS))return{reply:csS+', '+pt('¿a qué rumbo?','what heading?')};
      return{reply:csS+', '+pt('¿directo a qué punto?','direct to which fix?')};
    }
    if(!WPT[wptName])return{reply:csS+', '+spkFixEs(wptName)+' '+pt('no está en mi base de datos','is not in my database')+', '+csS};
    return{canonical:cs+' direct '+wptName};
  }
  if(act.action==='hold'){
    const patName=nlpHoldFix(loNoCS);
    if(!patName)return{reply:csS+', '+pt('¿espera en qué punto?','holding over which fix?')};
    // Nivel de espera si la instrucción lo incluye ("mantenga patrón de espera publicado, nivel de vuelo 140")
    let mFl=loNoCS.match(/\b(?:nivel\s+de\s+vuelo|flight\s+level|\bfl\b)\s+(\d{2,3})\b/i);
    if(!mFl){
      // Fallback: nivel hablado ("nivel de vuelo ciento cuarenta")
      const mPos=loNoCS.match(/\b(?:nivel\s+de\s+vuelo|flight\s+level|\bfl\b)\b/i);
      if(mPos){
        const after=nums.filter(n=>n.s>=mPos.index+mPos[0].length);
        if(after.length&&after[0].v>=20&&after[0].v<600){
          mFl=[null,String(after[0].v)];
        }
      }
    }
    // Hora de expectativa de aproximación ("prevea autorización de aproximación a las 15:30")
    let mTime=loNoCS.match(/\b(?:a\s+las?|at|expect)\s+(\d{1,2})[:h\s]?(\d{2})\b/i);
    if(!mTime){
      // Fallback: hora hablada ("a las quince treinta") usando los números extraídos
      const mPos=loNoCS.match(/\b(?:a\s+las?|at|expect)\b/i);
      if(mPos){
        const after=nums.filter(n=>n.s>=mPos.index+mPos[0].length);
        if(after.length>=2&&after[0].v<24&&after[1].v<60){
          mTime=[null,String(after[0].v).padStart(2,'0'),String(after[1].v).padStart(2,'0')];
        } else if(after.length>=1&&after[0].words&&after[0].words.length>=2){
          // nlpNumbers combina palabras consecutivas en un solo valor ("quince treinta"→45);
          // usar las palabras individuales como HH y MM
          const w0=_NUMS_ALL[after[0].words[0]],w1=_NUMS_ALL[after[0].words[1]];
          if(w0!==undefined&&w1!==undefined&&w0<24&&w1<60){
            mTime=[null,String(w0).padStart(2,'0'),String(w1).padStart(2,'0')];
          }
        }
      }
    }
    let canon=cs+' hold '+patName;
    if(mFl)canon+=' nivel de vuelo '+parseInt(mFl[1]);
    if(mTime)canon+=' expect '+String(parseInt(mTime[1])).padStart(2,'0')+mTime[2];
    return{canonical:canon};
  }
  // Diluciones: preguntas de confirmación del piloto (usa frases de normativa.xml)
  if(act.action==='dilucion'){
    const ac=aircraft[idx];
    if(!ac)return{reply:csS+', '+pt('no identifico la aeronave','unable to identify aircraft')};
    // Extraer valor numérico o fix de la frase si está presente
    let dval=null;
    const mNum=loNoCS.match(/\b(\d{1,3})\b/);
    if(mNum)dval=mNum[1];
    const mFix=loNoCS.match(/\b([a-z]{3,6})\b/i);
    if(!dval&&mFix&&mFix[1].toUpperCase()!==ac.id.substring(0,3))dval=mFix[1].toUpperCase();
    if(dilucion(ac,act.tipo,dval||val||'',act.tipo==='hold'?dval:undefined)){
      return{reply:true,answered:true};
    }
    // Fallback si no hay frase de normativa para este tipo
    return{reply:csS+', '+pt('confirmando instrucción','confirming instruction')+', '+csS};
  }
  // Correcciones: el controlador corrige una desviación de fraseología
  if(act.action==='correccion'){
    const ac=aircraft[idx];
    if(!ac)return{reply:csS+', '+pt('no identifico la aeronave','unable to identify aircraft')};
    // Extraer el valor correcto de la frase
    const mNum=loNoCS.match(/\b(\d{1,3})\b/);
    const mFix=loNoCS.match(/\b([a-z]{3,6})\b/i);
    let wrongVal='';
    if(mNum)wrongVal=mNum[1];
    else if(mFix&&mFix[1].toUpperCase()!==ac.id.substring(0,3))wrongVal=spkFixEs(mFix[1]);
    // La instrucción corregida: usar el último comando del avión
    const instr=ac.lastCmd||'instrucción';
    if(correccion(ac,instr,wrongVal,act.tipo)){
      return{reply:true,answered:true};
    }
    return{reply:csS+', corregido, '+csS};
  }
  return null;
}
// Ejecución directa de nivel <2000 pies (edge que el parser clásico no cubre)
function aAltDirect(ac,action,altFt){
  atcReact(ac,'alt'); // el piloto inicia el ascenso/descenso tras el retardo
  ac.tAlt=altFt;ac.locMode=false;ac.gsMode=false;ac.vectored=true;ac.atcAlt=true;
  const fls=Math.round(altFt/100);
  ac.cfl=fls;ac.assignedFL=fls;ac.selAlt=altFt;
  ac.apprCode=null; // nivel real reemplaza al código de aproximación
  ac.lastCmd=(action==='climb'?'ASCEND':'DESCEND')+' '+altFt+' FT';
  vFbk.textContent='✓ '+ac.id+' '+(action==='climb'?'CLIMB':'DESCEND')+' '+altFt+'ft';
  sysLog(ac.id+' ← IA '+(action==='climb'?'CLIMB':'DESCEND')+' '+altFt+'ft');
  updateSB();forceRedraw();
  readback(ac,levelDir(ac,altFt),fls);
}
// Enviar un llamado (texto o voz). Usa el piloto NLP; fallback al parser clásico.
// Instrucciones MÚLTIPLES en una sola frase ("vire a la izquierda rumbo 240, ascienda a nivel 140").
// Solo divide si hay 2+ acciones distintas (evita romper "espera sobre UGOLA nivel 140 y expect 1530").
function splitInstructions(raw){
  const mi=matchCS(raw);
  if(mi<0)return[raw];
  const cs=aircraft[mi].id;
  const parts=raw.split(/\s*,\s*|\s+y\s+|\s+and\s+/i).map(p=>p.trim()).filter(Boolean);
  if(parts.length<2)return[raw];
  const lo=_normSpoken(raw.toLowerCase());
  let actions=0;
  for(const re of[_RE_HDG,_RE_CLIMB,_RE_DESCEND,_RE_SPD,_RE_DIRECT,_RE_HOLD])if(re.test(lo))actions++;
  if(actions<2)return[raw];
  const out=[];
  for(const p of parts){
    const bare=p.replace(/[^a-z0-9]/gi,'').toLowerCase();
    if(bare===cs.toLowerCase())continue; // parte solo-callsign → se descarta
    out.push(matchCS(p)>=0?p:cs+' '+p);  // prefijar callsign si la parte no lo tiene
  }
  return out.length>1?out:[raw];
}
function processTextCmd(raw,silent){
  if(!raw||!raw.trim())return false;
  // Instrucciones múltiples → procesar cada parte (idempotente si alguna falla)
  const parts=splitInstructions(raw);
  if(parts.length>1){
    let allOk=true;
    for(const p of parts){
      const res=nlpParse(p);
      if(res&&res.reply)continue;
      if(res&&res.canonical){processVoice(res.canonical);continue;}
      processVoice(p);
      if(vFbk.textContent==='⚠ Comando no reconocido'||vFbk.textContent==='⚠ Callsign no detectado')allOk=false;
    }
    if(allOk)return true;
    // Alguna parte falló → reprocesar la frase completa (las ejecuciones parciales son idempotentes)
  }
  const res=nlpParse(raw);
  if(res&&res.reply)return true;
  if(res&&res.canonical){processVoice(res.canonical);return true;}
  processVoice(raw);
  // Éxito = se produjo un comando/feedback; fallo = no se reconoció nada
  const ok=vFbk.textContent!=='⚠ Comando no reconocido'&&vFbk.textContent!=='⚠ Callsign no detectado';
  // Intención NO clara → el piloto solicita que se confirmen las instrucciones.
  // silent=true: solo para alternativas intermedias de voz (la respuesta se da una vez,
  // en la última alternativa o en texto directo).
  if(!ok&&!silent){
    const mi=matchCS(raw);
    if(mi>=0){
      const a=aircraft[mi];
      const useEs=_speechLangForId(a.id)==='es';
      pilotSay(useEs
        ?resolveCallsign(a.id)+', no entendí la instrucción, confirme instrucciones'
        :resolveCallsign(a.id)+', say again, confirm instructions',a.id);
    }
  }
  return ok;
}
function sendTextCmd(){
  const el=document.getElementById('voiceCmdInput');
  if(!el)return;
  const t=el.value.trim();
  if(!t)return;
  el.value='';
  processTextCmd(t);
}
function processVoice(raw){
  if(!raw||!raw.trim())return;
  const t=raw.trim();let lo=_normSpoken(t.toLowerCase());
  vText.textContent='🎙 "'+t+'"';vFbk.textContent='';vFbk.style.color='var(--ok)';

  // ── Comandos globales (sin callsign) ────────────────────
  // LEAVE HOLD — abandona espera de la aeronave nombrada (o la seleccionada)
  if(/\b(leave|cancel|stop|abort|terminate)\s+hold/i.test(lo)){
    const mi=matchCS(lo);const a=mi>=0?aircraft[mi]:cur();
    if(a&&a.hold){
      const holdName=a.hold;
      sysLog(a.id+' ABANDONA HOLD '+holdName+' · retomando STAR');
      _releaseHoldSpeed(a);
      a.hold=null;a.holdPhase=null;a.holdDist=0;
      delete a._heldRep;
      a.expectAppr=null;
      a.vectored=false;
      a.lastCmd='SIN INSTRUCCIÓN';
      vFbk.textContent='✓ '+a.id+' ABANDONA HOLD '+holdName;
      readback(a,'leave',holdName);
      updateSB();forceRedraw();
    } else vFbk.textContent='⚠ Ninguna aeronave en HOLD';
    return;
  }
  // PAUSE / RESUME — solo globales si NO hay callsign en la frase
  if(/\b(pause|freeze|detener)\b/.test(lo)&&matchCS(lo)<0){if(!paused)togglePause();vFbk.textContent='✓ PAUSA';return;}
  // Solo pausa/reanuda si NO hay callsign (para no interferir con "resume STAR")
  if(/\b(?:unpause|resume|continue)\b/.test(lo)&&!lo.match(/star|route|navigation/i)&&matchCS(lo)<0){if(paused)togglePause();vFbk.textContent='✓ REANUDADO';return;}

  // ── Comandos con callsign ───────────────────────────────
  const idx=matchCS(lo);
  if(idx<0){
    vFbk.textContent='⚠ Callsign no detectado';
    vHint.textContent='"LAN101 autorizado hasta UGOLA, mantenga patrón de espera publicado" · "SKU220 direct UGOLA" · "hold UGOLA" · "resume STAR"';
    return;
  }
  const a=aircraft[idx];selectAC(idx);_spkIcao=(a.id||'').substring(0,3).toUpperCase();let m;

  // ── FRASEOLOGÍA RADAR (nuevos comandos) ─────────────────
  // 0a. AUTORIZADO APROXIMACIÓN ILS PISTA 17L/17R
  m=lo.match(/\bautoriz(?:ado|aci[oó]n)?\s+aproximaci[oó]n\s+ils\s+pista\s+17\s*(izquierda|derecha|left|right|l|r)?/i);
  if(m){const rwy=/\b17\s?r\b|\b(?:derech\w*|right)\b/i.test(lo)?'17R':'17L';
    apprAuth(a,'ILS',rwy);
    vFbk.textContent='✓ '+a.id+' APPR ILS '+rwy;
    return;}

  // 0b. AUTORIZADO APROXIMACIÓN VISUAL PISTA 17L/17R
  m=lo.match(/\bautoriz(?:ado|aci[oó]n)?\s+aproximaci[oó]n\s+visual\s+pista\s+17\s*(izquierda|derecha|left|right|l|r)?/i);
  if(m){const rwy=/\b17\s?r\b|\b(?:derech\w*|right)\b/i.test(lo)?'17R':'17L';
    apprAuth(a,'VISUAL',rwy);
    vFbk.textContent='✓ '+a.id+' APPR VISUAL '+rwy;
    return;}

  // 0c. VECTOR PARA EL LOCALIZADOR PISTA 17L/17R, VIRE IZQ/DER RUMBO XXX
  m=lo.match(/\bvector\b[^\d]*(?:localizador|loc)[^\d]*pista\s+17\s*(izquierda|derecha|left|right|l|r)?[^\d]*vire\s+(izquierda|derecha|left|right)[^\d]*rumbo\s+(\d{1,3})/i);
  if(m){const rwy=/\b17\s?r\b|\b(?:derech\w*|right)\b/i.test(lo)?'17R':'17L';
    const dir=/\b(izquierd|left)/i.test(lo)?'left':'right';
    const hdg=parseInt(m[3])%360;
    vecFinal(a,rwy,dir,hdg);
    vFbk.textContent='✓ '+a.id+' VEC FINAL '+rwy+' '+dir+' HDG '+hdg3(hdg)+'°';
    return;}

  // 0d. MANTENGA VELOCIDAD MACH PUNTO XX
  m=lo.match(/\bmach\s+(?:punto\s+)?(\d{2})\b/i);
  if(m){const mach=parseInt(m[1])/100;
    if(mach>=0.6&&mach<=0.9){setMach(a,mach);vFbk.textContent='✓ '+a.id+' MACH M.'+mach.toFixed(2);}
    else vFbk.textContent='⚠ Mach fuera de rango (0.60-0.90)';
    return;}

  // 0e. ASCIENDA/DESCIENDA A X PIES POR MINUTO
  // Normalizar confusiones comunes de reconocimiento (un solo bloque, antes de interpretar)
  lo = lo
    .replace(/\bde\s*(?:h?asciend[ao]|hacienda|hasienda|acienda|asienda)\b/gi,'descienda')
    .replace(/\b(?:hacienda|hasienda|acienda|asienda|asciend[ao])\b/gi,'ascienda')
    .replace(/\b(?:desciend[ao]|desend[ao]|descend[ao])\b/gi,'descienda')
    .replace(/\b(?:plan|land|lam)\s+(\d{3})\b/gi,'lan $1')
    .replace(/\bpara\s+(\d{3,5})\s*(?:pies|ft)?\b/gi,'a $1 pies');
  m=lo.match(/\b(ascienda|asciende|suba|subir|climb|descienda|desciende|baje|bajar|descend)\b[^\d]*(\d{3,4})\s+(?:pies\s+)?por\s+minuto/i);
  if(m){const dir=/\b(ascienda|asciende|suba|subir|climb)/i.test(lo)?'asc':'desc';
    setVS(a,dir,parseInt(m[2]));
    vFbk.textContent='✓ '+a.id+' '+(dir==='asc'?'ASC':'DESC')+' '+m[2]+' ft/min';
    return;}

  // 0f. CRUCE X A FL/ALTITUD O SUPERIOR
  m=lo.match(/\bcruce\s+([a-z0-9]{3,6})\s+(?:a\s+|en\s+)?(?:nivel\s+de\s+vuelo\s+)?(\d{3,5})\s+(?:o\s+superior|o\s+mas|o\s+m[aá]s)/i);
  if(m){const fix=m[1].toUpperCase();const val=parseInt(m[2]);
    const isFL=/\bnivel\s+de\s+vuelo|flight\s+level\b/i.test(lo)||(val>=100&&val<1000);
    if(WPT[fix]){crossRestriction(a,fix,val,isFL);vFbk.textContent='✓ '+a.id+' CRUCE '+fix+' '+(isFL?'FL'+val:val+'ft')+' O SUP';}
    else vFbk.textContent='⚠ Waypoint '+fix+' no existe';
    return;}

  // 0g. TRÁNSITO A LAS X, Y MILLAS, ALTITUD, TIPO
  if(/\btr[aá]nsito\s+a\s+las?\b/i.test(lo)){
    trafficCall(a);
    vFbk.textContent='✓ '+a.id+' TRÁFICO';
    return;}

  // 0h. NOTIFIQUE PASANDO X
  m=lo.match(/\bnotif\w*\s+pasando\s+([a-z0-9]{3,6})\b/i);
  if(m){const fix=m[1].toUpperCase();
    if(WPT[fix]){reportPassing(a,fix);vFbk.textContent='✓ '+a.id+' NOTIFIQUE PASANDO '+fix;}
    else vFbk.textContent='⚠ Waypoint '+fix+' no existe';
    return;}

  // 0i. NOTIFIQUE ESTABLECIDO EN PATRÓN DE ESPERA PUBLICADO
  if(/\bnotif\w*\s+establecido\s+(?:en\s+)?patr[oó]n\s+de\s+espera/i.test(lo)){
    reportHoldReq(a);
    vFbk.textContent='✓ '+a.id+' NOTIFIQUE ESTABLECIDO EN ESPERA';
    return;}

  // 0j. NOTIFIQUE NIVEL
  if(/\bnotif\w*\s+nivel\b/i.test(lo)){
    reportLevel(a);
    vFbk.textContent='✓ '+a.id+' NOTIFIQUE NIVEL';
    return;}

  // 1. TURN LEFT/RIGHT HEADING NNN
  m=lo.match(/turn\s+(left|right)[^\d]*(\d{1,3})/i)||lo.match(/\b(left|right)\s+heading\s+(\d{1,3})/i)||lo.match(/\bvire\s+(a\s+la\s+)?(izquierda|derecha)[^\d]*(\d{1,3})/i)||lo.match(/\b(izquierda|derecha)[^\d]*(\d{1,3})\b/i);
  if(m){
    let dir,hdg;
    if(/turn|heading|left|right/i.test(m[0]) && !/vire|izquierda|derecha/i.test(m[0])){
      dir=m[1].toLowerCase();hdg=parseInt(m[2])%360;
    }else if(/vire/i.test(m[0])){
      dir=/izquierd/i.test(m[0])?'left':'right';hdg=parseInt(m[3])%360;
    }else{
      dir=/izquierd/i.test(m[0])?'left':'right';hdg=parseInt(m[2])%360;
    }
    atcReact(a,'hdg'); // el piloto inicia el viraje tras el retardo de reacción
    a.tHdg=norm(hdg);a.locMode=false;a.gsMode=false;a.vectored=true;
    a.dctWpt=null;a.hold=null;a.holdPhase=null;a.holdDist=0;
    a.expectAppr=null;
    a.lastCmd='HDG '+hdg3(hdg)+'°';
    pendingHdg=hdg;
    vFbk.textContent='✓ '+a.id+' '+dir+' HDG '+hdg3(hdg)+'°';
    sysLog(a.id+' ← VOICE '+dir+' '+hdg3(hdg)+' · cancela DCT/HOLD');
    updateSB();forceRedraw();
    readback(a,dir==='left'?'hdg_left':'hdg_right',hdg);return;}


  // 2. CLIMB / ASCEND
  m=lo.match(/\b(climb|ascend|subir|ascienda|asciende|suba)\b[^\d]*(\d{1,5})/i);
  if(m){
    let v=parseInt(m[2]);
    let alt;
    if(v>=1000 && v<=20000 && v%100===0) alt=v;        // 5000, 6000, ..., 10000 pies
    else if(v>=100 && v<1000) alt=v*100;                // FL100
    else if(v<20) alt=v*1000;                            // 10 -> 10000
    else alt=v*100;
    atcReact(a,'alt'); // el piloto inicia el ascenso/descenso tras el retardo
    a.tAlt=alt;a.locMode=false;a.gsMode=false;a.vectored=true;a.atcAlt=true;
    const fls=Math.round(alt/100);
    a.cfl=fls;a.assignedFL=fls;a.selAlt=alt;
    a.apprCode=null; // nivel real reemplaza al código de aproximación
    vFbk.textContent='✓ '+a.id+' CLIMB '+(alt>=1000&&alt<20000&&alt%100===0?alt+'ft':'FL'+String(fls).padStart(3,'0'));
    sysLog(a.id+' ← VOICE CLIMB '+(alt>=1000&&alt%100===0?alt+'ft':'FL'+fls));
    updateSB();forceRedraw();
    readback(a,levelDir(a,alt),fls);return;}

  // 3. DESCEND
  m=lo.match(/\b(descend|descent|bajar|descienda|baje|desciende)\b[^\d]*(\d{1,5})/i);
  if(m){
    let v=parseInt(m[2]);
    let alt;
    if(v>=1000 && v<=20000 && v%100===0) alt=v;        // 5000, 6000, ..., 10000 pies
    else if(v>=100 && v<1000) alt=v*100;                // FL100
    else if(v<20) alt=v*1000;
    else alt=v*100;
    atcReact(a,'alt'); // el piloto inicia el ascenso/descenso tras el retardo
    a.tAlt=alt;a.locMode=false;a.gsMode=false;a.vectored=true;a.atcAlt=true;
    const fls=Math.round(alt/100);
    a.cfl=fls;a.assignedFL=fls;a.selAlt=alt;
    a.apprCode=null; // nivel real reemplaza al código de aproximación
    vFbk.textContent='✓ '+a.id+' DESCEND '+(alt>=1000&&alt<20000&&alt%100===0?alt+'ft':'FL'+String(fls).padStart(3,'0'));
    sysLog(a.id+' ← VOICE DESCEND '+(alt>=1000&&alt%100===0?alt+'ft':'FL'+fls));
    updateSB();forceRedraw();
    readback(a,levelDir(a,alt),fls);return;}

  // 4. REDUCE SPEED (IAS)
  m=lo.match(/\b(reduce|decrease|slow|disminuir|reducir)\s+speed[^\d]*(\d{2,3})/i);
  if(m){const ias=Math.max(100,Math.min(ATC_MAX_IAS,parseInt(m[2])));
    const minIas=perfMinIas(a.alt),maxIas=perfMaxIas(a.alt);
    if(ias<minIas||ias>maxIas){
      sysLog(a.id+' ✗ '+ias+'kt fuera de rango performance ('+Math.round(minIas)+'-'+Math.round(maxIas)+'kt)');
      readback(a,'perf_reject',ias);updateSB();forceRedraw();return;
    }
    atcReact(a,'spd'); // el piloto reduce/acelera tras el retardo de reacción
    a.tSpd=iasToTas(ias,a.alt);
    a.atcSpd=ias; // instrucción ATC de velocidad
    vFbk.textContent='✓ '+a.id+' REDUCE '+ias+'kt IAS';
    sysLog(a.id+' ← VOICE IAS→'+ias+'kt (TAS '+Math.round(a.tSpd)+'kt)');
    updateSB();forceRedraw();
    readback(a,spdReadbackCmd(a,ias),ias);return;}

  // 5. INCREASE SPEED (IAS)
  m=lo.match(/\bincrease\s+speed[^\d]*(\d{2,3})/i);
  if(m){const ias=Math.max(100,Math.min(ATC_MAX_IAS,parseInt(m[1])));
    const minIas=perfMinIas(a.alt),maxIas=perfMaxIas(a.alt);
    if(ias<minIas||ias>maxIas){
      sysLog(a.id+' ✗ '+ias+'kt fuera de rango performance ('+Math.round(minIas)+'-'+Math.round(maxIas)+'kt)');
      readback(a,'perf_reject',ias);updateSB();forceRedraw();return;
    }
    atcReact(a,'spd'); // el piloto reduce/acelera tras el retardo de reacción
    a.tSpd=iasToTas(ias,a.alt);
    a.atcSpd=ias; // instrucción ATC de velocidad
    vFbk.textContent='✓ '+a.id+' INCREASE '+ias+'kt IAS';
    sysLog(a.id+' ← VOICE IAS→'+ias+'kt (TAS '+Math.round(a.tSpd)+'kt)');
    updateSB();forceRedraw();
    readback(a,spdReadbackCmd(a,ias),ias);return;}

  // 6. MAINTAIN SPEED NNN / SPEED NNN (IAS)
  m=lo.match(/\b(?:maintain(?:\s+speed)?|mantenga|speed)\s+(\d{2,3})/i);
  if(m){const ias=Math.max(100,Math.min(ATC_MAX_IAS,parseInt(m[1])));
    const minIas=perfMinIas(a.alt),maxIas=perfMaxIas(a.alt);
    if(ias<minIas||ias>maxIas){
      sysLog(a.id+' ✗ '+ias+'kt fuera de rango performance ('+Math.round(minIas)+'-'+Math.round(maxIas)+'kt)');
      readback(a,'perf_reject',ias);updateSB();forceRedraw();return;
    }
    atcReact(a,'spd'); // el piloto reduce/acelera tras el retardo de reacción
    a.tSpd=iasToTas(ias,a.alt);
    a.atcSpd=ias; // instrucción ATC de velocidad
   vFbk.textContent='✓ '+a.id+' MAINTAIN '+ias+'kt IAS';
   sysLog(a.id+' ← VOICE IAS→'+ias+'kt (TAS '+Math.round(a.tSpd)+'kt)');
   updateSB();forceRedraw();
   readback(a,spdReadbackCmd(a,ias),ias);return;}

  // 7. DIRECT TO waypoint (con tracking continuo)
  m=lo.match(/\b(?:direct|proceed\s+direct|go\s+direct|dir[ií]jase|directo|dirigirse\s+a|vaya\s+directo\s+a)\s+(?:to\s+)?([a-z0-9]{3,6})/i);
  if(m){
    const wptName=m[1].toUpperCase();
    const wpt=WPT[wptName];
    if(wpt){
      a.vectored=true;a.locMode=false;a.gsMode=false;
      a.dctWpt=wpt;a.hold=null;a.holdPhase=null;a.holdDist=0;
      a.expectAppr=null;
      a.turnDir=null; // voice DCT cancela viraje forzado LEFT/RIGHT
      a.lastCmd='DCT → '+wptName;
      atcReact(a,'hdg'); // el piloto inicia el viraje hacia el DCT tras el retardo
      a.tHdg=norm(Math.atan2(wpt.x-a.x,wpt.y-a.y)*180/Math.PI);
      vFbk.textContent='✓ '+a.id+' DIRECT '+wptName;
      sysLog(a.id+' ← VOICE DIRECT '+wptName+' · tracking continuo · cancela HOLD');
      updateSB();forceRedraw();
      readback(a,'direct',wptName);
    } else vFbk.textContent='⚠ Waypoint '+wptName+' no existe';
    return;}

  // 8. MAINTAIN / HOLD HEADING (fijar rumbo actual)
  // DEBE ir antes que "hold [pattern]" para que "hold heading"
  // no sea interpretado como "hold HEADIN" (6 chars).
  if(/\b(?:maintain|hold|mantenga)\s+heading/i.test(lo)){
    a.tHdg=Math.round(a.hdg);a.locMode=false;a.gsMode=false;a.vectored=true;
    a.dctWpt=null;a.hold=null;a.holdPhase=null;a.holdDist=0;
    a.expectAppr=null;
    a.lastCmd='HDG '+hdg3(a.tHdg)+'° (HOLD HDG)';
    pendingHdg=a.tHdg;
    vFbk.textContent='✓ '+a.id+' MAINTAIN HDG '+hdg3(a.tHdg)+'°';
    sysLog(a.id+' ← VOICE HOLD HDG '+hdg3(a.tHdg)+'° · cancela DCT/HOLD');
    updateSB();forceRedraw();
    readback(a,'hdg',a.tHdg);return;}

  // 9. HOLD at pattern — fraseología completa y variaciones no literales:
  //    "hold UGOLA" · "espere en UGOLA" · "espera sobre UGOLA" ·
  //    "mantenga patrón de espera publicado" · "autorizado hasta UGOLA, mantenga
  //    patrón de espera publicado, prevea autorización de aproximación a las 15:30"
  //    Cada candidato se valida contra HOLD_PATTERNS antes de aceptarse.
  if(/\b(?:hold|espera|espere|esperando|holding|patr[oó]n\s+de\s+espera|mantenga\s+patr[oó]n)\b/i.test(lo)){
  let mHold=lo.match(/\b(?:hold|espera|espere|esperando|mantenga\s+patr[oó]n\s+de\s+espera)\s+(?:(?:en|sobre|at|over|de|del|a|al|hacia|para|in|to|the)\s+)?([a-z0-9]{3,6})/i);
  let patName=mHold?mHold[1].toUpperCase():null;
  if(!patName||!HOLD_PATTERNS[patName]){
    mHold=lo.match(/\b(?:patr[oó]n\s+de\s+espera|holding\s+pattern)\s+(?:publicado\s+)?(?:en\s+|sobre\s+|at\s+|over\s+|de\s+|del\s+)?([a-z0-9]{3,6})/i);
    patName=mHold?mHold[1].toUpperCase():null;
  }
  if(!patName||!HOLD_PATTERNS[patName]){
    mHold=lo.match(/\b(?:autorizad[oa]|cleared)\s+(?:hasta|a|para|to)\s+([a-z0-9]{3,6})/i);
    patName=mHold?mHold[1].toUpperCase():null;
  }
  if(patName&&HOLD_PATTERNS[patName]){
    const hp=HOLD_PATTERNS[patName];
      // Nivel de espera incluido en la instrucción ("nivel de vuelo 140")
      const mFl=lo.match(/\b(?:nivel\s+de\s+vuelo|flight\s+level|\bfl\b)\s+(\d{2,3})\b/i);
      if(mFl){const fl=parseInt(mFl[1]);atcReact(a,'alt');a.tAlt=fl*100;a.atcAlt=true;a.cfl=fl;a.assignedFL=fl;a.selAlt=fl*100;a.apprCode=null;}
      // Hora de expectativa de aproximación ("prevea ... a las 15:30" / "expect 1530")
      const mTime=lo.match(/\b(?:a\s+las?|at|expect)\s+(\d{1,2})[:h\s]?(\d{2})\b/i);
      if(mTime)a.expectAppr=String(parseInt(mTime[1])).padStart(2,'0')+':'+mTime[2];
      // Nivel autorizado por ATC: si es inferior al nivel de espera publicado,
      // el piloto RECHAZA y pide confirmación (no ingresa al patrón).
      if(a.tAlt<hp.alt){
        const c=resolveCallsign(a.id);
        const useEs=_speechLangForId(a.id)==='es';
        const msg=useEs
          ? c+', nivel inferior al nivel de espera publicado en la STAR, confirme nivel'
          : c+', level below the published holding level on the STAR, confirm level';
        sysLog(a.id+' ⚠ NIVEL '+Math.round(a.tAlt/100)+' < PUBLICADO FL'+Math.round(hp.alt/100)+' en '+patName+' — PILOTO RECHAZA');
        pilotSay(msg,a.id);
        vFbk.textContent='⚠ '+a.id+' NIVEL INFERIOR AL PUBLICADO — CONFIRME NIVEL';
        return;
      }
      a.hold=patName;a.holdPhase='tofix';a.holdDist=0;
      a._heldRep=false;      // "establecido en espera" se reporta una sola vez al entrar
      a._preHoldSpd=a.tSpd;  // guarda la velocidad previa para restaurarla al abandonar
      atcReact(a,'hdg'); // el piloto vira hacia el fix de espera tras el retardo
      a.dctWpt=null;a.atcAlt=true;if(hp.spd){atcReact(a,'spd');a.tSpd=hp.spd;}
      a.lastCmd='HOLD '+patName+(a.expectAppr?' · APPR '+a.expectAppr:'');
      // Misma lógica que applyHold()
      const fixInRoute=a.route&&a.route.some((wp,i)=>i>a.routeIdx&&wp===hp.fix);
      const viaWptAhead=!fixInRoute&&hp.viaWpt&&a.route&&
        a.route.some((wp,i)=>i>a.routeIdx&&wp===hp.viaWpt);
      if(fixInRoute&&!a.vectored){
        a.vectored=false;
        sysLog(a.id+' ← VOICE HOLD '+patName+' · siguiendo STAR');
      } else if(viaWptAhead&&!a.vectored){
        a.vectored=false;
        sysLog(a.id+' ← VOICE HOLD '+patName+' · siguiendo STAR hasta PUMAR');
      } else {
        a.vectored=true;
        if(fixInRoute&&a.route){
          for(let i=a.routeIdx+1;i<a.route.length;i++){
            if(a.route[i]===hp.fix){a.routeIdx=i;break;}
          }
        }
        sysLog(a.id+' ← VOICE HOLD '+patName+' directo');
      }
      vFbk.textContent='✓ '+a.id+' HOLD '+patName+(a.expectAppr?' · APPR '+a.expectAppr:'');
      updateSB();forceRedraw();
      // Instrucción incompleta (sin nivel y/o sin hora de expectativa) → el piloto
      // ejecuta la espera pero pide confirmación de lo que falta en el readback.
      readback(a,'hold',patName,{noLevel:!mFl,noExpect:!mTime});
    } else vFbk.textContent=patName?'⚠ Patrón '+patName+' no existe. Disponibles: UGOLA, MORPA, DABIT, KADAK, VTN, TEGEB, SEDPA':'⚠ No se detectó patrón de espera válido';
    return;}

  // 10. RESUME STAR / ROUTE / NAVIGATION
  if(/\b(resume|reanudar|continue|seguir|retomar)\s+(star|route|ruta|navegaci)/i.test(lo)){
    if(a.route){
      a.vectored=false;a.locMode=false;a.gsMode=false;a.atcAlt=false;
      _releaseHoldSpeed(a);
      a.hold=null;a.holdPhase=null;a.holdDist=0;a.dctWpt=null;
      delete a._heldRep;
      a.expectAppr=null;
      a.turnDir=null; // resume STAR cancela viraje forzado LEFT/RIGHT
      a.lastCmd='SIN INSTRUCCIÓN';
      vFbk.textContent='✓ '+a.id+' RESUME STAR';
      sysLog(a.id+' ← VOICE RESUME STAR');
      updateSB();forceRedraw();
      readback(a,'resume',a.starName||'');
    } else vFbk.textContent='⚠ '+a.id+' no tiene STAR asignada';
    return;}

  // 10b. CONTACT TOWER — transferencia a Santiago Torre 118.1
  if(/\b(?:contact(?:ar|o)?|transfer|traspas[oa]r?|cambi[oa])\s+(?:a\s+|to\s+)?(?:santiago\s+)?(?:torre|tower)\b/i.test(lo)){
    transferTwr(a);return;}

  // 11. LOC / ILS
  if(/\b(loc|ils|localiz)/i.test(lo)){
    const rwy=/\b17\s?r\b/i.test(lo)?'17R':'17L';
    interceptLoc(rwy);
    const a=cur();if(a){a.lastCmd='LOC '+rwy;a.expectAppr=null;}
    vFbk.textContent='✓ '+a.id+' → LOC '+rwy;
    updateSB();forceRedraw();
    readback(a,'loc',rwy);return;}

  // 11b. SWITCH RUNWAY — contingencia: cambio rápido 17L↔17R
  m=lo.match(/\b(cambi[oa]?r?\s+(?:de\s+)?pista|switch\s+(?:to\s+)?runway|change\s+(?:to\s+)?runway)\b[^\d]*(?:17\s?)?(derech|r(?:ight)?|izquierd|left|17[lr])?/i);
  if(m&&(a.locMode||a.gsMode)){
    const newRwy=/\b(derech|r\b|right|17r)\b/i.test(lo)?'17R':'17L';
    interceptLoc(newRwy);
    vFbk.textContent='✓ '+a.id+' → LOC '+newRwy+' (CONTINGENCIA)';
    sysLog(a.id+' ← VOICE SWITCH '+a.locRwy);
    readback(a,'switch',newRwy);
    updateSB();forceRedraw();return;}

  // 12. IDENT
  if(/\bident(?:ify)?\b/i.test(lo)){
    a.identFlash=8; // 8 frames de flash
    vFbk.textContent='✓ '+a.id+' IDENT';
    sysLog(a.id+' ← VOICE IDENT');
    forceRedraw();
    readback(a,'ident',a.id);return;}

  // 13. HEADING NNN (plain heading)
  m=lo.match(/\b(?:heading|hdg|fly|rumbo|rumbo\s+a)\s+(\d{1,3})/i);
  if(m){const hdg=parseInt(m[1])%360;
    atcReact(a,'hdg'); // el piloto inicia el viraje tras el retardo de reacción
    a.tHdg=norm(hdg);a.locMode=false;a.gsMode=false;a.vectored=true;
    a.dctWpt=null;a.hold=null;a.holdPhase=null;a.holdDist=0;
    a.expectAppr=null;
    a.lastCmd='HDG '+hdg3(hdg)+'°';
    pendingHdg=hdg;
    vFbk.textContent='✓ '+a.id+' HDG '+hdg3(hdg)+'°';
    sysLog(a.id+' ← VOICE HDG '+hdg3(hdg)+' · cancela DCT/HOLD');
    updateSB();forceRedraw();
    readback(a,'hdg',hdg);return;}

  // ── IA: último recurso — comprensión por lenguaje natural ──
  if(!_nlpGuard){
    _nlpGuard=true;
    const _r=nlpParse(t);
    _nlpGuard=false;
    if(_r&&_r.reply)return;
    if(_r&&_r.canonical){processVoice(_r.canonical);return;}
  }
  // No se reconoció el comando
  vFbk.textContent='⚠ Comando no reconocido';
  vFbk.style.color='var(--warn)';
  vHint.textContent='"LAN101, vire a la izquierda rumbo 240" · "ascienda a nivel 350" · "directo UGOLA" · "¿qué nivel tienes?"';}

async function _ensureMicOnce(){
  if(_micStream)return true;
  if(!_micPermAsked&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia){
    _micPermAsked=true;
    try{
      _micStream=await navigator.mediaDevices.getUserMedia({audio:true});
      // Mantener stream abierto para evitar nuevos prompts; no lo detenemos
      return true;
    }catch(e){
      sysLog('⚠ Micrófono: '+e.message);
      return false;
    }
  }
  return true;
}
function startVoice(){
  // Desbloquear TTS usando la función centralizada (evita hablar al iniciar)
  _unlockTTS();
  // Buscar voz latinoamericana para TTS (caché)
  _findTTSVoice('latam');
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){vBtn.classList.add('nosupport');document.getElementById('vbLabel').textContent='N/D';sysLog('⚠ Voz: solo Chrome, Edge o Safari con HTTPS/localhost');return;}
  if(recog){try{recog.abort();}catch(e){}recog=null;}
  _ensureMicOnce();
  recog=new SR();
  // Reconocimiento: español chileno (controlador) o inglés US — NO mezclar en una sola sesión.
  // Fallback de idioma: si el navegador no soporta es-CL, reintenta con es-ES y luego es.
  const _RECOG_LANGS=['es-CL','es-419','es-ES','es'];
  recog.lang=_RECOG_LANGS[Math.min(_recogLangTry,_RECOG_LANGS.length-1)];
  recog.continuous=false;recog.interimResults=true;recog.maxAlternatives=10;
  let gotResult=false;_pendingReadback='';
  recog.onstart=()=>{voiceActive=true;gotResult=false;vBtn.classList.add('listening');
    document.getElementById('vbLabel').textContent='● REC';vPopup.style.display='block';
    vText.textContent='🎙 Escuchando…';vFbk.textContent='';
    vHint.textContent='"[C/S] autorizado hasta UGOLA, mantenga patrón de espera publicado" · "hold UGOLA" · "turn left HDG 180" · "resume STAR"';};
  recog.onresult=ev=>{
    // Probar TODAS las alternativas (hasta 10) hasta que una produzca un comando válido
    const last=ev.results[ev.results.length-1];
    if(last.isFinal){
      gotResult=true;_noSpeechTries=0;
      for(let ai=0;ai<last.length;ai++){
        const alt=last[ai].transcript;
        // Saltar alternativas que son SOLO el callsign (sin instrucción) si quedan más
        const bare=alt.replace(/[^a-z0-9]/gi,'').toLowerCase();
        if(ai<last.length-1&&bare.length<=6&&matchCS(alt)>=0)continue;
        vText.textContent='🎙 "'+alt+'"';
        // silent=true en alternativas intermedias: si fallan, el piloto NO responde aún;
        // solo la última alternativa (o texto directo) pide confirmación de instrucciones.
        if(processTextCmd(alt,ai<last.length-1))return;
      }
      // Ninguna alternativa produjo un comando: mostrar lo escuchado y pedir repetición
      const heard=last[0].transcript;
      vFbk.textContent='⚠ No entendí'+(heard?' — escuché: "'+heard+'"':'')+' — ¿puede repetir?';
      vFbk.style.color='var(--warn)';
      vHint.textContent='"LAN101, vire a la izquierda rumbo 240" · "ascienda a nivel 350" · "directo UGOLA" · "¿qué nivel tienes?"';
    } else vText.textContent='🎙 …'+last[0].transcript+'…';};
  recog.onerror=ev=>{const msgs={'no-speech':'Sin audio','not-allowed':'Permiso denegado — concede micrófono en Chrome','audio-capture':'Sin micrófono','network':'Error de red — ¿HTTPS/localhost?'};
    // Fallback de idioma: es-CL no soportado → es-ES → es (o en-US → en)
    if((ev.error==='language-not-supported'||ev.error==='service-not-allowed')&&_recogLangTry<_RECOG_LANGS.length-1){
      _recogLangTry++;
      sysLog('⚠ Voz: idioma '+recog.lang+' no soportado → reintentando con '+_RECOG_LANGS[_recogLangTry]);
      try{recog.abort();}catch(e){}
      recog=null;voiceActive=false;
      startVoice();return;
    }
    if(ev.error!=='aborted')vFbk.textContent='⚠ '+(msgs[ev.error]||ev.error);stopVoice(false);};
  recog.onend=()=>{
    if(!gotResult&&voiceActive){
      // Reintento automático ante silencio (hasta 2 veces), luego aviso
      if(_noSpeechTries<2){
        _noSpeechTries++;
        vFbk.textContent='⚠ No se captó voz — reintento '+_noSpeechTries+'/2';
        vFbk.style.color='var(--warn)';
        setTimeout(()=>{if(voiceActive&&recog){try{recog.start();}catch(e){}}},600);
        return;
      }
      vFbk.textContent='⚠ No se captó voz — intenta de nuevo';
    }
    stopVoice(true);};
  try{recog.start();}catch(e){vFbk.textContent='⚠ '+e.message+'. ¿HTTPS o localhost?';stopVoice(false);}}
function stopVoice(playPending){voiceActive=false;recog=null;
  vBtn.classList.remove('listening');document.getElementById('vbLabel').textContent='VOZ';
  if(playPending&&_pendingReadback&&_ttsUnlocked){_ttsSpeak(_pendingReadback,_pendingEs,false,_pendingNeutral,_pendingSeed);_pendingReadback='';}
  setTimeout(()=>{if(!voiceActive)vPopup.style.display='none';},5000);}
function toggleVoice(){if(voiceActive){try{if(recog)recog.abort();}catch(e){}stopVoice(false);}else startVoice();}

// ── Ctrl PTT (Push-to-Talk): presionado = micrófono activo; soltado = micrófono apagado y ejecuta instrucción.
// Si mientras Ctrl está abajo se presiona otra tecla (Ctrl+C, Ctrl+Enter, Ctrl+Shift…) se cancela el PTT
// sin ejecutar nada. También mantiene el toggle con Ctrl suelto para compatibilidad.
let _ctrlChord=false;
let _pttActive=false;
document.addEventListener('keydown',function(e){
  if(e.key==='Control'){
    if(_pttActive)return;                                  // auto-repeat de Ctrl
    if(e.shiftKey||e.altKey||e.metaKey||_ctrlChord)return;  // combinación en curso
    if(['INPUT','SELECT','TEXTAREA'].includes(e.target&&e.target.tagName))return;
    startVoice();
    _pttActive=true;
    return;
  }
  if(_pttActive&&(e.ctrlKey||e.metaKey)){
    // combo detectado con Ctrl abajo → cancelar PTT sin ejecutar la instrucción
    _pttActive=false;_ctrlChord=true;
    voiceActive=false;
    if(recog){try{recog.abort();}catch(ex){}}
    stopVoice(false);
    return;
  }
  if(e.ctrlKey||e.metaKey)_ctrlChord=true;
});
document.addEventListener('keyup',function(e){
  if(e.key!=='Control')return;
  const chord=_ctrlChord;
  _ctrlChord=false;
  if(_pttActive){
    _pttActive=false;
    if(voiceActive||recog){
      const r=recog;
      voiceActive=false;                       // evita el reintento por silencio en onend
      if(r){try{r.stop();}catch(ex){}}         // finaliza y entrega el resultado → onresult ejecuta la instrucción
      stopVoice(true);
    }
    return;
  }
  if(chord||e.shiftKey||e.altKey||e.metaKey)return;
  if(['INPUT','SELECT','TEXTAREA'].includes(e.target&&e.target.tagName))return;
  toggleVoice();
});

// ════════════════════════════════════════════════════
//  KEYBOARD
//  Flechas ↑↓←→ → PANEADO DEL MAPA (estilo radar real): la vista se
//  desplaza en la dirección pulsada de forma CONTINUA mientras la tecla
//  quede presionada (se aplica en cada frame a velocidad proporcional
//  al alcance). Shift+↑/↓ mantiene el paso de nivel FL ±10.
// ════════════════════════════════════════════════════
const _panKeys={up:false,down:false,left:false,right:false};
document.addEventListener('keydown',e=>{
  if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  // ── Modal de eliminar vuelo: ESC cancela · OK/Enter/SUPR confirman ──
  const dm=document.getElementById('delModal');
  if(dm&&dm.style.display==='flex'){
    if(e.key==='Escape'){e.preventDefault();delFlightCancel();return;}
    if(e.key==='Enter'||e.key==='Delete'||e.key==='Suprimir'){e.preventDefault();delFlightConfirm();return;}
    if(e.key===' '){e.preventDefault();return;} // espacio no dispara el micrófono
  }
  if(e.key==='Enter')applyHdg();
  if(e.key==='Escape'){deselect();_measP1=null;_measP2=null;_measCursor=null;forceRedraw();}
  if(e.key==='Tab'){e.preventDefault();if(aircraft.length)selectAC((selected+1)%aircraft.length);}
  // SUPR sobre el símbolo radar seleccionado → confirmar eliminación
  if((e.key==='Delete'||e.key==='Suprimir')&&!_modalOpenBesides('delModal')){
    if(delFlightPrompt()){e.preventDefault();return;}
  }
  if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault(); // sin scroll de página — solo desplazan el radar
    if(e.shiftKey){
      if(e.key==='ArrowUp')flStep(10);
      if(e.key==='ArrowDown')flStep(-10);
      return;
    }
    _panKeys.up=e.key==='ArrowUp';
    _panKeys.down=e.key==='ArrowDown';
    _panKeys.left=e.key==='ArrowLeft';
    _panKeys.right=e.key==='ArrowRight';
    return;
  }
  if(e.key==='p'||e.key==='P')togglePause();
  if(e.key===' '){e.preventDefault();toggleVoice();}});
document.addEventListener('keyup',e=>{
  if(e.key==='ArrowUp')_panKeys.up=false;
  if(e.key==='ArrowDown')_panKeys.down=false;
  if(e.key==='ArrowLeft')_panKeys.left=false;
  if(e.key==='ArrowRight')_panKeys.right=false;
});
// Al perder el foco de la ventana: soltar teclas (evita paneo fantasma)
window.addEventListener('blur',()=>{_panKeys.up=_panKeys.down=_panKeys.left=_panKeys.right=false;});



// ════════════════════════════════════════════════════
//  CLOCK + FULLSCREEN
// ════════════════════════════════════════════════════
// ════════════════════════════════════════════════════
//  LED DIGITAL CLOCK — CSS glow, 24h UTC, clean & bold
// ════════════════════════════════════════════════════

/** Update the clock digits — simplest, most reliable approach */
// ── Reloj Gorgy (tiempo SIMULADO UTC): avanza ×SIM_F y se congela en pausa ──
// Arranca POR DEFECTO a las 12:00:00 UTC (la hora del PC NO se usa).
// Un escenario XML cargado desde FLIGHTS fija la hora con setSimClockHHMM().
let _simTimeMs=(()=>{const d=new Date();d.setUTCHours(12,0,0,0);return d.getTime();})();
let _clockLastReal=performance.now();
function clock(){
  const el=document.getElementById('clockDigits');
  if(!el)return;
  const rt=performance.now();
  const dReal=rt-_clockLastReal; _clockLastReal=rt;
  if(!paused){ _simTimeMs+=dReal*SIM_F; }   // en pausa NO avanza
  const d=new Date(_simTimeMs);
  const hh=d.getUTCHours().toString().padStart(2,'0');
  const mm=d.getUTCMinutes().toString().padStart(2,'0');
  const ss=d.getUTCSeconds().toString().padStart(2,'0');
  // Formato Gorgy Timing (aviación): horas:minutos grandes, segundos pequeños
  el.innerHTML='<span class="cd-hm">'+hh+':'+mm+'</span><span class="cd-s">:'+ss+'</span>';
}
setInterval(clock,500);clock();
function toggleFS(){const el=document.documentElement;
  if(!document.fullscreenElement&&el.requestFullscreen)el.requestFullscreen().catch(()=>{});
  else if(document.exitFullscreen)document.exitFullscreen().catch(()=>{});}
document.addEventListener('fullscreenchange',()=>setTimeout(resize,150));

// ════════════════════════════════════════════════════
//  MAIN LOOP — radar refresh cada 6s (barrido real)
// ════════════════════════════════════════════════════
let lastRenderT=0;
const RADAR_REFRESH_MS=6000;
let forceRedrawFlag=false;
let _lastFrameAt=0; // último frame ejecutado (para el respaldo setInterval)
function forceRedraw(){forceRedrawFlag=true;}
function frame(t){
  _lastFrameAt=performance.now();
  const dt=Math.min(0.1,(t-lastT)/1000);lastT=t;
  // update() protegido: un error puntual no debe matar el bucle de dibujo
  try{ if(!paused)update(dt); }
  catch(e){ console.error('[UPDATE] error:',e); }
  // ── Paneo por teclado (flechas ↑↓←→): continuo mientras se mantenga
  //    presionada, velocidad proporcional al alcance (≈0.5 rango/seg).
  //    Funciona también en pausa (solo desplaza la vista). ──
  if(_panKeys.up||_panKeys.down||_panKeys.left||_panKeys.right){
    const sp=currentScale*0.5*dt;
    if(_panKeys.up)panY+=sp;     // ↑ → la vista sube (norte)
    if(_panKeys.down)panY-=sp;   // ↓ → la vista baja (sur)
    if(_panKeys.left)panX-=sp;   // ← → la vista se mueve al oeste
    if(_panKeys.right)panX+=sp;  // → → la vista se mueve al este
    forceRedraw();
  }
  // Radar refresh cada 6s, o inmediato si forceRedraw
  if(forceRedrawFlag||t-lastRenderT>=RADAR_REFRESH_MS){
    try{
      ctx.clearRect(0,0,W,H);
      drawBG();drawMapBackground();drawGMAPBackground();drawGrid();drawRunways();drawNAVAIDs();drawAD();drawRestrictedZones();drawTMA();drawTMA_SCSE();drawHolds();drawWaypoints();drawRoute();drawAC();
      try{drawLiveAircraft();}catch(e){console.error('[LIVE] draw error:',e);}
      drawCoastline();drawLPIBorder();drawAirways();drawAirwaysSup();drawOverlay();
      lastRenderT=t;forceRedrawFlag=false;
    }catch(e){ console.error('[DRAW] error:',e); }
  }
  requestAnimationFrame(frame);
}
// Clean coast data at startup (remove retrocesos/backtracking)
if(typeof cleanCoastData==='function')cleanCoastData();

// ─── LIVE self-test: sin consulta al arrancar (no consumir cuota del proxy) ───
console.log('[LIVE-TEST] MODE-S WEB bajo demanda: REAL consultará al pulsarse (sin servidor)');

// Arranque: tamaño del canvas correcto desde el primer frame
resize();

// ── Diagnóstico de archivos externos ───────────────────────────────
// En GitHub Pages / Netlify tienen que estar TODOS los archivos junto al
// index.html (callsign.xml, performance.xml, fraseologia_editada.json,
// normativa.xml, datos_offline.json, border_xy.js, coast_xy_smooth.js), con el
// mismo nombre y mayúsculas: el servidor distingue mayúsculas. Si alguno falta
// el simulador sigue funcionando con los datos embebidos, pero avisa aquí.
if(window._xmlMissing&&window._xmlMissing.length){
  const _miss=[...new Set(window._xmlMissing)].join(', ');
  console.warn('[XML] no se cargaron: '+_miss);
  setTimeout(()=>{try{
    const d=document.createElement('div');
    d.id='xmlWarn';
    d.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:12px;z-index:99999;background:#7a2e00;color:#ffd84d;border:1px solid #ffd84d;border-radius:6px;padding:8px 12px;font:13px/1.35 system-ui,sans-serif;max-width:90vw;box-shadow:0 4px 14px rgba(0,0,0,.5);cursor:pointer';
    d.textContent='⚠ No se cargaron: '+_miss+' — se usan los datos internos. Sube esos archivos junto al index.html (clic para cerrar).';
    d.onclick=()=>d.remove();
    document.body.appendChild(d);
  }catch(_e){}},800);
}

// ── Detección de zoom 125% ─────────────────────────
function checkZoom(){
  const el=document.getElementById('zoomWarn');
  if(!el)return;
  const dpr=window.devicePixelRatio||1;
  const zz=window.visualViewport?window.visualViewport.scale:1;
  // Detecta zoom 125% vía DPR o visualViewport
  if(Math.abs(dpr-1.25)<.06||Math.abs(zz-1.25)<.06){
    el.style.display='block';
    console.warn('[ZOOM] Detectado zoom 125% (DPR='+dpr.toFixed(2)+' ZZ='+zz.toFixed(2)+')');
  }
}
checkZoom();
// Re-check on window resize (zoom change triggers resize event)
window.addEventListener('resize',checkZoom);

// Bucle principal vía requestAnimationFrame. Si rAF está bloqueado o
// throttled (pestaña oculta, iframe, navegador embebido), un setInterval
// de respaldo mantiene el radar vivo y dibujando.
requestAnimationFrame(t=>{lastT=t;lastRenderT=t;frame(t);});
setInterval(()=>{
  if(performance.now()-_lastFrameAt>250){
    frame(performance.now());
  }
},100);
