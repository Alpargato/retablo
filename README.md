# RETABLO

Editor gratuito de juegos RPG en el navegador. Sirve para dibujar personajes, mapas y la partida, y para llevártelos a HTML5, Phaser 3, RPG Maker o Godot. No pide cuenta. El proyecto se queda en el ordenador: la copia que hay que conservar es el JSON que guardas.

Versión 1.0.5.

## Dónde usarlo

- Usarlo: [https://rawproyect.xyz/retablo](https://rawproyect.xyz/retablo)
- Ficha del proyecto: [https://rawproyect.xyz/proyectos/retablo](https://rawproyect.xyz/proyectos/retablo)
- Portfolio: [https://rawproyect.xyz](https://rawproyect.xyz)

## Qué incluye

| Archivo | Para qué sirve |
|---|---|
| `index.html`, `estilos.css` y `js/` | El editor. `js/` se genera al compilar. |
| `assets/` | Icono, logotipo y la imagen de la ficha. |
| `ejemplos/` | Dos proyectos de muestra, Vela y Corcho. Se pueden usar y modificar. |
| `manifest.webmanifest` y `sw.js` | Instalación como aplicación y uso sin conexión. |
| `src/` | El código, por si quieres cambiarlo. |
| `LICENSE` | Licencia MIT de RawProyect. |
| `README.md` | Esta explicación. |

## Cómo se usa

1. Abre [rawproyect.xyz/retablo](https://rawproyect.xyz/retablo), o `index.html` en Chrome, Edge, Firefox o Safari. En Chrome y Edge puedes guardar directo en una carpeta; en Firefox y Safari se descarga el archivo.
2. Elige **Proyecto nuevo**, **Abrir proyecto** o **Ejemplos**.
3. En el **Taller** crea un maniquí (chibi, media o alta) o importa una hoja PNG. **Añadir esqueleto** ajusta los huesos a la silueta, de pie o tumbada. **＋ Plantilla** genera las animaciones según el arma, y el retoque a mano se conserva.
4. En **Mapas** pintas con tus hojas de teselas. Las autoteselas de suelo, pared y cascada cierran los bordes solas. Ahí marcas el paso, las regiones, los eventos y dónde empieza el jugador.
5. En la **Base de datos** creas actores, clases, objetos, armas, enemigos y estados. En **Eventos** escribes diálogos, elecciones, tiendas y combates.
6. **Prueba de juego** abre la partida en la misma ventana. `F9` muestra la consola y `F10` sale.
7. En **Exportar** descargas el juego HTML5 (se abre con doble clic), o el proyecto para Phaser 3, RPG Maker MZ/MV o Godot 4.3 o posterior.

La interfaz está en español y en inglés. El selector ES / EN está en la barra de arriba: cada cambio vuelve a poner los textos en el idioma elegido.

El proyecto se guarda solo en el navegador cada pocos segundos. Dos proyectos con el mismo nombre no se pisan.

## Compilar

Hace falta Node.js. La primera vez, `npm install`. Después, `npm run build` (en Windows también vale `compilar.bat`). Eso genera `js/` a partir de `src/`. `npm test` comprueba la lógica.

## English

RETABLO is a free RPG editor that runs in the browser. It draws characters, maps and the game, and exports them to HTML5, Phaser 3, RPG Maker or Godot. It asks for no account. The project stays on your computer: the copy to keep is the JSON you save.

Version 1.0.5.

### Where to use it

- Use it: [https://rawproyect.xyz/retablo](https://rawproyect.xyz/retablo)
- Project page: [https://rawproyect.xyz/proyectos/retablo](https://rawproyect.xyz/proyectos/retablo)
- Portfolio: [https://rawproyect.xyz](https://rawproyect.xyz)

### Getting started

1. Open [rawproyect.xyz/retablo](https://rawproyect.xyz/retablo), or `index.html` in Chrome, Edge, Firefox or Safari. Chrome and Edge can save straight to a folder; Firefox and Safari download the file.
2. Choose **New project**, **Open project** or **Examples**.
3. In the **Workshop**, create a mannequin (chibi, medium or tall) or import a PNG sheet. **Add skeleton** fits the bones to the silhouette, standing or lying. **＋ Template** builds the animations for the weapon, and hand-drawn retouching is kept.
4. In **Maps** you paint with your own tile sheets. Floor, wall and waterfall autotiles close their edges on their own. There you mark passage, regions, events and where the player starts.
5. In the **Database** you create actors, classes, items, weapons, enemies and states. In **Events** you write dialogue, choices, shops and battles.
6. **Playtest** opens the game in the same window. `F9` opens the console and `F10` leaves.
7. In **Export** you download the HTML5 game (it opens with a double-click), or the project for Phaser 3, RPG Maker MZ/MV or Godot 4.3 or later.

The interface is in Spanish and English. The ES / EN switch is in the top bar: each change puts the labels back in the language you picked.

The project also saves itself in the browser every few seconds. Two projects with the same name do not overwrite each other.

### Build

Node.js is required. Run `npm install` once, then `npm run build` (on Windows, `compilar.bat` does the same). That generates `js/` from `src/`. `npm test` checks the logic.

The Vela and Corcho examples are original and made with RETABLO. Use and modify them freely.

## Apoya el proyecto · Support the project

Es gratuito. Si te resulta útil, puedes apoyar su desarrollo. · It is free. If you find it useful, you can support its development.

**PayPal:** [paypal.me/RawProyect](https://paypal.me/RawProyect)

| Moneda · Coin | Dirección · Address |
|---|---|
| <img src="https://rawproyect.xyz/images/apoyo/btc.svg" width="16" height="16" alt=""> Bitcoin | `bc1q008mpavxdx005pw7t7qkpkmvffz7yjpjrjsx67` |
| <img src="https://rawproyect.xyz/images/apoyo/eth.svg" width="16" height="16" alt=""> Ethereum · EVM | `0xC622259FC22Ed46E528d1705f4366B168F36be53` |
| <img src="https://rawproyect.xyz/images/apoyo/sol.svg" width="16" height="16" alt=""> Solana | `GHXavsS35pqH6Z8wVwVd9J7HBuvSsU7efKRxr15hJKjp` |
| <img src="https://rawproyect.xyz/images/apoyo/qrl.png" width="16" height="16" alt=""> QRL | `Q010500509ffa9f4a58232a472d74bd5db908ff864d6f5988e0f2ac548ff20831fb6b90d10053d4` |

Más herramientas gratuitas · More free tools: [rawproyect.xyz](https://rawproyect.xyz)

## Licencia · License

MIT. Copyright (c) 2026 RawProyect. El texto completo está en [`LICENSE`](LICENSE).
