// Motor del juego: estado de la partida, movimiento por casillas, eventos con sus disparadores e intérprete de comandos.
// No toca el DOM: la pantalla, el teclado y el sonido los pone quien lo use (la prueba de juego o las pruebas con node).
namespace Retablo {
  export interface Movil {
    id: number; x: number; y: number; dir: string; lado: string;
    dx: number; dy: number; paso: number; pasoTotal: number; vel: number;
    grafico: Grafico; prioridad: string; pagina: Pagina | null; indice: number; borrado: boolean;
    rutaI: number; pausa: number; forzada: { pasos: string[]; i: number } | null; anim: { mov: string; t: number; fin: number } | null; andando: number;
  }
  /** Miembro del grupo. Los `estados` que persisten (veneno…) siguen fuera del combate. */
  export interface Miembro { actor: number; nivel: number; exp: number; pv: number; pm: number; arma: number; armadura: number; estados?: { id: number; turnos: number }[] }
  /** Resumen de una ranura de guardado, para la lista de ranuras. */
  export interface ResumenDePartida { ranura: number; mapa: string; nivel: number; oro: number; fecha: number }
  /** Imagen mostrada en pantalla con «Mostrar imagen». */
  export interface ImagenEnPantalla { imagen: string; x: number; y: number; centro: boolean; opacidad: number; escala: number }
  export const RANURAS_DE_GUARDADO = 4;
  interface Interprete { ops: Instruccion[]; pc: number; ev: number; mapa: string; espera: number; bloqueo: string; pila: { ops: Instruccion[]; pc: number }[]; movil: Movil | null; fase: number; destino: Obj | null; combate?: boolean }
  export interface EstadoGuardado extends Obj { v: number; mapa: string; x: number; y: number; dir: string; interruptores: boolean[]; variables: number[]; locales: Record<string, boolean>; oro: number; objetos: Record<string, number>; equipo: Record<string, number>; grupo: Miembro[]; semilla: number; fecha?: number }
  const DELTA: Record<string, [number, number]> = { abajo: [0, 1], izquierda: [-1, 0], derecha: [1, 0], arriba: [0, -1] };
  const OPUESTA: Record<string, string> = { abajo: "arriba", arriba: "abajo", izquierda: "derecha", derecha: "izquierda" };
  const TICKS = [64, 64, 32, 24, 16, 12, 8];
  export const TICKS_POR_SEGUNDO = 60;

  export class Juego {
    p: Proyecto; mapa!: MapaJuego; jugador!: Movil; eventos: Movil[] = [];
    interruptores: boolean[] = []; variables: number[] = []; locales: Record<string, boolean> = {};
    oro = 0; objetos: Record<string, number> = {}; equipo: Record<string, number> = {}; grupo: Miembro[] = [];
    ui: { mensaje: (Obj & { texto: string; nombre: string; retrato: string; visibles: number; pagina: number; espera: number; pausado: number }) | null; finDeJuego: { indice: number } | null; elecciones: { opciones: string[]; indice: number; cancelar: number } | null; numero: { variable: number; cifras: number; valor: number; cursor: number } | null; tienda: (Obj & { articulos: { lista: ListaDatos; id: number }[]; indice: number; modo: string }) | null; menu: (Obj & { pantalla: string; indice: number; actor: number; elegido: number; objetivo: number; lista: number }) | null; combate: Combate | null; aviso: string } = { mensaje: null, finDeJuego: null, elecciones: null, numero: null, tienda: null, menu: null, combate: null, aviso: "" };
    pantalla = { fundido: 0, fundidoA: 0, fundidoPaso: 0, tinte: "#000000", fuerza: 0, fuerzaA: 0, fuerzaPaso: 0, destello: 0 };
    /** Temporizador del juego (cuenta atrás, en fotogramas), temblor de pantalla, clima e imágenes mostradas. */
    temporizador = { activo: false, ticks: 0 }; temblor = { fuerza: 0, velocidad: 0, quedan: 0 }; clima = { tipo: "ninguno", fuerza: 0 }; imagenes: Record<number, ImagenEnPantalla> = {};
    /** Teclas mantenidas ahora (para la condición «tecla pulsada»), opciones del jugador y música que suena. */
    teclas = new Set<string>(); opciones = { musica: 80, efectos: 80 }; musica = { archivo: "", volumen: 80 }; pasosDados = 0;
    /** Las páginas del mapa dependen del temporizador o de una tecla: se revisan en cada paso. */
    private paginasVivas = false;
    t = 0; mantener = ""; cola: string[] = []; semilla: number; fantasma = false; terminado = false;
    principal: Interprete | null = null; paralelos = new Map<string, Interprete>(); refrescar = true;
    /** Página de evento de tropa que se está ejecutando a mitad de combate (el combate espera a que termine). */
    eventoDeCombate: Interprete | null = null;
    /** Avisos al exterior: sonido, música, guardar y cargar. */
    alAudio: (tipo: "sonido" | "musica", archivo: string, volumen: number) => void = () => undefined;
    alGuardar: (e: EstadoGuardado, ranura: number) => void = () => undefined; alCargar: (ranura: number) => EstadoGuardado | null = () => null;
    /** Ranuras guardadas (para la lista de Guardar y Cargar), pantalla completa, vuelta al título y cambio de opciones. */
    alListar: () => (ResumenDePartida | null)[] = () => []; alPantallaCompleta: () => void = () => undefined; alTitulo: () => void = () => undefined; alOpciones: (o: { musica: number; efectos: number }) => void = () => undefined;
    registro: string[] = [];

    constructor(p: Proyecto, semilla = 12345) { this.p = p; this.semilla = semilla >>> 0; this.nuevaPartida(); }
    azar(): number { this.semilla = (this.semilla * 1664525 + 1013904223) >>> 0; return this.semilla / 4294967296; }
    nuevaPartida(): void {
      const p = this.p, inicial = Array.isArray(p.sistema.grupoInicial) ? p.sistema.grupoInicial as number[] : [];
      this.interruptores = []; this.variables = []; this.locales = {}; this.oro = 0; this.objetos = {}; this.equipo = {}; this.grupo = [];
      for (const id of inicial.length ? inicial : fichasDe(p, "actores").slice(0, 1).map(a => a.id)) this.entrar(id);
      const ini = inicioDe(p), m = mapasDe(p).find(x => x.id === ini.mapa) ?? mapasDe(p)[0];
      if (!m) throw new Error("El proyecto no tiene mapas.");
      this.cargarMapa(m.id, m.id === ini.mapa ? ini.x : 0, m.id === ini.mapa ? ini.y : 0, "abajo");
    }
    // ---- Grupo e inventario ----
    entrar(actor: number): void {
      const f = fichaDe(this.p, "actores", actor); if (!f || this.grupo.some(g => g.actor === actor)) return;
      const nivel = limitar(num(f.nivel, 1), 1, NIVEL_MAXIMO), g: Miembro = { actor, nivel, exp: experienciaPara(fichaDe(this.p, "clases", f.clase), nivel), pv: 0, pm: 0, arma: num(f.arma), armadura: num(f.armadura) };
      const a = this.atributos(g); g.pv = a.pv; g.pm = a.pm; this.grupo.push(g); this.refrescar = true;
    }
    atributos(g: Miembro): Atributos { const f = fichaDe(this.p, "actores", g.actor); return f ? atributosDeActor(this.p, { ...f, nivel: g.nivel, arma: g.arma, armadura: g.armadura }, g.nivel) : { pv: 1, pm: 0, atq: 1, def: 1, mag: 1, vel: 1 }; }
    darExperiencia(g: Miembro, n: number): void { const clase = fichaDe(this.p, "clases", fichaDe(this.p, "actores", g.actor)?.clase); g.exp = Math.max(0, g.exp + n); while (g.nivel < NIVEL_MAXIMO && g.exp >= experienciaPara(clase, g.nivel + 1)) g.nivel++; }
    cambiar(bolsa: Record<string, number>, id: number, n: number): void { const v = Math.max(0, num(bolsa[id]) + n); if (v) bolsa[id] = v; else delete bolsa[id]; this.refrescar = true; }
    interruptor(id: number): boolean { return this.interruptores[id] === true; }
    variable(id: number): number { return num(this.variables[id]); }
    ponerInterruptor(id: number, v: boolean): void { if (id > 0) { this.interruptores[id] = v; this.refrescar = true; } }
    ponerVariable(id: number, v: number): void { if (id > 0) { this.variables[id] = Math.round(limitar(v, -99999999, 99999999)); this.refrescar = true; } }
    // ---- Mapa y eventos ----
    private movil(id: number, x: number, y: number, dir: string): Movil { return { id, x, y, dir, lado: dir === "izquierda" ? "izquierda" : "derecha", dx: 0, dy: 0, paso: 0, pasoTotal: 1, vel: 4, grafico: { tipo: "ninguno" }, prioridad: "igual", pagina: null, indice: -1, borrado: false, rutaI: 0, pausa: 0, forzada: null, anim: null, andando: 0 }; }
    cargarMapa(id: string, x: number, y: number, dir: string): void {
      const m = mapasDe(this.p).find(v => v.id === id); if (!m) return;
      this.mapa = m; this.jugador = this.movil(0, limitar(x, 0, m.ancho - 1), limitar(y, 0, m.alto - 1), dir || this.jugador?.dir || "abajo");
      this.eventos = m.eventos.map(e => this.movil(e.id, e.x, e.y, "abajo")); this.paralelos.clear(); this.imagenes = {};
      this.paginasVivas = m.eventos.some(e => paginasDe(e).some(pg => num(pg.condiciones.temporizador) > 0 || !!pg.condiciones.tecla));
      this.refrescarPaginas();
    }
    cumple(c: Condiciones, ev: number): boolean {
      if (num(c.interruptor1) > 0 && !this.interruptor(num(c.interruptor1))) return false;
      if (num(c.interruptor2) > 0 && !this.interruptor(num(c.interruptor2))) return false;
      if (num(c.variable) > 0 && this.variable(num(c.variable)) < num(c.valor)) return false;
      if (c.local && !this.locales[`${this.mapa.id}:${ev}:${c.local}`]) return false;
      if (num(c.objeto) > 0 && !this.objetos[num(c.objeto)]) return false;
      if (num(c.actor) > 0 && !this.grupo.some(g => g.actor === c.actor)) return false;
      // Temporizador: la página vale mientras cuenta y le quedan como mucho esos segundos. Tecla: mientras esté pulsada.
      if (num(c.temporizador) > 0 && !(this.temporizador.activo && this.temporizador.ticks <= num(c.temporizador) * TICKS_POR_SEGUNDO)) return false;
      if (c.tecla && !this.teclaPulsada(cad(c.tecla))) return false;
      return true;
    }
    /** ¿Está pulsada esa tecla del juego (ok, cancelar o una dirección)? */
    teclaPulsada(k: string): boolean { return this.teclas.has(k) || this.mantener === k; }
    refrescarPaginas(): void {
      this.refrescar = false;
      const lider = fichaDe(this.p, "actores", this.grupo[0]?.actor); this.jugador.grafico = lider ? { tipo: "personaje", personaje: cad(lider.personaje) } : { tipo: "ninguno" };
      for (const m of this.eventos) {
        const paginas = paginasDe(this.mapa.eventos.find(e => e.id === m.id) as EventoMapa); let i = paginas.length - 1;
        while (i >= 0 && !this.cumple(paginas[i].condiciones, m.id)) i--;
        if (i === m.indice) continue;
        m.indice = i; m.pagina = i >= 0 ? paginas[i] : null; m.rutaI = 0; this.paralelos.delete(`e${m.id}`);
        if (m.pagina) { m.grafico = m.pagina.grafico; m.dir = m.pagina.direccion; if (DELTA[m.dir][0]) m.lado = m.dir; m.prioridad = m.pagina.prioridad; m.vel = m.pagina.movimiento.velocidad; }
      }
    }
    private vivo(m: Movil): boolean { return !m.borrado && m.pagina !== null; }
    eventoEn(x: number, y: number, igual?: boolean): Movil | undefined { return this.eventos.find(m => this.vivo(m) && m.x === x && m.y === y && (igual === undefined || (m.prioridad === "igual") === igual)); }
    puedePasar(m: Movil, x: number, y: number): boolean {
      if (!enMapa(this.mapa, x, y)) return false;
      if (m.id === 0 && this.fantasma) return true;
      if (this.mapa.colision[y * this.mapa.ancho + x]) return false;
      if (m.id !== 0 && m.prioridad !== "igual") return true;
      if (this.eventos.some(o => o !== m && this.vivo(o) && o.prioridad === "igual" && o.x === x && o.y === y)) return false;
      return m.id === 0 || !(this.jugador.x === x && this.jugador.y === y);
    }
    private mover(m: Movil, dir: string): boolean {
      const d = DELTA[dir]; if (!d) return false;
      m.dir = dir; if (d[0]) m.lado = dir;
      const x = m.x + d[0], y = m.y + d[1];
      if (!this.puedePasar(m, x, y)) {
        if (m.id === 0) { const e = this.eventoEn(x, y, true); if (e && e.pagina && e.pagina.disparador.startsWith("contacto")) this.iniciar(e); }
        else if (m.pagina?.disparador === "contacto_evento" && this.jugador.x === x && this.jugador.y === y) this.iniciar(m);
        return false;
      }
      m.x = x; m.y = y; m.dx = d[0]; m.dy = d[1]; m.paso = m.pasoTotal = TICKS[limitar(m.vel, 1, 6)];
      return true;
    }
    private llegar(m: Movil): void {
      if (m.id === 0) { this.pasosDados++; if (this.pasosDados % 20 === 0) this.estadosAlAndar(); }
      if (m.id === 0) { const e = this.eventos.find(o => this.vivo(o) && o.prioridad !== "igual" && o.x === m.x && o.y === m.y && o.pagina?.disparador.startsWith("contacto")); if (e) this.iniciar(e); }
      else if (m.prioridad !== "igual" && m.pagina?.disparador === "contacto_evento" && this.jugador.x === m.x && this.jugador.y === m.y) this.iniciar(m);
    }
    /** Ejecuta un paso de ruta. Devuelve true si el paso queda hecho (aunque el camino esté cortado). */
    private pasoDeRuta(m: Movil, paso: string): void {
      const j = this.jugador, hacia = (): string => Math.abs(j.x - m.x) >= Math.abs(j.y - m.y) && j.x !== m.x ? (j.x > m.x ? "derecha" : "izquierda") : j.y > m.y ? "abajo" : "arriba";
      if (DELTA[paso]) this.mover(m, paso);
      else if (paso === "adelante") this.mover(m, m.dir);
      else if (paso === "azar") this.mover(m, DIRECCIONES[Math.floor(this.azar() * 4)]);
      else if (paso === "hacia") this.mover(m, hacia());
      else if (paso === "lejos") this.mover(m, OPUESTA[hacia()]);
      else if (paso.startsWith("mirar_") && DELTA[paso.slice(6)]) { m.dir = paso.slice(6); if (DELTA[m.dir][0]) m.lado = m.dir; }
      else if (paso === "esperar") m.pausa = 20;
      else if (paso.startsWith("grafico:")) { const id = paso.slice(8); m.grafico = id ? { tipo: "personaje", personaje: id } : { tipo: "ninguno" }; }
      else if (paso.startsWith("tesela:")) { const [hoja, t] = paso.slice(7).split("#"); m.grafico = { tipo: "tesela", hoja, tesela: num(Number(t)) }; }
      else if (paso.startsWith("velocidad:")) m.vel = limitar(Math.round(Number(paso.slice(10)) || 3), 1, 6);
    }
    private actualizarMovil(m: Movil, libre: boolean): void {
      if (m.anim) { m.anim.t++; if (m.anim.t >= m.anim.fin) m.anim = null; }
      if (m.paso > 0) { m.andando++; if (--m.paso === 0) this.llegar(m); return; }
      m.andando = 0;
      if (m.pausa > 0) { m.pausa--; return; }
      if (m.forzada) { if (m.forzada.i >= m.forzada.pasos.length) m.forzada = null; else this.pasoDeRuta(m, m.forzada.pasos[m.forzada.i++]); return; }
      if (m.id === 0 || !libre || !m.pagina || m.borrado) return;
      const mv = m.pagina.movimiento;
      if (mv.tipo === "fijo") return;
      if (mv.tipo === "ruta") { if (mv.ruta.length) { this.pasoDeRuta(m, mv.ruta[m.rutaI % mv.ruta.length]); m.rutaI++; } }
      else this.pasoDeRuta(m, mv.tipo === "acercarse" ? "hacia" : "azar");
      if (m.paso === 0 && m.pausa === 0) m.pausa = 20; else if (mv.tipo !== "ruta") m.pausa += Math.floor(this.azar() * 40) + (7 - m.vel) * 10;
    }
    // ---- Intérprete ----
    private nuevo(comandos: Comando[], ev: number): Interprete { return { ops: compilar(comandos), pc: 0, ev, mapa: this.mapa.id, espera: 0, bloqueo: "", pila: [], movil: null, fase: 0, destino: null }; }
    iniciar(m: Movil): boolean {
      if (this.principal || !m.pagina || m.borrado) return false;
      if (m.pagina.disparador === "accion" && m.grafico.tipo === "personaje" && m.pagina.movimiento.tipo !== "ruta") { m.dir = OPUESTA[this.jugador.dir] ?? m.dir; if (DELTA[m.dir][0]) m.lado = m.dir; }
      this.principal = this.nuevo(m.pagina.comandos, m.id); return true;
    }
    /** Lanza una lista de comandos suelta (para pruebas y para la consola). */
    ejecutar(comandos: Comando[], ev = 0): void { this.principal = this.nuevo(comandos, ev); }
    /** Lanza los comandos de una página de evento de tropa a mitad de combate, con el mismo intérprete. */
    lanzarEventoDeCombate(comandos: Comando[]): void { this.eventoDeCombate = { ...this.nuevo(comandos, 0), combate: true }; }
    texto(t: string): string {
      return t.replace(/\\V\[(\d+)\]/gi, (_m, n) => String(this.variable(Number(n)))).replace(/\\N\[(\d+)\]/gi, (_m, n) => fichaDe(this.p, "actores", Number(n))?.nombre ?? "").replace(/\\G/g, String(this.oro)).replace(/\\\\/g, "\\");
    }
    condicion(v: unknown, it: Interprete): boolean {
      const c = comoObj(v), cmp = (a: number, op: unknown, b: number): boolean => op === ">=" ? a >= b : op === "<=" ? a <= b : op === ">" ? a > b : op === "<" ? a < b : op === "!=" ? a !== b : a === b;
      switch (c.tipo) {
        case "variable": return cmp(this.variable(num(c.id)), c.op ?? "==", num(c.valor));
        case "local": return (this.locales[`${it.mapa}:${it.ev}:${cad(c.letra, "A")}`] === true) === (c.valor !== false);
        case "objeto": return num(this.objetos[num(c.id)]) > 0;
        case "actor": return this.grupo.some(g => g.actor === c.id);
        case "oro": return cmp(this.oro, c.op ?? ">=", num(c.valor));
        case "temporizador": return this.temporizador.activo && cmp(Math.ceil(this.temporizador.ticks / TICKS_POR_SEGUNDO), c.op ?? "<=", num(c.valor));
        case "tecla": return this.teclaPulsada(cad(c.tecla, "ok"));
        default: return this.interruptor(num(c.id)) === (c.valor !== false);
      }
    }
    private objetivo(v: unknown, it: Interprete): Movil | null { if (v === "jugador") return this.jugador; const id = v === "este" ? it.ev : num(v); return it.mapa === this.mapa.id || v !== "este" ? this.eventos.find(m => m.id === id) ?? null : null; }
    private miembros(actor: unknown): Miembro[] { return num(actor) > 0 ? this.grupo.filter(g => g.actor === actor) : this.grupo; }
    /** Avanza un intérprete. Devuelve false cuando ha terminado. */
    private correr(it: Interprete): boolean {
      for (let n = 0; n < 2000; n++) {
        if (it.espera > 0) { it.espera--; return true; }
        if (it.bloqueo) {
          if (it.bloqueo === "ruta" && it.movil && (it.movil.forzada || it.movil.paso > 0 || it.movil.pausa > 0)) return true;
          if (it.bloqueo === "animacion" && it.movil?.anim) return true;
          if (it.bloqueo === "transferir") {
            const d = it.destino as Obj;
            if (it.fase === 0) { if (d.fundido !== false) { this.pantalla.fundidoA = 1; this.pantalla.fundidoPaso = 1 / 12; it.espera = 12; } it.fase = 1; continue; }
            if (it.fase === 1) { this.cargarMapa(cad(d.mapa), num(d.x), num(d.y), cad(d.direccion) || this.jugador.dir); if (d.fundido !== false) { this.pantalla.fundidoA = 0; this.pantalla.fundidoPaso = 1 / 12; it.espera = 12; } it.fase = 2; continue; }
          } else if (it.bloqueo !== "ruta" && it.bloqueo !== "animacion") return true; // Mensaje, elecciones, número, tienda y combate: los suelta la entrada del jugador.
          it.bloqueo = ""; it.movil = null;
        }
        if (it.pc >= it.ops.length) { const s = it.pila.pop(); if (!s) return false; it.ops = s.ops; it.pc = s.pc; continue; }
        const o = it.ops[it.pc++];
        // En una página de tropa no se teletransporta ni se abren tiendas; fuera del combate no se invoca ni se termina un combate.
        if (it.combate ? SOLO_MAPA.has(o.c) : SOLO_COMBATE.has(o.c) && !this.ui.combate) continue;
        switch (o.c) {
          case "_si_no": if (!this.condicion(o.cond, it)) it.pc = num(o.a); break;
          case "_ir": it.pc = num(o.a); if (o.vuelta) { it.espera = 0; if (n > 200) return true; } break;
          case "texto": {
            this.ui.mensaje = { texto: this.texto(cad(o.texto)), nombre: this.texto(cad(o.nombre)), retrato: cad(o.retrato), visibles: 0, pagina: 0, espera: 0, pausado: -1 };
            const sig = it.ops[it.pc]?.c; if (sig === "elecciones" || sig === "numero") break;
            it.bloqueo = "mensaje"; return true;
          }
          case "elecciones": this.ui.elecciones = { opciones: (o.textos as string[]).map(x => this.texto(x)), indice: 0, cancelar: num(o.cancelar, -1) }; it.bloqueo = "elecciones"; it.destino = o; return true;
          case "numero": this.ui.numero = { variable: num(o.variable, 1), cifras: limitar(num(o.cifras, 3), 1, 8), valor: 0, cursor: 0 }; it.bloqueo = "numero"; return true;
          case "evento_comun": { const e = eventosComunesDe(this.p).find(x => x.id === o.id); if (e && it.pila.length < 40) { it.pila.push({ ops: it.ops, pc: it.pc }); it.ops = compilar(e.comandos); it.pc = 0; } break; }
          case "esperar": it.espera = Math.max(0, num(o.fotogramas)); break;
          case "borrar_evento": { const m = this.objetivo("este", it); if (m) m.borrado = true; break; }
          case "interruptor": this.ponerInterruptor(num(o.id), o.valor === "alternar" ? !this.interruptor(num(o.id)) : o.valor !== false); break;
          case "variable": {
            const op = comoObj(o.operando), a = this.variable(num(o.id));
            const b = op.tipo === "variable" ? this.variable(num(op.id)) : op.tipo === "azar" ? Math.floor(num(op.min) + this.azar() * (num(op.max) - num(op.min) + 1)) : op.tipo === "oro" ? this.oro : op.tipo === "objeto" ? num(this.objetos[num(op.id)]) : num(op.valor);
            this.ponerVariable(num(o.id), o.op === "+" ? a + b : o.op === "-" ? a - b : o.op === "*" ? a * b : o.op === "/" ? (b ? Math.trunc(a / b) : 0) : o.op === "%" ? (b ? a % b : 0) : b); break;
          }
          case "local": this.locales[`${it.mapa}:${it.ev}:${cad(o.letra, "A")}`] = o.valor !== false; this.refrescar = true; break;
          case "oro": this.oro = Math.max(0, this.oro + num(o.cantidad)); break;
          case "objeto": this.cambiar(this.objetos, num(o.id), num(o.cantidad)); break;
          case "equipo": this.cambiar(this.equipo, num(o.id), num(o.cantidad)); break;
          case "grupo": if (o.accion === "quitar") { this.grupo = this.grupo.filter(g => g.actor !== o.actor); this.refrescar = true; } else this.entrar(num(o.actor)); break;
          case "experiencia": for (const g of this.miembros(o.actor)) this.darExperiencia(g, num(o.cantidad)); break;
          case "nivel": for (const g of this.miembros(o.actor)) { g.nivel = limitar(g.nivel + num(o.cantidad), 1, NIVEL_MAXIMO); g.exp = experienciaPara(fichaDe(this.p, "clases", fichaDe(this.p, "actores", g.actor)?.clase), g.nivel); } break;
          case "teletransporte": if (mapasDe(this.p).some(m => m.id === o.mapa)) { it.bloqueo = "transferir"; it.fase = 0; it.destino = o; } break;
          case "ruta": { const m = this.objetivo(o.objetivo, it); if (m) { m.forzada = { pasos: (o.pasos as string[]).slice(), i: 0 }; if (o.esperar !== false) { it.bloqueo = "ruta"; it.movil = m; } } break; }
          case "animacion": { const m = this.objetivo(o.objetivo, it), pj = m ? this.p.personajes.find(x => x.id === m.grafico.personaje) : undefined, a = pj ? animacionDeRol(pj, cad(o.movimiento)) : undefined; if (m && a) { m.anim = { mov: cad(o.movimiento), t: 0, fin: Math.max(1, Math.round(a.fotogramas.reduce((s, f) => s + f.ms, 0) * TICKS_POR_SEGUNDO / 1000)) }; if (o.esperar !== false) { it.bloqueo = "animacion"; it.movil = m; } } break; }
          case "tinte": { const f = Math.max(1, num(o.fotogramas, 1)); this.pantalla.tinte = cad(o.color, "#000000"); this.pantalla.fuerzaA = limitar(num(o.fuerza), 0, 1); this.pantalla.fuerzaPaso = Math.abs(this.pantalla.fuerzaA - this.pantalla.fuerza) / f || 1; it.espera = f; break; }
          case "fundido": { const f = Math.max(1, num(o.fotogramas, 1)); this.pantalla.fundidoA = o.tipo === "entrar" ? 0 : 1; this.pantalla.fundidoPaso = 1 / f; it.espera = f; break; }
          case "sonido": case "musica": this.registro.push(`${o.c}:${cad(o.archivo)}`); if (o.c === "musica") this.musica = { archivo: cad(o.archivo), volumen: num(o.volumen, 80) }; this.alAudio(o.c, cad(o.archivo), num(o.volumen, 80)); break;
          case "temporizador": if (o.accion === "parar") this.temporizador.activo = false; else this.temporizador = { activo: true, ticks: Math.max(1, Math.round(num(o.segundos, 60) * TICKS_POR_SEGUNDO)) }; this.refrescar = true; break;
          case "mostrar_imagen": { const n = limitar(Math.round(num(o.n, 1)), 1, 20); this.imagenes[n] = { imagen: cad(o.imagen), x: num(o.x), y: num(o.y), centro: o.origen === "centro", opacidad: limitar(num(o.opacidad, 100), 0, 100), escala: limitar(num(o.escala, 100), 1, 2000) }; break; }
          case "borrar_imagen": if (num(o.n) > 0) delete this.imagenes[Math.round(num(o.n))]; else this.imagenes = {}; break;
          case "temblor": { const f = Math.max(1, Math.round(num(o.fotogramas, 30))); this.temblor = { fuerza: limitar(num(o.fuerza, 5), 1, 9), velocidad: limitar(num(o.velocidad, 5), 1, 9), quedan: f }; if (o.esperar !== false) it.espera = f; break; }
          case "clima": this.clima = { tipo: ["lluvia", "nieve", "tormenta"].includes(cad(o.tipo)) ? cad(o.tipo) : "ninguno", fuerza: limitar(num(o.fuerza, 5), 1, 9) }; break;
          case "recuperar": for (const g of this.miembros(o.actor)) { const a = this.atributos(g); g.pv = a.pv; g.pm = a.pm; g.estados = []; } this.refrescar = true; break;
          case "tienda": this.ui.tienda = { articulos: (o.articulos as Obj[]).filter(a => fichaDe(this.p, a.lista === "equipo" ? "equipo" : "objetos", a.id)).map(a => ({ lista: a.lista === "equipo" ? "equipo" : "objetos" as ListaDatos, id: num(a.id) })), indice: 0, modo: "comprar" }; it.bloqueo = "tienda"; return true;
          case "estado": if (this.ui.combate) this.ui.combate.cambiarEstado(o); else for (const g of this.miembros(o.actor)) { if (o.objetivo === "enemigo") break; const f = fichaDe(this.p, "estados", o.id); if (!f) break; const lista = (g.estados ??= []).filter(x => x.id !== f.id); if (o.accion !== "quitar" && g.pv > 0) lista.push({ id: f.id, turnos: Math.max(1, num(f.duracion, 3)) }); g.estados = lista; } this.refrescar = true; break;
          case "vida": if (this.ui.combate) this.ui.combate.cambiarVida(o); else if (o.objetivo !== "enemigo") for (const g of this.miembros(o.actor)) { if (g.pv <= 0) continue; const max = this.atributos(g).pv; g.pv = limitar(g.pv + num(o.cantidad), o.morir === true ? 0 : Math.min(1, g.pv), max); } break;
          case "invocar": this.ui.combate?.invocar(num(o.enemigo)); break;
          case "fin_combate": if (this.ui.combate) { this.ui.combate.terminar(o.resultado === "ganar" ? 0 : o.resultado === "perder" ? 2 : 1); it.pc = it.ops.length; it.pila = []; } break;
          case "combate": { const pa = comoObj(this.p.ajustes.pantalla); this.ui.combate = new Combate(this, num(o.grupo), o.huir !== false, limitar(num(pa.w, 480), 160, 1920), limitar(num(pa.h, 270), 120, 1080)); it.bloqueo = "combate"; it.destino = o; return true; }
          default: break;
        }
      }
      return true;
    }
    // ---- Entrada sobre ventanas ----
    pulsar(tecla: string): void { this.cola.push(tecla); }
    private soltar(tipo: string): Interprete | null { const it = [this.eventoDeCombate, this.principal, ...this.paralelos.values()].find(x => x && x.bloqueo === tipo) ?? null; if (it) it.bloqueo = ""; return it; }
    private ventanas(k: string): boolean {
      const ui = this.ui, sube = k === "arriba" ? -1 : k === "abajo" ? 1 : 0, gira = (i: number, n: number): number => n ? (i + sube + n) % n : 0;
      if (ui.finDeJuego) {
        const f = ui.finDeJuego;
        if (sube) f.indice = (f.indice + sube + 2) % 2;
        else if (k === "ok") { if (f.indice === 0) { const e = this.ultimaPartida(); if (e) { this.cargar(e); this.ui.aviso = tr("Partida cargada."); } else this.ui.aviso = tr("No hay partida guardada."); } else this.alTitulo(); }
        return true;
      }
      // En combate, las teclas van al combate, salvo los mensajes y las elecciones de una página de tropa, que van a su ventana.
      if (ui.combate && !(this.eventoDeCombate && (ui.mensaje || ui.elecciones || ui.numero))) { ui.combate.tecla(k); return true; }
      if (ui.tienda) {
        const t = ui.tienda, vende = t.modo === "vender", lista = vende ? this.enVenta() : t.articulos;
        if (sube) t.indice = gira(t.indice, lista.length);
        else if (k === "izquierda" || k === "derecha") { t.modo = vende ? "comprar" : "vender"; t.indice = 0; }
        else if (k === "cancelar") { ui.tienda = null; this.soltar("tienda"); }
        else if (k === "ok" && lista[t.indice]) { const a = lista[t.indice], precio = num(fichaDe(this.p, a.lista, a.id)?.precio), bolsa = a.lista === "equipo" ? this.equipo : this.objetos; if (vende) { this.cambiar(bolsa, a.id, -1); this.oro += Math.floor(precio / 2); t.indice = Math.min(t.indice, Math.max(0, this.enVenta().length - 1)); } else if (this.oro >= precio) { this.oro -= precio; this.cambiar(bolsa, a.id, 1); } else ui.aviso = tr("No hay oro suficiente."); }
        return true;
      }
      if (ui.numero) {
        const nu = ui.numero, unidad = Math.pow(10, nu.cifras - 1 - nu.cursor);
        if (sube) { const d = Math.floor(nu.valor / unidad) % 10; nu.valor += ((d - sube + 10) % 10 - d) * unidad; }
        else if (k === "izquierda") nu.cursor = (nu.cursor + nu.cifras - 1) % nu.cifras; else if (k === "derecha") nu.cursor = (nu.cursor + 1) % nu.cifras;
        else if (k === "ok") { this.ponerVariable(nu.variable, nu.valor); ui.numero = null; ui.mensaje = null; this.soltar("numero"); }
        return true;
      }
      if (ui.elecciones) {
        const e = ui.elecciones;
        if (sube) e.indice = gira(e.indice, e.opciones.length);
        else if (k === "ok" || (k === "cancelar" && e.cancelar >= 0 && e.cancelar < e.opciones.length)) { const i = k === "ok" ? e.indice : e.cancelar; ui.elecciones = null; ui.mensaje = null; const it = this.soltar("elecciones"); if (it) it.pc = (comoObj(it.destino).destinos as number[])[i]; }
        return true;
      }
      if (ui.mensaje) {
        // Primera pulsación: se ve la página entera; después, la página siguiente; en la última, se cierra.
        const m = ui.mensaje, paginas = this.paginas(m), total = letrasDe(paginas[m.pagina] ?? []);
        if (k === "ok" || k === "cancelar") { if (m.visibles < total) { m.visibles = total; m.espera = 0; } else if (m.pagina < paginas.length - 1) { m.pagina++; m.visibles = 0; m.pausado = -1; } else { ui.mensaje = null; this.soltar("mensaje"); } }
        return true;
      }
      if (ui.menu) { this.menu(k, sube); return true; }
      return false;
    }
    enVenta(): { lista: ListaDatos; id: number }[] { return [...Object.keys(this.objetos).map(id => ({ lista: "objetos" as ListaDatos, id: Number(id) })), ...Object.keys(this.equipo).map(id => ({ lista: "equipo" as ListaDatos, id: Number(id) }))]; }
    static OPCIONES_MENU = ["Objetos", "Habilidades", "Equipo", "Estado", "Guardar", "Cargar", "Opciones", "Cerrar"];
    /** Filas de la pantalla de opciones. */
    static FILAS_OPCIONES = ["Música", "Efectos", "Pantalla completa", "Volver al título"];
    /** Páginas del mensaje con el ancho de la pantalla del juego. */
    paginas(m: NonNullable<Juego["ui"]["mensaje"]>): TrozoDeTexto[][][] { const pa = comoObj(this.p.ajustes.pantalla); return paginasDeMensaje(this.p, m, limitar(num(pa.w, 480), 160, 1920), limitar(num(pa.h, 270), 120, 1080)); }
    /** La partida guardada más reciente (para «Cargar partida» en el fin del juego). */
    ultimaPartida(): EstadoGuardado | null { const l = this.alListar().filter(x => x !== null) as ResumenDePartida[]; if (!l.length) return this.alCargar(1); l.sort((a, b) => b.fecha - a.fecha); return this.alCargar(l[0].ranura); }
    /** Usa un objeto del inventario sobre quien más lo necesita. Devuelve si se usó. */
    usarObjeto(id: number): boolean {
      const f = fichaDe(this.p, "objetos", id); if (!f || !this.objetos[id] || f.tipo !== "curacion") return false;
      const g = this.grupo.slice().sort((a, b) => a.pv / this.atributos(a).pv - b.pv / this.atributos(b).pv)[0]; if (!g) return false;
      const a = this.atributos(g); let cura = 0; try { cura = calcularEfecto(cad(f.formula, "0"), { ...a, nivel: g.nivel }, { ...a, nivel: g.nivel }, () => this.azar()); } catch { return false; }
      g.pv = Math.min(a.pv, g.pv + cura); if (f.consumible !== false) this.cambiar(this.objetos, id, -1);
      this.ui.aviso = `${fichaDe(this.p, "actores", g.actor)?.nombre ?? ""} +${cura}`; return true;
    }
    /** Habilidades que un miembro puede usar desde el menú (las de curación) y las demás, para verlas. */
    habilidadesDe(g: Miembro): Ficha[] { const f = fichaDe(this.p, "actores", g.actor); return f ? habilidadesDeActor(this.p, f, g.nivel) : []; }
    private menu(k: string, sube: number): void {
      const m = this.ui.menu as NonNullable<Juego["ui"]["menu"]>, lado = k === "derecha" ? 1 : k === "izquierda" ? -1 : 0, n = this.grupo.length || 1, total = Juego.OPCIONES_MENU.length;
      if (m.pantalla === "raiz") {
        if (sube) m.indice = (m.indice + sube + total) % total;
        else if (k === "cancelar") this.ui.menu = null;
        else if (k === "ok") { const o = ["objetos", "habilidades", "equipo", "estado", "guardar", "cargar", "opciones", "cerrar"][m.indice]; if (o === "cerrar") this.ui.menu = null; else { m.pantalla = o; m.indice = 0; m.elegido = 0; m.lista = 0; } }
        return;
      }
      if (m.pantalla === "guardar" || m.pantalla === "cargar") {
        // Lista de ranuras: guardar en una (aunque tenga partida) o cargar de una que la tenga.
        if (sube) m.indice = (m.indice + sube + RANURAS_DE_GUARDADO) % RANURAS_DE_GUARDADO;
        else if (k === "cancelar") { m.indice = m.pantalla === "guardar" ? 4 : 5; m.pantalla = "raiz"; }
        else if (k === "ok") {
          const ranura = m.indice + 1;
          if (m.pantalla === "guardar") { this.alGuardar(this.guardar(), ranura); this.ui.aviso = `${tr("Partida guardada.")} (${tr("Ranura")} ${ranura})`; }
          else { const e = this.alCargar(ranura); if (e) { this.cargar(e); this.ui.aviso = tr("Partida cargada."); } else this.ui.aviso = tr("No hay partida guardada."); }
        }
        return;
      }
      if (m.pantalla === "opciones") {
        const filas = Juego.FILAS_OPCIONES.length, o = this.opciones;
        if (sube) m.indice = (m.indice + sube + filas) % filas;
        else if (k === "cancelar") { m.indice = 6; m.pantalla = "raiz"; }
        else if ((k === "izquierda" || k === "derecha") && m.indice < 2) { const clave = m.indice === 0 ? "musica" : "efectos"; o[clave] = limitar(o[clave] + (k === "derecha" ? 10 : -10), 0, 100); this.alOpciones({ ...o }); }
        else if (k === "ok" && m.indice === 2) this.alPantallaCompleta();
        else if (k === "ok" && m.indice === 3) { this.ui.menu = null; this.alTitulo(); }
        return;
      }
      if (m.elegido) { // Eligiendo a quién se le aplica un objeto o una habilidad.
        const esObjeto = m.pantalla === "objetos", ficha = fichaDe(this.p, esObjeto ? "objetos" : "habilidades", m.elegido), usuario = esObjeto ? null : this.grupo[m.actor] ?? null;
        if (k === "cancelar" || !ficha) { m.elegido = 0; return; }
        if (sube) m.objetivo = (m.objetivo + sube + n) % n;
        else if (k === "ok") {
          if (esObjeto ? !this.objetos[ficha.id] : !usuario || usuario.pm < num(ficha.coste)) { this.ui.aviso = tr(esObjeto ? "Ahora no se puede usar." : "No hay magia suficiente."); m.elegido = 0; return; }
          const r = usarFuera(this, ficha, usuario, this.grupo[m.objetivo] ?? this.grupo[0]);
          if (!r) { this.ui.aviso = tr("No hace falta."); return; }
          if (esObjeto) { if (ficha.consumible !== false) this.cambiar(this.objetos, ficha.id, -1); if (!this.objetos[ficha.id]) { m.elegido = 0; m.indice = Math.min(m.indice, Math.max(0, Object.keys(this.objetos).length - 1)); } } else if (usuario) usuario.pm -= num(ficha.coste);
          this.ui.aviso = r;
        }
        return;
      }
      if (k === "cancelar" && !(m.pantalla === "equipo" && m.lista)) { m.indice = ["objetos", "habilidades", "equipo", "estado"].indexOf(m.pantalla); m.pantalla = "raiz"; return; }
      if (lado) { m.actor = (m.actor + lado + n) % n; if (m.pantalla === "habilidades") m.indice = 0; }
      const elegir = (ficha: Ficha | undefined, puede: boolean): void => { if (!ficha || !usableEnMenu(ficha) || !puede) { this.ui.aviso = tr(ficha && usableEnMenu(ficha) ? "No hay magia suficiente." : "Ahora no se puede usar."); return; } m.elegido = ficha.id; m.objetivo = ficha.objetivo === "usuario" ? m.actor : Math.min(m.objetivo, n - 1); };
      if (m.pantalla === "objetos") { const ids = Object.keys(this.objetos); if (sube && ids.length) m.indice = (m.indice + sube + ids.length) % ids.length; else if (k === "ok" && ids[m.indice]) elegir(fichaDe(this.p, "objetos", Number(ids[m.indice])), true); }
      else if (m.pantalla === "habilidades") { const g = this.grupo[m.actor], hs = g ? this.habilidadesDe(g) : []; if (sube && hs.length) m.indice = (m.indice + sube + hs.length) % hs.length; else if (k === "ok" && g && hs[m.indice]) elegir(hs[m.indice], g.pm >= num(hs[m.indice].coste)); }
      else if (m.pantalla === "equipo") {
        const g = this.grupo[m.actor]; if (!g) return;
        const hueco = m.indice === 0 ? "arma" : "armadura", opciones = this.equipables(hueco);
        if (m.lista) {
          // Lista de piezas para el hueco elegido (la primera fila es «quitar»), con la comparación de atributos al lado.
          if (sube) m.lista = ((m.lista - 1 + sube + opciones.length + 1) % (opciones.length + 1)) + 1;
          else if (k === "cancelar") m.lista = 0;
          else if (k === "ok") { this.equipar(g, hueco, m.lista === 1 ? 0 : opciones[m.lista - 2] ?? 0); m.lista = 0; }
          return;
        }
        if (sube) m.indice = (m.indice + sube + 2) % 2;
        else if (k === "ok") m.lista = 1 + Math.max(0, opciones.indexOf(g[hueco as "arma"]) + 1);
      }
    }
    /** Piezas del inventario que caben en un hueco (arma o armadura), sin repetir. */
    equipables(hueco: string): number[] { return Object.keys(this.equipo).map(Number).filter(id => (fichaDe(this.p, "equipo", id)?.tipo === "arma") === (hueco === "arma")); }
    /** Pone una pieza (o ninguna) en un hueco: la de antes vuelve al inventario. */
    equipar(g: Miembro, hueco: string, id: number): void {
      const actual = g[hueco as "arma"]; if (actual === id) return;
      if (id) this.cambiar(this.equipo, id, -1); if (actual) this.cambiar(this.equipo, actual, 1);
      g[hueco as "arma"] = id; const a = this.atributos(g); g.pv = Math.min(g.pv, a.pv); g.pm = Math.min(g.pm, a.pm); this.refrescar = true;
    }
    /** Atributos que tendría un miembro con otra pieza en un hueco (para comparar en el menú). */
    atributosCon(g: Miembro, hueco: string, id: number): Atributos { return this.atributos({ ...g, [hueco]: id }); }
    // ---- Un paso de simulación (1/60 s) ----
    tick(): void {
      this.t++;
      const pa = this.pantalla, acercar = (v: number, a: number, paso: number): number => Math.abs(v - a) <= paso + 1e-9 ? a : v < a ? v + paso : v - paso;
      pa.fundido = acercar(pa.fundido, pa.fundidoA, pa.fundidoPaso); pa.fuerza = acercar(pa.fuerza, pa.fuerzaA, pa.fuerzaPaso);
      pa.destello = Math.max(0, pa.destello - 0.05);
      if (this.temblor.quedan > 0) this.temblor.quedan--;
      if (this.temporizador.activo && this.temporizador.ticks > 0 && !this.ui.menu && !this.ui.combate) { this.temporizador.ticks--; if (this.temporizador.ticks % TICKS_POR_SEGUNDO === 0) this.refrescar = true; }
      if (this.paginasVivas) this.refrescar = true;
      const me = this.ui.mensaje;
      if (me) {
        // Letra a letra; las pausas del texto (\\. y \\|) paran un momento antes de la letra que las sigue.
        const pagina = this.paginas(me)[me.pagina] ?? [], total = letrasDe(pagina), v = num(comoObj(this.p.sistema.dialogo).velocidad, 40);
        if (me.visibles < total) {
          if (me.espera > 0) me.espera--;
          else if (v <= 0) me.visibles = total;
          else {
            const nuevo = Math.min(total, me.visibles + v / TICKS_POR_SEGUNDO);
            for (let k = Math.floor(me.visibles); k < nuevo; k++) { const pausa = k > me.pausado ? pausaAntesDe(pagina, k) : 0; if (pausa > 0) { me.visibles = k; me.espera = pausa; me.pausado = k; break; } }
            if (!me.espera) me.visibles = nuevo;
          }
        }
      }
      const k = this.cola.shift() ?? "";
      if (k) this.ui.aviso = "";
      const enVentana = k ? this.ventanas(k) : !!(this.ui.menu || this.ui.tienda || this.ui.combate);
      const co = this.ui.combate;
      if (co) { // El combate tiene su propio reloj; al terminar, el evento sigue por la rama de ganar, huir o perder.
        // Una página de tropa en curso avanza con el intérprete de siempre; mientras tanto, el combate espera.
        if (this.eventoDeCombate && !this.correr(this.eventoDeCombate)) this.eventoDeCombate = null;
        co.tick(); if (!co.terminado) return;
        this.ui.combate = null; this.eventoDeCombate = null; const it = this.soltar("combate");
        // Perder sin rama propia (o con «fin de la partida al perder») lleva a la pantalla de fin del juego.
        if (co.resultado === 2 && it && comoObj(it.destino).finAlPerder === true) { this.ui.finDeJuego = { indice: 0 }; this.principal = null; return; }
        if (it) it.pc = (comoObj(it.destino).destinos as number[])[Math.max(0, co.resultado)];
      }
      if (this.ui.menu || this.ui.tienda || this.ui.finDeJuego) return;
      if (this.principal && !this.correr(this.principal)) this.principal = null;
      // Procesos paralelos: eventos del mapa y eventos comunes.
      for (const m of this.eventos) if (this.vivo(m) && m.pagina?.disparador === "paralelo") { const id = `e${m.id}`; let it = this.paralelos.get(id); if (!it) { it = this.nuevo(m.pagina.comandos, m.id); this.paralelos.set(id, it); } if (!this.correr(it)) this.paralelos.delete(id); }
      for (const e of eventosComunesDe(this.p)) {
        const activo = e.disparador !== "ninguno" && (e.interruptor === 0 || this.interruptor(e.interruptor)), id = `c${e.id}`;
        if (e.disparador === "paralelo") { if (!activo) { this.paralelos.delete(id); continue; } let it = this.paralelos.get(id); if (!it) { it = this.nuevo(e.comandos, 0); this.paralelos.set(id, it); } if (!this.correr(it)) this.paralelos.delete(id); }
        else if (activo && !this.principal) this.principal = this.nuevo(e.comandos, 0);
      }
      if (this.refrescar) this.refrescarPaginas();
      if (!this.principal) { const auto = this.eventos.find(m => this.vivo(m) && m.pagina?.disparador === "automatico"); if (auto) this.iniciar(auto); }
      const libre = !this.principal && !this.ui.mensaje && !this.ui.elecciones && !this.ui.numero, j = this.jugador;
      if (libre && !enVentana && j.paso === 0 && !j.forzada) {
        if (k === "cancelar" || k === "menu") this.ui.menu = { pantalla: "raiz", indice: 0, actor: 0, elegido: 0, objetivo: 0, lista: 0 };
        else if (k === "ok") { const d = DELTA[j.dir], e = this.eventoEn(j.x + d[0], j.y + d[1], true) ?? this.eventoEn(j.x, j.y, false); if (e && e.pagina?.disparador === "accion") this.iniciar(e); }
        else { const dir = DELTA[k] ? k : this.mantener; if (DELTA[dir]) this.mover(j, dir); }
      }
      this.actualizarMovil(j, false);
      for (const m of this.eventos) this.actualizarMovil(m, !this.principal);
      if (this.refrescar) this.refrescarPaginas();
    }
    /** Los estados que persisten fuera del combate (veneno…) restan vida cada 20 pasos, sin llegar a dejar a nadie sin vida. */
    private estadosAlAndar(): void {
      let herido = false;
      for (const g of this.grupo) for (const e of g.estados ?? []) {
        const f = fichaDe(this.p, "estados", e.id), d = Math.round(this.atributos(g).pv * num(f?.danoPorTurno) / 100); if (d <= 0 || g.pv <= 1) continue;
        g.pv = Math.max(1, g.pv - Math.max(1, Math.round(d / 2))); herido = true;
      }
      if (herido) this.pantalla.destello = 0.5;
    }
    /** Avanza hasta `n` pasos, o hasta que el juego espere una pulsación (útil en pruebas). */
    avanzar(n: number): void { for (let i = 0; i < n; i++) this.tick(); }
    // ---- Guardar y cargar ----
    guardar(): EstadoGuardado { return clonar({ v: 2, mapa: this.mapa.id, x: this.jugador.x, y: this.jugador.y, dir: this.jugador.dir, interruptores: this.interruptores.map(v => v === true), variables: this.variables.map(v => num(v)), locales: this.locales, oro: this.oro, objetos: this.objetos, equipo: this.equipo, grupo: this.grupo, semilla: this.semilla, temporizador: this.temporizador, clima: this.clima, musica: this.musica, pasos: this.pasosDados }); }
    cargar(e: EstadoGuardado): boolean {
      if (!esObj(e) || !mapasDe(this.p).some(m => m.id === e.mapa)) return false;
      this.interruptores = (Array.isArray(e.interruptores) ? e.interruptores : []).map(v => v === true); this.variables = (Array.isArray(e.variables) ? e.variables : []).map(v => num(v)); this.locales = { ...comoObj(e.locales) } as Record<string, boolean>;
      this.oro = num(e.oro); this.objetos = { ...comoObj(e.objetos) } as Record<string, number>; this.equipo = { ...comoObj(e.equipo) } as Record<string, number>;
      this.grupo = (Array.isArray(e.grupo) ? e.grupo : []).filter(g => fichaDe(this.p, "actores", comoObj(g).actor)).map(g => ({ ...g })); this.semilla = num(e.semilla, 1) >>> 0;
      this.ui = { mensaje: null, finDeJuego: null, elecciones: null, numero: null, tienda: null, menu: null, combate: null, aviso: "" }; this.principal = null; this.eventoDeCombate = null; this.pantalla.fundido = this.pantalla.fundidoA = 0;
      const t = comoObj(e.temporizador), c = comoObj(e.clima), mu = comoObj(e.musica);
      this.temporizador = { activo: t.activo === true, ticks: num(t.ticks) }; this.clima = { tipo: cad(c.tipo, "ninguno"), fuerza: num(c.fuerza, 5) }; this.pasosDados = num(e.pasos); this.temblor.quedan = 0;
      this.cargarMapa(e.mapa, num(e.x), num(e.y), cad(e.dir, "abajo"));
      if (cad(mu.archivo)) { this.musica = { archivo: cad(mu.archivo), volumen: num(mu.volumen, 80) }; this.alAudio("musica", this.musica.archivo, this.musica.volumen); }
      return true;
    }
    /** Qué dibujar para un móvil: animación, fotograma y si va en espejo; o nada. */
    fotograma(m: Movil): { pj: Personaje; anim: Animacion; i: number; espejo: boolean } | null {
      if (m.grafico.tipo !== "personaje") return null;
      const pj = this.p.personajes.find(x => x.id === m.grafico.personaje); if (!pj || !pj.animaciones.length) return null;
      if (m.anim) {
        const a = animacionDeRol(pj, m.anim.mov) ?? pj.animaciones[0], ms = m.anim.t * 1000 / TICKS_POR_SEGUNDO, total = a.fotogramas.reduce((s, f) => s + f.ms, 0) || 1;
        let t = a.bucle ? ms % total : Math.min(ms, total - 1), i = 0; while (i < a.fotogramas.length - 1 && t >= a.fotogramas[i].ms) { t -= a.fotogramas[i].ms; i++; }
        return { pj, anim: a, i, espejo: m.lado !== pj.mira };
      }
      const andando = m.paso > 0 || m.andando > 0, f = fotogramaDePersonaje(pj, m.dir, andando, (andando ? m.andando : this.t) * 1000 / TICKS_POR_SEGUNDO);
      return f ? { pj, anim: f.anim, i: f.i, espejo: !f.vertical && m.lado !== pj.mira } : null;
    }
  }
}
