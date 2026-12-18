(() => {
  const D = window.DATOS;
  const ICONO = { beisbol: "⚾", futbol: "⚽", baloncesto: "🏀", boxeo: "🥊" };
  const NOMBRE = { beisbol: "Béisbol", futbol: "Fútbol", baloncesto: "Baloncesto", boxeo: "Boxeo" };
  const ZONA = "America/Santo_Domingo";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Fotos de respaldo (Wikimedia Commons, licencia libre) para noticias que llegan sin foto
  const C = "https://thumb.wikimedia.org/wikipedia/commons/thumb/";
  const RESPALDO = {
    beisbol: [[C + "e/e4/Dodger_Stadium_at_Night_-_September_2002.jpg/960px-Dodger_Stadium_at_Night_-_September_2002.jpg", "Timjarrett · CC BY-SA 3.0"],
              [C + "1/1b/Fifth_Third_Park_night_view_from_left_field.jpg/960px-Fifth_Third_Park_night_view_from_left_field.jpg", "PegasusRacer28 · CC BY-SA 4.0"],
              [C + "6/6a/Crowd_watching_baseball_%28Unsplash%29.jpg/960px-Crowd_watching_baseball_%28Unsplash%29.jpg", "Nick Jio · CC0"]],
    futbol: [["https://upload.wikimedia.org/wikipedia/commons/a/a7/Soccer_match_Sapporo.jpg", "PatriceNeff · CC BY 1.0"],
             [C + "5/5a/Championship-Soccer-Stadium-SE-Field-View-2024-08-03.jpg/960px-Championship-Soccer-Stadium-SE-Field-View-2024-08-03.jpg", "Haruhi8 · CC0"],
             ["https://upload.wikimedia.org/wikipedia/commons/b/bb/Torero_stadium_soccer_game.jpeg", "Gateman1997 · CC0"]],
    baloncesto: [[C + "9/97/Chicago_Sky_game_at_Wintrust_Arena.jpg/960px-Chicago_Sky_game_at_Wintrust_Arena.jpg", "WOWyerrr · CC0"],
                 [C + "a/aa/2011-06-07_Basketball_in_hoop_still_shot.jpg/960px-2011-06-07_Basketball_in_hoop_still_shot.jpg", "Ildar Sagdejev · CC BY-SA 4.0"]],
    boxeo: [[C + "f/f0/Boxing_ring%2C_MGM_Grand.jpg/960px-Boxing_ring%2C_MGM_Grand.jpg", "Alan Kotok · CC BY 2.0"],
            [C + "b/ba/Boxing_in_Messuhalli_1949_%28JOKAUAS2_434-4%29.tif/lossy-page1-960px-Boxing_in_Messuhalli_1949_%28JOKAUAS2_434-4%29.tif.jpg", "U. A. Saarinen · CC BY 4.0"]]
  };

  let deporte = "todos";
  let tablaActiva = 0;
  let orden = { col: null, asc: false };

  // ---------- fechas ----------
  $("fecha").textContent = new Date().toLocaleDateString("es-DO", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" });
  function haceCuanto(iso) {
    const min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 1) return "Ahora";
    if (min < 60) return `Hace ${min} min`;
    if (min < 24 * 60) return `Hace ${Math.round(min / 60)} h`;
    return new Date(iso).toLocaleDateString("es-DO", { timeZone: ZONA, weekday: "long", day: "numeric", month: "short" });
  }
  const diaRD = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA });
  const hoy = diaRD(Date.now());
  $("actualizado").textContent = "Actualizado: " + haceCuanto(D.actualizado).toLowerCase();

  // ---------- contenido propio ----------
  // Crónicas automáticas (las escribe el robot) y artículos propios (data/articulos.json)
  const CRONICAS = D.cronicas || [];
  let ARTICULOS = [];
  let articulosCargados = false;
  let ultimoContado = null;
  // Las noticias de otros medios también se abren dentro de la página: cada una recibe su id fijo
  const hashId = (t) => { let h = 5381; for (const c of String(t)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
  D.noticias.forEach((n) => { n.tipo = "noticia"; n.id = "n-" + hashId(n.enlace || n.titulo); });
  const porId = () => Object.fromEntries([...CRONICAS, ...ARTICULOS, ...D.noticias].map((x) => [x.id, x]));

  // ---------- noticias ----------
  function foto(n, i) {
    let src = n.imagen, credito = n.tipo === "articulo" ? "Jugada Final" : n.fuente;
    if (!src) { const r = RESPALDO[n.deporte] || RESPALDO.beisbol; [src, credito] = r[i % r.length]; }
    return `<div class="foto" data-icono="${ICONO[n.deporte] || "📰"}">
      <img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('sin-imagen')">
      <span class="credito">Foto: ${esc(credito)}</span></div>`;
  }
  // Todo se abre dentro de la página
  const enlace = (n, clase, html) => `<a class="${clase}" href="#/n/${encodeURIComponent(n.id)}">${html}</a>`;
  const firma = (n) => `<div class="firma">${n.tipo === "articulo" ? `<b class="sello">Jugada Final</b> · ${esc(n.autor || "Redacción")}` : esc(n.fuente)} · ${haceCuanto(n.fecha)}</div>`;
  const filtra = (lista) => deporte === "todos" ? lista : lista.filter((x) => x.deporte === deporte);

  function pintarNoticias() {
    // Artículos propios mezclados con las noticias, del más nuevo al más viejo
    const articulos = filtra(ARTICULOS);
    const lista = [...articulos, ...filtra(D.noticias)].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    if (!lista.length) { $("destacada").innerHTML = '<p class="vacio">No hay noticias recientes de esta sección.</p>'; $("ultimas").innerHTML = ""; $("noticias").innerHTML = ""; return; }
    // Portada: la noticia MÁS CALIENTE del día (la que más medios cubren, reciente y con foto).
    // Tu artículo solo la reemplaza si lo marcas «Poner en la portada» (durante 24 horas).
    const reciente = (n, h) => Date.now() - new Date(n.fecha) < h * 3600e3;
    const masCaliente = filtra(D.noticias).filter((n) => n.imagen).sort((a, b) => (b.calor || 0) - (a.calor || 0))[0];
    const p = articulos.find((n) => n.destacado && reciente(n, 24)) || masCaliente || lista.find((n) => n.imagen) || lista[0];
    const etiqueta = p === masCaliente ? `<span class="caliente">🔥 Lo más caliente del día${p.medios > 1 ? ` · ${p.medios} medios hablan de esto` : ""}</span>` : "";
    const resto = lista.filter((n) => n !== p);
    $("destacada").innerHTML = enlace(p, "", `${foto(p, 0)}
        ${etiqueta}<span class="antetitulo">${NOMBRE[p.deporte]}</span>
        <h1>${esc(p.titulo)}</h1>
        <p>${esc(p.resumen || p.entradilla)}</p>${firma(p)}`);
    $("ultimas").innerHTML = resto.slice(0, 5).map((n) =>
      `<li>${enlace(n, "", `<span class="antetitulo">${NOMBRE[n.deporte]}</span><div class="t">${esc(n.titulo)}</div>${firma(n)}`)}</li>`).join("");
    $("noticias").innerHTML = resto.slice(5, 29).map((n, i) => enlace(n, "tarjeta", `${foto(n, i + 1)}
        <span class="antetitulo">${NOMBRE[n.deporte]}</span>
        <h3>${esc(n.titulo)}</h3>
        <p>${esc(n.resumen || n.entradilla)}</p>${firma(n)}`)).join("") || '<p class="vacio">No hay más noticias por ahora.</p>';
  }

  // ---------- crónicas de los partidos ----------
  let cronicasVisibles = 8;
  const miniMarcador = (c) => {
    if (c.resumen) return `<div class="mini-marcador ${c.deporte}">
      <span class="mm-liga">${ICONO[c.deporte]} ${esc(c.liga)} · Resumen de la jornada</span>
      ${c.tabla.filas.map(([v, vc, l, lc]) => `<span class="mm-fila gana"><span>${esc(v)} ${vc} · ${esc(l)} ${lc}</span></span>`).join("")}
    </div>`;
    const m = c.marcador, gV = m.vc > m.lc, gL = m.lc > m.vc;
    return `<div class="mini-marcador ${c.deporte}">
      <span class="mm-liga">${ICONO[c.deporte]} ${esc(c.liga)} · Final</span>
      <span class="mm-fila ${gV ? "gana" : ""}"><span>${esc(m.visita)}</span><b>${m.vc}</b></span>
      <span class="mm-fila ${gL ? "gana" : ""}"><span>${esc(m.local)}</span><b>${m.lc}</b></span>
    </div>`;
  };
  // En Portada se alternan los deportes (béisbol, fútbol, NBA…) para que no lo tape uno solo
  function alternar(lista) {
    const grupos = {};
    lista.forEach((c) => (grupos[c.deporte] ||= []).push(c));
    const colas = ["beisbol", "futbol", "baloncesto"].map((d) => grupos[d] || []);
    const out = [];
    while (colas.some((q) => q.length)) colas.forEach((q) => q.length && out.push(q.shift()));
    return out;
  }
  function pintarCronicas() {
    // El resumen más reciente de la jornada va primero
    const resumen = filtra(CRONICAS).find((c) => c.resumen);
    const lista = [resumen, ...(deporte === "todos" ? alternar(CRONICAS) : filtra(CRONICAS)).filter((c) => c !== resumen)].filter(Boolean);
    $("seccion-cronicas").hidden = !lista.length;
    $("cronicas").innerHTML = lista.slice(0, cronicasVisibles).map((c) => `<a class="cronica-tarjeta" href="#/n/${encodeURIComponent(c.id)}">
        ${miniMarcador(c)}
        <h3>${esc(c.titulo)}</h3>
        <div class="firma"><b class="sello">${c.resumen ? "Resumen" : "Crónica"}</b> · ${new Date(c.fecha).toLocaleDateString("es-DO", { timeZone: ZONA, weekday: "long", day: "numeric" }).replace(",", "")}</div>
      </a>`).join("");
    $("ver-mas-cronicas").hidden = lista.length <= cronicasVisibles;
  }
  $("ver-mas-cronicas").addEventListener("click", () => { cronicasVisibles += 12; pintarCronicas(); });

  // ---------- partidos ----------
  function estadoPartido(p) {
    if (p.vivo) return `<span class="vivo">${esc(p.estado)}</span>`;
    if (p.estado === "Final" && diaRD(p.fecha) !== hoy)
      return "Final · " + new Date(p.fecha).toLocaleDateString("es-DO", { timeZone: ZONA, weekday: "short", day: "numeric" });
    if (p.lc == null && p.estado !== "Pospuesto") return "Hoy " + esc(p.estado);
    return esc(p.estado);
  }
  function tarjetaPartido(p) {
    const fin = p.estado === "Final";
    const fila = (eq, c, otro) => `<div class="fila ${fin && c > otro ? "ganador" : ""}"><span>${esc(eq)}</span><span class="marcador">${c ?? ""}</span></div>`;
    const conCronica = p.cid && CRONICAS.some((c) => c.id === p.cid);
    const dentro = `<div class="liga"><span>${ICONO[p.deporte]} ${esc(p.liga)}</span><span>${estadoPartido(p)}</span></div>
      ${fila(p.visita, p.vc, p.lc)}${fila(p.local, p.lc, p.vc)}${conCronica ? '<div class="leer-cronica">Leer la crónica →</div>' : ""}`;
    return conCronica ? `<a class="partido con-cronica" href="#/n/${encodeURIComponent(p.cid)}">${dentro}</a>` : `<div class="partido">${dentro}</div>`;
  }
  function pintarPartidos() {
    const lista = filtra(D.partidos).slice(0, deporte === "todos" ? 10 : 16);
    $("partidos").innerHTML = lista.map(tarjetaPartido).join("") || '<p class="vacio">No hay partidos en estos días.</p>';
  }

  // Ticker: en vivo, de hoy y terminados de ayer
  const enTicker = D.partidos.filter((p) => p.vivo || diaRD(p.fecha) === hoy || p.estado === "Final").slice(0, 24);
  const itemTicker = (p) => `<span class="ticker-item"><span class="dep">${esc(p.liga)}</span>${esc(p.visita)} <b>${p.vc ?? ""}</b> · ${esc(p.local)} <b>${p.lc ?? ""}</b> ${p.vivo ? `<span class="vivo">${esc(p.estado)}</span>` : `<span class="gris">${p.lc == null ? esc(p.estado) : "Final"}</span>`}</span>`;
  const items = enTicker.map(itemTicker).join("");
  $("ticker").innerHTML = items + items;

  // ---------- posiciones ----------
  const deporteTabla = () => deporte === "todos" ? "beisbol" : deporte;
  function pintarPosiciones() {
    const t = D.posiciones[deporteTabla()];
    if (!t) return;
    $("titulo-posiciones").textContent = t.titulo;
    const n = t.columnas.length + 2;
    $("posiciones").innerHTML =
      `<thead><tr><th>#</th><th>Equipo</th>${t.columnas.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
       <tbody>${t.grupos.map((g) => (g.nombre ? `<tr class="grupo"><td colspan="${n}">${esc(g.nombre)}</td></tr>` : "") +
         g.filas.map((f, i) => `<tr><td>${i + 1}</td><td>${esc(f[0])}</td>${f.slice(1).map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")).join("")}</tbody>`;
  }

  // ---------- estadísticas de jugadores ----------
  function formato(v, [abbr, , dec]) {
    if (v == null) return "–";
    if (dec == null) return v;
    const s = Number(v).toFixed(dec);
    return abbr === "AVG" ? s.replace(/^0/, "") : s;
  }
  // Tarjetas con los 3 mejores de cada categoría
  function pintarLideres() {
    const L = (D.lideres || {})[deporteTabla()] || [];
    $("seccion-lideres").hidden = !L.length || deporte === "boxeo";
    $("titulo-lideres").textContent = "Líderes · " + ({ beisbol: "LIDOM", futbol: "LaLiga", baloncesto: "NBA" }[deporteTabla()] || "");
    const val = (v, l) => (l.dec == null ? v : (l.abbr === "AVG" ? Number(v).toFixed(3).replace(/^0/, "") : Number(v).toFixed(l.dec)));
    $("lideres").innerHTML = L.map((l) => `<div class="lider-tarjeta">
        <div class="lt-titulo">${esc(l.titulo)}</div>
        ${l.top.map((t, i) => `<div class="lt-fila ${i === 0 ? "primero" : ""}"><span class="lt-pos">${i + 1}</span><span class="lt-nombre">${esc(t[0])}<small>${esc(t[1])}</small></span><b>${val(t[2], l)}</b></div>`).join("")}
      </div>`).join("");
  }
  function pintarJugadores() {
    const tablas = D.jugadores[deporteTabla()];
    if (!tablas) return;
    if (tablaActiva >= tablas.length) tablaActiva = 0;
    const t = tablas[tablaActiva];
    $("titulo-jugadores").textContent = t.titulo;
    $("pestanas").innerHTML = tablas.length > 1
      ? tablas.map((x, i) => `<button data-tabla="${i}" class="${i === tablaActiva ? "activo" : ""}">${esc(x.nombre)}</button>`).join("") : "";

    const q = $("buscar").value.trim().toLowerCase();
    let filas = t.filas.filter((f) => !q || (f[0] + " " + f[1]).toLowerCase().includes(q));
    if (orden.col !== null) {
      const i = orden.col + 2;
      filas = [...filas].sort((a, b) => orden.asc ? a[i] - b[i] : b[i] - a[i]);
    }
    const lider = t.columnas.map((c, k) => {
      const vals = t.filas.map((f) => f[k + 2]).filter((v) => v != null);
      return c[3] ? Math.min(...vals) : Math.max(...vals);
    });
    $("jugadores").innerHTML =
      `<thead><tr><th>#</th><th>${t.equipos ? "Equipo" : "Jugador"}</th>${t.columnas.map(([c, largo], i) =>
        `<th data-col="${i}" title="${esc(largo)}" class="${orden.col === i ? "orden" : ""}">${c}${orden.col === i ? (orden.asc ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
       <tbody>${filas.length ? filas.map((f, n) => `<tr>
         <td>${n + 1}</td>
         <td><span class="jugador-nombre">${esc(f[0])}</span>${f[1] ? `<span class="jugador-equipo">${esc(f[1])}</span>` : ""}</td>
         ${t.columnas.map((c, i) => `<td class="${f[i + 2] === lider[i] ? "lider" : ""}">${formato(f[i + 2], c)}</td>`).join("")}
       </tr>`).join("") : `<tr><td colspan="${t.columnas.length + 2}" class="vacio">Nadie coincide con «${esc(q)}».</td></tr>`}</tbody>`;
  }

  $("pestanas").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    tablaActiva = +b.dataset.tabla;
    orden = { col: null, asc: false };
    pintarJugadores();
  });
  $("jugadores").addEventListener("click", (e) => {
    const th = e.target.closest("th[data-col]");
    if (!th) return;
    const c = Number(th.dataset.col);
    const menorEsMejor = D.jugadores[deporteTabla()][tablaActiva].columnas[c][3];
    orden = orden.col === c ? { col: c, asc: !orden.asc } : { col: c, asc: !!menorEsMejor };
    pintarJugadores();
  });
  $("buscar").addEventListener("input", pintarJugadores);

  $("menu").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    document.querySelectorAll("#menu button").forEach((x) => x.classList.toggle("activo", x === b));
    deporte = b.dataset.deporte;
    orden = { col: null, asc: false };
    tablaActiva = 0;
    cronicasVisibles = 8;
    $("buscar").value = "";
    pintarTodo();
    if (location.hash.startsWith("#/n/")) location.hash = "#/";
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  function pintarTodo() {
    const boxeo = deporte === "boxeo";
    document.querySelectorAll(".solo-datos").forEach((s) => (s.hidden = boxeo));
    $("nota-boxeo").hidden = !boxeo;
    pintarNoticias();
    pintarCronicas();
    if (!boxeo) { pintarPartidos(); pintarPosiciones(); pintarLideres(); pintarJugadores(); }
  }
  pintarTodo();

  // ---------- lector: crónicas y artículos dentro de la página ----------
  // Texto de los artículos: párrafos separados por una línea en blanco,
  // «## » para subtítulos, «> » para citas y **negrita**.
  function formatoTexto(t) {
    return String(t || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
      let h = esc(b).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
      if (b.startsWith("## ")) return `<h2>${h.slice(3)}</h2>`;
      if (b.startsWith("&gt; ") || b.startsWith("> ")) return `<blockquote>${h.replace(/^&gt; /, "")}</blockquote>`;
      return `<p>${h}</p>`;
    }).join("");
  }
  const fechaLarga = (iso) => new Date(iso).toLocaleString("es-DO", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });

  function marcadorGrande(c) {
    if (c.resumen) return `<div class="tabla-envoltura"><table class="tabla pizarra resultados"><thead><tr><th>Visitante</th><th>C</th><th>Local</th><th>C</th><th></th></tr></thead>
      <tbody>${c.tabla.filas.map(([v, vc, l, lc], i) => { const cid = (c.cids || [])[i]; const hay = cid && CRONICAS.some((x) => x.id === cid);
        return `<tr><td class="${vc > lc ? "gana" : ""}">${esc(v)}</td><td class="${vc > lc ? "gana" : ""}">${vc}</td><td class="${lc > vc ? "gana" : ""}">${esc(l)}</td><td class="${lc > vc ? "gana" : ""}">${lc}</td><td>${hay ? `<a class="leer-cronica" href="#/n/${encodeURIComponent(cid)}">Crónica →</a>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
    const m = c.marcador;
    const lado = (eq, n, gana) => `<div class="mg-equipo ${gana ? "gana" : ""}"><span class="mg-nombre">${esc(eq)}</span><span class="mg-num">${n}</span></div>`;
    let extra = "";
    if (c.tabla) extra += `<div class="tabla-envoltura"><table class="tabla pizarra"><thead><tr>${c.tabla.cabeceras.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead>
      <tbody>${c.tabla.filas.map((f) => `<tr>${f.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    if (c.goles?.length) extra += `<ul class="goles">${c.goles.map((g) => `<li><b>${esc(g.min)}</b> ${esc(g.jugador)}${g.tipo ? ` (${esc(g.tipo)})` : ""} · ${esc(g.equipo)}</li>`).join("")}</ul>`;
    return `<div class="marcador-grande ${c.deporte}">
      <div class="mg-liga">${ICONO[c.deporte]} ${esc(c.liga)} · Final</div>
      <div class="mg-equipos">${lado(m.visita, m.vc, m.vc > m.lc)}<span class="mg-guion">–</span>${lado(m.local, m.lc, m.lc > m.vc)}</div>
    </div>${extra}`;
  }

  // ---------- datos propios para acompañar las noticias de otros medios ----------
  // Equipos que salen en la noticia (por su nombre completo o su apodo: «Licey», «Lakers», «Barcelona»…)
  function equiposEn(n) {
    const texto = n.titulo + " " + (n.resumen || "");
    const nombres = new Set();
    D.partidos.filter((p) => p.deporte === n.deporte).forEach((p) => { nombres.add(p.local); nombres.add(p.visita); });
    (D.posiciones[n.deporte]?.grupos || []).forEach((g) => g.filas.forEach((f) => nombres.add(f[0])));
    const lista = [...nombres].filter(Boolean);
    const ultima = (x) => x.split(" ").pop();
    return lista.filter((nombre) => {
      if (texto.includes(nombre)) return true;
      const apodo = ultima(nombre), primera = nombre.split(" ")[0];
      const unico = (w) => w.length >= 5 && lista.filter((o) => o.includes(w)).length === 1 && new RegExp("\\b" + w + "\\b").test(texto);
      return unico(apodo) || (nombre.split(" ").length > 1 && unico(primera));
    }).slice(0, 3).map((nombre) => ({ nombre }));
  }
  function contexto(n, equipos) {
    if (!equipos.length) return "";
    const nombres = equipos.map((e) => e.nombre);
    const partidos = D.partidos.filter((p) => p.deporte === n.deporte && (nombres.includes(p.local) || nombres.includes(p.visita))).slice(0, 4);
    const tabla = D.posiciones[n.deporte];
    const filas = [];
    (tabla?.grupos || []).forEach((g) => g.filas.forEach((f, i) => { if (nombres.includes(f[0])) filas.push([i + 1, ...f]); }));
    if (!partidos.length && !filas.length) return "";
    return `<aside class="contexto">
      <h2>📊 Datos Jugada Final</h2>
      ${partidos.length ? `<div class="partidos">${partidos.map(tarjetaPartido).join("")}</div>` : ""}
      ${filas.length ? `<div class="tabla-envoltura"><table class="tabla"><thead><tr><th>#</th><th>Equipo</th>${tabla.columnas.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
        <tbody>${filas.map((f) => `<tr>${f.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <p class="nota-tabla">${esc(tabla.titulo)}</p>` : ""}
    </aside>`;
  }

  function abrirLector(id) {
    const n = porId()[id];
    if (!n) {
      // Puede que los artículos aún se estén cargando
      if (!articulosCargados) return;
      $("lector").innerHTML = `<div class="lector-cuerpo"><a class="volver" href="#/">← Volver a la portada</a><p class="vacio">Esta noticia ya no está disponible.</p></div>`;
    } else {
      const esCronica = n.tipo === "cronica", esNoticia = n.tipo === "noticia";
      const equipos = esNoticia ? equiposEn(n) : [];
      const cabecera = esCronica ? marcadorGrande(n) : (n.imagen || esNoticia ? `<figure class="lector-foto">${foto(n, 0)}${n.pie ? `<figcaption>${esc(n.pie)}</figcaption>` : ""}</figure>` : "");
      const cuerpo = esCronica ? n.parrafos.map((p) => `<p>${esc(p)}</p>`).join("")
        : esNoticia ? (n.resumen ? `<p>${esc(n.resumen)}</p>` : "") + contexto(n, equipos) + `<p class="fuente-original">Información de <b>${esc(n.fuente)}</b>. <a href="${esc(n.enlace)}" target="_blank" rel="noopener">Ver la nota original</a></p>`
        : formatoTexto(n.cuerpo);
      const firmaLarga = esNoticia ? `Vía <b>${esc(n.fuente)}</b> · ${fechaLarga(n.fecha)}` : esCronica
        ? `Crónica automática de <b>Jugada Final</b> con datos de ${esc(n.datos)} · ${n.resumen ? "Jornada" : "Partido"} del ${new Date(n.fecha).toLocaleDateString("es-DO", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" }).replace(",", "")}`
        : `Por <b>${esc(n.autor || "Redacción Jugada Final")}</b> · ${fechaLarga(n.fecha)}`;
      // Enlaces para compartir con su red marcada (?utm_source=...), así el panel de visitas dice de dónde llegó cada lector
      const conMarca = (red) => location.origin + location.pathname + "?utm_source=" + red + "#/n/" + encodeURIComponent(id);
      // Primero lo propio que habla de los mismos equipos, luego lo más reciente del deporte
      const deLosMismos = (x) => equipos.some((e) => (x.titulo + " " + (x.marcador ? x.marcador.local + " " + x.marcador.visita : "")).includes(e.nombre));
      const relacionados = [...ARTICULOS, ...CRONICAS].filter((x) => x.id !== n.id && x.deporte === n.deporte)
        .sort((a, b) => (deLosMismos(b) - deLosMismos(a)) || (new Date(b.fecha) - new Date(a.fecha))).slice(0, 4);
      $("lector").innerHTML = `<div class="lector-cuerpo">
        <a class="volver" href="#/">← Volver a la portada</a>
        <span class="antetitulo">${NOMBRE[n.deporte] || ""} · ${esCronica ? (n.resumen ? "Resumen de la jornada" : "Crónica") : esNoticia ? "Noticia" : "Jugada Final"}</span>
        <h1>${esc(n.titulo)}</h1>
        ${n.entradilla ? `<p class="entradilla">${esc(n.entradilla)}</p>` : ""}
        <div class="firma">${firmaLarga}</div>
        ${cabecera}
        <div class="texto">${cuerpo}</div>
        <div class="compartir">
          <span>Compartir:</span>
          <a href="https://wa.me/?text=${encodeURIComponent(n.titulo + " " + conMarca("whatsapp"))}" target="_blank" rel="noopener">WhatsApp</a>
          <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(conMarca("facebook"))}" target="_blank" rel="noopener">Facebook</a>
          <a href="https://twitter.com/intent/tweet?text=${encodeURIComponent(n.titulo)}&url=${encodeURIComponent(conMarca("x"))}" target="_blank" rel="noopener">X</a>
          <button type="button" id="copiar-enlace">Copiar enlace</button>
        </div>
        ${relacionados.length ? `<h2 class="titulo-seccion">Más de ${NOMBRE[n.deporte] || "Jugada Final"}</h2>
          <div class="relacionados">${relacionados.map((r) => `<a href="#/n/${encodeURIComponent(r.id)}"><span class="antetitulo">${r.tipo === "cronica" ? "Crónica" : "Jugada Final"}</span><b>${esc(r.titulo)}</b><span class="firma">${haceCuanto(r.fecha)}</span></a>`).join("")}</div>` : ""}
      </div>`;
      document.title = `${n.titulo} · Jugada Final`;
      $("copiar-enlace").addEventListener("click", (e) => { navigator.clipboard?.writeText(conMarca("enlace")); e.target.textContent = "¡Copiado!"; });
      // Contar la visita al artículo en GoatCounter
      // (la primera carga directa ya la cuenta count.js; aquí se cuentan los cambios dentro de la página)
      if (ultimoContado !== null && ultimoContado !== id && window.goatcounter?.count) window.goatcounter.count({ path: "/n/" + id, title: n.titulo });
      ultimoContado = id;
    }
    $("lector").hidden = false;
    $("portada-pagina").hidden = true;
    window.scrollTo(0, 0);
  }

  function ruta() {
    const m = location.hash.match(/^#\/n\/(.+)$/);
    if (m) return abrirLector(decodeURIComponent(m[1]));
    if (ultimoContado === null) ultimoContado = "";   // la portada ya la contó count.js
    $("lector").hidden = true;
    $("portada-pagina").hidden = false;
    document.title = "Jugada Final · Noticias, resultados y estadísticas";
  }
  window.addEventListener("hashchange", ruta);
  ruta();

  // Artículos propios: se leen aparte para que aparezcan en cuanto se publican
  fetch(`data/articulos.json?t=${Date.now()}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => [])
    .then((lista) => {
      ARTICULOS = (Array.isArray(lista) ? lista : []).map((a) => ({ ...a, tipo: "articulo" }));
      articulosCargados = true;
      pintarNoticias();
      ruta();
    });

  // ---------- contador de visitas (GoatCounter, gratis y sin cookies) ----------
  // Panel con el flujo de visitas: https://<CODIGO>.goatcounter.com
  const GOATCOUNTER = "jugadafinal";   // cuenta de GoatCounter
  if (GOATCOUNTER) {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = `https://${GOATCOUNTER}.goatcounter.com/count`;
    // Si se entra directo a un artículo (#/n/...), se cuenta como esa página
    const m = location.hash.match(/^#\/n\/(.+)$/);
    if (m) s.dataset.goatcounterSettings = JSON.stringify({ path: "/n/" + decodeURIComponent(m[1]) });
    document.head.appendChild(s);
    // Total de visitas a la vista de todos
    fetch(`https://${GOATCOUNTER}.goatcounter.com/counter/TOTAL.json`)
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j && j.count) { $("visitas").textContent = `👁 ${j.count} ${j.count === "1" ? "visita" : "visitas"} · `; $("visitas").hidden = false; } })
      .catch(() => {});
  }
})();
