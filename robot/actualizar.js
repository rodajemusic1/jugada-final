// Robot de Jugada Final: descarga noticias, resultados y estadísticas
// de fuentes gratuitas y escribe data/datos.js. No necesita instalar nada:
// solo Node 20 o más nuevo.  Uso:  node robot/actualizar.js
//
// Fuentes:
//  - Noticias: RSS públicos de medios (se guarda título, un resumen corto y el enlace al medio).
//  - Béisbol LIDOM: API pública de MLB (statsapi.mlb.com), uso personal / no comercial.
//  - Fútbol (LaLiga, Champions) y NBA: API pública de ESPN (no oficial).
//  - Boxeo: no hay fuente gratuita de resultados; solo noticias.

const fs = require("fs");
const path = require("path");
const { cronicaLidom, cronicaNba, cronicaFutbol } = require("./cronicas");

const SALIDA = path.join(__dirname, "..", "data", "datos.js");
const ZONA = "America/Santo_Domingo";
const UA = "Mozilla/5.0 (compatible; JugadaFinalBot/1.0)";

// ---------- utilidades ----------
// Los RSS reciben el nombre del robot; las API de datos, la identificación estándar de Node
// (la API de ESPN rechaza los nombres con «bot»).
async function pedir(url, tipo = "json") {
  const headers = tipo === "json" ? {} : { "User-Agent": UA };
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return tipo === "json" ? r.json() : r.text();
}
const diaRD = (desplazamiento = 0) => {
  const d = new Date(Date.now() + desplazamiento * 864e5);
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(d); // AAAA-MM-DD
};
const diaRDde = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(iso));
const horaRD = (iso) => new Date(iso).toLocaleTimeString("es-DO", { timeZone: ZONA, hour: "numeric", minute: "2-digit" });
const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-DO", { timeZone: ZONA, weekday: "short", day: "numeric" });
const avisos = [];
async function intentar(nombre, fn, respaldo) {
  try { return await fn(); }
  catch (e) { avisos.push(`${nombre}: ${e.message}`); return respaldo; }
}

// ---------- NOTICIAS (RSS) ----------
const FEEDS = [
  { url: "https://www.diariolibre.com/rss/deportes.xml", fuente: "Diario Libre" },
  { url: "https://listindiario.com/rss/el-deporte.xml", fuente: "Listín Diario" },
  { url: "https://espndeportes.espn.com/espn/rss/news", fuente: "ESPN Deportes" },
  { url: "https://www.mundodeportivo.com/feed/rss/mas-deporte", fuente: "Mundo Deportivo" },
  { url: "https://www.infobae.com/arc/outboundfeeds/rss/category/deportes/", fuente: "Infobae" },
  { url: "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/masdeporte/portada/", fuente: "AS" },
  { url: "https://e00-marca.uecdn.es/rss/futbol.xml", fuente: "Marca", deporte: "futbol" },
  { url: "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/futbol/portada/", fuente: "AS", deporte: "futbol" },
  { url: "https://e00-marca.uecdn.es/rss/baloncesto/nba.xml", fuente: "Marca", deporte: "baloncesto" },
  { url: "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/baloncesto/portada/", fuente: "AS", deporte: "baloncesto" }
];

// Para medios generales se adivina el deporte por palabras clave (en este orden).
const CLAVES = [
  ["boxeo", /\b(boxeo|boxeador|p[uú]gil|nocaut|pesaje|pesos? (pesados?|pluma|ligeros?|welter|medianos?|supermedianos?|mosca|gallo|crucero)|knock ?out|cintur[oó]n (ligero|pluma|welter|mediano|gallo|mosca|pesado|completo)|campe[oó]n (mundial )?(del )?(cmb|amb|omb|fib)|\bcmb\b|\bamb\b|\bomb\b|\bfib\b|cuadril[aá]tero)/i],
  ["beisbol", /\b(b[eé]isbol|lidom|\bmlb\b|licey|escogido|[aá]guilas|estrellas orientales|toros del este|gigantes del cibao|jonr[oó]n|lanzador|pitcher|grandes ligas|serie del caribe|bateo|ponch|cuadrangular|carreras limpias|mánager|manager)/i],
  ["baloncesto", /\b(baloncesto|\bnba\b|basket|canasta|euroliga|\blnb\b|\bacb\b|triple doble|rebotes)/i],
  ["futbol", /\b(f[uú]tbol|futbolista|\bgol(es)?\b|champions|laliga|la liga|premier league|mundial 2026|fifa|real madrid|barcelona|bar[cç]a|atl[eé]tico de madrid|messi|cristiano ronaldo|mbapp[eé]|serie a|bundesliga|copa del rey|liga mx)/i]
];
const adivina = (texto) => (CLAVES.find(([, re]) => re.test(texto)) || [])[0];

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const deco = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, c) =>
  c[0] === "#" ? String.fromCodePoint(c[1].toLowerCase() === "x" ? parseInt(c.slice(2), 16) : +c.slice(1)) : (ENT[c.toLowerCase()] ?? m));
const sinCdata = (s) => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
const etiqueta = (xml, nombre) => { const m = xml.match(new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`, "i")); return m ? sinCdata(m[1]).trim() : ""; };
const texto = (html) => deco(deco(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const recorta = (s, n) => s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n)).replace(/[,;:.\s]+$/, "") + "…";

function imagenDe(item) {
  const pats = [
    /<media:content[^>]*url="([^"]+)"[^>]*medium="image"/i,
    /<media:content[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i,
    /<media:content[^>]*url="([^"]+)"/i,
    /<enclosure[^>]*url="([^"]+)"[^>]*type="image/i,
    /<enclosure[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i,
    /<media:thumbnail[^>]*url="([^"]+)"/i,
    /<img[^>]*src=["']([^"']+)["']/i,
    /&lt;img[^&]*src=(?:&quot;|")([^&"]+)/i
  ];
  const esVideo = (u) => /\.(mp4|m3u8|mov|webm|mp3)(\?|$)/i.test(u);
  for (const p of pats) {
    const re = new RegExp(p.source, "gi");
    for (const m of item.matchAll(re)) {
      const u = deco(m[1]);
      if (/^https?:/.test(u) && !esVideo(u) && !/medium="video"/i.test(m[0])) return u;
    }
  }
  return null;
}

async function leerFeed(f) {
  const xml = await pedir(f.url, "text");
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  return items.slice(0, 100).map((it) => {
    const titulo = texto(etiqueta(it, "title"));
    const resumen = recorta(texto(etiqueta(it, "description") || etiqueta(it, "content:encoded")), 200);
    const enlace = deco(etiqueta(it, "link") || etiqueta(it, "guid"));
    const fecha = new Date(etiqueta(it, "pubDate") || etiqueta(it, "dc:date") || Date.now());
    const deporte = f.deporte || adivina(titulo + " " + resumen);
    return { deporte, titulo, resumen: resumen === titulo ? "" : resumen, enlace, fuente: f.fuente, fecha: isNaN(fecha) ? new Date().toISOString() : fecha.toISOString(), imagen: imagenDe(it) };
  }).filter((n) => n.deporte && n.titulo && /^https?:/.test(n.enlace));
}

async function noticias() {
  const listas = await Promise.all(FEEDS.map((f) => intentar("RSS " + f.fuente, () => leerFeed(f), [])));
  const vistas = new Set();
  const todas = listas.flat()
    .filter((n) => { const k = n.titulo.toLowerCase().slice(0, 60); if (vistas.has(k)) return false; vistas.add(k); return true; })
    .filter((n) => Date.now() - new Date(n.fecha) < 4 * 864e5) // solo de los últimos 4 días
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  calentar(todas);
  // Máximo 15 por deporte, para que ninguno tape a los demás (las más calientes se quedan siempre)
  const cuenta = {};
  const top = new Set([...todas].sort((a, b) => b.calor - a.calor).slice(0, 3));
  return todas.filter((n) => (cuenta[n.deporte] = (cuenta[n.deporte] || 0) + 1) <= 15 || top.has(n));
}

// ---------- LA NOTICIA MÁS CALIENTE ----------
// Una noticia está "caliente" cuando varios medios distintos hablan de lo mismo en las últimas horas.
// Se puntúa: medios que la cubren + lo reciente que es + foto + si es del béisbol/deporte dominicano.
const VACIAS = new Set("para como pero porque sobre entre tras desde hasta contra cuando donde este esta estos estas tiene tienen sera fueron puede hace hacia todo todos toda todas otra otro otros mas muy sin ante ellos ellas segun luego aunque tambien despues antes durante partido equipo juego temporada liga anos dias tras gran nuevo nueva".split(" "));
const palabras = (t) => new Set(t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !VACIAS.has(w)));
const LOCAL = /lidom|licey|escogido|aguilas|águilas|estrellas orientales|toros del este|gigantes del cibao|dominican|dominicano|quisqueya|santo domingo|santiago/i;

function calentar(lista) {
  const ahora = Date.now();
  const recientes = lista.filter((n) => ahora - new Date(n.fecha) < 36 * 3600e3);
  const pal = new Map(lista.map((n) => [n, palabras(n.titulo + " " + (n.resumen || "").slice(0, 120))]));
  for (const n of lista) {
    const horas = (ahora - new Date(n.fecha)) / 3600e3;
    // Medios distintos que cuentan la misma historia (comparten al menos 2 palabras importantes del titular)
    const propias = palabras(n.titulo);
    const medios = new Set([n.fuente]);
    for (const o of recientes) {
      if (o === n || o.fuente === n.fuente) continue;
      let comunes = 0;
      for (const w of propias) if (pal.get(o).has(w)) comunes++;
      if (comunes >= 2) medios.add(o.fuente);
    }
    const otrosMedios = medios.size - 1;
    let calor = otrosMedios * 4                      // varios medios = tema caliente
      + Math.max(0, 12 - horas) / 2                  // lo de las últimas 12 horas pesa más
      + (n.imagen ? 1.5 : 0)                         // con foto luce en portada
      + (LOCAL.test(n.titulo + " " + n.resumen) ? 2 : 0); // lo dominicano interesa más a tus lectores
    if (horas > 30) calor -= 6;                       // lo de ayer ya no es lo más caliente
    n.calor = Math.round(calor * 10) / 10;
    if (otrosMedios) n.medios = otrosMedios + 1;
  }
}

// ---------- BÉISBOL: LIDOM (API de MLB) ----------
const LIDOM = 131;
const NOMBRES = { "Aguilas Cibaenas": "Águilas Cibaeñas", "Aguilas": "Águilas", Tigres: "Tigres del Licey", Leones: "Leones del Escogido", Estrellas: "Estrellas Orientales", Toros: "Toros del Este", Gigantes: "Gigantes del Cibao" };
const nom = (n) => NOMBRES[n] || n;
const temporadaLidom = () => { const d = new Date(); return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; };

async function lidomPartidos() {
  const j = await pedir(`https://statsapi.mlb.com/api/v1/schedule?sportId=17&leagueId=${LIDOM}&startDate=${diaRD(-3)}&endDate=${diaRD(0)}&hydrate=linescore,decisions,venue`);
  return j.dates.flatMap((d) => d.games);
}
function partidoLidom(g) {
  {
    const est = g.status.abstractGameState; // Preview | Live | Final
    const ls = g.linescore || {};
    const p = { deporte: "beisbol", liga: "LIDOM", fecha: g.gameDate, local: nom(g.teams.home.team.name), visita: nom(g.teams.away.team.name), lc: g.teams.home.score ?? null, vc: g.teams.away.score ?? null };
    if (g.status.detailedState === "Postponed") p.estado = "Pospuesto";
    else if (est === "Final") { p.estado = "Final"; p.cid = `c-lidom-${g.gamePk}`; }
    else if (est === "Live") { p.vivo = true; const parte = { Top: "Alta", Bottom: "Baja", Middle: "Mitad", End: "Fin" }[ls.inningState] || "";
      p.estado = ls.currentInning ? `${parte} ${ls.currentInning}ª`.trim() : "En juego"; }
    else p.estado = horaRD(g.gameDate);
    return p;
  }
}

async function lidomPosiciones() {
  const j = await pedir(`https://statsapi.mlb.com/api/v1/standings?leagueId=${LIDOM}&season=${temporadaLidom()}&hydrate=team`);
  const equipos = j.records[0].teamRecords.sort((a, b) => b.winningPercentage - a.winningPercentage);
  const lider = equipos[0];
  // Diferencia de juegos respecto al líder (la API la da respecto a la zona de clasificación)
  const dif = (t) => { const d = ((lider.wins - t.wins) + (t.losses - lider.losses)) / 2; return d === 0 ? "-" : d.toFixed(1); };
  const filas = equipos.map((t) => [nom(t.team.name), t.wins, t.losses, t.winningPercentage, dif(t)]);
  return { titulo: "Posiciones · LIDOM", columnas: ["G", "P", "PCT", "DIF"], grupos: [{ filas }] };
}

async function lidomJugadores() {
  const t = temporadaLidom();
  const base = (pool, grupo, orden, dir, n) => `https://statsapi.mlb.com/api/v1/stats?stats=season&sportId=17&leagueId=${LIDOM}&season=${t}&playerPool=${pool}&limit=${n}&group=${grupo}&sortStat=${orden}&order=${dir}`;
  const [bat, hr, pit, sv, eqBat, eqPit] = await Promise.all([
    pedir(base("qualified", "hitting", "battingAverage", "desc", 30)),
    pedir(base("all", "hitting", "homeRuns", "desc", 20)),
    pedir(base("all", "pitching", "inningsPitched", "desc", 30)),
    pedir(base("all", "pitching", "saves", "desc", 15)),
    pedir(`https://statsapi.mlb.com/api/v1/teams/stats?season=${t}&sportIds=17&leagueIds=${LIDOM}&group=hitting&stats=season`),
    pedir(`https://statsapi.mlb.com/api/v1/teams/stats?season=${t}&sportIds=17&leagueIds=${LIDOM}&group=pitching&stats=season`)
  ]);
  const sp = (j) => j.stats[0].splits;
  const pitEq = Object.fromEntries(sp(eqPit).map((x) => [x.team.id, x.stat]));
  return [
    { nombre: "Bateo", titulo: "Líderes de bateo · LIDOM (bateadores calificados)",
      columnas: [["JJ", "Juegos"], ["VB", "Veces al bate"], ["C", "Carreras anotadas"], ["H", "Hits"], ["2B", "Dobles"], ["HR", "Jonrones"], ["CI", "Carreras impulsadas"], ["BR", "Bases robadas"], ["OBP", "Promedio de embasarse", 3], ["OPS", "Embasarse + slugging", 3], ["AVG", "Promedio de bateo", 3]],
      filas: sp(bat).map((x) => [x.player.fullName, nom(x.team.name), x.stat.gamesPlayed, x.stat.atBats, x.stat.runs, x.stat.hits, x.stat.doubles, x.stat.homeRuns, x.stat.rbi, x.stat.stolenBases, +x.stat.obp, +x.stat.ops, +x.stat.avg]) },
    { nombre: "Jonrones", titulo: "Líderes de jonrones · LIDOM",
      columnas: [["JJ", "Juegos"], ["HR", "Jonrones"], ["CI", "Carreras impulsadas"], ["SLG", "Slugging", 3], ["AVG", "Promedio de bateo", 3]],
      filas: sp(hr).map((x) => [x.player.fullName, nom(x.team.name), x.stat.gamesPlayed, x.stat.homeRuns, x.stat.rbi, +x.stat.slg, +x.stat.avg]) },
    { nombre: "Pitcheo", titulo: "Abridores con más entradas · LIDOM",
      columnas: [["G", "Ganados"], ["P", "Perdidos", 0, true], ["IP", "Entradas lanzadas", 1], ["SO", "Ponches"], ["BB", "Boletos", 0, true], ["WHIP", "Corredores por entrada", 2, true], ["EFE", "Efectividad (carreras limpias por 9 entradas)", 2, true]],
      filas: sp(pit).filter((x) => +x.stat.inningsPitched >= 15).map((x) => [x.player.fullName, nom(x.team.name), x.stat.wins, x.stat.losses, +x.stat.inningsPitched, x.stat.strikeOuts, x.stat.baseOnBalls, +x.stat.whip, +x.stat.era]) },
    { nombre: "Salvados", titulo: "Líderes de salvados · LIDOM",
      columnas: [["JS", "Juegos salvados"], ["OPS", "Oportunidades de salvar"], ["IP", "Entradas lanzadas", 1], ["SO", "Ponches"], ["EFE", "Efectividad", 2, true]],
      filas: sp(sv).filter((x) => x.stat.saves > 0).map((x) => [x.player.fullName, nom(x.team.name), x.stat.saves, x.stat.saveOpportunities, +x.stat.inningsPitched, x.stat.strikeOuts, +x.stat.era]) },
    { nombre: "Equipos", equipos: true, titulo: "Estadísticas por equipo · LIDOM",
      columnas: [["C", "Carreras anotadas"], ["H", "Hits"], ["HR", "Jonrones"], ["BR", "Bases robadas"], ["AVG", "Promedio de bateo", 3], ["OPS", "Embasarse + slugging", 3], ["EFE", "Efectividad del pitcheo", 2, true], ["SO", "Ponches del pitcheo"]],
      filas: sp(eqBat).map((x) => [nom(x.team.name), "", x.stat.runs, x.stat.hits, x.stat.homeRuns, x.stat.stolenBases, +x.stat.avg, +x.stat.ops, +(pitEq[x.team.id]?.era ?? 0), pitEq[x.team.id]?.strikeOuts ?? null]) }
  ];
}

// ---------- ESPN: fútbol y NBA ----------
const ESPN = "https://site.api.espn.com/apis/site/v2/sports";
function partidoEspn(e, deporte, liga) {
  const c = e.competitions[0];
  const casa = c.competitors.find((x) => x.homeAway === "home");
  const fuera = c.competitors.find((x) => x.homeAway === "away");
  const st = e.status.type;
  const p = { deporte, liga, fecha: e.date, local: casa.team.shortDisplayName || casa.team.displayName, visita: fuera.team.shortDisplayName || fuera.team.displayName,
    lc: st.state === "pre" ? null : +casa.score, vc: st.state === "pre" ? null : +fuera.score };
  if (st.state === "post") {
    p.estado = st.name === "STATUS_POSTPONED" ? "Pospuesto" : "Final";
    if (p.estado === "Final") p.cid = `c-${liga.toLowerCase()}-${e.id}`;
  }
  else if (st.state === "in") { p.vivo = true; p.estado = (e.status.displayClock && deporte === "futbol") ? e.status.displayClock : st.shortDetail.replace(/Quarter|Qtr/i, "C"); }
  else p.estado = horaRD(e.date);
  return p;
}
async function espnDias(rutaLiga, dias) {
  const res = await Promise.all(dias.map((d) => pedir(`${ESPN}/${rutaLiga}/scoreboard?dates=${diaRD(d).replace(/-/g, "")}`)));
  return res.flatMap((j) => j.events || []);
}

async function futbolPosiciones() {
  const j = await pedir("https://site.api.espn.com/apis/v2/sports/soccer/esp.1/standings");
  const val = (en, n) => +(en.stats.find((s) => s.name === n)?.value ?? 0);
  const filas = j.children[0].standings.entries
    .map((en) => [en.team.shortDisplayName || en.team.displayName, val(en, "gamesPlayed"), val(en, "wins"), val(en, "ties"), val(en, "losses"), val(en, "pointDifferential"), val(en, "points"), val(en, "pointsFor"), val(en, "pointsAgainst")])
    .sort((a, b) => b[6] - a[6] || b[5] - a[5]);
  // Goles a favor y en contra, para la tabla de estadísticas por equipo
  const equipos = { nombre: "Equipos", equipos: true, titulo: "Estadísticas por equipo · LaLiga",
    columnas: [["PJ", "Partidos jugados"], ["GF", "Goles a favor"], ["GC", "Goles en contra", 0, true], ["DG", "Diferencia de goles"], ["GF/P", "Goles a favor por partido", 2], ["GC/P", "Goles en contra por partido", 2, true], ["PTS", "Puntos"]],
    filas: filas.map((f) => [f[0], "", f[1], f[7], f[8], f[5], f[1] ? f[7] / f[1] : 0, f[1] ? f[8] / f[1] : 0, f[6]]) };
  return { titulo: "Posiciones · LaLiga", columnas: ["PJ", "G", "E", "P", "DG", "PTS"], grupos: [{ filas: filas.map((f) => f.slice(0, 7)) }], equipos };
}

async function futbolJugadores() {
  const j = await pedir(`${ESPN}/soccer/esp.1/statistics`);
  const tabla = (nombreStat, etiqueta) => {
    const s = j.stats.find((x) => x.name === nombreStat);
    return (s?.leaders || []).slice(0, 15).map((l) => {
      const n = (re) => +((l.displayValue.match(re) || [])[1] || 0);
      return [l.athlete.displayName, l.athlete.team?.displayName || "", n(/Matches:\s*(\d+)/), n(new RegExp(etiqueta + ":\\s*(\\d+)"))];
    });
  };
  return [
    { nombre: "Goleadores", titulo: "Goleadores · LaLiga", columnas: [["PJ", "Partidos jugados"], ["G", "Goles"]], filas: tabla("goalsLeaders", "Goals") },
    { nombre: "Asistencias", titulo: "Asistencias · LaLiga", columnas: [["PJ", "Partidos jugados"], ["A", "Asistencias"]], filas: tabla("assistsLeaders", "Assists") }
  ];
}

async function nbaPosiciones() {
  const j = await pedir("https://site.api.espn.com/apis/v2/sports/basketball/nba/standings");
  const val = (en, n) => en.stats.find((s) => s.name === n);
  const grupos = j.children.map((conf) => ({
    nombre: conf.name.replace("Eastern Conference", "Conferencia Este").replace("Western Conference", "Conferencia Oeste"),
    filas: conf.standings.entries
      .map((en) => [en.team.displayName, +val(en, "wins").value, +val(en, "losses").value, val(en, "winPercent").displayValue, val(en, "gamesBehind").displayValue])
      .sort((a, b) => b[1] / (b[1] + b[2] || 1) - a[1] / (a[1] + a[2] || 1))
  }));
  return { titulo: "Posiciones · NBA", columnas: ["G", "P", "PCT", "DIF"], grupos };
}

async function nbaJugadores() {
  const d = new Date();
  const temporada = d.getMonth() >= 8 ? d.getFullYear() + 1 : d.getFullYear();
  const j = await pedir(`https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byathlete?limit=40&sort=offensive.avgPoints:desc&season=${temporada}&seasontype=2`);
  // Se suman los 8 mejores de rebotes, asistencias, robos, tapones y triples, para que sus líderes reales estén en la tabla
  const extra = await Promise.all(["general.avgRebounds", "offensive.avgAssists", "defensive.avgSteals", "defensive.avgBlocks", "offensive.avgThreePointFieldGoalsMade"].map((orden) =>
    intentar("NBA " + orden, () => pedir(`https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byathlete?limit=8&sort=${orden}:desc&season=${temporada}&seasontype=2`), null)));
  const vistos = new Set(j.athletes.map((a) => a.athlete.id));
  extra.filter(Boolean).forEach((x) => x.athletes.forEach((a) => { if (!vistos.has(a.athlete.id)) { vistos.add(a.athlete.id); j.athletes.push(a); } }));
  const idx = Object.fromEntries(j.categories.map((c) => [c.name, c.names]));
  const v = (a, cat, n) => +a.categories.find((c) => c.name === cat).values[idx[cat].indexOf(n)];
  return [{ nombre: "Promedios", titulo: "Líderes de anotación · NBA",
    columnas: [["PJ", "Partidos"], ["MIN", "Minutos por partido", 1], ["PTS", "Puntos por partido", 1], ["REB", "Rebotes por partido", 1], ["AST", "Asistencias por partido", 1], ["ROB", "Robos por partido", 1], ["TAP", "Tapones por partido", 1], ["TC%", "Porcentaje de tiros de campo", 1], ["3PT", "Triples por partido", 1]],
    filas: j.athletes.map((a) => [a.athlete.displayName, a.athlete.teamName || a.athlete.teamShortName || "",
      v(a, "general", "gamesPlayed"), v(a, "general", "avgMinutes"), v(a, "offensive", "avgPoints"), v(a, "general", "avgRebounds"), v(a, "offensive", "avgAssists"), v(a, "defensive", "avgSteals"), v(a, "defensive", "avgBlocks"), v(a, "offensive", "fieldGoalPct"), v(a, "offensive", "avgThreePointFieldGoalsMade")]) },
  await intentar("NBA equipos", () => nbaEquipos(temporada), null)].filter(Boolean);
}
async function nbaEquipos(temporada) {
  const j = await pedir(`https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byteam?season=${temporada}&seasontype=2&limit=40`);
  // Las categorías vienen dos veces (propias y del rival): se usan las primeras, que traen los nombres
  const idx = {};
  j.categories.forEach((c, i) => { if (c.names && !idx[c.name]) idx[c.name] = { i, names: c.names }; });
  const v = (t, cat, n) => { const k = idx[cat]; const c = t.categories[k.i]; return +(c?.values?.[k.names.indexOf(n)] ?? 0); };
  return { nombre: "Equipos", equipos: true, titulo: "Estadísticas por equipo · NBA",
    columnas: [["PTS", "Puntos por partido", 1], ["REB", "Rebotes por partido", 1], ["AST", "Asistencias por partido", 1], ["ROB", "Robos por partido", 1], ["TAP", "Tapones por partido", 1], ["TC%", "Porcentaje de tiros de campo", 1], ["3P%", "Porcentaje de triples", 1], ["PÉR", "Pérdidas por partido", 1, true]],
    filas: j.teams.map((t) => [t.team.displayName, "", v(t, "offensive", "avgPoints"), v(t, "general", "avgRebounds"), v(t, "offensive", "avgAssists"), v(t, "defensive", "avgSteals"), v(t, "defensive", "avgBlocks"), v(t, "offensive", "fieldGoalPct"), v(t, "offensive", "threePointFieldGoalPct"), v(t, "offensive", "avgTurnovers")])
      .sort((a, b) => b[2] - a[2]) };
}

// ---------- LÍDERES (los 3 mejores de cada categoría) ----------
const LID_BEIS = [["Bateo", "AVG", "Promedio de bateo"], ["Jonrones|Bateo", "HR", "Jonrones"], ["Jonrones|Bateo", "CI", "Carreras impulsadas"], ["Bateo", "BR", "Bases robadas"],
  ["Pitcheo", "EFE", "Efectividad (mín. 15 entradas)"], ["Pitcheo", "SO", "Ponches"], ["Pitcheo", "G", "Victorias"], ["Salvados", "JS", "Juegos salvados"]];
const LID_FUT = [["Goleadores", "G", "Goles"], ["Asistencias", "A", "Asistencias"]];
const LID_NBA = [["Promedios", "PTS", "Puntos por partido"], ["Promedios", "REB", "Rebotes por partido"], ["Promedios", "AST", "Asistencias por partido"],
  ["Promedios", "ROB", "Robos por partido"], ["Promedios", "TAP", "Tapones por partido"], ["Promedios", "3PT", "Triples por partido"]];
function lideres(tablas, config) {
  if (!tablas) return null;
  return config.map(([nombres, abbr, titulo]) => {
    const filas = new Map(); let col;
    for (const n of nombres.split("|")) {
      const t = tablas.find((x) => x.nombre === n); if (!t) continue;
      const k = t.columnas.findIndex((c) => c[0] === abbr); if (k < 0) continue;
      col = col || t.columnas[k];
      t.filas.forEach((f) => { if (f[k + 2] != null && !filas.has(f[0])) filas.set(f[0], [f[0], f[1], f[k + 2]]); });
    }
    if (!col) return null;
    const top = [...filas.values()].sort((a, b) => col[3] ? a[2] - b[2] : b[2] - a[2]).slice(0, 3);
    return top.length ? { titulo, abbr, dec: col[2] ?? null, top } : null;
  }).filter(Boolean);
}

// ---------- RESUMEN DIARIO DE LA LIDOM ----------
function resumenLidom(dia, juegos, cronicasDia, pos, jug, porJugar) {
  if (!juegos.length) return null;
  const res = juegos.map(partidoLidom);
  const ganadores = res.map((p) => (p.vc > p.lc ? p.visita : p.local));
  const corto = (n) => n.replace(/ (del|de los|de las) .*/, "").replace(/^(Tigres|Leones|Gigantes|Toros) /, "").replace(/^Estrellas Orientales$/, "Estrellas").replace(/^Águilas Cibaeñas$/, "Águilas");
  const fecha = new Date(juegos.map((g) => g.gameDate).sort().pop());
  const diaTxt = fecha.toLocaleDateString("es-DO", { timeZone: "America/Santo_Domingo", weekday: "long", day: "numeric", month: "long" }).replace(",", "");
  const lista = ganadores.map(corto);
  const titulo = `Resumen LIDOM: ${lista.length > 1 ? "triunfos de " + lista.slice(0, -1).join(", ") + " y " + lista.at(-1) : "triunfo de " + lista[0]} el ${diaTxt.split(" ").slice(0, 2).join(" ")}`;
  const parrafos = [];
  parrafos.push(`La LIDOM tuvo ${res.length === 1 ? "un juego" : res.length + " juegos"} el ${diaTxt}. Estos fueron los resultados: ${res.map((p) => `${p.visita} ${p.vc}, ${p.local} ${p.lc}`).join("; ")}.`);
  cronicasDia.forEach((c) => parrafos.push(`${c.titulo}. ${c.parrafos[0] || ""}`.trim()));
  const filas = pos?.grupos?.[0]?.filas || [];
  if (filas.length) {
    const [lid] = filas;
    parrafos.push(`Así va la tabla: ${lid[0]} (${lid[1]}-${lid[2]}) ${filas.length > 1 && filas[1][4] === "-" ? "comparte" : "tiene"} el primer lugar. Les siguen ` +
      filas.slice(1).map((f) => `${f[0]} (${f[1]}-${f[2]}, a ${f[4]} juegos)`).join(", ") + ".");
  }
  const lb = lideres(jug, LID_BEIS) || [];
  const L = (abbr) => lb.find((x) => x.abbr === abbr)?.top[0];
  const hr = L("HR"), avg = L("AVG"), efe = L("EFE");
  const lideresTxt = [hr && `${hr[0]} (${hr[1]}) lidera en jonrones con ${hr[2]}`, avg && `${avg[0]} (${avg[1]}) en promedio de bateo con ${String(avg[2].toFixed(3)).replace(/^0/, "")}`, efe && `${efe[0]} (${efe[1]}) en efectividad (mínimo 15 entradas) con ${efe[2].toFixed(2)}`].filter(Boolean);
  if (lideresTxt.length) parrafos.push("Entre los líderes individuales, " + lideresTxt.join("; ") + ".");
  if (porJugar.length) parrafos.push("Próximos juegos: " + porJugar.map((p) => `${p.visita} en casa de ${p.local} (${p.estado})`).join("; ") + ".");
  return { id: `r-lidom-${dia}`, tipo: "cronica", resumen: true, deporte: "beisbol", liga: "LIDOM", fecha: fecha.toISOString(),
    titulo, entradilla: `Todos los resultados de la jornada, cómo quedó la tabla de posiciones y quién manda en las estadísticas.`,
    parrafos, tabla: { cabeceras: ["Visitante", "C", "Local", "C"], filas: res.map((p) => [p.visita, p.vc, p.local, p.lc]) },
    cids: res.map((p) => p.cid), datos: "MLB Stats API" };
}

// ---------- todo junto ----------
(async () => {
  let anterior = {};
  try { anterior = JSON.parse(fs.readFileSync(SALIDA, "utf8").replace(/^[\s\S]*?window\.DATOS\s*=\s*/, "").replace(/;\s*$/, "")); } catch {}
  const prev = (ruta, porDefecto) => ruta.split(".").reduce((o, k) => o?.[k], anterior) ?? porDefecto;

  const [lista, juegosLidom, lpos, ljug, evLiga, evChamp, fpos, fjug, evNba, npos, njug] = await Promise.all([
    noticias(),
    intentar("LIDOM partidos", lidomPartidos, null),
    intentar("LIDOM posiciones", lidomPosiciones, prev("posiciones.beisbol")),
    intentar("LIDOM jugadores", lidomJugadores, prev("jugadores.beisbol")),
    intentar("LaLiga partidos", () => espnDias("soccer/esp.1", [-3, -2, -1, 0]), null),
    intentar("Champions partidos", () => espnDias("soccer/uefa.champions", [-3, -2, -1, 0]), null),
    intentar("LaLiga posiciones", futbolPosiciones, prev("posiciones.futbol")),
    intentar("LaLiga jugadores", futbolJugadores, prev("jugadores.futbol")),
    intentar("NBA partidos", () => espnDias("basketball/nba", [-1, 0]), null),
    intentar("NBA posiciones", nbaPosiciones, prev("posiciones.baloncesto")),
    intentar("NBA jugadores", nbaJugadores, prev("jugadores.baloncesto"))
  ]);

  if (lista.length < 5) { console.error("Casi no llegaron noticias; no se toca el archivo.\n" + avisos.join("\n")); process.exit(1); }

  // Partidos: los en vivo primero, luego los terminados más recientes, luego los de hoy por jugar
  const orden = (p) => (p.vivo ? 0 : p.estado === "Final" ? 1 : 2);
  const prevPartidos = (dep) => (anterior.partidos || []).filter((p) => p.deporte === dep);
  const partidos = [
    ...(juegosLidom ? juegosLidom.map(partidoLidom) : prevPartidos("beisbol")),
    ...(evLiga || evChamp ? [...(evLiga || []).map((e) => partidoEspn(e, "futbol", "LaLiga")), ...(evChamp || []).map((e) => partidoEspn(e, "futbol", "Champions"))] : prevPartidos("futbol")),
    ...(evNba ? evNba.map((e) => partidoEspn(e, "baloncesto", "NBA")) : prevPartidos("baloncesto"))
  ].sort((a, b) => orden(a) - orden(b) || (orden(a) === 1 ? new Date(b.fecha) - new Date(a.fecha) : new Date(a.fecha) - new Date(b.fecha)));

  // ---------- crónicas propias de los partidos terminados ----------
  const cronicas = [];
  const ultimoDia = (fechas) => fechas.map((f) => diaRDde(f)).sort().pop();
  // LIDOM (necesita el boxscore de cada juego)
  const finLidom = (juegosLidom || []).filter((g) => g.status.abstractGameState === "Final" && g.teams.home.score != null);
  const diaLidom = ultimoDia(finLidom.map((g) => g.gameDate));
  const ctxLidom = Object.fromEntries((lpos?.grupos?.[0]?.filas || []).map((f) => [f[0], [f[1], f[2]]]));
  const boxes = await Promise.all(finLidom.map((g) => intentar("LIDOM boxscore", () => pedir(`https://statsapi.mlb.com/api/v1/game/${g.gamePk}/boxscore`), null)));
  finLidom.forEach((g, i) => {
    if (!boxes[i]) return;
    const r = intentar("Crónica LIDOM", async () => cronicaLidom(g, boxes[i], nom, diaRDde(g.gameDate) === diaLidom ? ctxLidom : null), null);
    cronicas.push(r);
  });
  // Fútbol
  const fin = (evs) => (evs || []).filter((e) => e.status.type.state === "post" && e.status.type.name !== "STATUS_POSTPONED");
  const diaLiga = ultimoDia(fin(evLiga).map((e) => e.date));
  const ctxLiga = Object.fromEntries((fpos?.grupos?.[0]?.filas || []).map((f, i) => [f[0], { pos: i + 1, pts: f[6] }]));
  fin(evLiga).forEach((e) => cronicas.push(intentar("Crónica LaLiga", async () => cronicaFutbol(e, "LaLiga", diaRDde(e.date) === diaLiga ? ctxLiga : null), null)));
  fin(evChamp).forEach((e) => cronicas.push(intentar("Crónica Champions", async () => cronicaFutbol(e, "Champions", null), null)));
  // NBA
  fin(evNba).forEach((e) => cronicas.push(intentar("Crónica NBA", async () => cronicaNba(e, null), null)));

  const nuevas = (await Promise.all(cronicas)).filter(Boolean);
  // Resumen de la última jornada de la LIDOM
  if (diaLidom) {
    const delDia = finLidom.filter((g) => diaRDde(g.gameDate) === diaLidom);
    const ids = new Set(delDia.map((g) => `c-lidom-${g.gamePk}`));
    const porJugar = (juegosLidom || []).filter((g) => g.status.abstractGameState === "Preview" && diaRDde(g.gameDate) >= diaRD(0)).map(partidoLidom);
    const r = await intentar("Resumen LIDOM", async () => resumenLidom(diaLidom, delDia, nuevas.filter((c) => ids.has(c.id)), lpos, ljug, porJugar), null);
    if (r) nuevas.push(r);
  }
  // Se conservan las crónicas de días anteriores (hasta 7 días) para que sus enlaces sigan funcionando
  const ids = new Set(nuevas.map((c) => c.id));
  const todasCronicas = [...nuevas, ...(anterior.cronicas || []).filter((c) => !ids.has(c.id) && Date.now() - new Date(c.fecha) < 7 * 864e5)]
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 80);

  const datos = {
    actualizado: new Date().toISOString(),
    noticias: lista,
    cronicas: todasCronicas,
    partidos,
    posiciones: { beisbol: lpos, futbol: fpos && { ...fpos, equipos: undefined }, baloncesto: npos },
    jugadores: { beisbol: ljug, futbol: fjug && fpos?.equipos ? [...fjug, fpos.equipos] : fjug, baloncesto: njug },
    lideres: { beisbol: lideres(ljug, LID_BEIS), futbol: lideres(fjug, LID_FUT), baloncesto: lideres(njug, LID_NBA) }
  };
  const js = "// Archivo generado por robot/actualizar.js — no editar a mano.\nwindow.DATOS = " + JSON.stringify(datos, null, 1) + ";\n";
  fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
  fs.writeFileSync(SALIDA, js);

  const porDep = lista.reduce((o, n) => ((o[n.deporte] = (o[n.deporte] || 0) + 1), o), {});
  console.log(`Listo: ${lista.length} noticias ${JSON.stringify(porDep)}, ${partidos.length} partidos, ${todasCronicas.length} crónicas (${nuevas.length} de esta vuelta).`);
  if (avisos.length) console.log("Avisos (se usaron los datos anteriores):\n - " + avisos.join("\n - "));
})();
