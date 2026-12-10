// Exportación del proyecto a Godot 4 (4.3 o posterior): un TileSet y una escena por mapa, los SpriteFrames de los personajes,
// los datos en JSON y un script que los carga.
namespace Retablo {
  const texto = (lineas: string[]): Uint8Array => textoABytes(lineas.join("\n") + "\n");
  const cadena = (t: string): string => `"${t.replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\n/g, "\\n")}"`;
  /** Nombre de nodo válido en Godot: sin . : @ / " % */
  const nodo = (t: string, usados: Set<string>): string => { const base = t.replace(/[.:@/"%]/g, "_").trim() || "Nodo"; let n = base, i = 2; while (usados.has(n)) n = `${base}${i++}`; usados.add(n); return n; };
  const decimal = (n: number): string => { const s = String(Math.round(n * 1000) / 1000); return s.includes(".") ? s : `${s}.0`; };
  const esEncimaGd = (c: CapaMapa): boolean => c.encima === true || (c.encima === undefined && c.id === "encima");

  /**
   * Proyecto para Godot 4: `mapas/` (PNG de teselas, TileSet `.tres` y escena `.tscn` con una TileMapLayer por capa),
   * `personajes/` (SpriteFrames), `datos/` (JSON) y `retablo_datos.gd`. `carpeta` es la ruta `res://` donde se va a copiar.
   */
  /** Intérprete mínimo de los eventos en GDScript (retablo_eventos.gd), con tabuladores como pide Godot. */
  export const SCRIPT_EVENTOS_GODOT = String.raw`extends Node
## Intérprete mínimo de los eventos de RETABLO para Godot 4 (va con retablo_datos.gd).
## Añádelo como Autoload con el nombre RetabloEventos, después de RetabloDatos.
## Ejecuta texto, elecciones, interruptores, variables, interruptores locales, oro, objetos, rama condicional,
## bucle, etiquetas y saltos, esperar, teletransporte, sonido, música y eventos comunes. Lo demás se salta con un aviso.
## Para lanzar un evento: await RetabloEventos.ejecutar_evento(id_del_mapa, id_del_evento)

## Se emite al teletransportarse: tu escena del jugador puede colocarse en (x, y) mirando a «direccion».
signal teletransporte(mapa: String, x: int, y: int, direccion: String)

var oro := 0
var objetos: Dictionary = {}
var locales: Dictionary = {}
var mapa_actual := ""
var _capa: CanvasLayer
var _panel: PanelContainer
var _vista: TextureRect
var _musica: AudioStreamPlayer
var _cabecera := ""
var _atlas: Image


func _ready() -> void:
	_capa = CanvasLayer.new()
	_capa.layer = 10
	add_child(_capa)
	_panel = PanelContainer.new()
	_panel.anchor_left = 0.02
	_panel.anchor_right = 0.98
	_panel.anchor_top = 0.66
	_panel.anchor_bottom = 0.97
	_panel.visible = false
	_capa.add_child(_panel)
	_vista = TextureRect.new()
	_vista.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_vista.stretch_mode = TextureRect.STRETCH_KEEP
	_panel.add_child(_vista)
	_musica = AudioStreamPlayer.new()
	add_child(_musica)
	var ruta := str(RetabloDatos.datos.get("fuente", {}).get("imagen", ""))
	if ruta != "" and FileAccess.file_exists(ruta):
		_atlas = Image.load_from_file(ruta)


## Ejecuta la página que manda de un evento de un mapa: la de número más alto que cumple sus condiciones.
func ejecutar_evento(mapa: String, id: int) -> void:
	mapa_actual = mapa
	var pag := _pagina_que_manda(mapa, id)
	if not pag.is_empty():
		await ejecutar(pag.get("comandos", []), id)


## La página activa de un evento, o un diccionario vacío si ninguna cumple.
func _pagina_que_manda(mapa: String, id: int) -> Dictionary:
	for e in RetabloDatos.eventos_de_mapa(mapa):
		if int(e.get("id", 0)) != id:
			continue
		var paginas: Array = e.get("paginas", [])
		for i in range(paginas.size() - 1, -1, -1):
			if _cumple_pagina(paginas[i].get("condiciones", {}), id):
				return paginas[i]
	return {}


## Pone en cada evento del mapa el gráfico de su página activa. Lo llama la escena al abrirse
## y este intérprete cuando un interruptor, una variable, un objeto o un interruptor local cambian.
func aplicar_graficos(raiz: Node) -> void:
	var mapa := str(raiz.get_meta("retablo_mapa", ""))
	var padre := raiz.get_node_or_null("Eventos")
	if mapa == "" or padre == null:
		return
	for hijo in padre.get_children():
		if hijo.has_meta("retablo_evento"):
			_poner_grafico(hijo, mapa, int(hijo.get_meta("retablo_evento")))


func _refrescar_graficos() -> void:
	var arbol := get_tree()
	if arbol == null or arbol.current_scene == null:
		return
	aplicar_graficos(arbol.current_scene)


func _poner_grafico(hijo: Node, mapa: String, id: int) -> void:
	if not (hijo is CanvasItem):
		return
	var nodo := hijo as CanvasItem
	var pag := _pagina_que_manda(mapa, id)
	if pag.is_empty():
		nodo.visible = false
		return
	var g: Dictionary = pag.get("grafico", {})
	var tipo := str(g.get("tipo", "ninguno"))
	if nodo is AnimatedSprite2D and tipo == "personaje":
		nodo.visible = true
		_poner_personaje(nodo as AnimatedSprite2D, g, str(pag.get("direccion", "")))
	elif nodo is Sprite2D and tipo == "tesela":
		nodo.visible = true
		var ax: Variant = g.get("atlas", {})
		if ax is Dictionary:
			(nodo as Sprite2D).region_rect = Rect2(float(ax.get("x", 0)), float(ax.get("y", 0)), float(ax.get("w", 0)), float(ax.get("h", 0)))
	elif tipo == "ninguno":
		nodo.visible = nodo is Marker2D
	else:
		nodo.visible = false


func _poner_personaje(sp: AnimatedSprite2D, g: Dictionary, direccion: String) -> void:
	var ficha := _personaje(str(g.get("personaje", "")))
	var ruta := str(ficha.get("fotogramas", ""))
	if ruta != "" and ResourceLoader.exists(ruta):
		var frames := load(ruta) as SpriteFrames
		if frames:
			sp.sprite_frames = frames
	if sp.sprite_frames and sp.sprite_frames.has_animation("idle"):
		sp.play("idle")
	elif sp.sprite_frames and sp.sprite_frames.get_animation_names().size() > 0:
		sp.play(str(sp.sprite_frames.get_animation_names()[0]))
	var mira := str(ficha.get("mira", "derecha"))
	var espejo := (direccion == "izquierda") != (mira == "izquierda") and (direccion == "izquierda" or direccion == "derecha")
	sp.flip_h = espejo
	var ancla: Dictionary = ficha.get("ancla", {})
	var lienzo: Dictionary = ficha.get("lienzo", {})
	var ax := float(ancla.get("x", 0))
	var ancho := float(lienzo.get("w", ax))
	sp.offset = Vector2(-(ancho - ax) if espejo else -ax, -float(ancla.get("y", 0)))
	sp.centered = false


func _personaje(id: String) -> Dictionary:
	for f in RetabloDatos.datos.get("personajes", []):
		if str(f.get("id", "")) == id:
			return f
	return {}


func _cumple_pagina(c: Dictionary, ev: int) -> bool:
	for clave in ["interruptor1", "interruptor2"]:
		if int(c.get(clave, 0)) > 0 and not RetabloDatos.interruptores.get(int(c.get(clave, 0)), false):
			return false
	if int(c.get("variable", 0)) > 0 and int(RetabloDatos.variables.get(int(c.get("variable", 0)), 0)) < int(c.get("valor", 0)):
		return false
	if str(c.get("local", "")) != "" and not locales.get("%s:%d:%s" % [mapa_actual, ev, c.get("local", "")], false):
		return false
	if int(c.get("objeto", 0)) > 0 and int(objetos.get(int(c.get("objeto", 0)), 0)) <= 0:
		return false
	return true


## Ejecuta una lista de comandos (con sus ramas). Devuelve "salir" si la corta un «Salir del bucle».
func ejecutar(lista: Array, ev: int = 0) -> String:
	var etiquetas := {}
	for k in lista.size():
		if str(lista[k].get("c", "")) == "etiqueta":
			etiquetas[str(lista[k].get("nombre", ""))] = k
	var i := 0
	while i < lista.size():
		var cmd: Dictionary = lista[i]
		i += 1
		match str(cmd.get("c", "")):
			"texto":
				var nombre := _sustituir(str(cmd.get("nombre", "")))
				var linea := (nombre + ":\n" if nombre != "" else "") + _sustituir(str(cmd.get("texto", "")))
				if i < lista.size() and str(lista[i].get("c", "")) == "elecciones":
					_cabecera = linea
				else:
					await _mostrar(linea)
			"elecciones":
				var opciones: Array = cmd.get("opciones", [])
				var textos: Array = []
				for o in opciones:
					textos.append(_sustituir(str(o.get("texto", ""))))
				var elegida: int = await _elegir(textos, int(cmd.get("cancelar", -1)))
				if elegida >= 0 and elegida < opciones.size():
					var fin_opcion: String = await ejecutar(opciones[elegida].get("comandos", []), ev)
					if fin_opcion == "salir":
						return "salir"
			"si":
				var rama: Variant = cmd.get("entonces", []) if _condicion(cmd.get("cond", {}), ev) else cmd.get("sino", [])
				if rama is Array:
					var fin_rama: String = await ejecutar(rama, ev)
					if fin_rama == "salir":
						return "salir"
			"bucle":
				for _vuelta in 100000:
					var fin_vuelta: String = await ejecutar(cmd.get("comandos", []), ev)
					if fin_vuelta == "salir":
						break
					await get_tree().process_frame
			"salir_bucle":
				return "salir"
			"saltar":
				var destino: int = etiquetas.get(str(cmd.get("nombre", "")), -1)
				if destino < 0:
					return ""
				i = destino + 1
			"interruptor":
				var id := int(cmd.get("id", 1))
				if str(cmd.get("valor", "")) == "alternar":
					RetabloDatos.interruptores[id] = not RetabloDatos.interruptores.get(id, false)
				else:
					RetabloDatos.interruptores[id] = _si(cmd.get("valor", true))
				_refrescar_graficos()
			"variable":
				_variable(cmd)
				_refrescar_graficos()
			"local":
				locales["%s:%d:%s" % [mapa_actual, ev, cmd.get("letra", "A")]] = _si(cmd.get("valor", true))
				_refrescar_graficos()
			"oro":
				oro = maxi(0, oro + int(cmd.get("cantidad", 0)))
			"objeto":
				var obj := int(cmd.get("id", 0))
				objetos[obj] = maxi(0, int(objetos.get(obj, 0)) + int(cmd.get("cantidad", 0)))
				_refrescar_graficos()
			"esperar":
				await get_tree().create_timer(float(cmd.get("fotogramas", 0)) / 60.0).timeout
			"evento_comun":
				var comun: Dictionary = RetabloDatos.evento_comun(int(cmd.get("id", 0)))
				await ejecutar(comun.get("comandos", []), 0)
			"teletransporte":
				mapa_actual = str(cmd.get("mapa", ""))
				var escena := RetabloDatos.escena_de_mapa(mapa_actual)
				if escena:
					get_tree().change_scene_to_packed(escena)
				teletransporte.emit(mapa_actual, int(cmd.get("x", 0)), int(cmd.get("y", 0)), str(cmd.get("direccion", "")))
			"sonido", "musica":
				_audio(str(cmd.get("c", "")), str(cmd.get("archivo", "")), float(cmd.get("volumen", 80)))
			"comentario", "etiqueta":
				pass
			_:
				print_verbose("RETABLO: el comando «%s» no lo ejecuta este intérprete." % cmd.get("c", ""))
	return ""


func _condicion(c: Dictionary, ev: int) -> bool:
	var valor := int(c.get("valor", 0))
	match str(c.get("tipo", "interruptor")):
		"variable":
			return _comparar(int(RetabloDatos.variables.get(int(c.get("id", 1)), 0)), str(c.get("op", "==")), valor)
		"local":
			return locales.get("%s:%d:%s" % [mapa_actual, ev, c.get("letra", "A")], false) == _si(c.get("valor", true))
		"objeto":
			return int(objetos.get(int(c.get("id", 0)), 0)) > 0
		"oro":
			return _comparar(oro, str(c.get("op", ">=")), valor)
		"interruptor":
			return RetabloDatos.interruptores.get(int(c.get("id", 1)), false) == _si(c.get("valor", true))
	return true


## Igual que en RETABLO: todo vale como «sí» menos el falso.
func _si(v: Variant) -> bool:
	return not (v is bool and v == false)


func _comparar(a: int, op: String, b: int) -> bool:
	match op:
		">=":
			return a >= b
		"<=":
			return a <= b
		">":
			return a > b
		"<":
			return a < b
		"!=":
			return a != b
	return a == b


func _variable(cmd: Dictionary) -> void:
	var id := int(cmd.get("id", 1))
	var a := int(RetabloDatos.variables.get(id, 0))
	var operando: Dictionary = cmd.get("operando", {})
	var b := int(operando.get("valor", 0))
	match str(operando.get("tipo", "numero")):
		"variable":
			b = int(RetabloDatos.variables.get(int(operando.get("id", 1)), 0))
		"azar":
			b = randi_range(int(operando.get("min", 0)), int(operando.get("max", 0)))
		"oro":
			b = oro
		"objeto":
			b = int(objetos.get(int(operando.get("id", 0)), 0))
	match str(cmd.get("op", "=")):
		"+":
			a += b
		"-":
			a -= b
		"*":
			a *= b
		"/":
			a = int(float(a) / float(b)) if b != 0 else 0
		"%":
			a = a % b if b != 0 else 0
		_:
			a = b
	RetabloDatos.variables[id] = a


## Sustituye \V[n], \N[n] y \G. El color, el icono y la pausa los pinta _pintar con la fuente de píxel.
func _sustituir(t: String) -> String:
	var r := RegEx.new()
	r.compile("(?i)\\\\V\\[(\\d+)\\]")
	for m in r.search_all(t):
		t = t.replace(m.get_string(), str(RetabloDatos.variables.get(int(m.get_string(1)), 0)))
	r.compile("(?i)\\\\N\\[(\\d+)\\]")
	for m in r.search_all(t):
		t = t.replace(m.get_string(), str(RetabloDatos.ficha("actores", int(m.get_string(1))).get("nombre", "")))
	return t.replace("\\G", str(oro))


func _trozos(t: String) -> Array:
	var fuente: Dictionary = RetabloDatos.datos.get("fuente", {})
	var colores: Array = fuente.get("colores", [])
	var salida: Array = []
	var color := ""
	var i := 0
	while i < t.length():
		var c := t.substr(i, 1)
		if c == "\\" and i + 1 < t.length():
			var sig := t.substr(i + 1, 1)
			if sig == ".":
				salida.append({ "pausa": 15 })
				i += 2
				continue
			if sig == "|":
				salida.append({ "pausa": 60 })
				i += 2
				continue
			if sig == "\\":
				salida.append({ "c": "\\", "color": color })
				i += 2
				continue
			if (sig == "C" or sig == "c" or sig == "I" or sig == "i" or sig == "W" or sig == "w") and i + 2 < t.length() and t.substr(i + 2, 1) == "[":
				var fin := t.find("]", i + 3)
				if fin >= 0:
					var arg := t.substr(i + 3, fin - (i + 3))
					if sig == "C" or sig == "c":
						color = arg if arg.begins_with("#") and arg.length() == 7 else str(colores[clampi(int(arg), 0, maxi(0, colores.size() - 1))] if colores.size() else "")
					elif (sig == "I" or sig == "i") and int(arg) > 0:
						salida.append({ "icono": int(arg) })
					elif sig == "W" or sig == "w":
						salida.append({ "pausa": clampi(int(arg), 0, 600) })
					i = fin + 1
					continue
		if c == "\n":
			salida.append({ "salto": true })
		else:
			salida.append({ "c": c, "color": color })
		i += 1
	return salida


func _tinte(hex: String) -> Color:
	if hex.length() == 7 and hex.begins_with("#"):
		return Color(hex)
	return Color("#f4efe6")


func _pintar(trozos: Array) -> void:
	var fuente: Dictionary = RetabloDatos.datos.get("fuente", {})
	var glifos: Dictionary = fuente.get("glifos", {})
	var iconos: Array = fuente.get("iconos", [])
	var alto := int(fuente.get("alto", 11))
	var ancho := 420
	var x := 0
	var y := 0
	var puestos: Array = []
	for trozo in trozos:
		if trozo.has("pausa"):
			continue
		if trozo.has("salto") or x >= ancho:
			x = 0
			y += alto + 1
			if trozo.has("salto"):
				continue
		if trozo.has("icono"):
			var ic: Variant = iconos[int(trozo.icono) - 1] if int(trozo.icono) - 1 < iconos.size() else null
			if ic is Dictionary:
				puestos.append({ "rect": Rect2i(int(ic.x), int(ic.y), int(ic.w), int(ic.h)), "a": Vector2i(x, y), "tinte": false })
				x += int(ic.w) + 1
		elif trozo.has("c"):
			var g: Variant = glifos.get(str(trozo.c), null)
			if g is Dictionary:
				puestos.append({ "rect": Rect2i(int(g.x), int(g.y), int(g.w), alto), "a": Vector2i(x, y), "tinte": true, "color": _tinte(str(trozo.color)) })
				x += int(g.w) + 1
	var w := maxi(1, ancho)
	var h := maxi(1, y + alto)
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	if _atlas:
		for p in puestos:
			var rect: Rect2i = p.rect
			if p.tinte:
				for yy in rect.size.y:
					for xx in rect.size.x:
						var px := rect.position.x + xx
						var py := rect.position.y + yy
						if px < 0 or py < 0 or px >= _atlas.get_width() or py >= _atlas.get_height():
							continue
						if _atlas.get_pixel(px, py).a > 0.4:
							var dx := p.a.x + xx
							var dy := p.a.y + yy
							if dx >= 0 and dy >= 0 and dx < w and dy < h:
								img.set_pixel(dx, dy, p.color)
			else:
				img.blit_rect(_atlas, rect, p.a)
	img.resize(w * 2, h * 2, Image.INTERPOLATE_NEAREST)
	_vista.texture = ImageTexture.create_from_image(img)


func _mostrar(texto: String) -> void:
	_panel.visible = true
	var trozos := _trozos(_sustituir(texto))
	var vistos: Array = []
	for trozo in trozos:
		vistos.append(trozo)
		if trozo.has("pausa"):
			_pintar(vistos)
			for _i in int(trozo.pausa):
				await get_tree().process_frame
	_pintar(vistos)
	await get_tree().process_frame
	while not Input.is_action_just_pressed("ui_accept"):
		await get_tree().process_frame
	_panel.visible = false


func _elegir(textos: Array, cancelar: int) -> int:
	var cabecera := _cabecera
	_cabecera = ""
	if textos.is_empty():
		return -1
	var indice := 0
	_panel.visible = true
	while true:
		var partes: PackedStringArray = []
		if cabecera != "":
			partes.append(cabecera)
		for k in textos.size():
			partes.append(("> " if k == indice else "  ") + str(textos[k]))
		_pintar(_trozos("\n".join(partes)))
		await get_tree().process_frame
		if Input.is_action_just_pressed("ui_down"):
			indice = (indice + 1) % textos.size()
		elif Input.is_action_just_pressed("ui_up"):
			indice = (indice + textos.size() - 1) % textos.size()
		elif Input.is_action_just_pressed("ui_accept"):
			break
		elif cancelar >= 0 and Input.is_action_just_pressed("ui_cancel"):
			indice = cancelar
			break
	_panel.visible = false
	return indice


func _audio(tipo: String, archivo: String, volumen: float) -> void:
	var ruta: String = RetabloDatos.datos.get("audio", {}).get(archivo, "")
	if ruta == "" or not ResourceLoader.exists(ruta):
		if tipo == "musica":
			_musica.stop()
		return
	var flujo := load(ruta) as AudioStream
	if tipo == "musica":
		_musica.stream = flujo
		_musica.volume_db = linear_to_db(volumen / 100.0)
		_musica.play()
	else:
		var efecto := AudioStreamPlayer.new()
		efecto.stream = flujo
		efecto.volume_db = linear_to_db(volumen / 100.0)
		add_child(efecto)
		efecto.finished.connect(efecto.queue_free)
		efecto.play()
`;

  /** La escena del mapa lo llama al abrirse para enseñar el gráfico de la página activa. */
  const SCRIPT_MAPA_GODOT = `extends Node2D
## Al abrir el mapa, pone en cada evento el gráfico de la página que cumple sus condiciones.

func _ready() -> void:
	var ev := get_node_or_null("/root/RetabloEventos")
	if ev:
		ev.aplicar_graficos(self)
`;
  export const exportarJuegoGodot = (p: Proyecto, carpeta = "res://retablo"): { archivos: Archivo[]; avisos: string[] } => {
    const dir = (carpeta.startsWith("res://") ? carpeta : `res://${carpeta.replace(/^\/+/, "")}`).replace(/\/+$/, ""), archivos: Archivo[] = [], avisos = new Set<string>(), mapas = mapasDe(p);
    // Personajes.
    const conFotogramas = new Map<string, string>();
    for (const pj of p.personajes) { if (!pj.animaciones.length) { avisos.add(`${pj.nombre}: sin animaciones.`); continue; } archivos.push(...exportarGodot(pj, undefined, `${dir}/personajes/`).map(a => ({ ...a, ruta: `personajes/${a.ruta}` }))); conFotogramas.set(pj.id, `${dir}/personajes/${aId(pj.id)}.tres`); }
    // Mapas.
    const infoMapas: Obj[] = [], atlasDe = new Map<string, ({ x: number; y: number; w: number; h: number } | null)[][]>();
    for (const m of mapas) {
      const id = aId(m.id, "mapa"), tw = m.tesela.w, th = m.tesela.h, n = m.ancho * m.alto, claves = new Map<string, number>(), dibujos: Mapa[] = [];
      const tesela = (clave: string, bloque: Mapa): number => {
        let t = claves.get(clave);
        if (t === undefined) { t = dibujos.length; dibujos.push(bloque); claves.set(clave, t); }
        return t;
      };
      // Cada capa visible es una TileMapLayer. La colisión no va en las teselas: se funde en rectángulos de un StaticBody2D (menos formas y sin costuras entre casillas).
      const capas = m.capas.filter(c => c.visible).map(c => ({ c, leer: lectorDeCapa(p, m, c), celdas: new Array<number>(n).fill(-1) }));
      if (!capas.length) { avisos.add(`${m.nombre}: no tiene capas visibles.`); }
      for (let i = 0; i < n; i++) for (const capa of capas) { const b = capa.leer(i % m.ancho, Math.floor(i / m.ancho)); if (b) capa.celdas[i] = tesela(b.k, b.bloque); }
      const teselaDeEvento = (g: Grafico): number => { const h = hojasDe(p)[cad(g.hoja)]; if (!esHoja(h)) return -1; const r = rectDeTesela(h, num(g.tesela)), b = escalar(recortar(h.imagen, r.x, r.y, r.w, r.h), tw, th); return estaVacio(b) ? -1 : tesela(aBase64(new Uint8Array(b.d.buffer, b.d.byteOffset, b.d.byteLength)), b); };
      const indices = m.eventos.map(e => paginasDe(e).map(pg => pg.grafico.tipo === "tesela" ? teselaDeEvento(pg.grafico) : -1));
      const graficos = indices.map(pags => pags[0] ?? -1);
      // Atlas de teselas.
      const columnas = Math.max(1, Math.min(32, Math.ceil(Math.sqrt(Math.max(1, dibujos.length))))), filas = Math.max(1, Math.ceil(dibujos.length / columnas)), atlas = crearMapa(columnas * tw, filas * th);
      atlasDe.set(m.id, indices.map(pags => pags.map(t => t < 0 ? null : { x: (t % columnas) * tw, y: Math.floor(t / columnas) * th, w: tw, h: th })));
      dibujos.forEach((d, t) => pegar(atlas, d, (t % columnas) * tw, Math.floor(t / columnas) * th));
      archivos.push({ ruta: `mapas/${id}_teselas.png`, bytes: codificarPng(atlas) });
      const ts: string[] = [`[gd_resource type="TileSet" load_steps=3 format=3]`, "", `[ext_resource type="Texture2D" path="${dir}/mapas/${id}_teselas.png" id="1_teselas"]`, "", `[sub_resource type="TileSetAtlasSource" id="TileSetAtlasSource_1"]`, `texture = ExtResource("1_teselas")`, `texture_region_size = Vector2i(${tw}, ${th})`];
      dibujos.forEach((_d, t) => ts.push(`${t % columnas}:${Math.floor(t / columnas)}/0 = 0`));
      ts.push("", "[resource]", `tile_size = Vector2i(${tw}, ${th})`, `sources/0 = SubResource("TileSetAtlasSource_1")`);
      archivos.push({ ruta: `mapas/${id}_teselas.tres`, bytes: texto(ts) });
      // Escena.
      const personajesUsados = [...new Set(m.eventos.map(e => paginasDe(e)[0]).filter(pg => pg && pg.grafico.tipo === "personaje" && conFotogramas.has(cad(pg.grafico.personaje))).map(pg => cad(pg.grafico.personaje)))];
      const conTeselaSuelta = graficos.some(t => t >= 0), ext: string[] = [`[ext_resource type="Script" path="${dir}/retablo_mapa.gd" id="0_mapa"]`, `[ext_resource type="TileSet" path="${dir}/mapas/${id}_teselas.tres" id="1_teselas"]`];
      if (conTeselaSuelta) ext.push(`[ext_resource type="Texture2D" path="${dir}/mapas/${id}_teselas.png" id="2_imagen"]`);
      personajesUsados.forEach((pid, i) => ext.push(`[ext_resource type="SpriteFrames" path="${conFotogramas.get(pid)}" id="${i + 3}_${aId(pid)}"]`));
      const rects = fundirColision(m), subs = rects.map((r, k) => `[sub_resource type="RectangleShape2D" id="Rect_${k + 1}"]\nsize = Vector2(${r.w * tw}, ${r.h * th})\n`);
      const usados = new Set<string>(["Colision", "Eventos", "Inicio"]), raiz = nodo(m.nombre, new Set()), tscn: string[] = [`[gd_scene load_steps=${ext.length + subs.length + 1} format=3]`, "", ...ext, "", ...subs, `[node name=${cadena(raiz)} type="Node2D"]`, `script = ExtResource("0_mapa")`, `metadata/retablo_mapa = ${cadena(m.id)}`, `metadata/retablo_ancho = ${m.ancho}`, `metadata/retablo_alto = ${m.alto}`, ""];
      for (const capa of capas) {
        const bytes: number[] = [0, 0], u16 = (v: number): void => { bytes.push(v & 255, (v >> 8) & 255); };
        capa.celdas.forEach((t, i) => { if (t < 0) return; u16(i % m.ancho); u16(Math.floor(i / m.ancho)); u16(0); u16(t % columnas); u16(Math.floor(t / columnas)); u16(0); });
        let padre = ".";
        if (capa.c.parallax !== 1) { const pn = nodo(`Parallax_${capa.c.id}`, usados); tscn.push(`[node name=${cadena(pn)} type="Parallax2D" parent="."]`, `scroll_scale = Vector2(${decimal(capa.c.parallax)}, 1.0)`, ""); padre = pn; }
        tscn.push(`[node name=${cadena(nodo(capa.c.id, usados))} type="TileMapLayer" parent=${cadena(padre)}]`);
        if (esEncimaGd(capa.c)) tscn.push("z_index = 1");
        if (num(capa.c.opacidad, 1) < 1) tscn.push(`modulate = Color(1, 1, 1, ${decimal(num(capa.c.opacidad, 1))})`);
        tscn.push(`tile_map_data = PackedByteArray(${bytes.join(", ")})`, `tile_set = ExtResource("1_teselas")`, `metadata/retablo_nombre = ${cadena(capa.c.nombre)}`, "");
      }
      if (rects.length) { tscn.push(`[node name="Colision" type="StaticBody2D" parent="."]`, "collision_layer = 1", ""); rects.forEach((r, k) => tscn.push(`[node name="R${k + 1}" type="CollisionShape2D" parent="Colision"]`, `position = Vector2(${(r.x + r.w / 2) * tw}, ${(r.y + r.h / 2) * th})`, `shape = SubResource("Rect_${k + 1}")`, "")); }
      tscn.push(`[node name="Eventos" type="Node2D" parent="."]`, "y_sort_enabled = true", "");
      const nombresEv = new Set<string>();
      m.eventos.forEach((e, i) => {
        const pg = paginasDe(e)[0], nombreEv = nodo(e.nombre, nombresEv), x = e.x * tw + tw / 2, y = e.y * th + th, pj = pg ? p.personajes.find(q => q.id === pg.grafico.personaje) : undefined, indice = pj ? personajesUsados.indexOf(pj.id) : -1;
        if (pg && pj && indice >= 0) { const espejo = (pg.direccion === "izquierda") !== (pj.mira === "izquierda") && (pg.direccion === "izquierda" || pg.direccion === "derecha"), reposo = animacionDeRol(pj, "reposo") ?? pj.animaciones[0]; tscn.push(`[node name=${cadena(nombreEv)} type="AnimatedSprite2D" parent="Eventos"]`, `position = Vector2(${x}, ${y})`, `sprite_frames = ExtResource("${indice + 3}_${aId(pj.id)}")`, `animation = &${cadena(reposo.etiqueta || reposo.id)}`, "centered = false", `offset = Vector2(${espejo ? -(pj.lienzo.w - pj.ancla.x) : -pj.ancla.x}, ${-pj.ancla.y})`, ...(espejo ? ["flip_h = true"] : [])); }
        else if (graficos[i] >= 0) tscn.push(`[node name=${cadena(nombreEv)} type="Sprite2D" parent="Eventos"]`, `position = Vector2(${x}, ${y})`, `texture = ExtResource("2_imagen")`, "centered = false", `offset = Vector2(${-tw / 2}, ${-th})`, "region_enabled = true", `region_rect = Rect2(${(graficos[i] % columnas) * tw}, ${Math.floor(graficos[i] / columnas) * th}, ${tw}, ${th})`);
        else tscn.push(`[node name=${cadena(nombreEv)} type="Marker2D" parent="Eventos"]`, `position = Vector2(${x}, ${y})`);
        tscn.push(`metadata/retablo_evento = ${e.id}`, `metadata/retablo_casilla = Vector2i(${e.x}, ${e.y})`, "");
      });
      const ini = inicioDe(p); if (ini.mapa === m.id) tscn.push(`[node name="Inicio" type="Marker2D" parent="."]`, `position = Vector2(${ini.x * tw + tw / 2}, ${ini.y * th + th})`, "");
      archivos.push({ ruta: `mapas/${id}.tscn`, bytes: texto(tscn) });
      infoMapas.push({ id: m.id, nombre: m.nombre, padre: m.padre, escena: `${dir}/mapas/${id}.tscn`, ancho: m.ancho, alto: m.alto, tesela: { w: tw, h: th }, regiones: Array.from(m.regiones), colision: Array.from(m.colision) });
    }
    // Datos.
    // Sonidos: se copian a audio/ y datos.json dice dónde está cada uno (lo usa retablo_eventos.gd).
    const fuente = atlasDeFuente();
    archivos.push({ ruta: "fuente/fuente.png", bytes: codificarPng(fuente.imagen) });
    const rutasDeAudio: Record<string, string> = {};
    for (const [k, v] of Object.entries(comoObj(p.audio))) { const a = comoObj(v), d = cad(a.datos), coma = d.indexOf(","); if (coma < 0) continue; const original = cad(a.nombre, k), ruta = `audio/${aId(k, "sonido")}.${(/\.([a-z0-9]+)$/i.exec(original)?.[1] ?? "ogg").toLowerCase()}`; try { archivos.push({ ruta, bytes: deBase64(d.slice(coma + 1)) }); rutasDeAudio[k] = `${dir}/${ruta}`; } catch { avisos.add(`No se pudo leer el sonido «${original}».`); } }
    const datos = { formato: "retablo-datos", version: VERSION_FORMATO, nombre: p.nombre, audio: rutasDeAudio, fuente: { imagen: `${dir}/fuente/fuente.png`, alto: ALTO_FUENTE, glifos: fuente.glifos, iconos: fuente.iconos, colores: COLORES_TEXTO }, ajustes: p.ajustes, sistema: p.sistema, interruptores: p.interruptores, variables: p.variables, mapas: infoMapas,
      personajes: p.personajes.map(pj => ({ id: pj.id, nombre: pj.nombre, arma: pj.arma, ancla: pj.ancla, mira: pj.mira, lienzo: pj.lienzo, fotogramas: conFotogramas.get(pj.id) ?? "" })), ...p.datos,
      atributosPorNivel: Object.fromEntries(fichasDe(p, "clases").map(c => [c.id, Object.fromEntries(ATRIBUTOS.map(a => [a, Array.from({ length: NIVEL_MAXIMO }, (_x, i) => valorDeCurva(comoObj(c.curvas)[a], i + 1))]))])) };
    const eventos = { formato: "retablo-eventos", mapas: Object.fromEntries(mapas.map(m => {
      const clon = clonar(m.eventos);
      const rects = atlasDe.get(m.id) ?? [];
      clon.forEach((e, i) => paginasDe(e).forEach((pg, pi) => { const r = rects[i]?.[pi]; if (r) pg.grafico.atlas = r; }));
      return [m.id, clon];
    })), comunes: eventosComunesDe(p) };
    archivos.push({ ruta: "datos/datos.json", bytes: textoABytes(JSON.stringify(datos, null, 1) + "\n") }, { ruta: "datos/eventos.json", bytes: textoABytes(JSON.stringify(eventos, null, 1) + "\n") });
    const T = "\t";
    archivos.push({ ruta: "retablo_datos.gd", bytes: texto([
      "extends Node", "## Datos exportados desde RETABLO.", "## Añade este script como Autoload (Proyecto > Configuración del proyecto > Autoload) con el nombre RetabloDatos.", "",
      `const CARPETA := ${cadena(dir)}`, "", "var datos: Dictionary = {}", "var eventos: Dictionary = {}", "var interruptores: Dictionary = {}", "var variables: Dictionary = {}", "", "",
      "func _ready() -> void:", `${T}datos = _leer(CARPETA + "/datos/datos.json")`, `${T}eventos = _leer(CARPETA + "/datos/eventos.json")`, "", "",
      "func _leer(ruta: String) -> Dictionary:", `${T}if not FileAccess.file_exists(ruta):`, `${T}${T}push_error("RETABLO: no existe " + ruta)`, `${T}${T}return {}`, `${T}var resultado: Variant = JSON.parse_string(FileAccess.get_file_as_string(ruta))`, `${T}if resultado is Dictionary:`, `${T}${T}return resultado`, `${T}push_error("RETABLO: no se pudo leer " + ruta)`, `${T}return {}`, "", "",
      "## Ficha de una lista de la base de datos (actores, clases, habilidades, objetos, equipo, enemigos, grupos, estados).", "func ficha(lista: String, id: int) -> Dictionary:", `${T}for f in datos.get(lista, []):`, `${T}${T}if int(f.get("id", 0)) == id:`, `${T}${T}${T}return f`, `${T}return {}`, "", "",
      "## Valor de un atributo (pv, pm, atq, def, mag, vel) de una clase a un nivel.", "func atributo(clase: int, nombre: String, nivel: int) -> int:", `${T}var tabla: Array = datos.get("atributosPorNivel", {}).get(str(clase), {}).get(nombre, [])`, `${T}if tabla.is_empty():`, `${T}${T}return 0`, `${T}return int(tabla[clampi(nivel, 1, tabla.size()) - 1])`, "", "",
      "## Información de un mapa: nombre, escena, tamaño, colisión y regiones.", "func mapa(id: String) -> Dictionary:", `${T}for m in datos.get("mapas", []):`, `${T}${T}if m.get("id", "") == id:`, `${T}${T}${T}return m`, `${T}return {}`, "", "",
      "## Carga la escena de un mapa.", "func escena_de_mapa(id: String) -> PackedScene:", `${T}var ruta: String = mapa(id).get("escena", "")`, `${T}if ruta == "" or not ResourceLoader.exists(ruta):`, `${T}${T}return null`, `${T}return load(ruta) as PackedScene`, "", "",
      "## Eventos de un mapa, con sus páginas y comandos tal como los guarda RETABLO.", "func eventos_de_mapa(id: String) -> Array:", `${T}return eventos.get("mapas", {}).get(id, [])`, "", "",
      "func evento_comun(id: int) -> Dictionary:", `${T}for e in eventos.get("comunes", []):`, `${T}${T}if int(e.get("id", 0)) == id:`, `${T}${T}${T}return e`, `${T}return {}`, "", "",
      "## ¿Se puede pisar esa casilla del mapa?", "func se_puede_pasar(id: String, x: int, y: int) -> bool:", `${T}var m := mapa(id)`, `${T}if m.is_empty() or x < 0 or y < 0 or x >= int(m.ancho) or y >= int(m.alto):`, `${T}${T}return false`, `${T}return int(m.colision[y * int(m.ancho) + x]) == 0`]) });
    archivos.push({ ruta: "retablo_eventos.gd", bytes: textoABytes(SCRIPT_EVENTOS_GODOT) });
    archivos.push({ ruta: "retablo_mapa.gd", bytes: textoABytes(SCRIPT_MAPA_GODOT) });
    archivos.push({ ruta: "LEEME_GODOT.txt", bytes: textoABytes(`${p.nombre} · exportado desde RETABLO para Godot 4.3 o posterior\n\n1. Copia el contenido de este paquete en la carpeta ${dir} de tu proyecto.\n2. Añade ${dir}/retablo_datos.gd como Autoload con el nombre RetabloDatos y, después, ${dir}/retablo_eventos.gd con el nombre RetabloEventos.\n3. Abre las escenas de ${dir}/mapas: cada capa es una TileMapLayer, la colisión es el nodo «Colision» (rectángulos fundidos en un StaticBody2D) y los eventos son nodos hijos de «Eventos». Al abrir la escena, retablo_mapa.gd pide el gráfico de la página que cumple sus condiciones. También cambia al modificar un interruptor, una variable, un objeto o un interruptor local.\n4. Para lanzar un evento desde tu juego: await RetabloEventos.ejecutar_evento("id_del_mapa", id_del_evento). Al teletransportarse cambia de escena y emite la señal «teletransporte(mapa, x, y, direccion)» para que coloques al jugador.\n\nretablo_eventos.gd ejecuta texto, elecciones, interruptores, variables, interruptores locales, oro, objetos, ramas, bucles, etiquetas, esperar, teletransporte, sonido, música y eventos comunes; el resto de comandos (combate, tiendas, rutas, efectos de pantalla…) se queda en ${dir}/datos/eventos.json para que lo programes a tu gusto. El texto se dibuja con la fuente de píxel de fuente/fuente.png, con los colores \\C y los iconos \\I.\nGodot crea los archivos .import y los identificadores uid la primera vez que abre el proyecto: no hace falta copiarlos.\n`) });
    if (!mapas.length) avisos.add("El proyecto no tiene mapas.");
    avisos.add("Godot recibe los mapas, los personajes y los datos; retablo_eventos.gd ejecuta los comandos básicos de los eventos (texto, elecciones, interruptores, variables, oro, objetos, ramas, bucles, esperar, teletransporte y sonido) y deja el resto como datos.");
    return { archivos, avisos: [...avisos] };
  };
}
