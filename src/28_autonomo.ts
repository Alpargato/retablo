// Arranque del juego exportado: lee el proyecto que acompaña a la página, muestra el título y pone el juego en marcha.
// Este módulo solo actúa cuando la página define `RETABLO_JUEGO`; dentro del editor no hace nada.
namespace Retablo {
  interface JuegoIncrustado { proyecto: string; idioma?: string; titulo?: string }
  /** Arranca el juego exportado dentro del elemento `zona` de la página. */
  export const arrancarAutonomo = (): void => {
    const datos = (window as unknown as { RETABLO_JUEGO?: JuegoIncrustado }).RETABLO_JUEGO, zona = document.getElementById("zona"); if (!datos || !zona) return;
    idioma = datos.idioma === "en" ? "en" : "es"; document.documentElement.lang = idioma;
    let p: Proyecto; try { p = leerProyecto(datos.proyecto); } catch (e) { zona.textContent = `${tr("No se pudo abrir el proyecto.")} ${tr((e as Error).message)}`; return; }
    const clave = claveDePartida(p), claveVieja = claveViejaDePartida(p);
    // Título → partida; desde el menú del juego (Opciones → Volver al título) o desde el fin del juego se vuelve aquí.
    const titulo = (): void => { mostrarTitulo(zona, p, { clave, claveVieja, titulo: datos.titulo, alEmpezar: empezar }); };
    const empezar = (partida: EstadoGuardado | null): void => {
      let j: Juego; try { j = new Juego(p, (Date.now() & 0xffff) + 1); } catch (e) { zona.textContent = tr((e as Error).message); return; }
      const m = montarJuego(j, zona, { clave, claveVieja, alTitulo: () => { m.parar(); titulo(); } });
      if (partida) j.cargar(partida);
      const ver = document.getElementById("verMandos"); if (ver) ver.onclick = () => { m.mandos.classList.toggle("oculto"); ver.blur(); };
    };
    titulo();
  };
  if (typeof window !== "undefined" && typeof document !== "undefined" && (window as unknown as { RETABLO_JUEGO?: unknown }).RETABLO_JUEGO) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arrancarAutonomo); else arrancarAutonomo();
  }
}
