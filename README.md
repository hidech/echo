<div align="center">

# Echo

**Screening de salud por voz en 30 segundos.**

Bienestar mental, salud respiratoria y desempeño cognitivo — sin hardware, sin cuestionarios, sin descargas.

[**▶ Probar el demo**](https://echo-screening.vercel.app) · [Cómo funciona](#cómo-funciona) · [Evidencia clínica](#evidencia-clínica) · [Honestidad](#honestidad)

</div>

---

## El problema

La OMS estima que en países de ingreso medio el **75% de los casos de depresión pasan sin detectar**. El instrumento clínico estándar para tamizaje (PHQ-9) requiere que la persona reconozca y reporte sus síntomas — antes de tener data objetiva que respalde la consulta. Para muchos, ese es el primer muro.

Echo opera **antes** de la consulta. 30 segundos de voz, doce biomarcadores acústicos, tres scores accionables. Cuando los indicadores escalan, el output mismo recomienda derivación a un profesional.

## En 30 segundos

1. Hablás 30 segundos sobre cualquier cosa.
2. Echo extrae **12 features acústicas** en tiempo real con [Meyda](https://meyda.js.org/), 100% en el navegador.
3. La transcripción aparece en vivo vía Web Speech API; cuando capturás también audio del sistema (videollamada, podcast), [Whisper](https://platform.openai.com/docs/guides/speech-to-text) toma el relevo.
4. **GPT-5-mini** con structured outputs interpreta features + transcripción contra umbrales clínicos publicados.
5. Tres scores con justificación visible — y un **Modo clínico** que abre las 12 features con sus bandas de normalidad y referencias.

[`echo-screening.vercel.app`](https://echo-screening.vercel.app) — Chrome o Edge desktop.

## Por qué construí esto

Tengo un amigo cercano con fobia social — ansiedad social. Lo acompaño cada vez que va al hospital. Es ahí donde vi el problema real: la mayoría no llega nunca al primer contacto. No porque no quieran ayuda. Porque el primer contacto es caro, intimidante, lento, y exige reconocer que algo está mal antes de tener algo objetivo que lo respalde.

Echo no reemplaza al médico. Activa la derivación antes de que la persona pueda articular qué le pasa.

## Evidencia clínica

Los biomarcadores que Echo mide no son inventados. Vienen de tres líneas de investigación pública, citables:

| Dimensión | Marcadores | Origen |
|---|---|---|
| **Bienestar mental** | jitter, shimmer, prosodia plana, ratio de pausas | Quatieri et al., MIT Lincoln Lab — *INTERSPEECH 2012*. La depresión altera el control motor laríngeo vía cambios en ganglios basales antes de que aparezcan síntomas visibles. |
| **Salud respiratoria** | shimmer, claridad espectral, fonación | Sonde Health — validación con 1.2M de muestras de voz. *Frontiers in Psychiatry, 2024.* |
| **Desempeño cognitivo** | speech rate, riqueza léxica, ratio de pausas | MIT CSAIL con la cohorte Framingham. La fluidez verbal cae antes que los síntomas de memoria visibles en deterioro cognitivo. |

Echo aterriza esa investigación en producto. No la inventa.

## Cómo funciona

```
[Browser]
  ├─ getUserMedia ─────────── micrófono
  └─ getDisplayMedia (opt) ── audio del sistema (videollamada, podcast)
                │
                ▼
        AudioContext + Meyda 5.x
                │
       ┌────────┼────────┐
       ▼        ▼        ▼
   live freq   12 features      MediaRecorder
   indicators  client-side       │
                    │            ▼
                    │      [POST /api/transcribe]
                    │            │
                    │      Whisper-1
                    │            │
                    └────────────┴───────► [POST /api/analyze]
                                                │
                                          GPT-5-mini
                                          structured outputs
                                          (JSON Schema strict)
                                                │
                                                ▼
                       [Frontend renderiza]
                          ├─ 3 scores con indicadores
                          ├─ Insights cruzados
                          ├─ Modo clínico (12 features + bandas)
                          ├─ Evolución temporal
                          ├─ Comparación side-by-side
                          └─ Audio replay
```

### Stack

- **Frontend**: Next.js 16 (App Router), TypeScript, Tailwind v4, shadcn/ui, Recharts
- **DSP en navegador**: [Meyda 5.x](https://meyda.js.org/) — RMS, ZCR, spectral centroid/flatness/rolloff, perceptual sharpness/spread, loudness, energy
- **Speech-to-text**: Web Speech API para live transcript, Whisper para audio del sistema
- **AI**: OpenAI GPT-5-mini con structured outputs (JSON Schema strict)
- **Deploy**: Vercel

## Privacidad

- El **audio crudo no se persiste** en backend.
- Las features acústicas se computan **100% en el cliente** con Meyda.
- Lo que viaja al servidor: el blob para transcripción puntual con Whisper, las features numéricas y la transcripción de texto.
- No hay base de datos. No hay sesión persistente. Cada análisis es efímero.
- Para producción regulada (HIPAA / GDPR / Habeas Data Colombia) hace falta cifrado end-to-end y BAA con el proveedor de IA — está en el roadmap.

## Honestidad

Cosas que conviene saber antes de juzgar el demo:

- **El gráfico de evolución (5 días) muestra datos simulados**. Lo dejé visible a propósito para comunicar la visión de uso recurrente: Echo es longitudinal, no one-shot. La alerta clínica relevante es el delta entre baseline y mediciones siguientes, no el valor absoluto del día.
- **No hay validación clínica formal todavía.** Las features y los umbrales vienen de literatura. La validación contra cohortes reales es la siguiente fase del producto.
- **Echo es screening, no diagnóstico.** Cuando los indicadores escalan a `moderate` o `elevated`, el output recomienda derivación a un profesional. Nunca sustituye una consulta.
- **Construido en aproximadamente 10 horas** durante un hackathon. La pipeline es real y auditable en este repositorio.

## Modelo de negocio

| Canal | Quién paga | Por qué |
|---|---|---|
| **B2C** | Usuario final (freemium) | Auto-screening en navegador; deriva a profesional si las señales lo ameritan. |
| **B2B clínico** | Clínicas, EPS, aseguradoras | Médico activa Echo durante la consulta como biomarcador objetivo complementario. |
| **B2B corporativo** | RRHH de empresas grandes | Programa de bienestar — detección temprana de burnout y carga cognitiva en empleados. |

Mercado objetivo inicial: Latinoamérica. Una EPS gasta órdenes de magnitud más en hospitalizaciones por depresión no diagnosticada que en un screening vocal escalado.

## Roadmap

- **Producto**: marcadores específicos validados — fatiga vocal, Parkinson temprano, deterioro cognitivo leve.
- **Modelo**: fine-tuning sobre [DAIC-WOZ](https://dcapswoz.ict.usc.edu/) (dataset académico estándar para depresión) más data propia de pilotos clínicos.
- **Distribución**: integración con WhatsApp Business, portales de EPS y apps de wellness corporativo. Cero descarga, cero fricción.
- **Compliance**: registro como Software as Medical Device clase A (screening, no diagnóstico) — INVIMA Colombia, FDA 510(k) Estados Unidos.

## Correr localmente

```bash
git clone https://github.com/isjunrod/echo.git
cd echo
npm install

# OPENAI_API_KEY es la única variable requerida.
echo "OPENAI_API_KEY=sk-..." > .env.local

npm run dev
# → http://localhost:3000
```

Probado en Chrome 124+ y Edge 124+ en macOS, Linux y Windows. Safari requiere fallback (Web Speech API limitada).

## Licencia

MIT. Usá el código. La marca "Echo" y la propuesta clínica son del autor.

---

<div align="center">

Hecho por [Junior Rodriguez](https://github.com/isjunrod) en el hackathon de Salud y Optimización Humana — abril 2026.

[Demo en vivo](https://echo-screening.vercel.app) · [Reportar un issue](https://github.com/isjunrod/echo/issues)

</div>
