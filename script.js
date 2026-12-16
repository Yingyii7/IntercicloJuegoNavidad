"use strict";
const COLORES = [
    { nombre: "verde", hex: "#22c55e" },
    { nombre: "rojo", hex: "#e11d1d" },
    { nombre: "amarillo", hex: "#facc15" },
    { nombre: "naranja", hex: "#f97316" },
    { nombre: "rosa", hex: "#f472b6" },
    { nombre: "azul", hex: "#3b82f6" },
    { nombre: "morado", hex: "#a855f7" },
    { nombre: "burdeo", hex: "#6b0f24" },
];

const NOMBRES = COLORES.map((c) => c.nombre);
const HEX = Object.fromEntries(COLORES.map((c) => [c.nombre, c.hex]));

const MAX_VIDAS = 3;
const TOTAL_NIVELES = 3;
const PASO_RELOJ_MS = 100;
const RETRASO_TRAS_ACIERTO_MS = 750;
const RETRASO_TRAS_FALLO_MS = 1100;
const DURACION_PULSACION_MS = 200;
const RONDAS_PARA_BARAJAR = 2;
const MAX_RANKING = 10;
const CLAVE_RANKING = "ilumina-el-arbol:ranking";

// Configuración por nivel
const CONFIG_NIVELES = {
    1: { rondas: 3, longitudPatron: 3, tiempoPorPatron: 7.5, tiempoMemorizarMs: 3000 },
    2: { rondas: 3, longitudPatron: 4, tiempoPorPatron: 6.5, tiempoMemorizarMs: 6000 },
    3: { rondas: 3, longitudPatron: 5, tiempoPorPatron: 5.5, tiempoMemorizarMs: 9000 },
};

// Huecos del árbol en unidades del viewBox 100 x 110
const HUECOS = [
  [32, 61], // 0
  [50, 24], // 1
  [41, 44], // 2
  [24, 79], // 3
  [68, 61], // 4
  [59, 44], // 5
  [50, 80], // 6
  [76, 79], // 7
];

// Forma de las ramas y posición de las luces del árbol
const RAMAS = [
    { apice: 46, base: 86, semi: 36, dientes: 5 },
    { apice: 26, base: 60, semi: 25, dientes: 4 },
    { apice: 11, base: 36, semi: 15, dientes: 3 },
];

const LUCES = [
    [39, 34, "#fde68a"],
    [61, 34, "#bae6fd"],
    [50, 38, "#fbbf24"],
    [41, 57, "#bae6fd"],
    [50, 55, "#fde68a"],
    [59, 57, "#fbbf24"],
    [50, 68, "#bae6fd"],
    [30, 72, "#fde68a"],
    [70, 72, "#fbbf24"],
    [37, 84, "#fbbf24"],
    [63, 84, "#fde68a"],
];

const MENSAJE_INICIO = "Pulsa «Iniciar partida» para encender el árbol.";

const ICONO_CORAZON =
    '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>';
const ICONO_CHECK =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';

/* ============ UTILIDADES ============ */

const $ = (id) => document.getElementById(id);

const aleatorio = (n) => Math.floor(Math.random() * n);

function generarPatron(longitud) {
    return Array.from({ length: longitud }, () => NOMBRES[aleatorio(NOMBRES.length)]);
}

/** Permutación aleatoria de los índices 0..n-1 (Fisher–Yates) */
function generarPermutacion(n) {
    const indices = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
        const j = aleatorio(i + 1);
        [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices;
}

/** Milisegundos → "m:ss.d" */
function formatearTiempo(ms) {
    const decimas = Math.max(0, Math.round(ms / 100));
    const minutos = Math.floor(decimas / 600);
    const segundos = Math.floor((decimas % 600) / 10);
    return `${minutos}:${String(segundos).padStart(2, "0")}.${decimas % 10}`;
}

/** Evita inyectar HTML cuando se muestra texto escrito por el jugador */
function escapeHtml(texto) {
    return String(texto).replace(/[&<>"']/g, (c) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[c]);
}

/** Mezcla un color hex con blanco o negro. `cantidad` entre 0 y 1 */
function mezclar(hex, hacia, cantidad) {
    const n = parseInt(hex.slice(1), 16);
    const canales = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const destino = hacia === "blanco" ? 255 : 0;
    const [r, g, b] = canales.map((v) => Math.round(v + (destino - v) * cantidad));
    return `rgb(${r}, ${g}, ${b})`;
}

/* ============ ESTADO DEL JUEGO ============ */

function estadoInicial() {
    return {
        nivel: 1,
        rondaActual: 0,
        rondasTotales: 0,
        puntos: 0,
        vidas: MAX_VIDAS,
        patron: [],
        indicePaso: 0,
        patronVisible: false,
        numeroPatron: 0,
        juegoActivo: false,
        enCurso: false,
        esperandoSiguienteRonda: false,
        tiempoLimite: CONFIG_NIVELES[1].tiempoPorPatron,
        tiempoRestante: CONFIG_NIVELES[1].tiempoPorPatron,
        tiempoJugadoMs: 0,
        disposicion: [...NOMBRES], // color en cada hueco
        barajarPendiente: false,
        mensaje: MENSAJE_INICIO,
        tono: "neutro",
        overlay: null,
        contadorErrores: 0,
    };
}

let estado = estadoInicial();
let temporizadores = { reloj: null, memo: null, siguiente: null };
let ranking = [];
let resaltadoId = null;
let firmaFichas = "";
let overlayResultado = null; // { id, posicion, nombre } tras guardar en el ranking
let overlayOmitido = false;  // el jugador ha elegido no guardar

/* ============ TEMPORIZADORES ============ */

function limpiarTemporizadores() {
    clearInterval(temporizadores.reloj);
    clearTimeout(temporizadores.memo);
    clearTimeout(temporizadores.siguiente);
    temporizadores = { reloj: null, memo: null, siguiente: null };
}

function arrancarReloj() {
    if (temporizadores.reloj) return;
    temporizadores.reloj = setInterval(tick, PASO_RELOJ_MS);
}

function detenerReloj() {
    clearInterval(temporizadores.reloj);
    temporizadores.reloj = null;
}

/* ============ FLUJO DE LA PARTIDA ============ */

function comenzarPartida() {
    limpiarTemporizadores();
    const erroresPrevios = estado.contadorErrores;
    estado = estadoInicial();
    estado.contadorErrores = erroresPrevios;
    estado.enCurso = true;
    estado.juegoActivo = true;
    ocultarOverlay();
    prepararRonda();
    renderizar();
}

function pararPartida() {
    limpiarTemporizadores();
    const erroresPrevios = estado.contadorErrores;
    estado = estadoInicial();
    estado.contadorErrores = erroresPrevios;
    estado.mensaje = MENSAJE_INICIO;
    ocultarOverlay();
    renderizar();
}

/** Genera un patrón nuevo y lo muestra para memorizar */
function prepararRonda() {
    const cfg = CONFIG_NIVELES[estado.nivel];

    if (estado.barajarPendiente) {
        const permutacion = generarPermutacion(NOMBRES.length);
        estado.disposicion = permutacion.map((origen) => estado.disposicion[origen]);
        estado.barajarPendiente = false;
        mostrarAvisoBarajado();
    }

    detenerReloj();
    estado.esperandoSiguienteRonda = false;
    estado.patron = generarPatron(cfg.longitudPatron);
    estado.indicePaso = 0;
    estado.patronVisible = true;
    estado.numeroPatron += 1;
    estado.tiempoLimite = cfg.tiempoPorPatron;
    estado.tiempoRestante = cfg.tiempoPorPatron;

    estado.mensaje = "¡Memoriza el patrón!";
    estado.tono = "neutro";

    temporizadores.memo = setTimeout(ocultarPatron, cfg.tiempoMemorizarMs);
    estado.memoFin = Date.now() + cfg.tiempoMemorizarMs;
    reiniciarBarraMemo(cfg.tiempoMemorizarMs);
    renderizar();
}

/** Tras la memorización: se oculta el patrón y empieza el tiempo de respuesta */
function ocultarPatron() {
    temporizadores.memo = null;
    if (!estado.juegoActivo || estado.esperandoSiguienteRonda || !estado.patronVisible) return;
    estado.patronVisible = false;
    estado.mensaje = "¡Ahora repítelo de memoria!";
    estado.tono = "neutro";
    arrancarReloj();
    renderizar();
}

// Fase de memorización: patrón visible y con la cuenta atrás de memoria en marcha
function estaMemorizando() {
    return estado.patronVisible && temporizadores.memo !== null;
}

function alternarPausa() {
    if (!estado.juegoActivo) return;
    estado.pausado = !estado.pausado;

    if (estado.pausado) {
        // Se guarda lo que faltaba y se detienen todos los temporizadores
        estado.memoRestante = estado.memoFin - Date.now();
        clearTimeout(temporizadores.memo);
        clearTimeout(temporizadores.siguiente);
        detenerReloj();
        estado.mensajeAnterior = estado.mensaje;
        estado.mensaje = "Partida en pausa.";
    } else {
        estado.mensaje = estado.mensajeAnterior;
        if (estado.esperandoSiguienteRonda) {
        temporizadores.siguiente = setTimeout(prepararRonda, RETRASO_TRAS_ACIERTO_MS);
        } else if (estaMemorizando()) {
        temporizadores.memo = setTimeout(ocultarPatron, estado.memoRestante);
        estado.memoFin = Date.now() + estado.memoRestante;
        } else {
        arrancarReloj();
        }
    }
    renderizar();
}

function tick() {
    if (!estado.juegoActivo || estado.esperandoSiguienteRonda || estaMemorizando()) return;
    estado.tiempoJugadoMs += PASO_RELOJ_MS;
    estado.tiempoRestante = Math.round((estado.tiempoRestante - PASO_RELOJ_MS / 1000) * 10) / 10;
    if (estado.tiempoRestante <= 0) {
        estado.tiempoRestante = 0;
        fallo("¡Se acabó el tiempo para este patrón!");
        return;
    }
    renderizar();
}

function pulsarColor(color) {
    if (!estado.juegoActivo || estado.esperandoSiguienteRonda || estado.pausado || estaMemorizando()) return;

    destellar(color);
    const esperado = estado.patron[estado.indicePaso];

    if (color !== esperado) {
        fallo(`Pulsaste ${color} y tocaba ${esperado}.`);
        return;
    }

    estado.indicePaso += 1;
    estado.puntos += 10 * estado.nivel;

    if (estado.indicePaso >= estado.patron.length) {
        completarRonda();
        return;
    }

  // Sin pistas: no se dice el siguiente color
    estado.mensaje = `¡Bien! Sigue con el patrón de memoria (${estado.indicePaso}/${estado.patron.length}).`;
    estado.tono = "exito";
    renderizar();
}

function completarRonda() {
    detenerReloj();
    estado.esperandoSiguienteRonda = true;
    estado.rondaActual += 1;
    estado.rondasTotales += 1;
    if (estado.rondasTotales % RONDAS_PARA_BARAJAR === 0) {
        estado.barajarPendiente = true;
    }

    const cfg = CONFIG_NIVELES[estado.nivel];

    if (estado.rondaActual < cfg.rondas) {
        estado.mensaje = "¡Patrón completado! Preparando siguiente...";
        estado.tono = "exito";
        temporizadores.siguiente = setTimeout(prepararRonda, RETRASO_TRAS_ACIERTO_MS);
        renderizar();
        return;
    }

    if (estado.nivel < TOTAL_NIVELES) {
        const nivelAnterior = estado.nivel;
        estado.nivel += 1;
        estado.rondaActual = 0;
        estado.juegoActivo = false;
        estado.mensaje = `¡Nivel ${nivelAnterior} superado!`;
        estado.tono = "exito";
        abrirOverlay({ tipo: "nivel", nivelAnterior, nivelNuevo: estado.nivel });
    } else {
        estado.juegoActivo = false;
        estado.enCurso = false;
        estado.mensaje = "¡Has iluminado el árbol por completo!";
        estado.tono = "exito";
        abrirOverlay({
        tipo: "victoria",
        puntos: estado.puntos,
        vidas: estado.vidas,
        tiempoMs: estado.tiempoJugadoMs,
        });
    }
    renderizar();
}

function fallo(motivo) {
    if (!estado.juegoActivo || estado.esperandoSiguienteRonda) return;

    detenerReloj();
    estado.esperandoSiguienteRonda = true;
    estado.vidas = Math.max(0, estado.vidas - 1);
    estado.contadorErrores += 1;
    estado.tono = "error";
    animarError();

    if (estado.vidas <= 0) {
        estado.juegoActivo = false;
        estado.enCurso = false;
        estado.mensaje = `${motivo} Te has quedado sin vidas.`;
        abrirOverlay({ tipo: "derrota", motivo, nivel: estado.nivel, puntos: estado.puntos });
        renderizar();
        return;
    }

    estado.mensaje = `${motivo} Te queda(n) ${estado.vidas} vida(s). Mostrando nuevo patrón...`;
    temporizadores.siguiente = setTimeout(prepararRonda, RETRASO_TRAS_FALLO_MS);
    renderizar();
}

/** Botón de la ventana: empezar el siguiente nivel o jugar de nuevo */
function continuarTrasOverlay() {
    if (estado.overlay && estado.overlay.tipo === "nivel") {
        estado.overlay = null;
        ocultarOverlay();
        estado.juegoActivo = true;
        prepararRonda();
        renderizar();
        return;
    }
    comenzarPartida();
}

/* ============ EFECTOS VISUALES ============ */

function destellar(color) {
    const bola = document.querySelector(`.bola[data-color="${color}"]`);
    if (!bola) return;
    bola.classList.add("encendida");
    setTimeout(() => bola.classList.remove("encendida"), DURACION_PULSACION_MS);
}

function animarError() {
    const fichas = $("fichas");
    fichas.classList.remove("sacudir");
    void fichas.offsetWidth; // reinicia la animación
    fichas.classList.add("sacudir");
}

function mostrarAvisoBarajado() {
    const aviso = $("avisoBarajado");
    aviso.classList.remove("mostrar");
    void aviso.offsetWidth;
    aviso.classList.add("mostrar");
}

/** Crea la barra de memorización de nuevo para que la animación empiece desde cero */
function reiniciarBarraMemo(ms) {
    const memo = $("memo");
    memo.innerHTML = '<div class="memo-barra"></div>';
    memo.firstElementChild.style.animationDuration = `${ms}ms`;
}

/* ============ RANKING ============ */

function validarEntrada(e) {
    return (
        e &&
        typeof e.id === "string" &&
        typeof e.nombre === "string" &&
        typeof e.tiempoMs === "number" &&
        typeof e.puntos === "number" &&
        typeof e.fecha === "string"
    );
}

function ordenarRanking(lista) {
    return [...lista].sort(
        (a, b) => a.tiempoMs - b.tiempoMs || b.puntos - a.puntos || a.fecha.localeCompare(b.fecha),
    );
}

function leerRanking() {
    try {
        const datos = JSON.parse(localStorage.getItem(CLAVE_RANKING) || "[]");
        return Array.isArray(datos) ? ordenarRanking(datos.filter(validarEntrada)).slice(0, MAX_RANKING) : [];
    } catch (_) {
        return [];
    }
}

function escribirRanking() {
    try {
        localStorage.setItem(CLAVE_RANKING, JSON.stringify(ranking));
    } catch (_) {
        /* sin almacenamiento: el ranking solo dura la sesión */
    }
}

function entraEnRanking(tiempoMs) {
    return ranking.length < MAX_RANKING || tiempoMs < ranking[ranking.length - 1].tiempoMs;
}

function guardarEnRanking(nombre, tiempoMs, puntos) {
    const entrada = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        nombre,
        tiempoMs,
        puntos,
        fecha: new Date().toISOString(),
    };
    const lista = ordenarRanking([...ranking, entrada]).slice(0, MAX_RANKING);
    const indice = lista.findIndex((e) => e.id === entrada.id);
    if (indice < 0) return null;

    ranking = lista;
    escribirRanking();
    resaltadoId = entrada.id;
    return { id: entrada.id, posicion: indice + 1, nombre };
}

function borrarRanking() {
    if (!window.confirm("¿Seguro que quieres borrar todo el ranking?")) return;
    ranking = [];
    resaltadoId = null;
    try {
        localStorage.removeItem(CLAVE_RANKING);
    } catch (_) {
        /* ignorado */
    }
    renderRanking();
    renderizar();
}

/* ============ RENDER ============ */

function renderizar() {
    renderMarcador();
    renderArbol();
    renderFichas();
    renderPanel();
}

function renderMarcador() {
    const cfg = CONFIG_NIVELES[estado.nivel];

    $("nivel").textContent = estado.nivel;
    $("ronda").textContent = estado.rondaActual;
    $("rondasMeta").textContent = cfg.rondas;
    $("puntos").textContent = estado.puntos;
    $("tiempoPartida").textContent = formatearTiempo(estado.tiempoJugadoMs);
    $("mejorTiempo").textContent = ranking.length ? formatearTiempo(ranking[0].tiempoMs) : "—";

    const vidas = $("vidas");
    if (!vidas.children.length || vidas.dataset.v !== String(estado.vidas)) {
        vidas.dataset.v = String(estado.vidas);
        vidas.setAttribute("aria-label", `${estado.vidas} de ${MAX_VIDAS} vidas`);
        vidas.innerHTML = Array.from(
        { length: MAX_VIDAS },
        (_, i) =>
            `<svg class="corazon ${i < estado.vidas ? "activo" : ""}" viewBox="0 0 24 24" aria-hidden="true">${ICONO_CORAZON}</svg>`,
        ).join("");
    }

    document.querySelectorAll("#tablaNiveles tr").forEach((fila) => {
        fila.classList.toggle("actual", Number(fila.dataset.nivel) === estado.nivel);
    });

    $("infoNivel").textContent = `${cfg.longitudPatron} colores · ${(cfg.tiempoMemorizarMs / 1000).toFixed(1)}s para memorizar`;

    const etiqueta = $("etiquetaEstado");
    if (estado.enCurso) {
        etiqueta.className = "etiqueta-estado en-juego";
        etiqueta.innerHTML = `<span class="punto-vivo" aria-hidden="true"></span> En juego · Nivel ${estado.nivel}`;
    } else {
        etiqueta.className = "etiqueta-estado listo";
        etiqueta.textContent = "▶ Listo para jugar · pulsa «Iniciar partida»";
    }
}

function renderArbol() {
    $("arbol").classList.toggle("iluminado", estado.juegoActivo);
    document.querySelectorAll(".bola").forEach((bola) => {
        const hueco = estado.disposicion.indexOf(bola.dataset.color);
        const [x, y] = HUECOS[hueco];
        bola.style.left = `${x}%`;
        bola.style.top = `${(y / 110) * 100}%`;
    });
}

function renderFichas() {
    const cfg = CONFIG_NIVELES[estado.nivel];
    const enJuego = estado.juegoActivo && !estado.esperandoSiguienteRonda;
    const repitiendo = enJuego && !estaMemorizando();
    const huecos = Math.max(estado.patron.length, cfg.longitudPatron);

    // Solo se reconstruyen si cambia algo (así las animaciones no se reinician)
    const firma = [estado.numeroPatron, estado.patron.join(), estado.indicePaso, estado.patronVisible, repitiendo, huecos].join("|");
    if (firma === firmaFichas) return;
    firmaFichas = firma;

    $("fichas").innerHTML = Array.from({ length: huecos }, (_, i) => {
        const color = estado.patron[i];
        if (!color) return '<span class="ficha hueco" aria-hidden="true"></span>';

        const completada = i < estado.indicePaso;
        const siguiente = i === estado.indicePaso && repitiendo;
        const oculta = !estado.patronVisible && !completada;

        const clases = ["ficha", completada && "completada", siguiente && "siguiente", oculta && "oculta"]
        .filter(Boolean)
        .join(" ");
        const estilo = oculta ? "" : `background:${HEX[color]};`;
        const contenido = oculta
        ? '<span class="signo" aria-hidden="true">?</span>'
        : completada
            ? ICONO_CHECK
            : "";
        const textoSr = oculta
        ? `Paso ${i + 1}: oculto`
        : `${i + 1}: ${color}${completada ? " (acertado)" : siguiente ? " (siguiente)" : ""}`;

        return `<span class="${clases}" style="${estilo}" title="${oculta ? "Color oculto" : `Color ${color}`}">${contenido}<span class="sr">${textoSr}</span></span>`;
    }).join("");
}

function renderPanel() {
    const memorizando = estado.juegoActivo && !estado.esperandoSiguienteRonda && estaMemorizando();
    const repitiendo = estado.juegoActivo && !estado.esperandoSiguienteRonda && !estaMemorizando();

    $("memo").hidden = !memorizando;

    const mensaje = $("mensaje");
    mensaje.textContent = estado.mensaje;
    mensaje.className = `estado tono-${estado.tono}`;

    const fraccion =
        estado.tiempoLimite > 0 ? Math.max(0, Math.min(1, estado.tiempoRestante / estado.tiempoLimite)) : 0;
    const barra = $("barraTiempo");
    barra.style.width = `${fraccion * 100}%`;
    barra.className = `barra ${fraccion > 0.5 ? "verde" : fraccion > 0.25 ? "amarilla" : "roja"}`;
    barra.setAttribute("aria-valuenow", String(Math.max(0, estado.tiempoRestante).toFixed(1)));

    $("tiempoRestante").textContent = Math.max(0, estado.tiempoRestante).toFixed(1);
    $("contenedorTiempo").classList.toggle("urgente", fraccion <= 0.25 && repitiendo);

    const boton = $("btnAccion");
    const textoBoton = estado.enCurso ? "↻ Reiniciar partida" : "▶ Iniciar partida";
    const claseBoton = estado.enCurso ? "btn btn-parar" : "btn btn-iniciar";
    if (boton.textContent !== textoBoton) boton.textContent = textoBoton;
    if (boton.className !== claseBoton) boton.className = claseBoton;

    const pausa = $("btnPausa");
    pausa.hidden = !estado.juegoActivo;
    pausa.textContent = estado.pausado ? "▶ Reanudar" : "⏸ Pausar";
    // En pausa se tapa el patrón para que no se pueda memorizar de más
    $("fichas").style.visibility = estado.pausado ? "hidden" : "visible";
    document.querySelector(".memo-barra").style.animationPlayState = estado.pausado ? "paused" : "running";
}

function renderRanking() {
    const contenedor = $("rankingContenido");
    $("btnBorrar").hidden = ranking.length === 0;

    if (!ranking.length) {
        contenedor.innerHTML =
        '<p class="vacio">Aún no hay tiempos. ¡Completa los 3 niveles para ser el primero!</p>';
        return;
    }

    const medallas = ["🥇", "🥈", "🥉"];
    const filas = ranking
        .map(
        (e, i) => `
            <tr class="${e.id === resaltadoId ? "resaltada" : ""}">
            <td>${medallas[i] ?? i + 1}</td>
            <td class="nombre">${escapeHtml(e.nombre)}</td>
            <td class="der negrita">${formatearTiempo(e.tiempoMs)}</td>
            <td class="der">${e.puntos}</td>
            <td class="der">${new Date(e.fecha).toLocaleDateString("es-ES")}</td>
        </tr>`,
    )
    .join("");

    contenedor.innerHTML = `
    <div class="tabla-scroll">
        <table class="tabla">
            <thead>
            <tr>
                <th>#</th>
                <th>Jugador</th>
                <th class="der">Tiempo</th>
                <th class="der">Puntos</th>
                <th class="der">Fecha</th>
            </tr>
            </thead>
            <tbody>${filas}</tbody>
        </table>
    </div>`;
}

/* ============ VENTANA EMERGENTE ============ */

function abrirOverlay(datos) {
    estado.overlay = datos;
    overlayResultado = null;
    overlayOmitido = false;
    pintarOverlay();
}

function ocultarOverlay() {
    $("overlay").classList.add("oculta");
    $("overlayCaja").innerHTML = "";
}

function tarjetasDato(pares, columnas) {
    const celdas = pares
        .map(([etiqueta, valor]) => `<div class="dato-overlay"><p>${etiqueta}</p><strong>${valor}</strong></div>`)
        .join("");
    return `<div class="datos-overlay" style="grid-template-columns: repeat(${columnas}, minmax(0, 1fr))">${celdas}</div>`;
}

function pintarOverlay() {
    const o = estado.overlay;
    if (!o) return;

    let icono;
    let titulo;
    let subtitulo = "";
    let texto;
    let datos = "";
    let textoBoton;
    let textoSecundario = "Volver al inicio";
    let claseAcento;

    if (o.tipo === "nivel") {
        const cfg = CONFIG_NIVELES[o.nivelNuevo];
        icono = "⭐";
        titulo = `¡Nivel ${o.nivelAnterior} superado!`;
        subtitulo = `Pasas al Nivel ${o.nivelNuevo}`;
        texto = `En el <strong>Nivel ${o.nivelNuevo}</strong> los patrones son más rápidos y largos y hay menos tiempo para memorizar.`;
        textoBoton = `Empezar Nivel ${o.nivelNuevo}`;
        textoSecundario = "Parar y volver al inicio";
        claseAcento = "btn-oro";
        datos = tarjetasDato(
        [
            ["Rondas", cfg.rondas],
            ["Colores", cfg.longitudPatron],
            ["Tiempo", `${cfg.tiempoPorPatron} s`],
        ],
        3,
        );
    } else if (o.tipo === "derrota") {
        icono = "💔";
        titulo = "Fin de la partida";
        texto = `${o.motivo} Te has quedado sin vidas.`;
        textoBoton = "Jugar de nuevo";
        claseAcento = "btn-iniciar";
        datos = tarjetasDato([["Nivel", o.nivel], ["Puntos", o.puntos]], 2);
    } else {
        icono = "🏆";
        titulo = "¡Árbol iluminado!";
        texto = "Has completado los 3 niveles.";
        textoBoton = "Jugar de nuevo";
        claseAcento = "btn-iniciar";
        datos = tarjetasDato(
        [["Tiempo", formatearTiempo(o.tiempoMs)], ["Puntos", o.puntos], ["Vidas", o.vidas]],
        3,
        );
        if (overlayResultado) {
        texto = `Guardado, ${escapeHtml(overlayResultado.nombre)}: puesto ${overlayResultado.posicion}.`;
        } else if (!overlayOmitido && entraEnRanking(o.tiempoMs)) {
        datos += `<form id="formRanking" class="form-ranking">
            <input id="nombreJugador" maxlength="16" placeholder="Tu nombre" aria-label="Tu nombre" required>
            <button class="btn btn-oro">Guardar</button>
            <button type="button" class="enlace-borrar" data-accion="omitir">No guardar</button>
        </form>`;
        }
    }

    $("overlayCaja").innerHTML = `
        <p class="overlay-icono" aria-hidden="true">${icono}</p>
        <h2 id="overlayTitulo">${titulo}</h2>
        ${subtitulo ? `<p><strong>${subtitulo}</strong></p>` : ""}
        <p>${texto}</p>
        ${datos}
        <div class="acciones">
        <button type="button" class="btn ${claseAcento}" data-accion="continuar">${textoBoton}</button>
        <button type="button" class="enlace-borrar" data-accion="inicio">${textoSecundario}</button>
        </div>`;
    $("overlay").classList.remove("oculta");
}

/* ============ CONSTRUCCIÓN INICIAL ============ */

function dibujarArbol() {
    const ramas = RAMAS.map(({ apice, base, semi, dientes }) => {
        const paso = (semi * 2) / dientes;
        let d = `M50 ${apice} L${50 + semi} ${base}`;
        for (let i = 1; i <= dientes; i++) {
        const x = 50 + semi - paso * i;
        d += ` Q${x + paso / 2} ${base - 5} ${x} ${base}`;
        }
        return `<path d="${d} Z" fill="#15803d" stroke="#166534" stroke-width="1"/>`;
    }).join("");

    const luces = LUCES.map(
        ([x, y, c], i) => `<g class="luz" style="animation-delay:${(i % 5) * 0.4}s">
        <circle class="halo-luz" cx="${x}" cy="${y}" r="3" fill="${c}"/>
        <circle class="nucleo-luz" cx="${x}" cy="${y}" r="1.1" fill="${c}"/></g>`,
    ).join("");

    $("svgArbol").innerHTML = `
        <rect x="45" y="85" width="10" height="14" rx="2" fill="#78350f"/>
        ${ramas}${luces}
        <circle class="estrella-halo" cx="50" cy="9" r="8" fill="#fde047" fill-opacity="0.4"/>
        <path d="M50 2 L52 7 L57 7.5 L53 11 L54.5 16 L50 13 L45.5 16 L47 11 L43 7.5 L48 7 Z" fill="#facc15"/>`;
}

function crearBolas() {
    COLORES.forEach(({ nombre, hex }, i) => {
        const bola = document.createElement("button");
        bola.type = "button";
        bola.className = "bola";
        bola.dataset.color = nombre;
        bola.setAttribute("aria-label", `Bola ${nombre}, tecla ${i + 1}`);
        bola.style.setProperty("--c", hex);
        bola.style.setProperty("--claro", mezclar(hex, "blanco", 0.55));
        bola.style.setProperty("--oscuro", mezclar(hex, "negro", 0.5));
        bola.innerHTML = `<span class="cordel"></span><span class="capuchon"></span><span class="esfera"></span>
        <span class="brillo"></span><span class="tecla-num">${i + 1}</span>`;
        bola.addEventListener("click", () => pulsarColor(nombre));
        $("arbol").appendChild(bola);
    });

    $("leyenda").innerHTML = COLORES.map(
        ({ nombre, hex }, i) => `<li><span class="punto-color" style="background:${hex}"></span>${nombre} <kbd>${i + 1}</kbd></li>`,
    ).join("");
}

function crearTablaNiveles() {
    $("tablaNiveles").innerHTML = Object.entries(CONFIG_NIVELES).map(
        ([n, c]) => `<tr data-nivel="${n}"><td>${n}</td><td>${c.rondas}</td><td>${c.longitudPatron}</td>
        <td>${c.tiempoPorPatron} s</td><td>${c.tiempoMemorizarMs / 1000} s</td></tr>`,
    ).join("");
}

function crearNieve() {
    $("nieve").innerHTML = Array.from({ length: 50 }, () => {
        const t = 2 + aleatorio(4);
        return `<span style="left:${aleatorio(100)}%;width:${t}px;height:${t}px;opacity:0.6;
        animation-duration:${7 + aleatorio(9)}s;animation-delay:-${aleatorio(16)}s;--deriva:${aleatorio(80) - 40}px"></span>`;
    }).join("");
}

/* ============ EVENTOS E INICIO ============ */

$("btnAccion").addEventListener("click", () => {
    if (!estado.enCurso) return comenzarPartida();
    pararPartida();
    window.scrollTo({ top: 0, behavior: "smooth" });
});
const btnPausa = document.createElement("button");
btnPausa.type = "button";
btnPausa.id = "btnPausa";
btnPausa.className = "btn btn-oro";
btnPausa.hidden = true;
btnPausa.addEventListener("click", alternarPausa);
$("btnAccion").before(btnPausa);

$("btnBorrar").addEventListener("click", borrarRanking);

$("overlay").addEventListener("click", (ev) => {
    const accion = ev.target.closest("[data-accion]")?.dataset.accion;
    if (accion === "continuar") continuarTrasOverlay();
    if (accion === "inicio") pararPartida();
    if (accion === "omitir") {
        overlayOmitido = true;
        pintarOverlay();
    }
});

$("overlay").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const nombre = $("nombreJugador").value.trim();
    if (!nombre) return;
    overlayResultado = guardarEnRanking(nombre, estado.overlay.tiempoMs, estado.overlay.puntos);
    pintarOverlay();
    renderRanking();
    renderMarcador();
});

document.addEventListener("keydown", (ev) => {
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.tagName === "INPUT") return;
    const color = NOMBRES[Number(ev.key) - 1];
    if (color) pulsarColor(color);
});

ranking = leerRanking();
dibujarArbol();
crearBolas();
crearTablaNiveles();
crearNieve();
renderRanking();
renderizar();