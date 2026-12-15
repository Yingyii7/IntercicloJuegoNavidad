const COLORES_HEX = {
    verde: "#22c55e",
    rojo: "#e11d1d",
    amarillo: "#facc15",
    naranja: "#f97316",
    rosa: "#f472b6",
    azul: "#3b82f6",
    morado: "#a855f7",
    burdeo: "#6b0f24"
};

const NOMBRES_COLOR = Object.keys(COLORES_HEX);
const MAX_VIDAS = 3;
const TOTAL_NIVELES = 3;

const CONFIG_NIVELES = {
    1: { rondas: 4, longitudPatron: 3, tiempoPorPatron: 7.5 },
    2: { rondas: 5, longitudPatron: 4, tiempoPorPatron: 6.5 },
    3: { rondas: 6, longitudPatron: 5, tiempoPorPatron: 5.5 }
};

const nivelEl = document.getElementById("nivel");
const rondaEl = document.getElementById("ronda");
const rondasMetaEl = document.getElementById("rondasMeta");
const puntosEl = document.getElementById("puntos");
const vidasEl = document.getElementById("vidas");
const tiempoRestanteEl = document.getElementById("tiempoRestante");
const barraTiempoEl = document.getElementById("barraTiempo");
const patronColoresEl = document.getElementById("patronColores");
const estadoTurnoEl = document.getElementById("estadoTurno");
const bloquePatronEl = document.querySelector(".bloque-patron");

const btnIniciar = document.getElementById("btnIniciar");
const btnReiniciar = document.getElementById("btnReiniciar");
const btnOverlayAccion = document.getElementById("btnOverlayAccion");
const overlayEl = document.getElementById("overlay");
const overlayTituloEl = document.getElementById("overlayTitulo");
const overlayTextoEl = document.getElementById("overlayTexto");
const bolasBotones = document.querySelectorAll(".bola-color");

let nivel = 1;
let rondaActual = 0;
let puntos = 0;
let vidas = MAX_VIDAS;
let patronActual = [];
let indicePaso = 0;
let juegoActivo = false;
let esperandoSiguienteRonda = false;

let tiempoLimiteRonda = CONFIG_NIVELES[1].tiempoPorPatron;
let tiempoRestante = tiempoLimiteRonda;
let intervaloReloj = null;
let timeoutSiguiente = null;

function actualizarHUD() {
    const cfg = CONFIG_NIVELES[nivel];
    nivelEl.textContent = nivel;
    rondaEl.textContent = rondaActual;
    rondasMetaEl.textContent = cfg.rondas;
    puntosEl.textContent = puntos;
    vidasEl.textContent = vidas;
    tiempoRestanteEl.textContent = Math.max(0, tiempoRestante).toFixed(1);

    const porcentaje = Math.max(0, Math.min(100, (tiempoRestante / tiempoLimiteRonda) * 100));
    barraTiempoEl.style.width = `${porcentaje}%`;
}

function detenerTimers() {
    clearInterval(intervaloReloj);
    clearTimeout(timeoutSiguiente);
    intervaloReloj = null;
    timeoutSiguiente = null;
}

function generarPatron(longitud) {
    const patron = [];
    for (let i = 0; i < longitud; i++) {
        const azar = Math.floor(Math.random() * NOMBRES_COLOR.length);
        patron.push(NOMBRES_COLOR[azar]);
    }
    return patron;
}

function renderizarPatron() {
    patronColoresEl.innerHTML = "";
    patronActual.forEach((color, idx) => {
        const ficha = document.createElement("span");
        ficha.className = "ficha-patron";
        ficha.style.backgroundColor = COLORES_HEX[color];
        ficha.title = `Color ${color}`;
        if (idx < indicePaso) ficha.classList.add("completada");
        if (idx === indicePaso) ficha.classList.add("siguiente");
        patronColoresEl.appendChild(ficha);
    });
}

function animarBola(color) {
    const bola = document.querySelector(`.bola-color[data-color="${color}"]`);
    if (!bola) return;
    bola.classList.add("pulsada");
    setTimeout(() => bola.classList.remove("pulsada"), 200);
}

function animarError() {
    bloquePatronEl.classList.remove("error-anim");
    void bloquePatronEl.offsetWidth;
    bloquePatronEl.classList.add("error-anim");
}

function mostrarOverlay(titulo, texto, textoBoton) {
    detenerTimers();
    juegoActivo = false;
    overlayTituloEl.textContent = titulo;
    overlayTextoEl.innerHTML = texto;
    btnOverlayAccion.textContent = textoBoton;
    overlayEl.classList.remove("oculta");
}

function iniciarRelojRonda() {
    clearInterval(intervaloReloj);
    const cfg = CONFIG_NIVELES[nivel];
    tiempoLimiteRonda = cfg.tiempoPorPatron;
    tiempoRestante = tiempoLimiteRonda;
    actualizarHUD();

    const pasoMs = 100;
    intervaloReloj = setInterval(() => {
        if (!juegoActivo || esperandoSiguienteRonda) return;
        tiempoRestante -= pasoMs / 1000;
        actualizarHUD();

        if (tiempoRestante <= 0) {
            tiempoRestante = 0;
            actualizarHUD();
            manejarFallo("¡Se acabó el tiempo para este patrón!");
        }
    }, pasoMs);
}

function prepararRonda() {
    if (!juegoActivo) return;
    esperandoSiguienteRonda = false;
    const cfg = CONFIG_NIVELES[nivel];
    patronActual = generarPatron(cfg.longitudPatron);
    indicePaso = 0;
    renderizarPatron();
    estadoTurnoEl.textContent = `Pulsa el color: ${patronActual[0].toUpperCase()}`;
    iniciarRelojRonda();
}

function manejarFallo(motivo) {
    if (!juegoActivo || esperandoSiguienteRonda) return;
    esperandoSiguienteRonda = true;
    detenerTimers();
    animarError();

    vidas -= 1;
    actualizarHUD();

    if (vidas <= 0) {
        vidas = 0;
        actualizarHUD();
        mostrarOverlay(
            "¡Te quedaste sin vidas!",
            `${motivo} Has llegado al <strong>Nivel ${nivel}</strong> y conseguido <strong>${puntos} puntos</strong>.`,
            "Jugar de nuevo"
        );
        return;
    }

    estadoTurnoEl.textContent = `${motivo} Te queda(n) ${vidas} vida(s). Nuevo patrón...`;
    timeoutSiguiente = setTimeout(() => {
        if (juegoActivo) prepararRonda();
    }, 1100);
}

function avanzarNivelSiCorresponde() {
    const cfg = CONFIG_NIVELES[nivel];
    if (rondaActual < cfg.rondas) {
        estadoTurnoEl.textContent = "¡Patrón completado! Preparando siguiente...";
        timeoutSiguiente = setTimeout(() => {
            if (juegoActivo) prepararRonda();
        }, 750);
        return;
    }

    detenerTimers();
    esperandoSiguienteRonda = true;

    if (nivel < TOTAL_NIVELES) {
        const nivelAnterior = nivel;
        nivel += 1;
        rondaActual = 0;

        actualizarHUD();
        mostrarOverlay(
            `¡Nivel ${nivelAnterior} superado! Pasas al Nivel ${nivel}`,
            `En el <strong>Nivel ${nivel}</strong> los patrones son más rápidos y largos.`,
            `Empezar Nivel ${nivel}`
        );
    } else {
        mostrarOverlay(
            "¡Felicidades! ¡Completaste los 3 niveles!",
            `Has iluminado el árbol en todos los niveles con <strong>${puntos} puntos</strong> y <strong>${vidas} vida(s)</strong> restantes.`,
            "Volver a jugar"
        );
    }
}

function manejarPulsacionColor(colorPulsado) {
    if (!juegoActivo || esperandoSiguienteRonda) return;

    animarBola(colorPulsado);
    const colorEsperado = patronActual[indicePaso];

    if (colorPulsado !== colorEsperado) {
        manejarFallo(`Pulsaste ${colorPulsado} y tocaba ${colorEsperado}.`);
        return;
    }

    indicePaso += 1;
    puntos += 10 * nivel;
    renderizarPatron();

    if (indicePaso >= patronActual.length) {
        esperandoSiguienteRonda = true;
        detenerTimers();
        rondaActual += 1;
        actualizarHUD();
        avanzarNivelSiCorresponde();
    } else {
        estadoTurnoEl.textContent = `¡Bien! Siguiente color: ${patronActual[indicePaso].toUpperCase()}`;
        actualizarHUD();
    }
}

function comenzarPartidaCompleta() {
    detenerTimers();
    nivel = 1;
    rondaActual = 0;
    puntos = 0;
    vidas = MAX_VIDAS;
    indicePaso = 0;
    esperandoSiguienteRonda = false;
    juegoActivo = true;

    overlayEl.classList.add("oculta");
    actualizarHUD();
    prepararRonda();
}

function continuarTrasOverlay() {
    if (nivel > 1 && vidas > 0 && rondaActual === 0 && !overlayEl.classList.contains("oculta")) {
        const estabaGanado = nivel === TOTAL_NIVELES && puntos > 0 && rondaActual === 0 && btnOverlayAccion.textContent === "Volver a jugar";
        if (!estabaGanado && btnOverlayAccion.textContent.startsWith("Empezar Nivel")) {
            juegoActivo = true;
            overlayEl.classList.add("oculta");
            actualizarHUD();
            prepararRonda();
            return;
        }
    }
    comenzarPartidaCompleta();
}

bolasBotones.forEach((boton) => {
    boton.addEventListener("click", () => {
        const color = boton.dataset.color;
        manejarPulsacionColor(color);
    });
});

btnIniciar.addEventListener("click", comenzarPartidaCompleta);
btnReiniciar.addEventListener("click", comenzarPartidaCompleta);
btnOverlayAccion.addEventListener("click", continuarTrasOverlay);

actualizarHUD();