// Eventos: modelo de páginas y comandos, catálogo de comandos, condiciones y compilación a instrucciones.
// Los comandos se guardan en árbol (las ramas de «si», «elecciones», «bucle» y «combate» son listas dentro del comando).
// Para ejecutarlos, cada página se compila a una lista plana con saltos.
namespace Retablo {
  export interface Comando extends Obj { c: string }
  /** Condiciones de una página. `temporizador`: segundos que le quedan como mucho; `tecla`: ok, cancelar o una dirección, mientras esté pulsada. */
  export interface Condiciones extends Obj { interruptor1?: number; interruptor2?: number; variable?: number; valor?: number; local?: string; objeto?: number; actor?: number; temporizador?: number; tecla?: string }
  export interface Grafico extends Obj { tipo: "ninguno" | "personaje" | "tesela"; personaje?: string; hoja?: string; tesela?: number }
  export interface Pagina extends Obj {
    condiciones: Condiciones; grafico: Grafico; direccion: string;
    movimiento: { tipo: "fijo" | "aleatorio" | "acercarse" | "ruta"; ruta: string[]; velocidad: number } & Obj;
    prioridad: "debajo" | "igual" | "encima"; disparador: "accion" | "contacto_jugador" | "contacto_evento" | "automatico" | "paralelo";
    comandos: Comando[];
  }
  export interface EventoComun extends Obj { id: number; nombre: string; disparador: "ninguno" | "automatico" | "paralelo"; interruptor: number; comandos: Comando[] }
  export const DIRECCIONES = ["abajo", "izquierda", "derecha", "arriba"] as const;
  export const NOMBRES_DIRECCION: Record<string, string> = { abajo: "Abajo", izquierda: "Izquierda", derecha: "Derecha", arriba: "Arriba" };
  export const PASOS_RUTA: [string, string][] = [["abajo", "Mover abajo"], ["izquierda", "Mover a la izquierda"], ["derecha", "Mover a la derecha"], ["arriba", "Mover arriba"], ["adelante", "Un paso adelante"], ["azar", "Mover al azar"], ["hacia", "Hacia el jugador"], ["lejos", "Lejos del jugador"],
    ["mirar_abajo", "Mirar abajo"], ["mirar_izquierda", "Mirar a la izquierda"], ["mirar_derecha", "Mirar a la derecha"], ["mirar_arriba", "Mirar arriba"], ["esperar", "Esperar un momento"],
    ["velocidad:1", "Velocidad 1 (muy lenta)"], ["velocidad:2", "Velocidad 2"], ["velocidad:3", "Velocidad 3 (normal)"], ["velocidad:4", "Velocidad 4"], ["velocidad:5", "Velocidad 5"], ["velocidad:6", "Velocidad 6 (muy rápida)"], ["grafico:", "Quitar el gráfico"]];
  /** Nombre de un paso de ruta, también de los que cambian el gráfico («grafico:personaje» o «tesela:hoja#n»). */
  export const nombreDePaso = (p: Proyecto, paso: string): string => {
    const fijo = PASOS_RUTA.find(x => x[0] === paso); if (fijo) return tr(fijo[1]);
    if (paso.startsWith("grafico:")) return `${tr("Gráfico:")} ${p.personajes.find(x => x.id === paso.slice(8))?.nombre ?? paso.slice(8)}`;
    if (paso.startsWith("tesela:")) return `${tr("Gráfico:")} ${tr("tesela")} ${paso.split("#")[1] ?? ""}`;
    return paso;
  };
  export const TECLAS_DE_CONDICION: [string, string][] = [["ok", "Aceptar"], ["cancelar", "Cancelar"], ["arriba", "Arriba"], ["abajo", "Abajo"], ["izquierda", "Izquierda"], ["derecha", "Derecha"]];
  export const DISPARADORES: [string, string][] = [["accion", "Botón de acción"], ["contacto_jugador", "Contacto del jugador"], ["contacto_evento", "Contacto del evento"], ["automatico", "Automático"], ["paralelo", "Proceso paralelo"]];

  export const crearPagina = (): Pagina => ({ condiciones: {}, grafico: { tipo: "ninguno" }, direccion: "abajo", movimiento: { tipo: "fijo", ruta: [], velocidad: 3 }, prioridad: "igual", disparador: "accion", comandos: [] });
  /** Catálogo: grupo, nombre y valores iniciales de cada comando. */
  export const COMANDOS: Record<string, { grupo: string; nombre: string; base: () => Obj }> = {
    texto: { grupo: "Mensajes", nombre: "Mostrar texto", base: () => ({ retrato: "", nombre: "", texto: "" }) },
    elecciones: { grupo: "Mensajes", nombre: "Mostrar elecciones", base: () => ({ opciones: [{ texto: "Sí", comandos: [] }, { texto: "No", comandos: [] }], cancelar: 1 }) },
    numero: { grupo: "Mensajes", nombre: "Pedir un número", base: () => ({ variable: 1, cifras: 3 }) },
    comentario: { grupo: "Mensajes", nombre: "Comentario", base: () => ({ texto: "" }) },
    si: { grupo: "Flujo", nombre: "Rama condicional", base: () => ({ cond: { tipo: "interruptor", id: 1, valor: true }, entonces: [], sino: null }) },
    bucle: { grupo: "Flujo", nombre: "Bucle", base: () => ({ comandos: [] }) },
    salir_bucle: { grupo: "Flujo", nombre: "Salir del bucle", base: () => ({}) },
    etiqueta: { grupo: "Flujo", nombre: "Etiqueta", base: () => ({ nombre: "a" }) },
    saltar: { grupo: "Flujo", nombre: "Saltar a etiqueta", base: () => ({ nombre: "a" }) },
    evento_comun: { grupo: "Flujo", nombre: "Llamar a un evento común", base: () => ({ id: 1 }) },
    esperar: { grupo: "Flujo", nombre: "Esperar", base: () => ({ fotogramas: 30 }) },
    borrar_evento: { grupo: "Flujo", nombre: "Borrar este evento hasta salir del mapa", base: () => ({}) },
    interruptor: { grupo: "Estado", nombre: "Cambiar interruptor", base: () => ({ id: 1, valor: true }) },
    variable: { grupo: "Estado", nombre: "Cambiar variable", base: () => ({ id: 1, op: "=", operando: { tipo: "numero", valor: 0 } }) },
    local: { grupo: "Estado", nombre: "Cambiar interruptor local", base: () => ({ letra: "A", valor: true }) },
    oro: { grupo: "Grupo y objetos", nombre: "Cambiar oro", base: () => ({ cantidad: 10 }) },
    objeto: { grupo: "Grupo y objetos", nombre: "Cambiar objetos", base: () => ({ id: 1, cantidad: 1 }) },
    equipo: { grupo: "Grupo y objetos", nombre: "Cambiar armas y armaduras", base: () => ({ id: 1, cantidad: 1 }) },
    grupo: { grupo: "Grupo y objetos", nombre: "Cambiar el grupo", base: () => ({ actor: 1, accion: "anadir" }) },
    experiencia: { grupo: "Grupo y objetos", nombre: "Cambiar experiencia", base: () => ({ actor: 0, cantidad: 10 }) },
    nivel: { grupo: "Grupo y objetos", nombre: "Cambiar nivel", base: () => ({ actor: 0, cantidad: 1 }) },
    teletransporte: { grupo: "Mapa", nombre: "Teletransporte", base: () => ({ mapa: "", x: 0, y: 0, direccion: "", fundido: true }) },
    ruta: { grupo: "Mapa", nombre: "Ruta de movimiento", base: () => ({ objetivo: "jugador", pasos: [], esperar: true }) },
    animacion: { grupo: "Mapa", nombre: "Mostrar animación del personaje", base: () => ({ objetivo: "jugador", movimiento: "ataque", esperar: true }) },
    tinte: { grupo: "Pantalla", nombre: "Tinte de pantalla", base: () => ({ color: "#1d1f30", fuerza: 0.5, fotogramas: 30 }) },
    fundido: { grupo: "Pantalla", nombre: "Fundido de pantalla", base: () => ({ tipo: "salir", fotogramas: 30 }) },
    temblor: { grupo: "Pantalla", nombre: "Temblor de pantalla", base: () => ({ fuerza: 5, velocidad: 5, fotogramas: 30, esperar: true }) },
    clima: { grupo: "Pantalla", nombre: "Clima", base: () => ({ tipo: "lluvia", fuerza: 5 }) },
    mostrar_imagen: { grupo: "Pantalla", nombre: "Mostrar imagen", base: () => ({ n: 1, imagen: "", x: 0, y: 0, origen: "esquina", opacidad: 100, escala: 100 }) },
    borrar_imagen: { grupo: "Pantalla", nombre: "Borrar imagen", base: () => ({ n: 1 }) },
    temporizador: { grupo: "Flujo", nombre: "Temporizador", base: () => ({ accion: "iniciar", segundos: 60 }) },
    recuperar: { grupo: "Grupo y objetos", nombre: "Recuperar del todo", base: () => ({ actor: 0 }) },
    sonido: { grupo: "Sonido", nombre: "Reproducir sonido", base: () => ({ archivo: "" }) },
    musica: { grupo: "Sonido", nombre: "Reproducir música", base: () => ({ archivo: "", volumen: 80 }) },
    tienda: { grupo: "Escenas", nombre: "Abrir tienda", base: () => ({ articulos: [] }) },
    combate: { grupo: "Escenas", nombre: "Iniciar combate", base: () => ({ grupo: 1, huir: true, finAlPerder: false, ganar: [], perder: [], escapar: [] }) },
    // En combate (páginas de evento de tropa). «Cambiar estado» y «Cambiar vida» valen también fuera, para el grupo.
    estado: { grupo: "Combate", nombre: "Cambiar estado", base: () => ({ objetivo: "actor", actor: 0, enemigo: 0, accion: "poner", id: 1 }) },
    vida: { grupo: "Combate", nombre: "Cambiar vida", base: () => ({ objetivo: "enemigo", actor: 0, enemigo: 0, cantidad: -20, morir: false }) },
    invocar: { grupo: "Combate", nombre: "Invocar enemigo", base: () => ({ enemigo: 1 }) },
    fin_combate: { grupo: "Combate", nombre: "Terminar el combate", base: () => ({ resultado: "huir" }) }
  };
  /** Comandos que solo tienen sentido en el mapa: en una página de tropa no se ofrecen y, si llegan, se saltan. */
  export const SOLO_MAPA = new Set(["teletransporte", "ruta", "animacion", "tienda", "combate", "borrar_evento", "local"]);
  /** Comandos que solo tienen sentido en combate: fuera de él se saltan. */
  export const SOLO_COMBATE = new Set(["invocar", "fin_combate"]);

  // ---- Páginas de evento de tropa (grupos de enemigos) ----
  /**
   * Página de evento de un grupo de enemigos, como en RPG Maker: se ejecuta a mitad de combate cuando se cumplen a la vez todas sus condiciones
   * activas (turno `turnoA + turnoB × n`, final del turno, vida de un enemigo o de un actor por debajo de un %, interruptor). `alcance` dice cuántas
   * veces: una por combate, una por turno o cada vez que se comprueba (al empezar, al empezar cada turno, tras cada acción y al final del turno).
   */
  export interface PaginaDeTropa extends Obj { turno: boolean; turnoA: number; turnoB: number; alFinal: boolean; enemigo: number; vidaEnemigo: number; actor: number; vidaActor: number; interruptor: number; alcance: "combate" | "turno" | "momento"; comandos: Comando[] }
  export const ALCANCES_TROPA: [string, string][] = [["combate", "Una vez por combate"], ["turno", "Una vez por turno"], ["momento", "Cada vez que se cumpla"]];
  export const crearPaginaDeTropa = (): PaginaDeTropa => ({ turno: true, turnoA: 1, turnoB: 0, alFinal: false, enemigo: 0, vidaEnemigo: 50, actor: 0, vidaActor: 50, interruptor: 0, alcance: "combate", comandos: [] });
  export const normalizarPaginaDeTropa = (v: unknown): PaginaDeTropa => {
    const p = comoObj(v) as PaginaDeTropa, b = crearPaginaDeTropa(), entero = (x: unknown, d: number, min: number, max: number): number => limitar(Math.round(num(x, d)), min, max);
    p.turno = bool(p.turno, false); p.turnoA = entero(p.turnoA, 1, 0, 9999); p.turnoB = entero(p.turnoB, 0, 0, 9999); p.alFinal = bool(p.alFinal, false);
    p.enemigo = entero(p.enemigo, 0, 0, 64); p.vidaEnemigo = entero(p.vidaEnemigo, b.vidaEnemigo, 0, 100); p.actor = entero(p.actor, 0, 0, 99999); p.vidaActor = entero(p.vidaActor, b.vidaActor, 0, 100); p.interruptor = entero(p.interruptor, 0, 0, 99999);
    p.alcance = p.alcance === "turno" || p.alcance === "momento" ? p.alcance : "combate"; p.comandos = normalizarComandos(p.comandos);
    return p;
  };
  /** Las páginas de evento de un grupo de enemigos (lista vacía si no tiene). */
  export const paginasDeTropa = (g: Obj | undefined): PaginaDeTropa[] => Array.isArray(g?.paginas) ? (g?.paginas as unknown[]).filter(esObj) as PaginaDeTropa[] : [];
  export const crearComando = (c: string): Comando => ({ c, ...clonar(COMANDOS[c]?.base() ?? {}) });
  /** Listas de comandos que cuelgan de un comando, con el rótulo de cada rama. */
  export const ramasDe = (cmd: Comando): { clave: (string | number)[]; rotulo: string; lista: Comando[] }[] => {
    const r: { clave: (string | number)[]; rotulo: string; lista: Comando[] }[] = [], l = (v: unknown): Comando[] | null => Array.isArray(v) ? v as Comando[] : null;
    if (cmd.c === "si") { const e = l(cmd.entonces), s = l(cmd.sino); if (e) r.push({ clave: ["entonces"], rotulo: "", lista: e }); if (s) r.push({ clave: ["sino"], rotulo: tr("Si no"), lista: s }); }
    else if (cmd.c === "elecciones") (l(cmd.opciones) ?? []).forEach((o, i) => { const cs = l(comoObj(o).comandos); if (cs) r.push({ clave: ["opciones", i, "comandos"], rotulo: `${tr("Cuando")} «${cad(comoObj(o).texto)}»`, lista: cs }); });
    else if (cmd.c === "bucle") { const cs = l(cmd.comandos); if (cs) r.push({ clave: ["comandos"], rotulo: "", lista: cs }); }
    else if (cmd.c === "combate") for (const [k, t] of [["ganar", "Si gana"], ["escapar", "Si huye"], ["perder", "Si pierde"]]) { const cs = l(cmd[k]); if (cs) r.push({ clave: [k], rotulo: tr(t), lista: cs }); }
    return r;
  };

  // ---- Normalización ----
  const normalizarComandos = (v: unknown): Comando[] => (Array.isArray(v) ? v : []).filter(esObj).filter(c => typeof c.c === "string").map(c => {
    const cmd = c as Comando, base = COMANDOS[cmd.c]?.base() ?? {};
    for (const [k, d] of Object.entries(base)) if (cmd[k] === undefined) cmd[k] = clonar(d);
    if (cmd.c === "si") { cmd.entonces = normalizarComandos(cmd.entonces); cmd.sino = Array.isArray(cmd.sino) ? normalizarComandos(cmd.sino) : null; cmd.cond = comoObj(cmd.cond); }
    else if (cmd.c === "elecciones") cmd.opciones = (Array.isArray(cmd.opciones) ? cmd.opciones : []).filter(esObj).map(o => { o.texto = cad(o.texto); o.comandos = normalizarComandos(o.comandos); return o; });
    else if (cmd.c === "bucle") cmd.comandos = normalizarComandos(cmd.comandos);
    else if (cmd.c === "combate") for (const k of ["ganar", "perder", "escapar"]) cmd[k] = normalizarComandos(cmd[k]);
    return cmd;
  });
  export const normalizarPagina = (v: unknown): Pagina => {
    const p = comoObj(v) as Pagina, b = crearPagina();
    p.condiciones = comoObj(p.condiciones) as Condiciones; p.grafico = { ...b.grafico, ...comoObj(p.grafico) } as Grafico;
    p.direccion = (DIRECCIONES as readonly string[]).includes(cad(p.direccion)) ? p.direccion : "abajo";
    const mv = comoObj(p.movimiento); p.movimiento = { ...mv, tipo: ["aleatorio", "acercarse", "ruta"].includes(cad(mv.tipo)) ? mv.tipo as "ruta" : "fijo", ruta: (Array.isArray(mv.ruta) ? mv.ruta : []).filter(x => typeof x === "string") as string[], velocidad: limitar(Math.round(num(mv.velocidad, 3)), 1, 6) };
    p.prioridad = p.prioridad === "debajo" || p.prioridad === "encima" ? p.prioridad : "igual";
    p.disparador = DISPARADORES.some(d => d[0] === p.disparador) ? p.disparador : "accion";
    p.comandos = normalizarComandos(p.comandos);
    return p;
  };
  /** Completa eventos de mapa, eventos comunes, nombres de interruptores y variables, y el estilo del diálogo. */
  export const normalizarEventos = (p: Proyecto): void => {
    for (const m of mapasDe(p)) for (const e of m.eventos) e.paginas = (e.paginas as unknown[]).filter(esObj).map(normalizarPagina) as unknown as Obj[];
    // Páginas de evento de los grupos de enemigos (solo si las tienen: un proyecto antiguo no cambia).
    for (const g of (Array.isArray(p.datos?.grupos) ? p.datos.grupos : []) as Obj[]) if (esObj(g) && Array.isArray(g.paginas)) g.paginas = (g.paginas as unknown[]).filter(esObj).map(normalizarPaginaDeTropa);
    const usados = new Set<number>();
    p.eventosComunes = p.eventosComunes.filter(esObj).map(v => {
      const e = v as EventoComun; let id = Math.round(num(e.id)); if (id < 1 || usados.has(id)) { id = 1; while (usados.has(id)) id++; } usados.add(id);
      e.id = id; e.nombre = cad(e.nombre, `Evento común ${id}`); e.disparador = e.disparador === "automatico" || e.disparador === "paralelo" ? e.disparador : "ninguno"; e.interruptor = Math.max(0, Math.round(num(e.interruptor))); e.comandos = normalizarComandos(e.comandos);
      return e;
    });
    p.interruptores = p.interruptores.map(x => cad(x)); p.variables = p.variables.map(x => cad(x));
    p.sistema.dialogo = { ...ESTILO_DIALOGO, ...comoObj(p.sistema.dialogo) };
    p.audio = comoObj(p.audio); p.imagenes = comoObj(p.imagenes);
  };
  export const NOMBRES_CLIMA: Record<string, string> = { ninguno: "Despejado", lluvia: "Lluvia", nieve: "Nieve", tormenta: "Tormenta" };
  export const ESTILO_DIALOGO = { fondo: "#1d1f30", borde: "#f4f6f8", texto: "#f4f6f8", opacidad: 0.92, fuente: "pixel", tamano: 11, velocidad: 40, posicion: "abajo", retrato: "izquierda" };
  export const eventosComunesDe = (p: Proyecto): EventoComun[] => p.eventosComunes as EventoComun[];
  export const paginasDe = (e: EventoMapa): Pagina[] => e.paginas as unknown as Pagina[];
  export const nombreDeInterruptor = (p: Proyecto, id: number): string => `${String(id).padStart(3, "0")}${p.interruptores[id - 1] ? ` ${p.interruptores[id - 1]}` : ""}`;
  export const nombreDeVariable = (p: Proyecto, id: number): string => `${String(id).padStart(3, "0")}${p.variables[id - 1] ? ` ${p.variables[id - 1]}` : ""}`;

  // ---- Texto de cada comando en la lista del editor ----
  const OPS: Record<string, string> = { "=": "=", "+": "+=", "-": "-=", "*": "*=", "/": "/=", "%": "%=" };
  export const describirCondicion = (p: Proyecto, v: unknown): string => {
    const c = comoObj(v), n = (l: ListaDatos): string => fichaDe(p, l, c.id)?.nombre ?? "?";
    switch (c.tipo) {
      case "variable": return `${tr("Variable")} ${nombreDeVariable(p, num(c.id, 1))} ${cad(c.op, "==")} ${num(c.valor)}`;
      case "local": return `${tr("Interruptor local")} ${cad(c.letra, "A")} = ${tr(c.valor === false ? "NO" : "SÍ")}`;
      case "objeto": return `${tr("Tiene el objeto")} ${n("objetos")}`;
      case "actor": return `${n("actores")} ${tr("está en el grupo")}`;
      case "oro": return `${tr("Oro")} ${cad(c.op, ">=")} ${num(c.valor)}`;
      case "temporizador": return `${tr("Temporizador")} ${cad(c.op, "<=")} ${num(c.valor)} s`;
      case "tecla": return `${tr("Tecla pulsada:")} ${tr(TECLAS_DE_CONDICION.find(t => t[0] === c.tecla)?.[1] ?? cad(c.tecla))}`;
      default: return `${tr("Interruptor")} ${nombreDeInterruptor(p, num(c.id, 1))} = ${tr(c.valor === false ? "NO" : "SÍ")}`;
    }
  };
  export const describirComando = (p: Proyecto, cmd: Comando): string => {
    const nombre = tr(COMANDOS[cmd.c]?.nombre ?? cmd.c), ficha = (l: ListaDatos, id: unknown): string => fichaDe(p, l, id)?.nombre ?? "?", signo = (n: number): string => `${n >= 0 ? "+" : ""}${n}`;
    const quien = (v: unknown): string => v === "jugador" ? tr("Jugador") : v === "este" ? tr("Este evento") : `${tr("Evento")} ${String(v)}`;
    switch (cmd.c) {
      case "texto": return `${cmd.nombre ? `${cad(cmd.nombre)}: ` : ""}${cad(cmd.texto).replace(/\n/g, " ⏎ ")}` || nombre;
      case "elecciones": return `${nombre}: ${(cmd.opciones as Obj[]).map(o => cad(o.texto)).join(" / ")}`;
      case "numero": return `${nombre} → ${nombreDeVariable(p, num(cmd.variable, 1))}`;
      case "comentario": return `// ${cad(cmd.texto)}`;
      case "si": return `${tr("Si")} ${describirCondicion(p, cmd.cond)}`;
      case "etiqueta": case "saltar": return `${nombre}: ${cad(cmd.nombre)}`;
      case "evento_comun": return `${nombre}: ${eventosComunesDe(p).find(e => e.id === cmd.id)?.nombre ?? "?"}`;
      case "esperar": return `${nombre}: ${num(cmd.fotogramas)} ${tr("fotogramas")}`;
      case "interruptor": return `${tr("Interruptor")} ${nombreDeInterruptor(p, num(cmd.id, 1))} = ${tr(cmd.valor === "alternar" ? "alternar" : cmd.valor === false ? "NO" : "SÍ")}`;
      case "variable": { const o = comoObj(cmd.operando); return `${tr("Variable")} ${nombreDeVariable(p, num(cmd.id, 1))} ${OPS[cad(cmd.op, "=")] ?? "="} ${o.tipo === "variable" ? `${tr("variable")} ${nombreDeVariable(p, num(o.id, 1))}` : o.tipo === "azar" ? `${tr("al azar")} ${num(o.min)}…${num(o.max)}` : o.tipo === "oro" ? tr("oro") : o.tipo === "objeto" ? `${tr("cantidad de")} ${ficha("objetos", o.id)}` : num(o.valor)}`; }
      case "local": return `${tr("Interruptor local")} ${cad(cmd.letra, "A")} = ${tr(cmd.valor === false ? "NO" : "SÍ")}`;
      case "oro": return `${tr("Oro")} ${signo(num(cmd.cantidad))}`;
      case "objeto": return `${ficha("objetos", cmd.id)} ${signo(num(cmd.cantidad))}`;
      case "equipo": return `${ficha("equipo", cmd.id)} ${signo(num(cmd.cantidad))}`;
      case "grupo": return `${tr(cmd.accion === "quitar" ? "Sale del grupo" : "Entra en el grupo")}: ${ficha("actores", cmd.actor)}`;
      case "experiencia": case "nivel": return `${nombre}: ${cmd.actor ? ficha("actores", cmd.actor) : tr("todo el grupo")} ${signo(num(cmd.cantidad))}`;
      case "teletransporte": return `${nombre}: ${mapasDe(p).find(m => m.id === cmd.mapa)?.nombre ?? "?"} (${num(cmd.x)}, ${num(cmd.y)})`;
      case "ruta": return `${nombre}: ${quien(cmd.objetivo)} · ${(cmd.pasos as string[]).length} ${tr("pasos")}`;
      case "animacion": return `${nombre}: ${quien(cmd.objetivo)} · ${tr(NOMBRES_MOVIMIENTO[cad(cmd.movimiento)] ?? cad(cmd.movimiento))}`;
      case "tinte": return `${nombre}: ${cad(cmd.color)} ${Math.round(num(cmd.fuerza) * 100)} %`;
      case "fundido": return `${nombre}: ${tr(cmd.tipo === "entrar" ? "volver a mostrar" : "a negro")}`;
      case "sonido": case "musica": return `${nombre}: ${cad(comoObj(comoObj(p.audio)[cad(cmd.archivo)]).nombre) || tr(cmd.c === "musica" ? "(parar)" : "(ninguno)")}`;
      case "tienda": return `${nombre}: ${(cmd.articulos as Obj[]).length} ${tr("artículos")}`;
      case "combate": return `${nombre}: ${ficha("grupos", cmd.grupo)}${cmd.finAlPerder === true ? ` · ${tr("fin al perder")}` : ""}`;
      case "temblor": return `${nombre}: ${num(cmd.fuerza)} · ${num(cmd.fotogramas)} ${tr("fotogramas")}`;
      case "clima": return `${nombre}: ${tr(NOMBRES_CLIMA[cad(cmd.tipo)] ?? cad(cmd.tipo))}${cmd.tipo !== "ninguno" ? ` ${num(cmd.fuerza)}` : ""}`;
      case "mostrar_imagen": return `${nombre} ${num(cmd.n)}: ${cad(comoObj(comoObj(p.imagenes)[cad(cmd.imagen)]).nombre) || tr("(ninguna)")} (${num(cmd.x)}, ${num(cmd.y)})`;
      case "borrar_imagen": return `${nombre} ${num(cmd.n) || tr("todas")}`;
      case "temporizador": return cmd.accion === "parar" ? `${nombre}: ${tr("parar")}` : `${nombre}: ${num(cmd.segundos)} s`;
      case "recuperar": return `${nombre}: ${cmd.actor ? ficha("actores", cmd.actor) : tr("todo el grupo")}`;
      case "estado": case "vida": {
        const quien2 = cmd.objetivo === "enemigo" ? (num(cmd.enemigo) ? `${tr("Enemigo")} ${num(cmd.enemigo)}` : tr("todos los enemigos")) : cmd.actor ? ficha("actores", cmd.actor) : tr("todo el grupo");
        return cmd.c === "estado" ? `${nombre}: ${quien2} ${cmd.accion === "quitar" ? "−" : "+"} ${ficha("estados", cmd.id)}` : `${nombre}: ${quien2} ${signo(num(cmd.cantidad))}${cmd.morir === true ? ` · ${tr("puede caer")}` : ""}`;
      }
      case "invocar": return `${nombre}: ${ficha("enemigos", cmd.enemigo)}`;
      case "fin_combate": return `${nombre}: ${tr(cmd.resultado === "ganar" ? "victoria" : cmd.resultado === "perder" ? "derrota" : "huida")}`;
      default: return nombre;
    }
  };

  // ---- Compilación ----
  export interface Instruccion extends Obj { c: string; a?: number; destinos?: number[] }
  /** Convierte el árbol de comandos en una lista plana con saltos (campo `a`). */
  export const compilar = (comandos: Comando[]): Instruccion[] => {
    const out: Instruccion[] = [], etiquetas = new Map<string, number>(), saltos: Instruccion[] = [], bucles: Instruccion[][] = [];
    const emitir = (lista: Comando[]): void => {
      for (const cmd of lista) {
        if (cmd.c === "comentario") continue;
        if (cmd.c === "si") {
          const cond: Instruccion = { c: "_si_no", cond: cmd.cond }; out.push(cond); emitir(cmd.entonces as Comando[]);
          if (Array.isArray(cmd.sino)) { const fin: Instruccion = { c: "_ir" }; out.push(fin); cond.a = out.length; emitir(cmd.sino as Comando[]); fin.a = out.length; } else cond.a = out.length;
        } else if (cmd.c === "elecciones") {
          const ops = cmd.opciones as Obj[], el: Instruccion = { c: "elecciones", textos: ops.map(o => cad(o.texto)), cancelar: num(cmd.cancelar, -1), destinos: [] }, fines: Instruccion[] = []; out.push(el);
          for (const o of ops) { (el.destinos as number[]).push(out.length); emitir(o.comandos as Comando[]); const f: Instruccion = { c: "_ir" }; out.push(f); fines.push(f); }
          for (const f of fines) f.a = out.length;
        } else if (cmd.c === "bucle") {
          const inicio = out.length, salidas: Instruccion[] = []; bucles.push(salidas); emitir(cmd.comandos as Comando[]); out.push({ c: "_ir", a: inicio, vuelta: true }); bucles.pop();
          for (const s of salidas) s.a = out.length;
        } else if (cmd.c === "salir_bucle") { const s: Instruccion = { c: "_ir" }; out.push(s); const b = bucles[bucles.length - 1]; if (b) b.push(s); else s.a = -1; }
        else if (cmd.c === "etiqueta") etiquetas.set(cad(cmd.nombre), out.length);
        else if (cmd.c === "saltar") { const s: Instruccion = { c: "_ir", nombre: cmd.nombre }; out.push(s); saltos.push(s); }
        else if (cmd.c === "combate") {
          const co: Instruccion = { c: "combate", grupo: cmd.grupo, huir: cmd.huir, finAlPerder: cmd.finAlPerder === true, destinos: [] }, fines: Instruccion[] = []; out.push(co);
          for (const k of ["ganar", "escapar", "perder"]) { (co.destinos as number[]).push(out.length); emitir(cmd[k] as Comando[]); const f: Instruccion = { c: "_ir" }; out.push(f); fines.push(f); }
          for (const f of fines) f.a = out.length;
        } else out.push(cmd as Instruccion);
      }
    };
    emitir(comandos);
    // Un salto a una etiqueta que no existe termina la lista; salir de un bucle sin bucle, también.
    for (const s of saltos) s.a = etiquetas.get(cad(s.nombre)) ?? out.length;
    for (const s of out) if (s.c === "_ir" && s.a === -1) s.a = out.length;
    return out;
  };
  /** Recorre todos los comandos de una lista, entrando en sus ramas. */
  export const recorrerComandos = (lista: Comando[], f: (c: Comando) => void): void => { for (const c of lista) { f(c); for (const r of ramasDe(c)) recorrerComandos(r.lista, f); } };
  /** Lo que se puede borrar y los eventos pueden citar. */
  export type Citado = { tipo: "ficha"; lista: ListaDatos; id: number } | { tipo: "mapa"; id: string } | { tipo: "audio"; id: string } | { tipo: "imagen"; id: string } | { tipo: "personaje"; id: string } | { tipo: "hoja"; id: string };
  /**
   * Eventos (de los mapas y comunes) que citan algo: una ficha, un mapa, un sonido, una imagen, un personaje o una hoja.
   * Mira las condiciones de las páginas, sus gráficos y rutas, y todos los comandos con sus ramas. Devuelve un texto por sitio.
   */
  export const usosEnEventos = (p: Proyecto, q: Citado): string[] => {
    const r: string[] = [], ficha = (l: ListaDatos, id: unknown): boolean => q.tipo === "ficha" && q.lista === l && num(id) === q.id;
    const enComando = (c: Comando): boolean => {
      switch (c.c) {
        case "objeto": return ficha("objetos", c.id);
        case "equipo": return ficha("equipo", c.id);
        case "grupo": case "experiencia": case "nivel": case "recuperar": case "vida": return ficha("actores", c.actor);
        case "estado": return ficha("estados", c.id) || ficha("actores", c.actor);
        case "invocar": return ficha("enemigos", c.enemigo);
        case "combate": return ficha("grupos", c.grupo);
        case "tienda": return (Array.isArray(c.articulos) ? c.articulos as Obj[] : []).some(a => ficha(a.lista === "equipo" ? "equipo" : "objetos", a.id));
        case "si": { const co = comoObj(c.cond); return (co.tipo === "objeto" && ficha("objetos", co.id)) || (co.tipo === "actor" && ficha("actores", co.id)); }
        case "variable": { const op = comoObj(c.operando); return op.tipo === "objeto" && ficha("objetos", op.id); }
        case "teletransporte": return q.tipo === "mapa" && c.mapa === q.id;
        case "sonido": case "musica": return q.tipo === "audio" && c.archivo === q.id;
        case "mostrar_imagen": return q.tipo === "imagen" && c.imagen === q.id;
        case "texto": return q.tipo === "personaje" && c.retrato === q.id;
        case "ruta": return q.tipo === "personaje" && (Array.isArray(c.pasos) ? c.pasos as string[] : []).includes(`grafico:${q.id}`);
        default: return false;
      }
    };
    const enLista = (cmds: Comando[]): number => { let n = 0; recorrerComandos(cmds, c => { if (enComando(c)) n++; }); return n; };
    for (const m of mapasDe(p)) for (const e of m.eventos) paginasDe(e).forEach((pg, i) => {
      const donde = `${m.nombre} · ${e.nombre} · ${tr("página")} ${i + 1}`, co = pg.condiciones, gr = pg.grafico;
      if (ficha("objetos", co.objeto) || ficha("actores", co.actor)) r.push(`${donde} (${tr("condición")})`);
      if ((q.tipo === "personaje" && gr.tipo === "personaje" && gr.personaje === q.id) || (q.tipo === "hoja" && gr.tipo === "tesela" && gr.hoja === q.id) || (q.tipo === "personaje" && pg.movimiento.ruta.includes(`grafico:${q.id}`))) r.push(`${donde} (${tr("gráfico")})`);
      const n = enLista(pg.comandos); if (n) r.push(`${donde} (${n} ${tr(n === 1 ? "comando" : "comandos")})`);
    });
    for (const e of eventosComunesDe(p)) { const n = enLista(e.comandos); if (n) r.push(`${tr("Evento común")} ${e.nombre} (${n} ${tr(n === 1 ? "comando" : "comandos")})`); }
    // Páginas de evento de los grupos de enemigos: sus condiciones y sus comandos.
    for (const g of p.datos.grupos as Ficha[]) paginasDeTropa(g).forEach((pg, i) => {
      const donde = `${tr("grupos")}: ${g.nombre} · ${tr("página")} ${i + 1}`;
      if (ficha("actores", pg.actor) && pg.actor) r.push(`${donde} (${tr("condición")})`);
      const n = enLista(pg.comandos); if (n) r.push(`${donde} (${n} ${tr(n === 1 ? "comando" : "comandos")})`);
    });
    if (q.tipo === "audio") {
      for (const [k, v] of Object.entries(comoObj(p.sistema.combate))) if (v === q.id) r.push(`${tr("Combate")}: ${tr(NOMBRES_SONIDO_DE_COMBATE[k] ?? k)}`);
      for (const g of p.datos.grupos as Ficha[]) if (g.musica === q.id) r.push(`${tr("grupos")}: ${g.nombre}`);
    }
    return r;
  };
  /** Resumen de las condiciones de una página de tropa, para la lista de páginas. */
  export const describirPaginaDeTropa = (p: Proyecto, g: Obj, pg: PaginaDeTropa): string => {
    const partes: string[] = [], miembros = Array.isArray(g.miembros) ? g.miembros as Obj[] : [];
    if (pg.turno) partes.push(`${tr("Turno")} ${pg.turnoA}${pg.turnoB ? ` + ${pg.turnoB} × n` : ""}`);
    if (pg.alFinal) partes.push(tr("al final del turno"));
    if (pg.enemigo) partes.push(`${fichaDe(p, "enemigos", miembros[pg.enemigo - 1]?.enemigo)?.nombre ?? `${tr("Enemigo")} ${pg.enemigo}`} ≤ ${pg.vidaEnemigo} %`);
    if (pg.actor) partes.push(`${fichaDe(p, "actores", pg.actor)?.nombre ?? "?"} ≤ ${pg.vidaActor} %`);
    if (pg.interruptor) partes.push(`${tr("Interruptor")} ${nombreDeInterruptor(p, pg.interruptor)}`);
    return `${partes.length ? partes.join(" · ") : tr("(nunca: sin condiciones)")} — ${tr(ALCANCES_TROPA.find(a => a[0] === pg.alcance)?.[1] ?? "")} · ${pg.comandos.length} ${tr(pg.comandos.length === 1 ? "comando" : "comandos")}`;
  };
  /** Sonidos que se pueden configurar para el combate (en `sistema.combate`). */
  export const NOMBRES_SONIDO_DE_COMBATE: Record<string, string> = { musica: "Música de combate", golpe: "Golpe", curar: "Cura", victoria: "Victoria", derrota: "Derrota", huida: "Huida" };
}

