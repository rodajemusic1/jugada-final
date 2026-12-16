# Jugada Final

Página deportiva con noticias del día, resultados y estadísticas de béisbol (LIDOM), fútbol (LaLiga), baloncesto (NBA) y noticias de boxeo.

- `index.html`, `styles.css`, `app.js`, `logo.svg`: la página.
- `data/datos.js`: los datos; los genera el robot, no se edita a mano.
- `robot/actualizar.js`: descarga noticias (RSS de los medios) y datos (MLB Stats API, ESPN). Se ejecuta con `node robot/actualizar.js`.
- `.github/workflows/actualizar.yml`: ejecuta el robot cada 2 horas en GitHub y publica los cambios.

Cada noticia enlaza a su medio original. Datos de LIDOM: MLB Stats API, para uso personal y no comercial.
