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

  // ---------- noticias ----------
  function foto(n, i) {
    let src = n.imagen, credito = n.fuente;
    if (!src) { const r = RESPALDO[n.deporte]; [src, credito] = r[i % r.length]; }
    return `<div class="foto" data-icono="${ICONO[n.deporte]}">
      <img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('sin-imagen')">
      <span class="credito">Foto: ${esc(credito)}</span></div>`;
  }
  const enlace = (n, clase, html) => `<a class="${clase}" href="${esc(n.enlace)}" target="_blank" rel="noopener">${html}</a>`;
  const firma = (n) => `<div class="firma">${esc(n.fuente)} · ${haceCuanto(n.fecha)}</div>`;
  const filtra = (lista) => deporte === "todos" ? lista : lista.filter((x) => x.deporte === deporte);

  function pintarNoticias() {
    const lista = filtra(D.noticias);
    if (!lista.length) { $("destacada").innerHTML = '<p class="vacio">No hay noticias recientes de esta sección.</p>'; $("ultimas").innerHTML = ""; $("noticias").innerHTML = ""; return; }
    const p = lista.find((n) => n.imagen) || lista[0];
    const resto = lista.filter((n) => n !== p);
    $("destacada").innerHTML = enlace(p, "", `${foto(p, 0)}
        <span class="antetitulo">${NOMBRE[p.deporte]}</span>
        <h1>${esc(p.titulo)}</h1>
        <p>${esc(p.resumen)}</p>${firma(p)}`);
    $("ultimas").innerHTML = resto.slice(0, 5).map((n) =>
      `<li>${enlace(n, "", `<span class="antetitulo">${NOMBRE[n.deporte]}</span><div class="t">${esc(n.titulo)}</div>${firma(n)}`)}</li>`).join("");
    $("noticias").innerHTML = resto.slice(5, 29).map((n, i) => enlace(n, "tarjeta", `${foto(n, i + 1)}
        <span class="antetitulo">${NOMBRE[n.deporte]}</span>
        <h3>${esc(n.titulo)}</h3>
        <p>${esc(n.resumen)}</p>${firma(n)}`)).join("") || '<p class="vacio">No hay más noticias por ahora.</p>';
  }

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
    return `<div class="partido">
      <div class="liga"><span>${ICONO[p.deporte]} ${esc(p.liga)}</span><span>${estadoPartido(p)}</span></div>
      ${fila(p.visita, p.vc, p.lc)}${fila(p.local, p.lc, p.vc)}
    </div>`;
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
      `<thead><tr><th>#</th><th>Jugador</th>${t.columnas.map(([c, largo], i) =>
        `<th data-col="${i}" title="${esc(largo)}" class="${orden.col === i ? "orden" : ""}">${c}${orden.col === i ? (orden.asc ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
       <tbody>${filas.length ? filas.map((f, n) => `<tr>
         <td>${n + 1}</td>
         <td><span class="jugador-nombre">${esc(f[0])}</span><span class="jugador-equipo">${esc(f[1])}</span></td>
         ${t.columnas.map((c, i) => `<td class="${f[i + 2] === lider[i] ? "lider" : ""}">${formato(f[i + 2], c)}</td>`).join("")}
       </tr>`).join("") : `<tr><td colspan="9" class="vacio">Nadie coincide con «${esc(q)}».</td></tr>`}</tbody>`;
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
    $("buscar").value = "";
    pintarTodo();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  function pintarTodo() {
    const boxeo = deporte === "boxeo";
    document.querySelectorAll(".solo-datos").forEach((s) => (s.hidden = boxeo));
    $("nota-boxeo").hidden = !boxeo;
    pintarNoticias();
    if (!boxeo) { pintarPartidos(); pintarPosiciones(); pintarJugadores(); }
  }
  pintarTodo();

  // ---------- contador de visitas (GoatCounter, gratis y sin cookies) ----------
  // Panel con el flujo de visitas: https://<CODIGO>.goatcounter.com
  const GOATCOUNTER = "jugadafinal";   // cuenta de GoatCounter
  if (GOATCOUNTER) {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = `https://${GOATCOUNTER}.goatcounter.com/count`;
    document.head.appendChild(s);
    // Total de visitas a la vista de todos
    fetch(`https://${GOATCOUNTER}.goatcounter.com/counter/TOTAL.json`)
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j && j.count) { $("visitas").textContent = `👁 ${j.count} ${j.count === "1" ? "visita" : "visitas"} · `; $("visitas").hidden = false; } })
      .catch(() => {});
  }
})();
