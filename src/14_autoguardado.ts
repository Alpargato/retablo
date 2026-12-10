// Autoguardado en el navegador (IndexedDB) y lista de proyectos recientes de la pantalla de bienvenida.
// Es una red de seguridad: el archivo de verdad sigue siendo el que se guarda con «Guardar».
// Cada proyecto ocupa una entrada por su identificador (`proyecto.id`), no por su nombre: dos proyectos con el mismo nombre no se pisan.
namespace Retablo {
  interface Reciente { id: string; nombre: string; fecha: number; texto: string }
  const BASE = "retablo", ALMACEN = "recientes", MAXIMO = 8;
  const abrirBase = (): Promise<IDBDatabase> => new Promise((ok, mal) => {
    if (typeof indexedDB === "undefined") { mal(new Error("sin IndexedDB")); return; }
    const p = indexedDB.open(BASE, 1);
    p.onupgradeneeded = () => { p.result.createObjectStore(ALMACEN, { keyPath: "id" }); };
    p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error ?? new Error("IndexedDB"));
  });
  const operar = async <T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const base = await abrirBase();
    try { return await new Promise<T>((ok, mal) => { const r = f(base.transaction(ALMACEN, modo).objectStore(ALMACEN)); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error ?? new Error("IndexedDB")); }); }
    finally { base.close(); }
  };
  export const listarRecientes = async (): Promise<Reciente[]> => { try { return (await operar<Reciente[]>("readonly", s => s.getAll())).sort((a, b) => b.fecha - a.fecha); } catch { return []; } };
  let ultimaRevision = -1;
  /** Guarda una copia del proyecto abierto en el navegador. Devuelve si se guardó. */
  export const autoguardar = async (forzar = false): Promise<boolean> => {
    if (!forzar && (!app.sucio || pasosDeshacer() === ultimaRevision)) return false;
    if (!app.proyecto.personajes.length && !app.proyecto.mapas.length) return false;
    try {
      soltarFlotante();
      const texto = escribirProyecto(app.proyecto, 0), id = app.proyecto.id; // Por identificador: renombrar el proyecto no crea otra entrada.
      await operar("readwrite", s => s.put({ id, nombre: app.proyecto.nombre, fecha: Date.now(), texto } as Reciente));
      const todos = await listarRecientes();
      for (const viejo of todos.slice(MAXIMO)) await operar("readwrite", s => s.delete(viejo.id));
      ultimaRevision = pasosDeshacer();
      return true;
    } catch { return false; }
  };
  export const quitarReciente = async (id: string): Promise<void> => { try { await operar("readwrite", s => s.delete(id)); } catch { /* Sin almacenamiento no hay nada que quitar. */ } };
  /** Pinta los recientes en la pantalla de bienvenida. */
  export const pintarRecientes = async (): Promise<void> => {
    const c = document.getElementById("recientes"); if (!c) return;
    const lista = await listarRecientes(); vaciar(c);
    if (!lista.length) return;
    c.append(el("div", { className: "panel-titulo" }, el("span", null, tr("RECIENTES"))));
    for (const r of lista) c.append(el("div", { className: "reciente", "data-reciente": r.id },
      el("button", { type: "button", className: "abrir", title: tr("Recuperar"), onclick: () => { if (abrirTexto(r.texto, "")) { app.sucio = true; ajustarZoom(); pintarTodo(); estado(`${tr("Recuperado del autoguardado:")} ${r.nombre}`); } } }, el("strong", null, r.nombre), el("small", null, new Date(r.fecha).toLocaleString(idioma === "en" ? "en-GB" : "es-ES", { dateStyle: "short", timeStyle: "short" }))),
      el("button", { type: "button", title: tr("Quitar de recientes"), onclick: () => { void quitarReciente(r.id).then(pintarRecientes); } }, "✕")));
  };
  export const iniciarAutoguardado = (): void => {
    setInterval(() => { void autoguardar(); }, 20000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void autoguardar(); });
    document.addEventListener("retablo-idioma", () => { void pintarRecientes(); });
    void pintarRecientes();
  };
}
