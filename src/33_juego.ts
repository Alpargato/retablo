// Prueba de juego dentro del editor: la pantalla del juego con su cabecera y la consola de depuración.
namespace Retablo {
  let montaje: Montaje | null = null;
  let alIdiomaJuego: (() => void) | null = null;
  export const cerrarJuego = (): void => {
    if (alIdiomaJuego) { document.removeEventListener("retablo-idioma", alIdiomaJuego); alIdiomaJuego = null; }
    montaje?.parar(); montaje = null; juegoActual = null; document.getElementById("juego")?.remove();
  };
  /** Abre la prueba de juego a pantalla completa. `desde` permite empezar en otro mapa y casilla; `soloCombate` lanza un combate suelto. */
  export const abrirJuego = (desde?: { mapa: string; x: number; y: number }, soloCombate = 0): boolean => {
    cerrarJuego(); soltarFlotante();
    const p = app.proyecto; let j: Juego;
    try { j = new Juego(p, (Date.now() & 0xffff) + 1); } catch (e) { alert(tr((e as Error).message)); return false; }
    if (desde) j.cargarMapa(desde.mapa, desde.x, desde.y, "abajo");
    if (soloCombate) j.ejecutar([{ ...crearComando("combate"), grupo: soloCombate, huir: true }]);
    const consola = el("aside", { id: "consolaJuego", className: "consola-juego oculto" });
    const pintarConsola = (): void => {
      vaciar(consola); const n = (nombres: string[], usados: unknown[]): number => Math.max(8, nombres.length, usados.length - 1);
      consola.append(el("strong", null, tr("Consola de depuración")), campoCasilla("Atravesar paredes", j.fantasma, v => { j.fantasma = v; }, { id: "conFantasma" }), el("h4", null, tr("Interruptores")));
      for (let i = 1; i <= n(p.interruptores, j.interruptores); i++) { const c = campoCasilla("", j.interruptor(i), v => j.ponerInterruptor(i, v), { "data-interruptor": String(i) }); (c.lastElementChild as HTMLElement).textContent = nombreDeInterruptor(p, i); consola.append(c); }
      consola.append(el("h4", null, tr("Variables")));
      for (let i = 1; i <= n(p.variables, j.variables); i++) { const c = campoNumero("", j.variable(i), v => j.ponerVariable(i, v), { "data-variable": String(i), className: "corto" }); (c.firstElementChild as HTMLElement).textContent = nombreDeVariable(p, i); consola.append(c); }
      const d = { mapa: j.mapa.id, x: j.jugador.x, y: j.jugador.y };
      consola.append(el("h4", null, tr("Teletransporte")), campoLista("Mapa", d.mapa, mapasDe(p).map(m => [m.id, m.nombre]), v => { d.mapa = v; }, { id: "conMapa" }), campoNumero("X", d.x, v => { d.x = Math.round(v); }, { id: "conX" }), campoNumero("Y", d.y, v => { d.y = Math.round(v); }, { id: "conY" }),
        boton("Ir", () => { j.cargarMapa(d.mapa, d.x, d.y, j.jugador.dir); pintarConsola(); }, { id: "conIr" }), boton("Oro +100", () => { j.oro += 100; }, { id: "conOro" }), boton("Curar al grupo", () => { for (const x of j.grupo) { const a = j.atributos(x); x.pv = a.pv; x.pm = a.pm; } }, { id: "conCurar" }));
    };
    const alternarConsola = (): void => { consola.classList.toggle("oculto"); if (!consola.classList.contains("oculto")) pintarConsola(); montaje?.ajustar(); };
    alIdiomaJuego = (): void => { if (!consola.classList.contains("oculto")) pintarConsola(); };
    document.addEventListener("retablo-idioma", alIdiomaJuego);
    const escena = el("div", { className: "escena" }, consola);
    const ayuda = el("span", { className: "nota", id: "ayudaJuego", "data-i18n": "Flechas: mover · Intro o Z: aceptar · Esc o X: menú y cancelar" }, tr("Flechas: mover · Intro o Z: aceptar · Esc o X: menú y cancelar"));
    const raiz = el("div", { id: "juego", className: "juego" },
      el("header", null, el("strong", null, `▶ ${p.nombre}`), ayuda, boton("Mandos táctiles", () => montaje?.mandos.classList.toggle("oculto"), { id: "verMandos" }), boton("Consola (F9)", alternarConsola, { id: "consolaBtn" }), boton("Salir (F10)", cerrarJuego, { id: "salirJuego" })), escena);
    raiz.addEventListener("click", ev => { const t = ev.target as HTMLElement; if (t.tagName === "BUTTON") t.blur(); }); // Para que Intro y Espacio no vuelvan a pulsar el botón.
    document.body.append(raiz);
    // Volver al título (desde Opciones o desde el fin del juego): pantalla del título dentro de la prueba, con «Salir».
    const alTitulo = (): void => {
      montaje?.parar(); montaje = null;
      mostrarTitulo(escena, p, { clave: claveDePartida(p), claveVieja: claveViejaDePartida(p), alEmpezar: partida => { const otro = abrirJuego(); if (otro && partida && juegoActual) juegoActual.cargar(partida); }, salir: cerrarJuego });
    };
    montaje = montarJuego(j, escena, {
      clave: claveDePartida(p), claveVieja: claveViejaDePartida(p), alTitulo, reservado: () => consola.classList.contains("oculto") ? 0 : 250,
      alTecla: ev => { if (ev.key === "F10") { ev.preventDefault(); cerrarJuego(); return true; } if (ev.key === "F9") { ev.preventDefault(); alternarConsola(); return true; } return false; },
      alCuadro: () => { if (soloCombate && !j.ui.combate && j.t > 2) { cerrarJuego(); return false; } return true; } // La prueba de un combate suelto termina con él.
    });
    return true;
  };
}
