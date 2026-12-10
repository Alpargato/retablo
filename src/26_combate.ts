// Combate lateral por turnos: el grupo a la derecha y los enemigos a la izquierda.
// Usa las habilidades, los objetos, los estados y las fórmulas de la base de datos. No toca el DOM: lo pinta la prueba de juego.
namespace Retablo {
  export interface Luchador {
    aliado: boolean; nombre: string; personaje: string; arma: string; nivel: number; pv: number; pm: number; base: Atributos;
    estados: { id: number; turnos: number }[]; defiende: boolean; x: number; y: number;
    anim: { mov: string; t: number; fin: number } | null; avance: number; miembro: Miembro | null; ficha: Ficha | null; habilidades: Ficha[];
  }
  interface Accion { quien: Luchador; tipo: "atacar" | "habilidad" | "objeto" | "defender" | "huir"; ficha: Ficha | null; objetivo: Luchador | null }
  export interface EfectoDeCombate { tipo: string; clase: "fogonazo" | "proyectil" | "impacto" | "cura"; de: Luchador; a: Luchador; t: number; fin: number }
  export interface NumeroFlotante { x: number; y: number; texto: string; color: string; t: number }
  export interface Renglon { ficha: Ficha; texto: string; derecha: string; activo: boolean }
  export const FORMULA_ATAQUE = "a.atq * 4 - b.def * 2";
  export const OPCIONES_COMBATE = ["Atacar", "Habilidad", "Objeto", "Defender", "Huir"];
  /** Fondo de combate de un grupo de enemigos, con sus valores por omisión. */
  export const fondoDeGrupo = (g: Ficha | undefined): { tipo: string; cielo: string; suelo: string; hoja: string; tesela: number } => {
    const f = comoObj(g?.fondo);
    return { tipo: f.tipo === "colores" || f.tipo === "teselas" ? f.tipo : "mapa", cielo: cad(f.cielo, "#5a6aa8"), suelo: cad(f.suelo, "#4d7c4a"), hoja: cad(f.hoja), tesela: Math.max(0, Math.round(num(f.tesela))) };
  };
  /** ¿Se puede usar fuera del combate? Lo que cura, revive o quita estados a los aliados. */
  export const usableEnMenu = (f: Ficha | undefined): boolean => !!f && (f.tipo === "curacion" || f.tipo === "revivir" || num(f.quitaEstado) > 0) && (cad(f.objetivo, "aliado").startsWith("aliad") || f.objetivo === "usuario");
  /** Colocación de un bando en la ventana: hasta cuatro por columna, y con más miembros se estrechan las filas para que quepan. */
  export const formacion = (n: number, x0: number, haciaDentro: number, yArriba: number, yAbajo: number): { x: number; y: number }[] => {
    const porColumna = n <= 4 ? n : Math.ceil(n / Math.ceil(n / 4)), paso = Math.min(30, (yAbajo - yArriba) / Math.max(1, porColumna));
    return Array.from({ length: n }, (_x, i) => { const col = Math.floor(i / porColumna), fila = i % porColumna; return { x: Math.round(x0 + haciaDentro * (col * 40 + (fila % 2) * 18)), y: Math.round(yArriba + paso * (fila + 0.8)) }; });
  };
  /** Condición de una acción de la táctica de un enemigo. */
  export const CONDICIONES_TACTICA: [string, string][] = [["siempre", "Siempre"], ["vida_menor", "Su vida por debajo del %"], ["vida_mayor", "Su vida por encima del %"], ["turno", "Cada n turnos"], ["azar", "Con probabilidad %"], ["aliado_herido", "Un aliado por debajo del % de vida"], ["solo", "Si queda solo"]];

  export class Combate {
    j: Juego; grupo: Ficha | undefined; aliados: Luchador[] = []; enemigos: Luchador[] = []; puedeHuir: boolean;
    fase: "orden" | "lista" | "objetivo" | "accion" | "fin" = "orden";
    actual = 0; indice = 0; renglones: Renglon[] = []; tipoLista: "habilidad" | "objeto" = "habilidad"; candidatos: Luchador[] = [];
    private pendiente: { tipo: Accion["tipo"]; ficha: Ficha | null } = { tipo: "atacar", ficha: null };
    private elegidas: Accion[] = []; private cola: Accion[] = []; private etapa = 0; private enCurso: Accion | null = null;
    private musicaPrevia = { archivo: "", volumen: 80 };
    /** Sonido de un momento del combate (golpe, cura, victoria…), si el proyecto lo tiene configurado. */
    private sonar(momento: string): void { const a = cad(comoObj(this.j.p.sistema.combate)[momento]); if (a) this.j.alAudio("sonido", a, 90); }
    mensaje = ""; espera = 0; flotantes: NumeroFlotante[] = []; efectos: EfectoDeCombate[] = []; resultado = -1; terminado = false; lineas: string[] = []; ronda = 1; t = 0;
    /**
     * Páginas de evento del grupo. `turno` cuenta como en RPG Maker: 0 antes de las primeras órdenes y n durante el turno n (y hasta el siguiente).
     * Se comprueban al empezar, al empezar cada turno, tras cada acción y al final del turno (`revision`); el combate espera mientras una se ejecuta.
     */
    paginas: PaginaDeTropa[] = []; turno = 0; private hechas = new Set<number>(); private delTurno = new Set<number>(); private delMomento = new Set<number>();
    private revision: { alFinal: boolean } | null = null; private porMiembro: (Luchador | undefined)[] = [];

    constructor(j: Juego, grupo: number, huir: boolean, ancho = 480, alto = 270) {
      this.j = j; this.puedeHuir = huir; const p = j.p; this.grupo = fichaDe(p, "grupos", grupo);
      // Lo que queda libre encima de la ventana del grupo (una fila por miembro).
      const e = { ...ESTILO_DIALOGO, ...comoObj(p.sistema.dialogo) }, paso = pasoDeTexto(num(e.tamano, 11), e.fuente !== "suave"), libre = alto - (Math.max(Math.ceil(j.grupo.length / (j.grupo.length > 4 ? 2 : 1)), 5) * paso + 18);
      const sitiosAliados = formacion(j.grupo.length, ancho - 92, 1, Math.round(alto * 0.36), Math.max(Math.round(alto * 0.5), libre));
      j.grupo.forEach((m, i) => {
        const f = fichaDe(p, "actores", m.actor); if (!f) return;
        const actor = { ...f, nivel: m.nivel, arma: m.arma, armadura: m.armadura };
        // Los estados que persisten (veneno…) entran en el combate con el miembro.
        this.aliados.push({ aliado: true, nombre: f.nombre, personaje: cad(f.personaje), arma: tipoDeArmaDeActor(p, actor), nivel: m.nivel, pv: m.pv, pm: m.pm, base: j.atributos(m), estados: (m.estados ?? []).map(x => ({ ...x })), defiende: false,
          x: sitiosAliados[i].x, y: sitiosAliados[i].y, anim: null, avance: 0, miembro: m, ficha: null, habilidades: habilidadesDeActor(p, actor, m.nivel) });
      });
      const miembros = Array.isArray(this.grupo?.miembros) ? this.grupo?.miembros as Obj[] : [];
      // Con más de seis enemigos, o con sitios que se salen, se colocan solos en la mitad izquierda.
      const autoEnemigos = miembros.length > 6 || miembros.some(mi => num(mi.y, 0) > libre || num(mi.x, 0) > ancho * 0.55), sitiosEnemigos = formacion(miembros.length, 70, 1, Math.round(alto * 0.3), Math.max(Math.round(alto * 0.5), libre));
      miembros.forEach((mi, i) => {
        const f = fichaDe(p, "enemigos", mi.enemigo); if (!f) return;
        this.porMiembro[i] = undefined;
        const base = { pv: 1, pm: 0, atq: 1, def: 0, mag: 0, vel: 1, ...comoObj(f.atributos) } as Atributos, repetido = miembros.filter(x => x.enemigo === mi.enemigo).length > 1;
        const x = autoEnemigos ? sitiosEnemigos[i].x : limitar(num(mi.x, 90 + i * 50), 16, ancho - 16), y = autoEnemigos ? sitiosEnemigos[i].y : limitar(num(mi.y, 120 + i * 26), 40, Math.min(Math.round(alto * 0.66), libre));
        this.enemigos.push({ aliado: false, nombre: repetido ? `${f.nombre} ${"ABCDEFGHIJKL"[miembros.slice(0, i).filter(x2 => x2.enemigo === mi.enemigo).length] ?? ""}` : f.nombre, personaje: cad(f.personaje), arma: p.personajes.find(x2 => x2.id === f.personaje)?.arma ?? "punos", nivel: 1,
          pv: base.pv, pm: base.pm, base, estados: [], defiende: false, x, y, anim: null, avance: 0, miembro: null, ficha: f,
          habilidades: (Array.isArray(f.habilidades) ? f.habilidades : []).map(id => fichaDe(p, "habilidades", id)).filter(h => h !== undefined) as Ficha[] });
        this.porMiembro[i] = this.enemigos[this.enemigos.length - 1];
      });
      this.paginas = paginasDeTropa(this.grupo).map(x => normalizarPaginaDeTropa(clonar(x)));
      // Música de combate: la del grupo de enemigos o la del sistema; al acabar vuelve la del mapa.
      this.musicaPrevia = { ...j.musica }; const mus = cad(this.grupo?.musica) || cad(comoObj(p.sistema.combate).musica);
      if (mus) j.alAudio("musica", mus, 80);
      if (!this.enemigos.length) { this.resultado = 0; this.lineas = [tr("No hay enemigos en este grupo.")]; this.fase = "fin"; }
      else if (!this.vivos(true).length) this.acabar(2);
      else { this.actual = -1; this.siguienteAliado(); this.revisar(false); }
    }
    // ---- Páginas de evento de tropa ----
    /** Pide comprobar las páginas en este momento del combate (`alFinal`: al final del turno). */
    private revisar(alFinal: boolean): void { if (this.paginas.length && this.fase !== "fin") { this.revision = { alFinal }; this.delMomento.clear(); } }
    /** El enemigo de la posición `n` del grupo (desde 1), si está en el combate. */
    enemigoDelGrupo(n: number): Luchador | undefined { return this.porMiembro[n - 1]; }
    /** ¿Cumple una página todas sus condiciones activas ahora? Sin ninguna condición, nunca se ejecuta (como en RPG Maker). */
    cumplePagina(pg: PaginaDeTropa, alFinal: boolean): boolean {
      if (!pg.turno && !pg.alFinal && !pg.enemigo && !pg.actor && !pg.interruptor) return false;
      if (pg.alFinal && !alFinal) return false;
      if (pg.turno) { const n = this.turno, a = pg.turnoA, b = pg.turnoB; if (b === 0 ? n !== a : n < a || (n - a) % b !== 0) return false; }
      if (pg.enemigo) { const e = this.enemigoDelGrupo(pg.enemigo); if (!e || e.pv <= 0 || e.pv * 100 > pg.vidaEnemigo * Math.max(1, this.atributos(e).pvmax)) return false; }
      if (pg.actor) { const l = this.aliados.find(x => x.miembro?.actor === pg.actor); if (!l || l.pv * 100 > pg.vidaActor * Math.max(1, this.atributos(l).pvmax)) return false; }
      if (pg.interruptor && !this.j.interruptor(pg.interruptor)) return false;
      return true;
    }
    /** Lanza la primera página que cumpla sus condiciones y que su alcance deje repetir. Devuelve si lanzó alguna. */
    private lanzarPagina(alFinal: boolean): boolean {
      for (let i = 0; i < this.paginas.length; i++) {
        const pg = this.paginas[i];
        if ((pg.alcance === "combate" && this.hechas.has(i)) || (pg.alcance === "turno" && this.delTurno.has(i)) || this.delMomento.has(i) || !this.cumplePagina(pg, alFinal)) continue;
        this.hechas.add(i); this.delTurno.add(i); this.delMomento.add(i);
        if (!pg.comandos.length) continue;
        this.mensaje = ""; this.j.lanzarEventoDeCombate(pg.comandos); return true;
      }
      return false;
    }
    /** Atiende la comprobación pendiente: lanza páginas de una en una hasta que no quede ninguna que cumpla; después, mira si el combate acabó. */
    private atenderRevision(): void {
      const r = this.revision; if (!r) return;
      if (this.fase !== "fin" && this.lanzarPagina(r.alFinal)) return;
      this.revision = null; if (this.fase !== "fin") this.comprobarFinal();
    }
    /** Cambiar estado (desde una página): a un enemigo del grupo (0 = todos) o a un actor (0 = todo el grupo). */
    cambiarEstado(o: Obj): void {
      const f = fichaDe(this.j.p, "estados", o.id); if (!f) return;
      for (const l of this.objetivosDeComando(o)) {
        if (o.accion === "quitar") { if (l.estados.some(x => x.id === f.id)) { l.estados = l.estados.filter(x => x.id !== f.id); this.flotar(l, tr("Curado"), "#7fd6a0"); } }
        else this.ponerEstado(l, f.id);
      }
    }
    /** Cambiar vida (desde una página): resta o suma; sin `morir`, nadie baja de 1. */
    cambiarVida(o: Obj): void {
      const n = Math.round(num(o.cantidad));
      for (const l of this.objetivosDeComando(o)) {
        if (l.pv <= 0) continue;
        if (n < 0) { const d = Math.min(-n, o.morir === true ? l.pv : l.pv - 1); if (d > 0) this.herir(l, d); } else if (n > 0) this.curar(l, n);
      }
    }
    private objetivosDeComando(o: Obj): Luchador[] {
      if (o.objetivo === "enemigo") { const n = num(o.enemigo); return n ? [this.enemigoDelGrupo(n)].filter((l): l is Luchador => !!l && l.pv > 0) : this.vivos(false); }
      const a = num(o.actor); return this.aliados.filter(l => (!a || l.miembro?.actor === a) && l.pv > 0);
    }
    /** Invocar (desde una página): un enemigo nuevo de la base de datos entra en el combate, en un sitio libre de la formación. */
    invocar(id: number): Luchador | null {
      const p = this.j.p, f = fichaDe(p, "enemigos", id); if (!f || this.fase === "fin") return null;
      const base = { pv: 1, pm: 0, atq: 1, def: 0, mag: 0, vel: 1, ...comoObj(f.atributos) } as Atributos, sitios = formacion(this.enemigos.length + 1, 70, 1, 81, 135);
      let sitio = sitios[sitios.length - 1];
      for (const s of sitios) if (!this.enemigos.some(e => Math.abs(e.x - s.x) < 14 && Math.abs(e.y - s.y) < 10)) { sitio = s; break; }
      const iguales = this.enemigos.filter(e => e.ficha?.id === f.id).length, nombre = iguales ? `${f.nombre} ${"ABCDEFGHIJKL"[iguales] ?? ""}` : f.nombre;
      const l: Luchador = { aliado: false, nombre, personaje: cad(f.personaje), arma: p.personajes.find(x => x.id === f.personaje)?.arma ?? "punos", nivel: 1, pv: base.pv, pm: base.pm, base, estados: [], defiende: false, x: sitio.x, y: sitio.y, anim: null, avance: 0, miembro: null, ficha: f,
        habilidades: (Array.isArray(f.habilidades) ? f.habilidades : []).map(h => fichaDe(p, "habilidades", h)).filter(h => h !== undefined) as Ficha[] };
      this.enemigos.push(l); this.porMiembro.push(l); this.flotar(l, tr("¡Aparece!"), "#fbd480"); this.efectos.push({ tipo: "magia", clase: "impacto", de: l, a: l, t: 0, fin: 14 });
      return l;
    }
    /** Terminar el combate (desde una página): 0 victoria, 1 huida, 2 derrota. */
    terminar(resultado: number): void { if (this.fase !== "fin") { if (resultado === 0) for (const e of this.vivos(false)) e.pv = 0; this.revision = null; this.acabar(resultado); } }
    // ---- Consultas ----
    vivos(aliados: boolean): Luchador[] { return (aliados ? this.aliados : this.enemigos).filter(l => l.pv > 0); }
    /** Atributos con los estados aplicados, más la vida y la magia de ahora. */
    atributos(l: Luchador): Atributos & Record<string, number> {
      const a: Record<string, number> = { ...l.base };
      for (const e of l.estados) { const f = fichaDe(this.j.p, "estados", e.id); if (f && (ATRIBUTOS as readonly string[]).includes(cad(f.atributo))) a[cad(f.atributo)] = Math.round(a[cad(f.atributo)] * num(f.porcentaje, 100) / 100); }
      return { ...a, pvmax: a.pv, pmmax: a.pm, pv: l.pv, pm: l.pm, nivel: l.nivel } as unknown as Atributos & Record<string, number>;
    }
    private impedido(l: Luchador): boolean { return l.estados.some(e => fichaDe(this.j.p, "estados", e.id)?.impideActuar === true); }
    private duracion(l: Luchador, mov: string): number {
      const pj = this.j.p.personajes.find(x => x.id === l.personaje), a = pj ? pj.animaciones.find(x => x.plantilla?.movimiento === mov) ?? animacionDeRol(pj, mov) : undefined;
      return Math.max(12, Math.round((a ? a.fotogramas.reduce((s, f) => s + f.ms, 0) : 480) * TICKS_POR_SEGUNDO / 1000));
    }
    private animar(l: Luchador, mov: string): number { const fin = this.duracion(l, mov); l.anim = { mov, t: 0, fin }; return fin; }
    /** Quién está eligiendo orden. */
    get eligiendo(): Luchador | undefined { return this.fase === "accion" || this.fase === "fin" ? undefined : this.aliados[this.actual]; }
    opciones(): string[] { return this.puedeHuir ? OPCIONES_COMBATE : OPCIONES_COMBATE.slice(0, 4); }

    // ---- Elección de órdenes ----
    private siguienteAliado(): void {
      do this.actual++; while (this.actual < this.aliados.length && (this.aliados[this.actual].pv <= 0 || this.impedido(this.aliados[this.actual])));
      if (this.actual >= this.aliados.length) { this.empezarRonda(); return; }
      this.fase = "orden"; this.indice = 0; this.mensaje = "";
    }
    private anteriorAliado(): void {
      const previa = this.elegidas.pop(); if (!previa) return;
      this.actual = this.aliados.indexOf(previa.quien); this.fase = "orden"; this.indice = 0;
    }
    private encolar(objetivo: Luchador | null): void {
      const quien = this.aliados[this.actual]; this.elegidas.push({ quien, tipo: this.pendiente.tipo, ficha: this.pendiente.ficha, objetivo });
      if (this.pendiente.tipo === "huir") { this.actual = this.aliados.length; this.empezarRonda(); } else this.siguienteAliado();
    }
    private reservados(id: number): number { return this.elegidas.filter(a => a.tipo === "objeto" && a.ficha?.id === id).length; }
    private abrirLista(tipo: "habilidad" | "objeto"): void {
      const l = this.aliados[this.actual], p = this.j.p; this.tipoLista = tipo;
      this.renglones = tipo === "habilidad" ? l.habilidades.map(h => ({ ficha: h, texto: h.nombre, derecha: `${num(h.coste)} ${tr("PM")}`, activo: l.pm >= num(h.coste) }))
        : Object.keys(this.j.objetos).map(id => fichaDe(p, "objetos", Number(id))).filter(f => f !== undefined).map(f => { const o = f as Ficha, n = num(this.j.objetos[o.id]) - this.reservados(o.id); return { ficha: o, texto: o.nombre, derecha: `×${n}`, activo: n > 0 && (o.tipo !== "apoyo" || num(o.estado) > 0) }; });
      this.fase = "lista"; this.indice = 0;
    }
    private pedirObjetivo(ficha: Ficha | null): void {
      const o = ficha ? cad(ficha.objetivo, "enemigo") : "enemigo", quien = this.aliados[this.actual];
      if (ficha?.tipo === "revivir") {
        // Revivir: se elige entre los aliados caídos.
        this.candidatos = this.aliados.filter(l => l.pv <= 0); if (!this.candidatos.length) { this.mensaje = tr("No hay nadie a quien revivir."); return; }
        if (o === "aliados") { this.encolar(null); return; }
        this.fase = "objetivo"; this.indice = 0; return;
      }
      if (o === "enemigo" || o === "aliado") { this.candidatos = this.vivos(o === "aliado"); this.fase = "objetivo"; this.indice = o === "aliado" ? Math.max(0, this.candidatos.indexOf(quien)) : 0; }
      else this.encolar(o === "usuario" ? quien : null);
    }
    tecla(k: string): void {
      // Mientras se ejecuta (o se comprueba) una página de tropa, el combate no atiende teclas.
      if (this.j.eventoDeCombate || this.revision) return;
      const sube = k === "arriba" || k === "izquierda" ? -1 : k === "abajo" || k === "derecha" ? 1 : 0, gira = (n: number): void => { if (n) this.indice = (this.indice + sube + n) % n; };
      if (this.fase === "fin") { if (k === "ok" || k === "cancelar") this.terminado = true; return; }
      if (this.fase === "accion") { if (k === "ok") this.espera = Math.min(this.espera, 4); return; }
      if (this.fase === "orden") {
        if (sube) gira(this.opciones().length);
        else if (k === "cancelar") this.anteriorAliado();
        else if (k === "ok") {
          const o = ["atacar", "habilidad", "objeto", "defender", "huir"][this.indice] as Accion["tipo"];
          if (o === "habilidad" || o === "objeto") this.abrirLista(o);
          else { this.pendiente = { tipo: o, ficha: null }; if (o === "atacar") this.pedirObjetivo(null); else this.encolar(null); }
        }
      } else if (this.fase === "lista") {
        if (sube) gira(this.renglones.length);
        else if (k === "cancelar") { this.fase = "orden"; this.indice = this.tipoLista === "habilidad" ? 1 : 2; }
        else if (k === "ok") { const r = this.renglones[this.indice]; if (r && r.activo) { this.pendiente = { tipo: this.tipoLista, ficha: r.ficha }; this.pedirObjetivo(r.ficha); } else if (r) this.mensaje = tr(this.tipoLista === "habilidad" ? "No hay magia suficiente." : "Ahora no se puede usar."); }
      } else if (this.fase === "objetivo") {
        if (sube) gira(this.candidatos.length);
        else if (k === "cancelar") { if (this.pendiente.ficha) this.abrirLista(this.tipoLista); else { this.fase = "orden"; this.indice = 0; } }
        else if (k === "ok" && this.candidatos[this.indice]) this.encolar(this.candidatos[this.indice]);
      }
    }

    // ---- Ronda ----
    private empezarRonda(): void {
      const acciones = this.elegidas.slice(); this.elegidas = [];
      for (const l of [...this.aliados, ...this.enemigos]) l.defiende = false;
      if (!acciones.some(a => a.tipo === "huir")) for (const e of this.vivos(false)) {
        if (this.impedido(e)) continue;
        const h = this.eleccionTactica(e);
        const o = h ? cad(h.objetivo, "enemigo") : "enemigo", bando = h?.tipo === "revivir" ? this.enemigos.filter(l => l.pv <= 0) : this.vivos(o.startsWith("aliad") ? false : true);
        // Las curas van al aliado más herido; los ataques, a un objetivo al azar.
        const herido = o === "aliado" && h?.tipo === "curacion" ? bando.slice().sort((a, b) => a.pv / Math.max(1, a.base.pv) - b.pv / Math.max(1, b.base.pv))[0] : undefined;
        acciones.push({ quien: e, tipo: h ? "habilidad" : "atacar", ficha: h, objetivo: o === "usuario" ? e : o === "enemigo" || o === "aliado" ? herido ?? bando[Math.floor(this.j.azar() * bando.length)] ?? null : null });
      }
      const prisa = (a: Accion): number => (a.tipo === "huir" ? 1e6 : a.tipo === "defender" ? 1e5 : 0) + this.atributos(a.quien).vel * (0.9 + this.j.azar() * 0.2);
      this.cola = acciones.map(a => ({ a, v: prisa(a) })).sort((x, y) => y.v - x.v).map(x => x.a);
      this.fase = "accion"; this.enCurso = null; this.etapa = 0; this.espera = 0;
      // Empieza el turno: cuenta como en RPG Maker y se comprueban las páginas antes de la primera acción.
      this.turno = this.ronda; this.delTurno.clear(); this.revisar(false);
    }
    /**
     * Táctica del enemigo: si su ficha tiene `acciones` (habilidad, condición, valor y prioridad), elige entre las que cumplen su condición
     * la de más prioridad (con empate, al azar). Sin acciones, como siempre: a veces una habilidad al azar y si no, atacar.
     */
    eleccionTactica(e: Luchador): Ficha | null {
      const acciones = (Array.isArray(e.ficha?.acciones) ? e.ficha?.acciones as Obj[] : []).filter(esObj);
      if (!acciones.length) { const posibles = e.habilidades.filter(h => e.pm >= num(h.coste)); return posibles.length && this.j.azar() < 0.6 ? posibles[Math.floor(this.j.azar() * posibles.length)] : null; }
      const pv = e.pv / Math.max(1, e.base.pv) * 100, cumple = (a: Obj): boolean => {
        const v = num(a.valor);
        switch (a.condicion) {
          case "vida_menor": return pv < v; case "vida_mayor": return pv > v;
          case "turno": return v <= 1 || this.ronda % Math.round(v) === 0;
          case "azar": return this.j.azar() * 100 < v;
          case "aliado_herido": return this.vivos(false).some(l => l.pv / Math.max(1, l.base.pv) * 100 < v);
          case "solo": return this.vivos(false).length === 1;
          default: return true;
        }
      };
      const validas = acciones.map(a => ({ a, f: num(a.habilidad) ? fichaDe(this.j.p, "habilidades", a.habilidad) ?? null : null })).filter(x => (!x.f || e.pm >= num(x.f.coste)) && (x.f?.tipo !== "revivir" || this.enemigos.some(l => l.pv <= 0)) && cumple(x.a));
      if (!validas.length) return null;
      const mejor = Math.max(...validas.map(x => num(x.a.prioridad, 5))), top = validas.filter(x => num(x.a.prioridad, 5) === mejor);
      return top[Math.floor(this.j.azar() * top.length)].f;
    }
    private flotar(l: Luchador, texto: string, color: string): void { this.flotantes.push({ x: l.x, y: l.y - 50 - this.flotantes.filter(f => f.x === l.x && f.t < 12).length * 10, texto, color, t: 0 }); }
    private ponerEstado(l: Luchador, id: number): void {
      const f = fichaDe(this.j.p, "estados", id); if (!f || l.pv <= 0) return;
      const ya = l.estados.find(e => e.id === id), turnos = Math.max(1, num(f.duracion, 3)); if (ya) ya.turnos = turnos; else l.estados.push({ id, turnos });
      this.flotar(l, f.nombre, "#c79bff");
    }
    private herir(l: Luchador, n: number): void {
      l.pv = Math.max(0, l.pv - n); this.flotar(l, String(n), "#ff9d8a"); this.sonar("golpe");
      if (l.pv <= 0) { l.estados = []; this.animar(l, "muerte"); } else this.animar(l, "golpe");
    }
    private curar(l: Luchador, n: number): void { const a = this.atributos(l); n = Math.min(n, a.pvmax - l.pv); l.pv += n; this.flotar(l, `+${n}`, "#7fd6a0"); this.sonar("curar"); }
    /** Devuelve a la vida a un caído con `n` de vida (al menos 1). */
    private revivir(l: Luchador, n: number): void { if (l.pv > 0) return; const a = this.atributos(l); l.pv = limitar(Math.round(n), 1, a.pvmax); l.estados = []; l.anim = null; this.flotar(l, `+${l.pv}`, "#7fd6a0"); this.sonar("curar"); }
    /** Aplica una ficha (habilidad u objeto) o un ataque básico de `quien` sobre `b`. */
    private aplicar(quien: Luchador, ficha: Ficha | null, b: Luchador): void {
      const tipo = ficha ? cad(ficha.tipo, "fisico") : "fisico"; let v = 0;
      try { v = calcularEfecto(ficha ? cad(ficha.formula, "0") : FORMULA_ATAQUE, this.atributos(quien), this.atributos(b), () => this.j.azar()); } catch { v = 0; }
      if (tipo === "revivir") this.revivir(b, v);
      else if (b.pv <= 0) return;
      else if (tipo === "curacion") this.curar(b, v);
      else if (tipo !== "apoyo") { v = Math.max(1, Math.round(v * (0.9 + this.j.azar() * 0.2))); if (b.defiende) v = Math.max(1, Math.round(v / 2)); this.herir(b, v); }
      if (ficha && num(ficha.estado) > 0 && this.j.azar() * 100 < num(ficha.probabilidad, 100)) this.ponerEstado(b, num(ficha.estado));
      if (ficha && num(ficha.quitaEstado) > 0 && b.estados.some(x => x.id === num(ficha.quitaEstado))) { b.estados = b.estados.filter(x => x.id !== num(ficha.quitaEstado)); this.flotar(b, tr("Curado"), "#7fd6a0"); }
    }
    private objetivosDe(a: Accion): Luchador[] {
      const o = a.ficha ? cad(a.ficha.objetivo, "enemigo") : "enemigo", contrarios = this.vivos(!a.quien.aliado), propios = this.vivos(a.quien.aliado);
      if (a.ficha?.tipo === "revivir") { const caidos = (a.quien.aliado ? this.aliados : this.enemigos).filter(l => l.pv <= 0); return o === "aliados" ? caidos : a.objetivo && caidos.includes(a.objetivo) ? [a.objetivo] : caidos.slice(0, 1); }
      if (o === "enemigos") return contrarios; if (o === "aliados") return propios; if (o === "usuario") return [a.quien];
      const bando = o === "aliado" ? propios : contrarios; return a.objetivo && a.objetivo.pv > 0 && bando.includes(a.objetivo) ? [a.objetivo] : bando.slice(0, 1);
    }
    /** Avanza la acción en curso. Cada etapa deja una espera para que se vea la animación. */
    private avanzarAccion(): void {
      if (!this.enCurso) {
        if (this.comprobarFinal()) return;
        const a = this.cola.shift();
        if (!a) { this.finDeRonda(); return; }
        if (a.quien.pv <= 0) return;
        if (this.impedido(a.quien)) { this.mensaje = `${a.quien.nombre} ${tr("no puede moverse.")}`; this.espera = 40; return; }
        this.enCurso = a; this.etapa = 0;
      }
      const a = this.enCurso, q = a.quien;
      if (this.etapa === 0) {
        this.etapa = 1;
        if (a.tipo === "defender") { q.defiende = true; this.mensaje = `${q.nombre} ${tr("se defiende.")}`; this.espera = 30; this.etapa = 2; return; }
        if (a.tipo === "huir") {
          const media = (ls: Luchador[]): number => ls.reduce((s, l) => s + this.atributos(l).vel, 0) / Math.max(1, ls.length), va = media(this.vivos(true)), ve = media(this.vivos(false));
          if (this.j.azar() < limitar(0.5 + (va - ve) / (2 * Math.max(1, va, ve)), 0.25, 0.95)) { this.mensaje = tr("El grupo huye."); this.cola = []; this.enCurso = null; this.acabar(1); }
          else { this.mensaje = tr("No hay forma de escapar."); this.espera = 45; this.etapa = 2; }
          return;
        }
        if (a.tipo === "habilidad" && a.ficha) { if (q.pm < num(a.ficha.coste)) { this.mensaje = `${q.nombre}: ${tr("No hay magia suficiente.")}`; this.espera = 40; this.etapa = 2; return; } q.pm -= num(a.ficha.coste); }
        if (a.tipo === "objeto" && a.ficha) { if (!this.j.objetos[a.ficha.id]) { this.mensaje = `${tr("No queda")} ${a.ficha.nombre}.`; this.espera = 40; this.etapa = 2; return; } if (a.ficha.consumible !== false) this.j.cambiar(this.j.objetos, a.ficha.id, -1); }
        if (!this.objetivosDe(a).length) { this.etapa = 2; return; }
        this.mensaje = a.ficha ? `${q.nombre}: ${a.ficha.nombre}` : `${q.nombre} ${tr("ataca.")}`;
        const mov = a.tipo === "atacar" ? "ataque" : a.tipo === "objeto" ? "habilidad" : cad(a.ficha?.movimiento, "habilidad");
        q.avance = 1; this.espera = Math.round(this.animar(q, mov) * 0.55); return;
      }
      const tipo = a.ficha ? cad(a.ficha.tipo, "fisico") : "fisico", efecto = tipo === "magico" ? "magia" : tipo === "curacion" || tipo === "apoyo" ? "cura" : a.tipo === "objeto" ? "lanzado" : efectoDeArma(q.arma);
      if (this.etapa === 1) {
        // Lo que sale del arma: fogonazo en su punto de efecto y un proyectil hasta cada objetivo. El golpe llega después.
        if (efecto === "cura") { this.etapa = 3; return; }
        if (efecto !== "tajo") { for (const b of this.objetivosDe(a)) { if (efecto === "disparo") this.efectos.push({ tipo: efecto, clase: "fogonazo", de: q, a: b, t: 0, fin: 6 }); this.efectos.push({ tipo: efecto, clase: "proyectil", de: q, a: b, t: 0, fin: efecto === "disparo" ? 7 : 12 }); } this.espera = efecto === "disparo" ? 7 : 12; }
        this.etapa = 3; return;
      }
      if (this.etapa === 3) { for (const b of this.objetivosDe(a)) { this.aplicar(q, a.ficha, b); this.efectos.push({ tipo: efecto, clase: efecto === "cura" ? "cura" : "impacto", de: q, a: b, t: 0, fin: 14 }); } this.etapa = 2; this.espera = 36; return; }
      q.avance = 0; this.enCurso = null; this.espera = 8; this.revisar(false);
    }
    private finDeRonda(): void {
      for (const l of [...this.aliados, ...this.enemigos]) {
        if (l.pv <= 0) continue;
        for (const e of l.estados) { const f = fichaDe(this.j.p, "estados", e.id), d = Math.round(this.atributos(l).pvmax * num(f?.danoPorTurno) / 100); if (d > 0) this.herir(l, Math.max(1, d)); e.turnos--; }
        l.estados = l.pv > 0 ? l.estados.filter(e => e.turnos > 0) : [];
      }
      if (this.comprobarFinal()) return;
      this.ronda++; this.actual = -1; this.espera = this.flotantes.length ? 30 : 0; this.pendienteDeOrden = true; this.revisar(true);
    }
    private pendienteDeOrden = false;
    private comprobarFinal(): boolean {
      if (!this.vivos(false).length) { this.acabar(0); return true; }
      if (!this.vivos(true).length) { this.acabar(2); return true; }
      return false;
    }
    private acabar(resultado: number): void {
      const j = this.j, p = j.p; this.resultado = resultado; this.fase = "fin"; this.lineas = []; this.cola = []; this.enCurso = null; this.revision = null;
      // Tras ganar o huir, los caídos siguen caídos (se reviven con objetos o habilidades); tras perder, el grupo vuelve con 1 de vida.
      // Los estados que persisten fuera del combate se quedan; los demás se van.
      const persiste = (id: number): boolean => fichaDe(p, "estados", id)?.persiste === true;
      for (const l of this.aliados) if (l.miembro) { l.miembro.pv = resultado === 2 ? Math.max(1, l.pv) : Math.max(0, l.pv); l.miembro.pm = Math.max(0, l.pm); l.miembro.estados = l.pv > 0 ? l.estados.filter(x => persiste(x.id)).map(x => ({ ...x })) : []; }
      this.sonar(resultado === 0 ? "victoria" : resultado === 1 ? "huida" : "derrota");
      if (this.musicaPrevia.archivo !== cad(j.musica.archivo) || cad(this.grupo?.musica) || cad(comoObj(p.sistema.combate).musica)) j.alAudio("musica", this.musicaPrevia.archivo, this.musicaPrevia.volumen);
      if (resultado === 0) {
        const fichas = this.enemigos.map(e => e.ficha).filter(f => f !== null) as Ficha[], exp = fichas.reduce((s, e) => s + num(e.exp), 0), oro = fichas.reduce((s, e) => s + num(e.oro), 0);
        j.oro += oro; this.lineas.push(`${tr("Victoria.")} +${exp} ${tr("de experiencia")}, +${oro} ${tr("de oro")}`);
        for (const l of this.aliados) if (l.miembro && l.pv > 0) { const antes = l.miembro.nivel; j.darExperiencia(l.miembro, exp); if (l.miembro.nivel > antes) this.lineas.push(`${l.nombre} ${tr("sube al nivel")} ${l.miembro.nivel}.`); this.animar(l, "victoria"); }
        for (const e of fichas) for (const b of (Array.isArray(e.botin) ? e.botin : []) as Obj[]) if (j.azar() * 100 < num(b.probabilidad)) { const lista: ListaDatos = b.lista === "equipo" ? "equipo" : "objetos", f = fichaDe(p, lista, b.id); if (f) { j.cambiar(lista === "equipo" ? j.equipo : j.objetos, f.id, 1); this.lineas.push(`${tr("Botín:")} ${f.nombre}`); } }
      } else if (resultado === 1) this.lineas.push(tr("El grupo huye."));
      else this.lineas.push(tr("Derrota."));
      j.refrescar = true;
    }
    /** Un paso de 1/60 s. */
    tick(): void {
      this.t++;
      for (const l of [...this.aliados, ...this.enemigos]) if (l.anim) { l.anim.t++; if (l.anim.t >= l.anim.fin && (l.anim.mov !== "muerte" || l.pv > 0) && l.anim.mov !== "victoria") l.anim = null; }
      for (const f of this.flotantes) f.t++; this.flotantes = this.flotantes.filter(f => f.t < 50);
      for (const e of this.efectos) e.t++; this.efectos = this.efectos.filter(e => e.t < e.fin);
      // Una página de tropa en curso: todo espera (las animaciones siguen).
      if (this.j.eventoDeCombate || this.fase === "fin") return;
      if (this.fase !== "accion") { this.atenderRevision(); return; }
      if (this.espera > 0) { this.espera--; return; }
      if (this.revision) { this.atenderRevision(); return; }
      if (this.pendienteDeOrden) { this.pendienteDeOrden = false; this.siguienteAliado(); return; }
      this.avanzarAccion();
    }
  }

  /** Usa una habilidad u objeto de curación o apoyo fuera del combate. Devuelve el texto de lo ocurrido, o "" si no se pudo. */
  export const usarFuera = (j: Juego, ficha: Ficha, usuario: Miembro | null, objetivo: Miembro): string => {
    if (!usableEnMenu(ficha)) return "";
    const attr = (m: Miembro): Atributos & Record<string, number> => { const a = j.atributos(m); return { ...a, pvmax: a.pv, pmmax: a.pm, pv: m.pv, pm: m.pm, nivel: m.nivel }; };
    const objetivos = ficha.objetivo === "aliados" ? j.grupo : [ficha.objetivo === "usuario" && usuario ? usuario : objetivo]; let total = 0;
    const quita = num(ficha.quitaEstado), conEstado = (m: Miembro): boolean => quita > 0 && (m.estados ?? []).some(x => x.id === quita);
    if (ficha.tipo === "revivir") {
      // Revivir: solo sobre caídos.
      const caidos = objetivos.filter(m => m.pv <= 0); if (!caidos.length) return "";
      for (const m of caidos) { let v = 0; try { v = calcularEfecto(cad(ficha.formula, "1"), attr(usuario ?? m), attr(m), () => j.azar()); } catch { v = 1; } m.pv = limitar(Math.round(v), 1, j.atributos(m).pv); m.estados = []; total += m.pv; }
      return `${caidos.length > 1 ? tr("todo el grupo") : fichaDe(j.p, "actores", caidos[0].actor)?.nombre ?? ""} +${total}`;
    }
    if (objetivos.every(m => m.pv <= 0)) return "";
    if (ficha.tipo === "curacion" && objetivos.every(m => m.pv >= j.atributos(m).pv) && !objetivos.some(conEstado)) return "";
    if (ficha.tipo !== "curacion" && !objetivos.some(conEstado)) return "";
    for (const m of objetivos) {
      if (conEstado(m)) m.estados = (m.estados ?? []).filter(x => x.id !== quita);
      if (ficha.tipo !== "curacion" || m.pv <= 0) continue;
      let v = 0; try { v = calcularEfecto(cad(ficha.formula, "0"), attr(usuario ?? m), attr(m), () => j.azar()); } catch { v = 0; }
      const max = j.atributos(m).pv, cura = Math.min(v, max - m.pv); m.pv += cura; total += cura;
    }
    return `${objetivos.length > 1 ? tr("todo el grupo") : fichaDe(j.p, "actores", objetivos[0].actor)?.nombre ?? ""} +${total}`;
  };
}
