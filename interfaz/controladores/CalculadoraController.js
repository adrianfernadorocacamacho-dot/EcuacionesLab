/**
 * INTERFAZ / CONTROLADORES - CONTROLADOR DE LA CALCULADORA DIDÁCTICA
 * Conecta la interfaz del usuario con el servicio de resolución de EDOs (DDD)
 */

import { KatexAdapter } from "../adaptadores/KatexAdapter.js";
import { CanvasGraficadorAdapter } from "../adaptadores/CanvasGraficadorAdapter.js";

export class CalculadoraController {
  constructor({ resolutorService, backendApiAdapter, audioController }) {
    this.resolutor = resolutorService;
    this.api = backendApiAdapter;
    this.audio = audioController;
    this.modo = "custom";
  }

  inicializar() {
    // Chips de ejemplos rápidos
    document.querySelectorAll(".example-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const eq = chip.dataset.eq;
        const input = document.getElementById("customEquationInput");
        if (input) input.value = eq;
        if (this.audio) this.audio.click();
        this.resolver();
      });
    });

    // Botón principal de resolver y botón rápido "Ir"
    const btnResolver = document.getElementById("solveButton");
    if (btnResolver) {
      btnResolver.addEventListener("click", () => {
        if (this.audio) this.audio.click();
        this.resolver();
      });
    }

    const quickGoBtn = document.getElementById("quickGoButton");
    if (quickGoBtn) {
      quickGoBtn.addEventListener("click", () => {
        if (this.audio) this.audio.click();
        this.resolver();
      });
    }

    this._inicializarTecladoMatematico();

    // Enter en input de ecuación libre
    const customInput = document.getElementById("customEquationInput");
    if (customInput) {
      customInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (this.audio) this.audio.click();
          this.resolver();
        }
      });
    }

    // Condiciones iniciales en tiempo real
    ["initialX0", "initialY0"].forEach(id => {
      document.getElementById(id)?.addEventListener("input", () => this.resolver());
    });
  }

  async resolver() {
    const x0Raw = document.getElementById("initialX0")?.value;
    const x0 = x0Raw !== undefined && x0Raw.trim() !== "" && !Number.isNaN(Number(x0Raw)) ? Number(x0Raw) : 0;
    const y0Raw = document.getElementById("initialY0")?.value;
    const y0 = y0Raw !== undefined && y0Raw.trim() !== "" && !Number.isNaN(Number(y0Raw)) ? Number(y0Raw) : null;
    const equation = (document.getElementById("customEquationInput")?.value || "").trim();
    if (!equation) return;

    // Intentar resolver en backend (SymPy)
    if (this.api && this.api.estaConectado) {
      const payload = {
        type: "custom",
        equation,
        x0,
        y0
      };

      const res = await this.api.resolverEcuacion(payload);
      if (res) {
        if (res.exito) {
          this.renderizarResultado(res.data);
          return;
        } else {
          this.renderizarError(res.error, res.detalles);
          return;
        }
      }
    }

    // Fallback al servicio de dominio cliente si no hay servidor
    const resultado = this.resolutor.resolverAnalitico({ tipo: "exp", a: 2, b: 4, x0, y0: y0 ?? 1, y1: 0 });
    this.renderizarResultado(resultado);
  }

  renderizarResultado(data) {
    const solTitle = document.getElementById("solutionTitle");
    if (solTitle) solTitle.textContent = `Ecuación resuelta: ${data.equation_input || ""}`;

    const eqBox = document.getElementById("latexEquation");
    if (eqBox) {
      KatexAdapter.renderizar(eqBox, data.latex_eq || data.equation_input || "y' = f(x, y)", true);
    }

    this._renderizarClasificacion(data.classification, data.method_name);

    const stepsContainer = document.getElementById("solutionSteps");
    if (stepsContainer) {
      stepsContainer.innerHTML = "";
      (data.steps || []).forEach(s => {
        const stepDiv = document.createElement("div");
        stepDiv.className = "step";

        const numSpan = document.createElement("span");
        numSpan.className = "step-num";
        numSpan.textContent = s.num;

        const bodyDiv = document.createElement("div");
        bodyDiv.className = "step-body";
        bodyDiv.style.flex = "1";
        bodyDiv.style.minWidth = "0";

        const titleStrong = document.createElement("strong");
        titleStrong.textContent = s.titulo;
        bodyDiv.appendChild(titleStrong);

        if (s.explicacion !== undefined || s.latex !== undefined) {
          if (s.explicacion) {
            const p = document.createElement("p");
            p.className = "step-text";
            p.textContent = s.explicacion;
            bodyDiv.appendChild(p);
          }

          if (s.latex && s.latex.trim().length > 0) {
            const mathBox = document.createElement("div");
            mathBox.className = "step-math-box";
            KatexAdapter.renderizar(mathBox, s.latex, true);
            bodyDiv.appendChild(mathBox);
          }

          if (s.nota) {
            const noteP = document.createElement("p");
            noteP.className = "step-note";
            noteP.textContent = `Nota pedagógica: ${s.nota}`;
            bodyDiv.appendChild(noteP);
          }
        } else {
          const desc = s.descripcion || "";
          const rawParts = desc.includes("\n\n")
            ? desc.split("\n\n").map(p => p.trim()).filter(Boolean)
            : [desc.trim()];

          rawParts.forEach(part => {
            if (this._esBloqueFormula(part)) {
              const mathBox = document.createElement("div");
              mathBox.className = "step-math-box";
              KatexAdapter.renderizar(mathBox, part, true);
              bodyDiv.appendChild(mathBox);
            } else if (part.startsWith("💡") || part.toLowerCase().startsWith("nota")) {
              const noteP = document.createElement("p");
              noteP.className = "step-note";
              noteP.textContent = part;
              bodyDiv.appendChild(noteP);
            } else if (part.includes(":\n")) {
              const [textoIntro, ...resto] = part.split(":\n");
              const introP = document.createElement("p");
              introP.className = "step-text";
              introP.textContent = textoIntro.trim() + ":";
              bodyDiv.appendChild(introP);

              const formulaRestante = resto.join(":\n").trim();
              if (formulaRestante) {
                if (this._esBloqueFormula(formulaRestante)) {
                  const mathBox = document.createElement("div");
                  mathBox.className = "step-math-box";
                  KatexAdapter.renderizar(mathBox, formulaRestante, true);
                  bodyDiv.appendChild(mathBox);
                } else {
                  const subP = document.createElement("p");
                  subP.className = "step-text";
                  subP.textContent = formulaRestante;
                  bodyDiv.appendChild(subP);
                }
              }
            } else {
              const p = document.createElement("p");
              p.className = "step-text";
              p.textContent = part;
              bodyDiv.appendChild(p);
            }
          });
        }

        stepDiv.appendChild(numSpan);
        stepDiv.appendChild(bodyDiv);
        stepsContainer.appendChild(stepDiv);
      });
    }

    const solTarget = document.getElementById("solutionAnswer");
    if (solTarget) {
      if (data.latex_particular) {
        KatexAdapter.renderizar(solTarget, data.latex_particular, true);
      } else if (data.latex_general) {
        KatexAdapter.renderizar(solTarget, data.latex_general, true);
      } else {
        solTarget.textContent = data.str_particular || data.str_general || "Solución encontrada";
      }
    }

    if (data.plot_points && data.plot_points.length > 0) {
      const canvas = document.getElementById("miniSolverCanvas");
      CanvasGraficadorAdapter.graficarPuntos(canvas, data.plot_points);
    }
  }

  renderizarError(msg, details) {
    const solTitle = document.getElementById("solutionTitle");
    if (solTitle) solTitle.textContent = "Error de Sintaxis / Resolución";

    const classBox = document.getElementById("equationClassificationBox");
    if (classBox) classBox.style.display = "none";

    const eqBox = document.getElementById("latexEquation");
    if (eqBox) {
      eqBox.textContent = document.getElementById("customEquationInput")?.value || "y' = f(x, y)";
    }

    const stepsContainer = document.getElementById("solutionSteps");
    if (stepsContainer) {
      stepsContainer.innerHTML = `
        <div class="step" style="border-left-color: #ef4444;">
          <span class="step-num" style="background: rgba(239, 68, 68, 0.3); color: #f87171;"><svg class="ui-icon" viewBox="0 0 24 24" style="color:#f87171;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></span>
          <div>
            <strong style="color: #f87171;">${msg}</strong>
            <p style="color: #fca5a5; font-size: 11.5px; margin-top: 4px;">${details}</p>
          </div>
        </div>
      `;
    }

    const solTarget = document.getElementById("solutionAnswer");
    if (solTarget) solTarget.textContent = "No disponible";

    const canvas = document.getElementById("miniSolverCanvas");
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  _esBloqueFormula(texto) {
    if (!texto) return false;
    const str = texto.trim();
    if (!str) return false;

    // Si termina en dos puntos, contiene viñetas o notas pedagógicas, es texto explicativo
    if (str.endsWith(":") || str.includes("•") || str.startsWith("💡") || str.toLowerCase().startsWith("nota")) {
      return false;
    }

    // Palabras en español comunes de explicaciones matemáticas y pedagógicas
    const palabrasEspanol = /\b(el|la|los|las|un|una|de|del|en|para|por|con|como|que|se|es|al|entre|ambos|lados|miembro|miembros|variable|variables|ecuaci[oó]n|soluci[oó]n|funci[oó]n|derivada|diferencial|condici[oó]n|valor|inicial|constante|constantes|orden|forma|est[aá]ndar|can[oó]nica|m[eé]todo|integraci[oó]n|separaci[oó]n|despeje|antiderivada|ra[ií]z|ra[ií]ces|polinomio|exponencial|lineal|homog[eé]nea|euler|indica|veces|cada|curva|curvas|plano|obtenemos|aplicamos|integramos|multiplicamos|reordenamos|escribimos|separamos|resolvemos|sustituir|sustituyendo|reemplazando|despejando|identificando)\b/i;
    if (palabrasEspanol.test(str)) {
      return false;
    }

    // Si contiene varias palabras separadas por espacios típicas de prosa
    const palabrasSeparadas = str.split(/\s+/).filter(w => /^[a-zA-ZáéíóúñÁÉÍÓÚÑ]{3,}$/.test(w));
    if (palabrasSeparadas.length >= 2) {
      return false;
    }

    // Si contiene símbolos o comandos LaTeX matemáticos
    const tieneSintaxisMath = str.includes("\\") || str.includes("=") || 
                              /\b(dy|dx|y\(x\)|C_\d|C\d|exp|ln)\b/.test(str);
    return tieneSintaxisMath;
  }

  _inicializarTecladoMatematico() {
    const input = document.getElementById("customEquationInput");
    const keypad = document.getElementById("mathKeypad");
    if (!input || !keypad) return;

    keypad.querySelectorAll(".kp-btn[data-insert]").forEach(btn => {
      btn.addEventListener("click", () => {
        const snippet = btn.dataset.insert || "";
        const cursorOffset = Number(btn.dataset.cursor || 0);
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        const current = input.value;
        input.value = current.slice(0, start) + snippet + current.slice(end);
        const nextPos = Math.max(0, start + snippet.length + cursorOffset);
        input.focus();
        input.setSelectionRange(nextPos, nextPos);
        if (this.audio) this.audio.click();
      });
    });

    const btnBackspace = document.getElementById("btnKeypadBackspace");
    if (btnBackspace) {
      btnBackspace.addEventListener("click", () => {
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        if (start !== end) {
          input.value = input.value.slice(0, start) + input.value.slice(end);
          input.setSelectionRange(start, start);
        } else if (start > 0) {
          input.value = input.value.slice(0, start - 1) + input.value.slice(start);
          input.setSelectionRange(start - 1, start - 1);
        }
        input.focus();
      });
    }

    const btnClear = document.getElementById("btnClearEq");
    if (btnClear) {
      btnClear.addEventListener("click", () => {
        input.value = "";
        input.focus();
        if (this.audio) this.audio.click();
      });
    }

    const btnToggle = document.getElementById("btnToggleKeypad");
    const extraRow = document.getElementById("extraKeypadRow");
    if (btnToggle && extraRow) {
      btnToggle.addEventListener("click", () => {
        const visible = extraRow.style.display !== "none";
        extraRow.style.display = visible ? "none" : "grid";
        btnToggle.textContent = visible ? "Más símbolos ▾" : "Menos símbolos ▴";
      });
    }
  }

  _renderizarClasificacion(classification, methodName) {
    const box = document.getElementById("equationClassificationBox");
    const titleEl = document.getElementById("classBadgeTitle");
    const pillsEl = document.getElementById("classMetaPills");
    const reasonEl = document.getElementById("classReasonText");
    if (!box || !titleEl || !pillsEl || !reasonEl) return;

    if (!classification && !methodName) {
      box.style.display = "none";
      return;
    }

    const info = classification || {
      clase: methodName,
      orden: "—",
      linealidad: "—",
      homogeneidad: "—",
      metodo: methodName,
      razon: ""
    };

    titleEl.textContent = info.clase || methodName || "Ecuación Diferencial";
    pillsEl.innerHTML = "";
    const etiquetas = [
      { label: "Orden", val: info.orden },
      { label: "Linealidad", val: info.linealidad },
      { label: "Homogeneidad", val: info.homogeneidad },
      { label: "Método", val: info.metodo }
    ];
    etiquetas.forEach(item => {
      if (item.val && item.val !== "—") {
        const span = document.createElement("span");
        span.className = "class-meta-pill";
        span.textContent = `${item.label}: ${item.val}`;
        pillsEl.appendChild(span);
      }
    });

    reasonEl.textContent = info.razon || (info.forma_estandar ? `Forma estándar: ${info.forma_estandar}` : "");
    reasonEl.style.display = reasonEl.textContent ? "block" : "none";
    box.style.display = "block";
  }
}

