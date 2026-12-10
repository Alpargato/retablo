// Arranque: conecta la cabecera, los atajos de teclado, el arrastre de archivos y el modo sin conexión.
namespace Retablo {
  const nuevoProyecto = (): void => {
    if (!confirmarDescartar()) return;
    const nombre = prompt(tr("Nombre del proyecto"), tr("mi_juego")); if (nombre === null) return;
    ponerProyecto(crearProyecto(nombre.trim() || tr("mi_juego")));
    estado(tr("Proyecto nuevo. Crea tu primer personaje con «＋ Nuevo»."));
  };
  /** ¿El foco está en un campo donde se escribe? Las casillas y los botones no cuentan: no deben comerse los atajos. */
  const enCampo = (ev: KeyboardEvent): boolean => {
    const t = ev.target as HTMLElement | null; if (!t) return false;
    if (t.tagName === "INPUT") return !["checkbox", "radio", "button", "color", "file", "range"].includes((t as HTMLInputElement).type);
    return t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
  };
  const alTeclear = (ev: KeyboardEvent): void => {
    if (document.getElementById("juego")) return; // La prueba de juego atiende sus propias teclas.
    const ctrl = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
    if (ctrl && k === "s") { ev.preventDefault(); void guardarProyecto(ev.shiftKey); return; }
    if (ctrl && k === "o") { ev.preventDefault(); void abrirProyecto(); return; }
    if (!$("dialogo").classList.contains("oculto")) { if (editorDeEventosAbierto()) { teclaEnEditorDeEventos(ev, enCampo(ev)); return; } if (ev.key === "Escape") cerrarDialogo(); return; }
    if (!$("bienvenida").classList.contains("oculto")) return;
    if (enCampo(ev)) { if (ev.key === "Escape") (ev.target as HTMLElement).blur(); return; }
    if (ctrl && k === "z") { ev.preventDefault(); if (ev.shiftKey) rehacer(); else deshacer(); return; }
    if (ctrl && k === "y") { ev.preventDefault(); rehacer(); return; }
    if (app.modulo === "mapas") { teclaEnMapas(ev); return; }
    if (app.modulo !== "personajes" || !pjActual()) return;
    if (ctrl && k === "c") { ev.preventDefault(); copiar(); return; }
    if (ctrl && k === "x") { ev.preventDefault(); cortar(); return; }
    if (ctrl && k === "v") { ev.preventDefault(); pegarPortapapeles(); return; }
    if (ctrl && k === "a") { ev.preventDefault(); seleccionarTodo(); return; }
    if (ctrl || ev.altKey) return;
    const herramienta = HERRAMIENTAS.find(h => h.tecla.toLowerCase() === k);
    if (herramienta) { elegirHerramienta(herramienta.id); return; }
    const a = animActual(), n = a?.fotogramas.length ?? 0;
    switch (ev.key) {
      case "Delete": case "Backspace": ev.preventDefault(); borrarSeleccion(); break;
      case "Escape": case "Enter": deseleccionar(); break;
      case "x": case "X": { const t = app.color; app.color = app.color2; app.color2 = t; pintarPaleta(); break; }
      case "[": app.pincel = limitar(app.pincel - 1, 1, 8); pintarHerramientas(); break;
      case "]": app.pincel = limitar(app.pincel + 1, 1, 8); pintarHerramientas(); break;
      case "+": case "=": cambiarZoom(1); break;
      case "-": cambiarZoom(-1); break;
      case ",": if (app.modo === "animacion" && n) ir({ foto: (app.foto - 1 + n) % n }); break;
      case ".": if (app.modo === "animacion" && n) ir({ foto: (app.foto + 1) % n }); break;
      case " ": ev.preventDefault(); alternarReproduccion(); break;
      case "o": case "O": app.cebollaAntes = !app.cebollaAntes; pintarTiempo(); pintarLienzo(); break;
      case "ArrowLeft": ev.preventDefault(); empujar(-1, 0); break;
      case "ArrowRight": ev.preventDefault(); empujar(1, 0); break;
      case "ArrowUp": ev.preventDefault(); empujar(0, -1); break;
      case "ArrowDown": ev.preventDefault(); empujar(0, 1); break;
      default: break;
    }
  };
  const alSoltarArchivos = async (archivos: File[]): Promise<void> => {
    const json = archivos.find(f => /\.json$/i.test(f.name)), imagen = archivos.find(f => /\.(png|webp|jpe?g|gif)$/i.test(f.name));
    if (json && !imagen) {
      // Primero se comprueba que es un proyecto válido; solo entonces se pregunta por los cambios sin guardar.
      const texto = await json.text();
      let esTesela = false; try { esTesela = comoObj(JSON.parse(texto)).formato === "tesela-map"; } catch { /* Se avisa abajo. */ }
      if (esTesela) { $("bienvenida").classList.add("oculto"); abrirTeselaMap(texto, json.name); return; }
      try { leerProyecto(texto); } catch (e) { alert(`${tr("No se pudo abrir el proyecto.")}\n${tr((e as Error).message)}`); return; }
      if (confirmarDescartar()) abrirTexto(texto, json.name);
      return;
    }
    if (imagen) { $("bienvenida").classList.add("oculto"); dialogoImportar(imagen, json); }
  };
  const iniciar = (): void => {
    $("ejemplosBtn").onclick = dialogoEjemplos; $("bvEjemplos").onclick = dialogoEjemplos;
    $("nuevoBtn").onclick = nuevoProyecto; $("bvNuevo").onclick = nuevoProyecto;
    $("abrirBtn").onclick = () => void abrirProyecto(); $("bvAbrir").onclick = () => void abrirProyecto();
    $("guardarBtn").onclick = () => void guardarProyecto(false); $("guardarComoBtn").onclick = () => void guardarProyecto(true);
    $("deshacerBtn").onclick = deshacer; $("rehacerBtn").onclick = rehacer;
    $("nombreProyecto").onclick = () => { const n = prompt(tr("Nombre del proyecto"), app.proyecto.nombre); if (n && n.trim()) cambiar(() => { app.proyecto.nombre = n.trim(); }); };
    const archivo = $<HTMLInputElement>("archivoProyecto");
    archivo.onchange = () => { const f = archivo.files?.[0]; archivo.value = ""; if (f) void f.text().then(t => abrirTexto(t, f.name)); };
    document.addEventListener("keydown", alTeclear);
    // Tras elegir en una lista o marcar una casilla, el foco vuelve al lienzo para que sigan valiendo los atajos.
    document.addEventListener("change", ev => { const t = ev.target as HTMLElement | null; if (t && (t.tagName === "SELECT" || (t as HTMLInputElement).type === "checkbox") && !t.closest(".ventana")) t.blur(); });
    document.addEventListener("click", ev => { const b = (ev.target as HTMLElement | null)?.closest("button"); if (b && !b.closest(".ventana")) b.blur(); });
    document.addEventListener("dragover", ev => { ev.preventDefault(); });
    document.addEventListener("drop", ev => { ev.preventDefault(); const fs = [...(ev.dataTransfer?.files ?? [])]; if (fs.length) void alSoltarArchivos(fs); });
    window.addEventListener("beforeunload", ev => { if (app.sucio) { ev.preventDefault(); ev.returnValue = ""; } });
    window.addEventListener("resize", () => { if (app.modulo === "personajes") { ajustarZoom(); pintarHerramientas(); pintarLienzo(); } });
    document.addEventListener("retablo-idioma", () => pintarTodo());
    conectarLienzo(); montarPrevia(); iniciarAutoguardado();
    if (location.protocol.startsWith("http") && "serviceWorker" in navigator) void navigator.serviceWorker.register("sw.js").catch(() => estado(tr("RETABLO funciona; no se pudo activar el modo sin conexión.")));
    pintarTodo(); ajustarZoom(); pintarTodo();
    estado(tr("Listo."));
  };
  document.addEventListener("DOMContentLoaded", iniciar);
}
