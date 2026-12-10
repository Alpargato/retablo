// Reúne los módulos del motor en js/motor_autonomo.js, que el editor usa para exportar el juego HTML5.
// Se ejecuta después de tsc (npm run build). No necesita dependencias: lleva su propio minificador.
const fs = require("fs"), path = require("path");
const JS = path.join(__dirname, "js");
const MODULOS = ["00_i18n", "01_nucleo", "02_png", "03_proyecto", "04_esqueleto", "05_maniqui", "06_plantillas", "20_fuente", "20_mapas", "21_datos", "24_eventos", "25_motor", "26_combate", "27_pantalla", "28_autonomo"];

// ---- Minificador ----
// Parte el código en piezas (cadenas, plantillas, expresiones regulares, comentarios, nombres, números y signos),
// tira los comentarios y los espacios que no hacen falta y conserva los saltos de línea solo donde podrían importar.
// No cambia el nombre de nada salvo el del espacio de nombres interno, así que el resultado hace exactamente lo mismo.
const esNombre = c => /[A-Za-z0-9_$ª-￿]/.test(c);
const ANTES_DE_REGEX = new Set(["(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^", "return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "=>", "&&", "||", "??", "==", "===", "!=", "!==", "+=", "-=", "*=", "/=", "<=", ">=", "..."]);
const SIGNOS = [">>>=", "...", "===", "!==", "**=", "<<=", ">>=", ">>>", "&&=", "||=", "??=", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**"];
const trocear = codigo => {
  const piezas = []; let i = 0; const n = codigo.length;
  const ultima = () => { for (let k = piezas.length - 1; k >= 0; k--) if (piezas[k].t !== "salto") return piezas[k]; return null; };
  const plantilla = () => { // Desde la comilla invertida hasta su cierre, con ${ } anidados.
    let j = i + 1;
    while (j < n && codigo[j] !== "`") { if (codigo[j] === "\\") j += 2; else if (codigo[j] === "$" && codigo[j + 1] === "{") { let hondo = 1; j += 2; while (j < n && hondo) { const c = codigo[j]; if (c === "{") hondo++; else if (c === "}") hondo--; else if (c === "`") { const g = i; i = j; j = plantilla(); i = g; continue; } else if (c === "\"" || c === "'") { const q = c; j++; while (j < n && codigo[j] !== q) j += codigo[j] === "\\" ? 2 : 1; } j++; } } else j++; }
    return j + 1;
  };
  while (i < n) {
    const c = codigo[i];
    if (c === "\n") { piezas.push({ t: "salto", v: "\n" }); i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && codigo[i + 1] === "/") { while (i < n && codigo[i] !== "\n") i++; continue; }
    if (c === "/" && codigo[i + 1] === "*") { const f = codigo.indexOf("*/", i + 2); i = f < 0 ? n : f + 2; continue; }
    if (c === "\"" || c === "'") { let j = i + 1; while (j < n && codigo[j] !== c) j += codigo[j] === "\\" ? 2 : 1; piezas.push({ t: "cadena", v: codigo.slice(i, j + 1) }); i = j + 1; continue; }
    if (c === "`") { const j = plantilla(); piezas.push({ t: "cadena", v: codigo.slice(i, j) }); i = j; continue; }
    if (c === "/") {
      const u = ultima();
      if (!u || (u.t === "signo" && u.v !== ")" && u.v !== "]" && u.v !== "}" && u.v !== "++" && u.v !== "--") || (u.t === "nombre" && ANTES_DE_REGEX.has(u.v))) {
        let j = i + 1, clase = false; while (j < n && (codigo[j] !== "/" || clase)) { if (codigo[j] === "\\") j++; else if (codigo[j] === "[") clase = true; else if (codigo[j] === "]") clase = false; j++; }
        j++; while (j < n && /[a-z]/.test(codigo[j])) j++;
        piezas.push({ t: "regex", v: codigo.slice(i, j) }); i = j; continue;
      }
    }
    if (esNombre(c)) { let j = i + 1; while (j < n && (esNombre(codigo[j]) || (codigo[j] === "." && /[0-9]/.test(c) && /[0-9]/.test(codigo[j + 1] || "")))) j++; piezas.push({ t: "nombre", v: codigo.slice(i, j) }); i = j; continue; }
    const s = SIGNOS.find(x => codigo.startsWith(x, i)) || c; piezas.push({ t: "signo", v: s }); i += s.length;
  }
  return piezas;
};
const SIN_SALTO_DESPUES = new Set([";", "{", ",", "(", "[", ":", "?", "=", "=>", "&&", "||", "??", "+", "-", "*", "/", "%", "<", ">", "|", "&", "^", "!", "~", ".", "?.", "==", "===", "!=", "!==", "<=", ">=", "+=", "-=", "*=", "/="]);
const SIN_SALTO_ANTES = new Set(["}", ")", "]", ";", ",", ".", "?.", "else", "catch", "finally", ":", "?", "=", "=>", "&&", "||", "??", "==", "===", "!=", "!==", "<=", ">=", "<", ">", "*", "%", "|", "&", "^"]);
const minificar = (codigo, alias) => {
  const piezas = trocear(codigo); let salida = "", previa = null, saltoPendiente = false;
  for (let k = 0; k < piezas.length; k++) {
    const p = piezas[k];
    if (p.t === "salto") { saltoPendiente = previa !== null; continue; }
    let v = p.v;
    // El espacio de nombres interno pasa a tener un nombre corto (no las propiedades ni las cadenas).
    if (alias && p.t === "nombre" && v === "Retablo" && !(previa && (previa.v === "." || previa.v === "?."))) v = alias;
    if (previa) {
      if (saltoPendiente && !(previa.t === "signo" && SIN_SALTO_DESPUES.has(previa.v)) && !SIN_SALTO_ANTES.has(p.v)) salida += "\n";
      else { const a = salida[salida.length - 1], b = v[0]; if ((esNombre(a) && esNombre(b)) || ((a === "+" || a === "-") && a === b) || (a === "/" && b === "/") || (previa.t === "regex" && esNombre(b)) || (previa.t === "nombre" && /^[0-9]/.test(previa.v) && b === ".")) salida += " "; }
    }
    salida += v; previa = p; saltoPendiente = false;
  }
  return salida;
};
/** Las mismas piezas, sin saltos: sirve para comprobar que minificar no ha cambiado el programa. */
const huella = codigo => trocear(codigo).filter(p => p.t !== "salto").map(p => p.v).join("\u0001");

// ---- Diccionario: el juego solo lleva los textos que usa el motor ----
const fuentes = Object.fromEntries(MODULOS.map(m => [m, fs.readFileSync(path.join(JS, `${m}.js`), "utf8")]));
const resto = MODULOS.filter(m => m !== "00_i18n").map(m => fuentes[m]).join("\n");
let quitados = 0;
fuentes["00_i18n"] = fuentes["00_i18n"].split("\n").filter(l => {
  const m = /^\s*("(?:[^"\\]|\\.)*"): "(?:[^"\\]|\\.)*",?\s*$/.exec(l); if (!m) return true;
  if (resto.includes(m[1])) return true;
  quitados++; return false;
}).join("\n");

const partes = MODULOS.map(m => {
  const mini = minificar(fuentes[m], "R$");
  if (huella(mini).split("R$").join("Retablo") !== huella(fuentes[m])) throw new Error(`empaquetar: el minificado de ${m} no coincide con el original`);
  // Fuera de la función de cada módulo, el nombre global sigue siendo Retablo.
  return mini.replace(/^"use strict";/, "").replace(/^var R\$;/, "var Retablo;").replace(/\}\)\(R\$\|\|\(R\$=\{\}\)\);$/, "})(Retablo||(Retablo={}));");
});
const motor = "\"use strict\";\n" + partes.join("\n");
for (const parte of partes) if (!/^var Retablo;\n?\(function\(R\$\)\{/.test(parte) || !parte.endsWith("})(Retablo||(Retablo={}));")) throw new Error("empaquetar: un módulo no tiene la forma esperada");
new Function(motor); // Si el resultado no fuera JavaScript válido, falla aquí y no en el juego exportado.
const original = MODULOS.reduce((s, m) => s + fs.readFileSync(path.join(JS, `${m}.js`), "utf8").length, 0);
fs.writeFileSync(path.join(JS, "motor_autonomo.js"), `// Generado por empaquetar.js: el motor del juego como texto, para exportarlo.\nvar Retablo;\n(function (Retablo) {\n  Retablo.MOTOR_AUTONOMO = ${JSON.stringify(motor)};\n})(Retablo || (Retablo = {}));\n`);
console.log(`js/motor_autonomo.js: ${(motor.length / 1024).toFixed(0)} kB (sin minificar: ${(original / 1024).toFixed(0)} kB; ${quitados} textos del editor fuera)`);
