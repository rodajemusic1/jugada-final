// Redacta crónicas originales de los partidos a partir de los datos (marcador,
// jugadas, líderes). Todo el texto es propio: no se copia nada de ningún medio.

const ZONA = "America/Santo_Domingo";

// ---------- utilidades de redacción ----------
const semilla = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
// Elige una variante siempre igual para el mismo partido (el texto no cambia entre ejecuciones)
const elegir = (id, opciones, extra = 0) => opciones[(semilla(id) + extra) % opciones.length];
const NUM = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];
const NUMm = ["cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];
const num = (n, masc = false) => (n <= 12 ? (masc ? NUMm : NUM)[n] : String(n));
const plural = (n, uno, varios, masc = false) => `${num(n, masc)} ${n === 1 ? uno : varios}`;
const ORD_F = ["", "primera", "segunda", "tercera", "cuarta", "quinta", "sexta", "séptima", "octava", "novena", "décima", "undécima", "duodécima", "decimotercera"];
const lista = (xs) => xs.length <= 1 ? (xs[0] || "") : xs.slice(0, -1).join(", ") + " y " + xs[xs.length - 1];
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const diaTexto = (iso) => new Date(iso).toLocaleDateString("es-DO", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" }).replace(",", "");

// Artículos: «los Tigres del Licey», «las Águilas», «el Barcelona», «la Real Sociedad»
const FEMENINOS = /^(Águilas|Aguilas|Estrellas|Real Sociedad|Cultural)/;
function art(equipo, deporte) {
  if (deporte === "futbol") return (FEMENINOS.test(equipo) ? "la " : "el ") + equipo;
  return (FEMENINOS.test(equipo) ? "las " : "los ") + equipo;
}
// «a» + «el» = «al», «de» + «el» = «del»
const con = (prep, equipo, dep) => `${prep} ${art(equipo, dep)}`.replace(/^a el /, "al ").replace(/^de el /, "del ");

// ---------- BÉISBOL (LIDOM) ----------
function entradasTexto(ip) {
  const [ent, terc = "0"] = String(ip).split(".");
  const e = +ent, t = +terc;
  const base = e ? plural(e, "entrada", "entradas") : "";
  const tercios = t === 1 ? "un tercio" : t === 2 ? "dos tercios" : "";
  return [base, tercios].filter(Boolean).join(" y ") || "un tercio";
}

function extrasBateo(b) {
  const extras = [];
  if (b.homeRuns) extras.push(b.homeRuns === 1 ? "un jonrón" : `${num(b.homeRuns, true)} jonrones`);
  if (b.triples) extras.push(b.triples === 1 ? "un triple" : `${num(b.triples, true)} triples`);
  if (b.doubles) extras.push(b.doubles === 1 ? "un doble" : `${num(b.doubles, true)} dobles`);
  if (b.rbi) extras.push(b.rbi === 1 ? "una impulsada" : `${num(b.rbi)} impulsadas`);
  return extras;
}
function lineaBateador(p) {
  const b = p.stats.batting, extras = extrasBateo(b);
  return `${p.person.fullName} se fue de ${b.atBats}-${b.hits}${extras.length ? " con " + lista(extras) : ""}`;
}
// Versión corta: «Robinson Canó (4-3, un doble, una impulsada)»
function cortaBateador(p) {
  const b = p.stats.batting;
  return `${p.person.fullName} (${[`${b.atBats}-${b.hits}`, ...extrasBateo(b)].join(", ")})`;
}

function cronicaLidom(g, box, nombre, contexto) {
  const id = `c-lidom-${g.gamePk}`;
  const casa = { nombre: nombre(g.teams.home.team.name), c: g.teams.home.score, lado: "home" };
  const fuera = { nombre: nombre(g.teams.away.team.name), c: g.teams.away.score, lado: "away" };
  const [G, P] = casa.c > fuera.c ? [casa, fuera] : [fuera, casa];
  const ls = g.linescore || { innings: [], teams: {} };
  const inn = ls.innings || [];
  const dif = G.c - P.c;
  const extra = inn.length > 9;

  // Jugadores destacados del ganador y del perdedor
  const jugadores = (lado) => Object.values(box.teams[lado].players);
  const bateo = (lado) => jugadores(lado).filter((p) => p.stats?.batting?.atBats)
    .map((p) => ({ p, puntos: p.stats.batting.homeRuns * 4 + p.stats.batting.hits * 1.5 + p.stats.batting.rbi * 1.2 + (p.stats.batting.doubles || 0) }))
    .filter((x) => x.puntos >= 3).sort((a, b) => b.puntos - a.puntos).map((x) => x.p);
  const bG = bateo(G.lado), bP = bateo(P.lado);
  const jonroneros = jugadores(G.lado).filter((p) => p.stats?.batting?.homeRuns);
  const pitcher = (pid) => pid && (jugadores("home").concat(jugadores("away"))).find((p) => p.person.id === pid);
  const ganador = pitcher(g.decisions?.winner?.id), perdedor = pitcher(g.decisions?.loser?.id), salvado = pitcher(g.decisions?.save?.id);

  // Desarrollo: ¿remontada?, ¿dejó en el terreno?, entrada decisiva
  // ¿El perdedor llegó a ir delante en algún momento? (= el ganador remontó)
  let a = 0, h = 0, ganadorPerdio = false;
  const perdedorDelante = () => (G.lado === "home" ? a > h : h > a);
  inn.forEach((i) => {
    a += i.away?.runs || 0; if (perdedorDelante()) ganadorPerdio = true;
    h += i.home?.runs || 0; if (perdedorDelante()) ganadorPerdio = true;
  });
  // Dejó en el terreno: gana el local anotando en su último turno, cuando entró a batear empatado o perdiendo
  const ultima = inn[inn.length - 1];
  const dejoEnTerreno = G.lado === "home" && inn.length >= 9 && (ultima?.home?.runs || 0) > 0 && (h - ultima.home.runs) <= a;
  let mejor = { k: -1, r: 0 };
  inn.forEach((i, k) => { const r = i[G.lado]?.runs || 0; if (r > mejor.r) mejor = { k, r }; });

  // Titular
  const marc = `${G.c}-${P.c}`;
  let titulo;
  if (dejoEnTerreno) titulo = `${mayus(art(G.nombre))} dejan en el terreno ${con("a", P.nombre)}${extra ? " en entradas extra" : ""}`;
  else if (jonroneros.length && dif <= 3) titulo = `Jonrón de ${jonroneros[0].person.fullName} impulsa a ${art(G.nombre)} sobre ${art(P.nombre)}`;
  else if (ganadorPerdio) titulo = `${mayus(art(G.nombre))} remontan y vencen ${marc} ${con("a", P.nombre)}`;
  else if (dif >= 6) titulo = elegir(id, [`${mayus(art(G.nombre))} aplastan ${marc} ${con("a", P.nombre)}`, `Paliza de ${art(G.nombre)}: ${marc} ${con("a", P.nombre)}`]);
  else if (dif === 1) titulo = elegir(id, [`${mayus(art(G.nombre))} ganan por la mínima ${con("a", P.nombre)}`, `${mayus(art(G.nombre))} se imponen ${marc} en un duelo cerrado ante ${art(P.nombre)}`]);
  else titulo = elegir(id, [`${mayus(art(G.nombre))} vencen ${marc} ${con("a", P.nombre)}`, `${mayus(art(G.nombre))} derrotan ${marc} ${con("a", P.nombre)}`, `${mayus(art(G.nombre))} se imponen ${marc} ante ${art(P.nombre)}`]);
  if (ganador && !dejoEnTerreno && !jonroneros.length && elegir(id, [0, 1]) && ganador.stats.pitching.earnedRuns <= 1 && parseFloat(ganador.stats.pitching.inningsPitched) >= 6)
    titulo = `${ganador.person.fullName} domina y ${art(G.nombre)} vencen ${marc} ${con("a", P.nombre)}`;

  // Entradilla
  const lugar = g.venue?.name ? ` en el ${g.venue.name}` : "";
  const entradilla = `${mayus(art(G.nombre))} derrotaron ${marc} ${con("a", P.nombre)} el ${diaTexto(g.gameDate)}${lugar}` +
    (extra ? `, en un juego que necesitó ${plural(inn.length, "entrada", "entradas")}` : "") + ".";

  const parrafos = [];
  // Ofensiva
  const hG = ls.teams?.[G.lado]?.hits, hP = ls.teams?.[P.lado]?.hits;
  let p1 = "";
  if (bG.length) p1 += `${lineaBateador(bG[0])}. `;
  if (bG.length > 1) p1 += `También destacaron ${lista(bG.slice(1, 3).map(cortaBateador))}. `;
  if (hG != null) p1 += `${mayus(art(G.nombre))} conectaron ${plural(hG, "imparable", "imparables", true)}` + (hP != null ? ` por ${hP} de ${art(P.nombre)}.` : ".");
  if (p1) parrafos.push(p1.trim());
  // Momento clave
  if (dejoEnTerreno) parrafos.push(`La carrera del triunfo llegó en la parte baja de la ${ORD_F[inn.length] || inn.length + "ª"} entrada, para delirio de la afición local.`);
  else if (mejor.r >= 2) parrafos.push(`${ganadorPerdio ? "Tras ir abajo en el marcador, el" : "El"} racimo decisivo llegó en la ${ORD_F[mejor.k + 1] || mejor.k + 1 + "ª"} entrada, cuando ${art(G.nombre)} fabricaron ${plural(mejor.r, "carrera", "carreras")}.`);
  // Pitcheo
  const pit = [];
  if (ganador) {
    const s = ganador.stats.pitching;
    pit.push(`${ganador.person.fullName} se llevó la victoria tras lanzar ${entradasTexto(s.inningsPitched)}, en las que permitió ${plural(s.earnedRuns, "carrera limpia", "carreras limpias")}` + (s.strikeOuts ? ` y ponchó a ${plural(s.strikeOuts, "bateador", "bateadores", true)}.` : "."));
  }
  if (salvado) pit.push(`${salvado.person.fullName} se apuntó el salvamento.`);
  if (perdedor) {
    const s = perdedor.stats.pitching;
    pit.push(`La derrota fue para ${perdedor.person.fullName} (${entradasTexto(s.inningsPitched)}, ${plural(s.earnedRuns, "carrera limpia", "carreras limpias")}).`);
  }
  if (pit.length) parrafos.push(pit.join(" "));
  // Lo mejor del perdedor y errores
  const eP = ls.teams?.[P.lado]?.errors;
  const extraP = [];
  if (bP.length) extraP.push(`Por ${art(P.nombre)}, ${lineaBateador(bP[0])}.`);
  if (eP) extraP.push(`${mayus(art(P.nombre))} cometieron ${plural(eP, "error", "errores", true)} a la defensiva.`);
  if (extraP.length) parrafos.push(extraP.join(" "));
  // Tabla
  if (contexto?.[G.nombre] && contexto?.[P.nombre]) {
    const [wG, lG] = contexto[G.nombre], [wP, lP] = contexto[P.nombre];
    parrafos.push(`Con este resultado, ${art(G.nombre)} quedan con récord de ${wG}-${lG}, mientras que ${art(P.nombre)} caen a ${wP}-${lP}.`);
  }

  // Pizarra por entradas
  const n = Math.max(9, inn.length);
  const fila = (lado, nombreEq) => [nombreEq, ...Array.from({ length: n }, (_, k) => inn[k]?.[lado]?.runs ?? (inn[k] ? "X" : "")), ls.teams?.[lado]?.runs ?? "", ls.teams?.[lado]?.hits ?? "", ls.teams?.[lado]?.errors ?? ""];
  return {
    id, tipo: "cronica", deporte: "beisbol", liga: "LIDOM", fecha: g.gameDate, titulo, entradilla, parrafos,
    marcador: { visita: fuera.nombre, vc: fuera.c, local: casa.nombre, lc: casa.c },
    tabla: { cabeceras: ["", ...Array.from({ length: n }, (_, k) => String(k + 1)), "C", "H", "E"], filas: [fila("away", fuera.nombre), fila("home", casa.nombre)] },
    datos: "MLB Stats API"
  };
}

// ---------- BALONCESTO (NBA, ESPN) ----------
const CUARTO = ["", "primer cuarto", "segundo cuarto", "tercer cuarto", "último cuarto"];
function cronicaNba(e, contexto) {
  const id = `c-nba-${e.id}`;
  const c = e.competitions[0];
  const eq = (x) => ({ nombre: x.team.shortDisplayName, c: +x.score, rec: x.records?.[0]?.summary, lideres: x.leaders || [], q: (x.linescores || []).map((l) => +l.value) });
  const casa = eq(c.competitors.find((x) => x.homeAway === "home"));
  const fuera = eq(c.competitors.find((x) => x.homeAway === "away"));
  const [G, P] = casa.c > fuera.c ? [casa, fuera] : [fuera, casa];
  const marc = `${G.c}-${P.c}`, dif = G.c - P.c;
  const prorroga = G.q.length > 4;
  const lider = (t, cat) => { const l = t.lideres.find((x) => x.name === cat)?.leaders?.[0]; return l ? { nombre: l.athlete.displayName, v: parseInt(l.displayValue) } : null; };
  const anotG = lider(G, "points"), anotP = lider(P, "points");

  // Cuarto decisivo y remontada
  let mejor = { k: 0, d: -99 }, acumG = 0, acumP = 0, perdiaTras3 = false;
  G.q.forEach((v, k) => { const d = v - (P.q[k] || 0); if (d > mejor.d) mejor = { k, d }; acumG += v; acumP += P.q[k] || 0; if (k === 2 && acumG < acumP) perdiaTras3 = true; });

  let titulo;
  if (prorroga) titulo = `${mayus(art(G.nombre))} vencen ${marc} ${con("a", P.nombre)} en tiempo extra`;
  else if (anotG && anotG.v >= 30) titulo = `${anotG.nombre} anota ${anotG.v} y ${art(G.nombre)} vencen ${con("a", P.nombre)}`;
  else if (perdiaTras3) titulo = `${mayus(art(G.nombre))} remontan en el último cuarto y superan ${marc} ${con("a", P.nombre)}`;
  else if (dif >= 20) titulo = `${mayus(art(G.nombre))} arrollan ${marc} ${con("a", P.nombre)}`;
  else if (dif <= 3) titulo = `${mayus(art(G.nombre))} sobreviven ${marc} ante ${art(P.nombre)} en un final apretado`;
  else titulo = elegir(id, [`${mayus(art(G.nombre))} vencen ${marc} ${con("a", P.nombre)}`, `${mayus(art(G.nombre))} se imponen ${marc} ante ${art(P.nombre)}`, `${mayus(art(G.nombre))} superan ${marc} ${con("a", P.nombre)}`]);

  const lugar = c.venue?.fullName ? ` en el ${c.venue.fullName}` : "";
  const entradilla = `${mayus(art(G.nombre))} derrotaron ${marc} ${con("a", P.nombre)} el ${diaTexto(e.date)}${lugar}` + (prorroga ? ", después de un tiempo extra" : "") + ".";

  const parrafos = [];
  const lineaLideres = (t) => {
    const pts = lider(t, "points"), reb = lider(t, "rebounds"), ast = lider(t, "assists");
    const partes = [];
    if (pts) partes.push(`${pts.nombre} fue el máximo anotador con ${pts.v} puntos`);
    if (reb && reb.nombre !== pts?.nombre) partes.push(`${reb.nombre} capturó ${reb.v} rebotes`);
    else if (reb) partes[0] += ` y ${reb.v} rebotes`;
    if (ast && ast.nombre !== pts?.nombre && ast.nombre !== reb?.nombre) partes.push(`${ast.nombre} repartió ${ast.v} asistencias`);
    return partes;
  };
  const lg = lineaLideres(G), lp = lineaLideres(P);
  if (lg.length) parrafos.push(`Por ${art(G.nombre)}, ${lista(lg)}.`);
  if (G.q.length >= 4 && mejor.d > 0) parrafos.push(`${CUARTO[mejor.k + 1] ? "El " + CUARTO[mejor.k + 1] : "El periodo " + (mejor.k + 1)} marcó la diferencia: ${art(G.nombre)} lo ganaron ${G.q[mejor.k]}-${P.q[mejor.k]}.` + (perdiaTras3 ? ` Llegaron al último cuarto abajo en el marcador, pero lo cerraron con autoridad.` : ""));
  if (lp.length) parrafos.push(`En ${art(P.nombre)}, ${lista(lp)}.`);
  const recG = contexto?.[G.nombre] || G.rec, recP = contexto?.[P.nombre] || P.rec;
  if (recG && recP) parrafos.push(`${mayus(art(G.nombre))} quedan con récord de ${recG}; ${art(P.nombre)}, con ${recP}.`);

  const n = Math.max(4, G.q.length);
  const cab = ["", ...Array.from({ length: n }, (_, k) => (k < 4 ? `${k + 1}º` : `TE${k - 3}`)), "Total"];
  const fila = (t) => [t.nombre, ...Array.from({ length: n }, (_, k) => t.q[k] ?? ""), t.c];
  return {
    id, tipo: "cronica", deporte: "baloncesto", liga: "NBA", fecha: e.date, titulo, entradilla, parrafos,
    marcador: { visita: fuera.nombre, vc: fuera.c, local: casa.nombre, lc: casa.c },
    tabla: { cabeceras: cab, filas: [fila(fuera), fila(casa)] }, datos: "ESPN"
  };
}

// ---------- FÚTBOL (ESPN) ----------
function cronicaFutbol(e, liga, contexto) {
  const id = `c-${liga.toLowerCase()}-${e.id}`;
  const c = e.competitions[0];
  const eq = (x) => ({ id: x.team.id, nombre: x.team.shortDisplayName || x.team.displayName, c: +x.score, stats: Object.fromEntries((x.statistics || []).map((s) => [s.name, s.displayValue])) });
  const casa = eq(c.competitors.find((x) => x.homeAway === "home"));
  const fuera = eq(c.competitors.find((x) => x.homeAway === "away"));
  const porId = { [casa.id]: casa, [fuera.id]: fuera };
  const det = c.details || [];
  const goles = det.filter((d) => d.scoringPlay && porId[d.team?.id]);
  const rojas = det.filter((d) => /Red Card/i.test(d.type?.text || "") && d.athletesInvolved?.[0]);
  const empate = casa.c === fuera.c;
  const [G, P] = casa.c >= fuera.c ? [casa, fuera] : [fuera, casa];
  const marc = `${G.c}-${P.c}`;
  const goleadoresG = goles.filter((d) => d.team.id === G.id && !d.ownGoal).map((d) => d.athletesInvolved?.[0]?.displayName).filter(Boolean);
  const dobletes = Object.entries(goles.filter((d) => !d.ownGoal).reduce((o, d) => { const n = d.athletesInvolved?.[0]?.displayName; if (n) o[n] = (o[n] || 0) + 1; return o; }, {})).filter(([, k]) => k >= 2);

  let titulo;
  if (empate && G.c === 0) titulo = elegir(id, [`${mayus(art(casa.nombre, "futbol"))} y ${art(fuera.nombre, "futbol")} no pasan del empate sin goles`, `Empate a cero entre ${art(casa.nombre, "futbol")} y ${art(fuera.nombre, "futbol")}`]);
  else if (empate) titulo = elegir(id, [`${mayus(art(casa.nombre, "futbol"))} y ${art(fuera.nombre, "futbol")} empatan ${marc}`, `Reparto de puntos: ${casa.nombre} ${casa.c}, ${fuera.nombre} ${fuera.c}`]);
  else if (dobletes.length && goleadoresG.includes(dobletes[0][0])) titulo = `${dobletes[0][1] >= 3 ? "Triplete" : "Doblete"} de ${dobletes[0][0]} en la victoria ${con("de", G.nombre, "futbol")} ante ${art(P.nombre, "futbol")}`;
  else if (G.c - P.c === 1 && goleadoresG.length === 1) titulo = `Un gol de ${goleadoresG[0]} da la victoria ${con("a", G.nombre, "futbol")} ante ${art(P.nombre, "futbol")}`;
  else if (G.c - P.c >= 4) titulo = `Goleada ${con("de", G.nombre, "futbol")}: ${marc} ${con("a", P.nombre, "futbol")}`;
  else titulo = elegir(id, [`${mayus(art(G.nombre, "futbol"))} vence ${marc} ${con("a", P.nombre, "futbol")}`, `${mayus(art(G.nombre, "futbol"))} se impone ${marc} ante ${art(P.nombre, "futbol")}`, `${mayus(art(G.nombre, "futbol"))} derrota ${marc} ${con("a", P.nombre, "futbol")}`]);

  const lugar = c.venue?.fullName ? ` en ${c.venue.fullName}` : "";
  const cuando = `el ${diaTexto(e.date)}`;
  const entradilla = empate
    ? `${mayus(art(casa.nombre, "futbol"))} y ${art(fuera.nombre, "futbol")} empataron ${casa.c}-${fuera.c} ${cuando}${lugar}, en partido de ${liga}.`
    : `${mayus(art(G.nombre, "futbol"))} derrotó ${marc} ${con("a", P.nombre, "futbol")} ${cuando}${lugar}, en partido de ${liga}.`;

  const parrafos = [];
  // Relato de los goles con el marcador parcial
  if (goles.length) {
    let mc = 0, mf = 0;
    const frases = goles.map((d, i) => {
      const anota = porId[d.team.id];
      const esCasa = anota === casa;
      const ventajaAntes = esCasa ? mc - mf : mf - mc; // ventaja del que anota, antes del gol
      if (esCasa) mc++; else mf++;
      const jugador = d.athletesInvolved?.[0]?.displayName || "un jugador";
      const min = (d.clock?.displayValue || "").replace(/'/g, "");
      const tipo = d.ownGoal ? `un autogol de ${jugador}` : d.penaltyKick ? `un penalti transformado por ${jugador}` : /Free-kick/i.test(d.type?.text || "") ? `un tiro libre de ${jugador}` : /Header/i.test(d.type?.text || "") ? `un cabezazo de ${jugador}` : `un gol de ${jugador}`;
      const quien = art(anota.nombre, "futbol");
      let accion;
      if (i === 0) accion = `abrió el marcador para ${quien}`;
      else if (ventajaAntes === -1) accion = `puso el empate para ${quien}`;
      else if (ventajaAntes === 0) accion = `adelantó ${con("a", anota.nombre, "futbol")}`;
      else if (ventajaAntes > 0) accion = [`amplió la ventaja ${con("de", anota.nombre, "futbol")}`, `aumentó la cuenta`, `hizo crecer la diferencia`, `siguió agrandando el marcador`][ventajaAntes - 1] || `firmó otro tanto ${con("para", anota.nombre, "futbol")}`;
      else accion = `acortó distancias para ${quien}`;
      return `Al minuto ${min}, ${tipo} ${accion} (${mc}-${mf}).`;
    });
    // Agrupar en párrafos de hasta 3 goles
    for (let i = 0; i < frases.length; i += 3) parrafos.push(frases.slice(i, i + 3).join(" "));
  } else if (G.c + P.c === 0) parrafos.push(elegir(id, ["Ninguno de los dos equipos encontró el camino del gol.", "Las defensas se impusieron a los ataques durante los noventa minutos."]));
  // Expulsiones
  if (rojas.length) parrafos.push(rojas.map((d) => `${d.athletesInvolved[0].displayName} vio la tarjeta roja al minuto ${(d.clock?.displayValue || "").replace(/'/g, "")} y dejó ${con("a", porId[d.team?.id]?.nombre || "su equipo", "futbol")} con uno menos.`).join(" "));
  // Estadísticas
  const pos = (t) => t.stats.possessionPct, tiros = (t) => t.stats.totalShots, puerta = (t) => t.stats.shotsOnTarget;
  if (pos(casa) && tiros(casa)) {
    const [dom, otro] = +pos(casa) >= +pos(fuera) ? [casa, fuera] : [fuera, casa];
    parrafos.push(`${mayus(art(dom.nombre, "futbol"))} tuvo el ${Math.round(+pos(dom))}% de la posesión y remató ${tiros(dom)} veces (${puerta(dom)} a puerta), frente a ${tiros(otro)} remates (${puerta(otro)} a puerta) ${con("de", otro.nombre, "futbol")}.`);
  }
  if (c.attendance > 1000) parrafos.push(`Asistieron ${c.attendance.toLocaleString("es-DO")} espectadores.`);
  // Tabla
  if (contexto?.[casa.nombre] && contexto?.[fuera.nombre]) {
    const t = (x) => `${art(x.nombre, "futbol")} es ${contexto[x.nombre].pos}º con ${contexto[x.nombre].pts} puntos`;
    parrafos.push(`En la clasificación, ${t(G)}, y ${t(P)}.`);
  }

  return {
    id, tipo: "cronica", deporte: "futbol", liga, fecha: e.date, titulo, entradilla, parrafos,
    marcador: { visita: fuera.nombre, vc: fuera.c, local: casa.nombre, lc: casa.c },
    goles: goles.map((d) => ({ min: d.clock?.displayValue, jugador: d.athletesInvolved?.[0]?.displayName || "", equipo: porId[d.team.id].nombre, tipo: d.ownGoal ? "p.p." : d.penaltyKick ? "pen." : "" })),
    datos: "ESPN"
  };
}

module.exports = { cronicaLidom, cronicaNba, cronicaFutbol };
