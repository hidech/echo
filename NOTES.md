# Echo — Notas de construcción

> Hackathon de salud y optimización humana. Pitch: 8:30 PM.

## Estado actual (FASE 6 — CAPTURA RESILIENTE)

**LISTO.** El pipeline de captura ya no asume que `getUserMedia` va a funcionar. Antes, si el laptop no tenía un mic detectable por PipeWire, el flujo entero abortaba con `NotFoundError`. Ahora cada fuente de audio (mic, loopback) se intenta abrir en su propio try/catch, y la app sigue con lo que haya conseguido. Solo aborta si literalmente no se pudo abrir nada — y aún así la pantalla de error tiene un botón "Usar audio de demo" para no dejar al usuario varado.

### Por qué se cambió

Incidente real durante una demo en vivo: el laptop no tenía micrófono físico expuesto por PipeWire. El primer click a "Hablar 30 segundos" tiraba `NotFoundError: Requested device not found` y la app quedaba muerta hasta refrescar y descubrir el link tímido al modo demo. Inaceptable para una herramienta cuyo pitch es "30 segundos sin hardware".

### Las 4 combinaciones posibles en modo `system`

| micStream | sysStream | activeCapture  | UI                                                  |
| --------- | --------- | -------------- | --------------------------------------------------- |
| ✓         | ✓         | `mic-system`   | Badge cyan **Mic + Sistema**, sin warning           |
| ✓         | ✗         | `mic-only`     | Badge amber **Solo mic** + warning suave            |
| ✗         | ✓         | `system-only`  | Badge amber **Solo sistema** + warning suave        |
| ✗         | ✗         | (no aplica)    | Pantalla de error con botón "Usar audio de demo"    |

Modo `mic` puro: si abre, badge cyan **Solo mic**. Si no abre, pantalla de error con escape a demo. Modo `demo`: badge zinc **Audio de demo**.

### Cambios técnicos

- `handleStart(mode: "mic" | "system")` ya no hace `throw` en cada paso; envuelve cada `getUserMedia` y la enumeración de devices en su propio try/catch que loguea `console.warn` y deja la variable en `null`.
- `LOOPBACK_HINTS` extraído al top-level del módulo (estaba dentro del cuerpo de `handleStart`).
- Nuevo state `activeCapture: "mic-only" | "system-only" | "mic-system" | "demo"` que refleja qué se pudo abrir realmente, NO qué pidió el usuario. Es lo que usa el badge.
- Nuevo state `captureWarning: string | null` para el mensaje suave que aparece arriba durante la grabación cuando hubo degradación.
- Nuevo componente `CaptureBadge` que mapea `(activeCapture, captureMode)` a `(label, tone)`. Tone cyan para casos completos, amber para casos degradados, zinc para demo.
- `RecordingView` ahora recibe `activeCapture` + `captureWarning`; el badge va arriba a la derecha junto al label "Capturando audio", y el warning aparece como pill amber suave debajo.
- `ResultView` recibe `activeCapture`; el badge va al lado de "REPORTE LISTO" en la cabecera, así el jurado ve qué se capturó cuando lee el reporte.
- Pantalla `mic-error`: ahora el botón primario es **Usar audio de demo** (`handleStartDemoAudio`) y el secundario es **Volver** (`handleReset`). Antes solo tenía "Volver a intentar" que mandaba al idle sin pista.
- El `MediaRecorder` se ata al stream que efectivamente está sonando: la destination del merger si hay dos, o el stream raw (mic o sys) si hay solo uno. Whisper recibe siempre el blob de la fuente real, nunca un stream vacío.

### Qué NO se tocó

- `lib/meydaCapture.ts`, `lib/audioFeatures.ts`, `lib/speechRecognition.ts`, todas las rutas `/api/*`, `ResultCards`, `EvolutionChart`, `CrossInsightsCard`, `LiveFeaturesStrip`, `Waveform` quedaron intactos.
- La auto-detección de loopback (`LOOPBACK_HINTS`) sigue exactamente igual; solo se le quitó el `throw` cuando no encuentra match.
- Modo `demo` con `public/demo-audio.mp3` sigue idéntico — solo agrega `setActiveCapture("demo")` para que el badge se pinte bien.
- Pantalla de comparación, guardar perfil, resultado individual: sin regresión.

### Cómo testear localmente cada caso

```bash
cd /home/junrod/Desktop/Echo
npm run dev
# → http://localhost:3000
```

1. **Sin mic detectado** (modo `mic`): desconectar el mic físicamente o `pactl unload-module module-alsa-source` (Linux). Click "Hablar 30 segundos" → debería ver pantalla "No pudimos grabar" con botón **Usar audio de demo** y secundario **Volver**. Antes crasheaba.
2. **Sin mic + sin loopback** (modo `system`): mismo setup que (1), click "Capturar mic + audio del sistema" → idem, error útil con escape al demo.
3. **Con mic, sin loopback** (modo `system`): en una máquina sin Stereo Mix/Monitor, click "Capturar mic + audio del sistema" → graba con mic solo, badge amber **Solo mic** arriba y warning amber "No detectamos audio del sistema, capturando solo tu mic.".
4. **Sin mic, con loopback** (modo `system`): en práctica difícil de reproducir porque sin mic los labels de devices vienen vacíos y el matcher de loopback no funciona — la app trata este caso como "ninguno disponible" y va al error con escape. Es una limitación del browser, no nuestra. Documentado.
5. **Modo demo**: click "¿Problemas con el micrófono? Usar audio de demo" → reproduce `public/demo-audio.mp3` igual que siempre, badge zinc **Audio de demo**.
6. **Result + comparación**: el badge del modo capturado se ve también en la cabecera del reporte (al lado de "REPORTE LISTO") y la pantalla de comparación sigue funcionando sin tocar.

### Pista para el pitch

Si la médica pregunta qué pasa cuando "no anda algo": la app degrada en vez de fallar. Te explica qué capturó, te avisa si es parcial, y te ofrece audio de demo como red de seguridad. Resilencia ≠ silenciar errores: cada fallback tiene un badge visible que el usuario (y el jurado) puede leer.

---

## Estado anterior (FASE 5 — FIX UI COMPARACIÓN)

**LISTO.** La pantalla de "comparación de perfiles" pasa de un grid de 6 columnas apretadas (dos `<ResultCards />` lado a lado dentro de un `xl:grid-cols-2`) a un reporte ejecutivo de tres niveles: scoreboard hero con deltas, filas de detalle por dimensión, e insights cruzados + transcripciones colapsables.

### Por qué la vista anterior estaba rota

- `<ResultCards />` ya renderiza 3 cards en `lg:grid-cols-3`. Renderizarlo dos veces dentro de `xl:grid-cols-2` daba 6 columnas apretadas en pantallas normales.
- Los scores (`text-3xl`) se desbordaban del borde de cada card al achicarse.
- Alturas asimétricas: la card de "Bienestar mental" tiene pills + acciones, las otras dos solo summary — no había paridad visual entre filas.
- Texto wrappeaba palabra por palabra en columnas tan finas.
- No había narrativa de "comparación": solo dos bloques idénticos pegados, sin deltas, sin diferenciación numérica visible.

### Qué cambió en arquitectura

- **Nuevo componente**: `components/ComparisonReport.tsx`. Encapsula todo el reporte de comparación. Recibe `current`, `saved`, `onClose`, `onClearSaved`, `onReset`.
- **`ResultCards` NO se tocó**: la pantalla de resultado individual queda idéntica. La comparación duplicaba ese componente; ahora directamente no lo usa, monta su propio layout.
- **`ComparisonView` en `app/page.tsx`** queda como wrapper delgado que pasa props a `ComparisonReport`. Borrado todo el JSX inline anterior.

### Estructura del nuevo layout

1. **Header**: subtítulo cyan `COMPARACIÓN DE PERFILES`, título `Dos voces, dos perfiles`, subtítulo zinc-400 `{label saved} ({hh:mm}) vs {label current}` con `aria-label`.
2. **Scoreboard hero**: una fila de 3 cards (`lg:grid-cols-3`, stack en mobile), una por dimensión. Cada card: ícono + título, dos scores `text-5xl` lado a lado con divider vertical, label corto truncado (max 12 chars con tooltip), pill de delta (`+8 pts ↑` emerald / `-5 pts ↓` rose / `Sin cambio` zinc). Borde `border-cyan-500/25` para distinguirlas como "puntaje".
3. **Filas de detalle por dimensión**: 3 cards full-width en stack vertical, cada una con header de dimensión y dos columnas (`md:grid-cols-2`, `items-start`). Cada columna: header con label + score grande con `scoreColor`, divider, contenido específico:
   - **Mental**: pills (Estrés/Fatiga/Ánimo) + summary + lista de acciones recomendadas con check icons.
   - **Respiratoria** y **Cognitiva**: solo summary (sin inventar contenido extra).
4. **Insights cruzados**: dos columnas. Si ambos tienen `cross_insights`, dos `<CrossInsightsCard />` lado a lado. Si solo uno tiene, esa columna + placeholder dashed. Si ninguno tiene, sección omitida.
5. **Transcripciones**: sección colapsable (default cerrada). Botón ghost `Ver transcripciones` toggle. Cuando se abre, dos columnas con cada transcript en card sobria. Si un transcript está vacío, se omite esa columna.
6. **Acciones**: `Volver a reporte único` / `Borrar perfil guardado` / `Nueva sesión` — mismos handlers que antes (`onClose`, `onClearSaved`, `onReset`).

### Helpers nuevos en `ComparisonReport.tsx`

- `scoreColor(score)`: idéntico mapeo a `ResultCards` (≥80 emerald, ≥60 cyan, ≥40 amber, else rose).
- `delta(current, saved)`: `{ value, sign, color, label }` con sign `up`/`down`/`flat` y clases tailwind para la pill.
- `truncateLabel(label, max)`: corta con `…` y devuelve `{ display, full }` para usar en `title=`.
- `indicatorTone` / `indicatorLabel`: copiados de `ResultCards` para las pills de mental.

### Cómo verificar visualmente

```bash
cd /home/junrod/Desktop/Echo
npm run dev
# → http://localhost:3000
```

1. Click `Hablar 30 segundos` → grabar 30s → resultado → `Guardar como referencia` → label `A`.
2. `Volver a empezar` → grabar otros 30s → resultado → `Comparar con A`.
3. Ver: header con `A (HH:MM) vs Sesión actual`, fila de 3 hero cards con deltas, 3 filas de detalle balanceadas, sección cross-insights si aplica, botón `Ver transcripciones` cerrado por default.
4. Resize a mobile (~360px): todo debe stackear en 1 columna sin overflow.
5. Volver a reporte único → la pantalla individual sigue idéntica (smoke check de no-regresión sobre `ResultCards`).

### Riesgos / notas

- Si un perfil guardado antiguo no tiene `cross_insights` (pre-FASE 3.5), la sección entera se omite limpio (`null` cuando ambos están vacíos, placeholder dashed para el que falta).
- Transcripciones colapsadas por default reducen scroll y dan jerarquía al scoreboard.
- `card-in` con `animationDelay` 0/120/240ms aplicado a hero cards Y a dimension rows — el stagger se ve doble (primero los hero, después los detail rows mientras el usuario lee). Es deliberado.

---

## Estado anterior (FASE 4 — MODO SYSTEM)

**LISTO.** El modo `shared` (que dependía de `getDisplayMedia` y forzaba a elegir una pestaña específica con tilde de "Compartir audio de pestaña") fue reemplazado por un modo `system` que captura mic + audio del sistema con **un solo botón y ningún diálogo de elección de pestaña**.

### Qué cambió

- `CaptureMode = "mic" | "system" | "demo"` (antes: `"mic" | "shared" | "demo"`).
- Borrado el path `getDisplayMedia({ audio: true, video: true })` y el `displayStreamRef`. Reemplazado por dos `getUserMedia` simultáneos:
  1. Mic real (default) — abre el permiso de mic una vez.
  2. Loopback / Monitor del sistema — abierto con `getUserMedia({ audio: { deviceId: { exact: <loopback.deviceId> } } })`.
- Mezcla idéntica a la de antes: ambos `MediaStreamSource` → `GainNode` (merger) → `MediaStreamAudioDestinationNode` para `MediaRecorder`. Meyda lee del merger. Whisper recibe el blob mezclado.
- Web Speech NO arranca en modo system (igual que antes en shared/demo). El transcript viene de Whisper.
- Pipeline downstream sin cambios: Meyda → MediaRecorder → /api/transcribe → /api/analyze → cards.

### Cómo funciona el auto-detect del loopback

1. Pido permiso de mic una vez (`getUserMedia({audio:true})`). Esto desbloquea los `label` reales en `enumerateDevices()`; sin el permiso, los labels llegan vacíos y el matcher no funciona.
2. Filtro `audioinput` y busco un device cuyo `label.toLowerCase()` contenga alguna de estas sub-strings:
   - `monitor` (Linux PulseAudio/PipeWire — "Monitor of Built-in Audio")
   - `loopback`
   - `stereo mix` (Windows)
   - `blackhole` (Mac)
   - `soundflower` (Mac legacy)
   - `vb-audio`, `vb-cable` (Windows virtual cables)
   - `wave out`, `what u hear` (legacy Windows)
3. Si no hay match → tiro error con mensaje específico por OS y abortado limpio (los tracks del permiso se paran).
4. Si hay match → uso el `permStream` como mic stream (es el default mic) y abro un nuevo stream específico al loopback.

### Qué hacer si no aparece el dispositivo Monitor

- **Linux (mi setup)**: PulseAudio/PipeWire los expone por default. Verificar con `pactl list sources short` — debería aparecer al menos un source con `.monitor` en el nombre. Si no aparece, revisar config de PulseAudio o instalar el paquete `pavucontrol`.
- **Mac**: instalar [BlackHole](https://github.com/ExistentialAudio/BlackHole) (gratis, open source). Después, en Audio MIDI Setup, crear un Multi-Output Device para que el audio salga por parlantes Y por BlackHole simultáneamente.
- **Windows**: habilitar **Stereo Mix** en Sound Control Panel → Recording → click derecho → "Show Disabled Devices" → habilitar Stereo Mix. Si no existe (laptops modernas a menudo no lo traen), instalar [VB-CABLE](https://vb-audio.com/Cable/) y enrutar la salida del sistema por el cable virtual.

### Por qué este modo es mejor para el pitch

- **Un solo click**: sin diálogo de "elegir pestaña", sin tilde manual de "Compartir audio". Click → permiso de mic → grabar.
- **Captura TODO lo que suena**: no importa si la doctora habla por Meet en una pestaña, por Zoom como app nativa, o por una llamada de WhatsApp en otra ventana. Si suena en parlantes/auriculares, Echo lo captura.
- **Flujo del pitch ahora**: tener Meet (o lo que sea) abierto en cualquier ventana → click "Capturar mic + audio del sistema" → conceder mic una vez → hablar → 30s después está el reporte.

### Riesgo conocido

Si el laptop del jurado no tiene loopback configurado, el modo cae al error con mensaje específico por OS. El modo `mic` y `demo` siguen funcionando como respaldo independiente.

---

## Estado anterior (FASE 3.5 — VISUALES KILLER)

**LISTO.** 5 features visuales aditivas montadas sobre el flujo existente. **Nada se rompió** — los flujos mic / shared / comparación siguen funcionando igual que antes.

### Lo nuevo

1. **Indicadores en vivo durante grabación** (`components/LiveFeaturesStrip.tsx`): 3 mini-cards horizontales debajo del waveform que muestran **Energía**, **Pitch** y **Claridad** moviéndose en tiempo real con cada callback de Meyda. Bars con `transition-all duration-100`. El `startMeydaCapture` ahora acepta un `onFrame` opcional (no rompe usos previos). El frame se guarda en un ref y se vuelca a React state cada 80 ms — así Meyda corre a su ritmo (~43 fps) y el render no se sobrecarga.
2. **Mini-gráfico de evolución** (`components/EvolutionChart.tsx`): Recharts LineChart con 5 puntos (4 históricos mockeados + el actual real) y 3 líneas (Mental cyan, Respiratoria emerald, Cognitiva amber). Tooltip con styling dark, legend, dots con activeDot. Aparece después de las 3 cards de scores.
3. **Card de Insights cruzados** (`components/CrossInsightsCard.tsx`): borde gradient cyan→emerald, ícono Sparkles, lista de 1-3 observaciones que cruzan dos dimensiones. El schema de OpenAI ahora incluye `cross_insights: string[]` como required (strict mode). El system prompt pide observaciones tipo "el patrón de pausas combinado con monotonía vocal sugiere atención a tu carga cognitiva". **Validado con curl**: el modelo devuelve 2-3 strings coherentes con las features enviadas.
4. **Header meta del análisis** (`ResultMetaStrip` inline en page.tsx): muestra fecha + hora del análisis (`new Date()` capturado al recibir el resultado), duración real grabada (`features.duration_seconds`) y modelo usado ("Procesado por GPT-4o + Whisper + Meyda"). Estilo discreto, debajo del subtítulo.
5. **Botón "Usar audio de demo"** (link sobrio en idle screen): seguro de vida del pitch. `captureMode = "demo"` corre el flujo completo con un archivo `public/demo-audio.mp3`. Meyda analiza vía `MediaElementAudioSourceNode`, Whisper transcribe el blob fetcheado, OpenAI genera reporte. El audio suena por los parlantes mientras corre el análisis (`source.connect(audioCtx.destination)`).

### Cómo activar el botón "audio de demo"

1. Subí un archivo `demo-audio.mp3` a la carpeta `public/` del proyecto:
   ```
   /home/junrod/Desktop/Echo/public/demo-audio.mp3
   ```
2. Cualquier formato decodificable por el browser sirve (mp3, ogg, wav, m4a). El path en código es `/demo-audio.mp3` — si querés otro nombre, cambiá la constante `DEMO_AUDIO_PATH` en `app/page.tsx`.
3. Recomendado: 30 segundos de voz humana en español para que Whisper transcriba algo coherente y los scores varíen.
4. Si el archivo NO existe → al hacer click el flujo va a "mic-error" con mensaje claro: "No encontré el audio de demo en /demo-audio.mp3. Subí el archivo a /public."

### Schema OpenAI extendido

`cross_insights` agregado al ECHO_SCHEMA en `required` (strict mode lo exige). El system prompt agrega la regla específica para esa key. El frontend lee `result.cross_insights ?? []` con fallback graceful para perfiles guardados antiguos.

### Smoke tests verificados

- `GET /` → 200, 19 KB de HTML (vs 16 KB antes — extra UI)
- `POST /api/analyze` → respuesta tiene keys `[mental_wellbeing, respiratory_voice, cognitive_performance, cross_insights]`. `cross_insights.length === 2`, primer insight: "El alto nivel de coherencia y riqueza lexical sugiere que estás en un estado mental óptimo..."
- `POST /api/transcribe` y demás endpoints sin regresión (solo se agregaron features, nada se modificó destructivamente).

### Riesgos y notas

- **localStorage de perfiles guardados anteriores**: si Junior guardó un perfil ANTES de este update, no tiene `cross_insights`. La card simplemente no se renderiza para ese perfil (returns null si array vacío). Comparación side-by-side sigue funcionando.
- **Live indicators con stream sin sonido**: si la pestaña compartida no está reproduciendo nada, los 3 bars se quedan en 0. No es bug, es señal — comunica al jurado "no llega audio, reintentá".
- **Recharts es ~110 KB minified**. Aceptable para un demo.
- **`MediaElementAudioSourceNode`**: si conectás el mismo `audio` element a destination Y a Meyda, suena por los parlantes mientras Meyda lo lee. Bonus dramático para el demo en vivo.

---

## Estado anterior (FASE 3 — KILLER DEMO MODE)

**LISTO.** Captura de audio del sistema (tab compartido) + mic, transcripción con Whisper, y comparación side-by-side de perfiles guardados.

### Lo nuevo

- **`/api/transcribe`** route con OpenAI Whisper (`whisper-1`, `language: "es"`). Recibe FormData con campo `audio`, devuelve `{ transcript: string }`. Probado con curl: 200 con audio real, 400 sin audio, 500 sin key.
- **Modo demo en idle screen**: dos botones —
  - **Primario:** "Hablar 30 segundos" (mic only, Web Speech API → instantáneo)
  - **Secundario:** "Capturar audio compartido + mic" (`getDisplayMedia` + mix + Whisper)
- **Captura de tab audio**: usa `navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })`. Chrome muestra el diálogo de "compartir pantalla", el usuario tilda **"Compartir audio de pestaña"** y elige la pestaña (Meet, Zoom Web, YouTube, etc). El video track se descarta inmediatamente — solo nos interesa audio.
- **Mezcla de streams**: tab audio + mic se mezclan en un `GainNode` de Web Audio. Meyda lee de la mezcla. Un `MediaStreamAudioDestinationNode` exporta el mix a un nuevo `MediaStream` que se graba con `MediaRecorder` para Whisper.
- **Whisper en lugar de Web Speech**: en modo demo, Web Speech NO se inicia (solo escucharía tu mic). El blob completo del MediaRecorder se manda a `/api/transcribe` después de los 30s.
- **Pasos de "Analizando..." extendidos** en modo demo: agrega "Transcribiendo con Whisper..." entre el procesamiento de audio y la extracción.
- **Recálculo de features con transcript real**: en modo demo, las features se computan DESPUÉS de tener el transcript de Whisper, así `speech_rate` y `lexical_richness` salen exactos.
- **Perfil guardado en localStorage**: botón "Guardar como referencia" en pantalla de resultado. Pide un label (default "Doctora" en modo demo, "Mi perfil" en mic). Persiste `{ label, result, features, transcript, savedAt }`.
- **Comparación side-by-side**: si hay perfil guardado, aparece botón "Comparar con [label]". Renderiza dos sets de 3 cards en grid de 2 columnas (xl:grid-cols-2), cada uno con su label arriba.
- **Indicador de perfil guardado en idle**: card cyan con el label + botón de papelera para borrarlo.

### El flujo del pitch killer

1. Antes del pitch (5 min antes): grabás 30s con "Hablar 30 segundos" → "Guardar como referencia" → label "Junior".
2. Empieza el pitch en Meet, compartís pantalla.
3. Mostrás Echo, abrís el flujo, click en **"Capturar audio compartido + mic"**.
4. Chrome abre el diálogo. **CRÍTICO**: tildá **"Compartir audio de pestaña"**, elegí la pestaña de Meet, click "Compartir".
5. Pedile a la doctora-jurado que hable 30s sobre cualquier cosa de su día.
6. Echo captura su voz vía la pestaña de Meet (calidad codec, no acústica).
7. Whisper transcribe (3-5s), Meyda extrae features, OpenAI genera reporte.
8. Aparecen 3 cards con sus scores y la transcripción de lo que ella dijo.
9. Click **"Comparar con Junior"** → 6 cards en pantalla, dos perfiles distintos.
10. "Echo distingue dos voces en 30 segundos cada una. Esto es lo que vendría a una EPS o a RRHH."

### Riesgos del demo (LEER ANTES DE EMPEZAR)

- **Tildá "Compartir audio de pestaña"**. Si lo olvidás, no llega audio del sistema y obtenemos error "No marcaste 'Compartir audio'... volvé a intentarlo y tildá la opción." (mensaje específico). Practicá la secuencia 2 veces antes del pitch.
- **Compartí la pestaña correcta**: la pestaña que elijas en el diálogo es la que provee el audio. Si tu Meet está en una pestaña y compartís otra, no llega su voz. **Compartí la pestaña de Meet.**
- **getDisplayMedia requiere user gesture**: ya está, el botón lo dispara.
- **Whisper agrega ~5s de latencia**. La pantalla "Analizando..." con 4 steps lo cubre visualmente.
- **macOS / Linux con Wayland**: en algunos casos el sistema niega `getDisplayMedia`. Si pasa, el mic mode solo sigue funcionando.
- **Si Whisper falla** (rate limit, key, etc): pantalla `analyze-error` con "Reintentar análisis". Las features ya están guardadas, no hay que regrabar.

### Nuevos endpoints / archivos

```
app/api/transcribe/route.ts   # NEW — Whisper proxy
app/page.tsx                   # rewrite: 2 modes, save/compare
```

`page.tsx` ahora tiene `CaptureMode = "mic" | "shared"`. Las funciones core (`handleStart`, `finishRecording`, `runAnalyze`) ramifican según modo.

### Cómo verificar end-to-end

```bash
npm run dev   # http://localhost:3000
```

**Test mic mode (rápido):**
1. Click "Hablar 30 segundos"
2. Concedé mic
3. Hablá 30s
4. Resultado en ~3-5s

**Test demo mode:**
1. Abrí YouTube en otra pestaña, ponete un video con voz en español sin tocar play todavía
2. Click "Capturar audio compartido + mic"
3. Chrome muestra dialog → "Pestaña" → elegí YouTube → tildá "Compartir audio de pestaña" → "Compartir"
4. Inmediatamente reproducí el video en YouTube
5. Echo captura + Whisper transcribe + reporta
6. La transcripción debería mostrar lo que dijo el video, no lo que dijiste tú

**Test comparación:**
1. Después del primer reporte, "Guardar como referencia"
2. "Volver a empezar"
3. Otro reporte
4. "Comparar con [label]"

### Smoke tests verificados (curl)

- `GET /` → 200, página renderiza con ambos botones
- `POST /api/transcribe` sin audio → 400 con error claro
- `POST /api/transcribe` con WebM real (440 Hz tone, 2s) → 200 con transcript field
- `POST /api/analyze` con features completas → 200 con JSON estructurado válido

---

## Estado anterior (FASE 2.5 — UPGRADE A MEYDA)

**LISTO.** Features acústicas extraídas con Meyda real. El cálculo manual queda como fallback.

### Lo que cambió en este upgrade

- **Meyda 5.x** instalado. Reemplaza el sampling manual de RMS por `Meyda.createMeydaAnalyzer` con bufferSize 1024.
- Features extraídas frame a frame: `rms`, `zcr`, `spectralCentroid`, `spectralFlatness`, `spectralRolloff`, `perceptualSpread`, `perceptualSharpness`, `loudness`, `energy`.
- `AcousticFeatures` extendido con campos espectrales y perceptuales nuevos (ver `lib/types.ts`). El payload que se manda a OpenAI ahora trae: `spectral_centroid_mean`, `spectral_centroid_std`, `spectral_flatness_mean`, `spectral_rolloff_mean`, `perceptual_spread_mean`, `perceptual_sharpness_mean`, `zcr_mean`, `lexical_richness`, además de los anteriores.
- **`pitch_variability_aprox` ahora es real**: `std(spectralCentroid) / mean(spectralCentroid)` — variabilidad espectral relativa, mucho mejor proxy de prosodia que el `energy_std × 4` del fallback.
- **`shimmer_aprox` ahora es real**: `std(rms) / mean(rms)` calculado sobre frames de Meyda (bufferSize 1024 a ~44.1 kHz = ~23 ms por frame, granularidad académica).
- **`lexical_richness`** = `unique_words / total_words` calculado en cliente desde la transcripción.
- **Provenance**: cada `AcousticFeatures` lleva `source: "meyda" | "manual"`. Los Popovers muestran un badge `Meyda` o `fallback` para que el jurado vea de dónde salen los números.
- **Fallback automático**: si `startMeydaCapture` falla (browser sin ScriptProcessor, error de import, etc.), automáticamente cae al sampling manual con `AnalyserNode + getByteTimeDomainData` cada 100ms. No rompe el flujo.
- **Popovers diferenciados por categoría**:
  - **Mental**: variabilidad F0, ratio pausas, shimmer, velocidad
  - **Respiratoria**: spectral flatness, spectral rolloff, energy mean, duración
  - **Cognitiva**: velocidad, riqueza léxica, ratio pausas, spectral centroid
- **System prompt actualizado** con reglas que mencionan los nombres reales de las features Meyda. Validado con curl: features altas en estrés → indicators "high", pitch_variability bajo → depression_risk "moderate" con sugerencia de derivación.

### Cómo verificar que Meyda está corriendo (no fallback)

1. Abre DevTools → Console antes de grabar.
2. Si Meyda falla, verás `console.warn("Meyda failed to initialize, falling back: ...")`.
3. Después de obtener resultado, abre el Popover de cualquier card. Arriba a la derecha hay un badge:
   - **`Meyda`** (cyan) → Meyda corrió
   - **`fallback`** (amber) → cayó al manual
4. Si está en fallback, los campos espectrales (`spectral_flatness`, `spectral_rolloff`) saldrán en `0` — visible en el Popover de "Salud respiratoria".

### Por qué deberías ver más variación con Meyda

Antes (fallback manual), `pitch_variability_aprox` se aproximaba como `energy_std × 4` — solo capturaba inestabilidad de volumen, no de tono real. Ahora viene de la varianza del centroide espectral, que SÍ se mueve con el tono real (cantar una nota plana vs hablar con entonación → centroide cambia mucho).

Resultado esperado: hablar muy plano y monótono (lectura robótica) bajará `pitch_variability_aprox` por debajo de 0.1 → activa la regla "prosodia plana → marcador de bajo ánimo" → `depression_risk` sube a `mild` o `moderate`. Hablar con entonación normal lo mantiene minimal.

---

## Estado base (FASE 2 — INTEGRACIÓN REAL)

**LISTO.** Flujo end-to-end con LLM real, features reales del browser y transcripción.

### Lo que cambió respecto a Fase 1

- **Provider: OpenAI** (no Anthropic). Modelo `gpt-4o-2024-08-06` con `response_format: { type: "json_schema", strict: true }`. La respuesta es JSON válido garantizado por el modelo, sin parsing defensivo ni retries.
- **Features reales** desde `AudioContext + AnalyserNode` (fftSize 2048). Muestreo de RMS cada 100 ms durante la grabación.
- **Web Speech API real** (`webkitSpeechRecognition`) en `es-ES`, continuous + interim. Acumulamos solo los `result.isFinal`.
- **Tooltips clickeables** en cada card con `@radix-ui/react-popover`: muestran las 5 features reales del usuario + texto clínico hardcodeado por categoría.
- **Transcript visible** en pantalla de resultado, en card sobria debajo de los 3 scores. Si el browser no soporta Web Speech, se muestra warning amber-500.
- **Retry sin regrabar**: en `analyze-error` el state retiene `features` y `transcript`, así "Reintentar análisis" reusa la captura anterior.
- **Analyzing steps**: 3 pasos progresivos cambian cada 700 ms en la pantalla de espera.

### Cálculo de features (cliente)

En `lib/audioFeatures.ts`:

| Feature | Cómo se calcula |
|---|---|
| `energy_mean` | promedio de RMS por frame |
| `energy_std` | desviación estándar de RMS por frame |
| `pause_ratio` | % frames con RMS < (energy_mean × 0.3) |
| `duration_seconds` | `performance.now()` real al iniciar/parar |
| `shimmer_aprox` | `clamp(energy_std / max(energy_mean, 0.001), 0.01, 0.15)` |
| `pitch_variability_aprox` | `clamp(energy_std × 4, 0.05, 0.5)` |
| `speech_rate` | `palabras_transcript / duration_seconds` |

Los 4 primeros son medidos. Los 3 últimos están **derivados** de los reales — no son random. Si Junior habla muy bajito o muy fuerte, los valores derivados también cambian.

### API route

`app/api/analyze/route.ts`:

- POST recibe `{ features, transcript }`
- Llama a OpenAI con SYSTEM_PROMPT + ECHO_SCHEMA strict
- Devuelve el JSON parseado o `{ error }` con status apropiado
- Manejo: 401 (key inválida), 429 (rate limit), 400 (body malo), 500 (sin key o error genérico)

Probado con curl real: `POST /api/analyze` con un payload de prueba devuelve 200 en ~3.8 s y JSON conforme al schema.

## Decisiones técnicas tomadas en Fase 2

1. **Lógica de captura inline en `page.tsx`** en vez de hook custom: es solo un componente que la consume, no compensa la indirección bajo presión de tiempo.
2. **MediaRecorder se mantiene aunque no usamos el blob**: nos da el "estado de grabación" de Chrome (LED del mic) y futuro-compatibilidad para enviar audio al backend si quisiéramos.
3. **`performance.now()` para duración real**: clave si el usuario aprieta "Detener ahora" antes de los 30 s.
4. **`continuous: true` en Web Speech**: en sesiones largas Chrome a veces lo corta y dispara `onend`. Nos quedamos con lo que se acumuló hasta ahí.
5. **Status separados `mic-error` vs `analyze-error`**: distinto UX. El primero requiere regrabar, el segundo permite reintentar con los datos ya capturados.
6. **Estados `low/moderate/high` mapeados a colores**: emerald (low/minimal), cyan (mild), amber (moderate), rose (high/elevated). Mismo mapeo se aplica en pills y en color del score grande.

## Comandos clave

```bash
cd /home/junrod/Desktop/Echo
npm run dev
# → http://localhost:3000
```

```bash
# Smoke test del endpoint sin grabar:
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"features":{"duration_seconds":25,"energy_mean":0.05,"energy_std":0.02,"pause_ratio":0.18,"shimmer_aprox":0.04,"pitch_variability_aprox":0.15,"speech_rate":2.4},"transcript":"hoy estuve en una reunión larga, me sentí bien aunque algo cansado"}'
```

## Variables de entorno

```bash
# .env.local
OPENAI_API_KEY=sk-...
```

Sin esta key, el endpoint devuelve 500 con mensaje claro. El frontend lo muestra en `analyze-error` con botón "Reintentar análisis".

## Cómo probar end-to-end (lo que vale para el demo)

1. `npm run dev`, abrir `http://localhost:3000` en Chrome.
2. Click "Hablar 30 segundos" → conceder permiso de mic.
3. Hablar mientras corre el countdown. Las palabras dichas aparecen en gris debajo del waveform en tiempo real (Web Speech).
4. Esperar 30 s o tocar "Detener ahora".
5. Pantalla "Analizando" recorre 3 steps.
6. 3 cards con scores reales del modelo + indicadores (Estrés/Fatiga/Ánimo) + 3 acciones recomendadas.
7. Click en el ícono Info de cualquier card → Popover con las features acústicas reales + lógica clínica.
8. Bloque "Lo que dijiste" debajo con la transcripción completa.

### Qué decir al micrófono para ver variación clara

- **Voz baja, pausada, monótona, frases negativas** ("hoy estuve cansado, no me siento bien, todo está pesado, nada me motiva..."): debería bajar el score mental_wellbeing y subir indicators.depression_risk a `mild` o `moderate`. `pause_ratio` alto, `pitch_variability_aprox` bajo.
- **Voz energética, rápida, frases positivas** ("estoy emocionado por el pitch, las cosas están saliendo bien, el equipo está alineado"): debería subir scores en general, indicators bajos.
- **Voz muy rápida sin pausas y discurso entrecortado**: puede subir stress a `moderate/high`.
- **Audio de 5-10 s**: el modelo te devuelve scores cerca de 50 con summary indicando "duración limitada" — comportamiento correcto del system prompt.

## Estructura del proyecto (actualizada)

```
Echo/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                 # state machine + AudioContext + Speech + fetch /api/analyze
│   ├── globals.css
│   └── api/
│       └── analyze/
│           └── route.ts          # OpenAI structured outputs
├── components/
│   ├── ui/
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── progress.tsx
│   │   └── popover.tsx           # Radix Popover wrapper
│   ├── Waveform.tsx
│   └── ResultCards.tsx           # ahora recibe `features` + tiene los 3 Popover
├── lib/
│   ├── utils.ts
│   ├── types.ts
│   ├── audioFeatures.ts          # computeRmsFromTimeDomain, computeFeatures
│   ├── speechRecognition.ts      # wrapper webkitSpeechRecognition
│   └── mockResult.ts             # legacy de Fase 1, ya no se usa
└── package.json
```

`mockResult.ts` quedó huérfano. Lo dejamos como referencia hasta Fase 4 por si el deploy a Vercel falla y hay que rehabilitar fallback.

## Pendientes para FASE 3 (3:00 PM – 4:30 PM)

- [ ] Mini-gráfico de evolución con Recharts (4 puntos mock) abajo de las cards
- [ ] Botón secundario "Usar audio de demo" (backup para el pitch si el mic del venue falla)
- [ ] Polish mobile (que las 3 cards se apilen bien en pantalla angosta — ya está con `lg:grid-cols-3`, validar visualmente)
- [ ] Pulir copy del header / hero

## Pendientes para FASE 4 (4:30 PM – 5:30 PM)

- [ ] Deploy Vercel
- [ ] `OPENAI_API_KEY` en Vercel env vars (Production)
- [ ] Smoke test sobre la URL de prod
- [ ] Probar en al menos 2 navegadores (Chrome y Safari del jurado por si acaso — Safari no tiene Web Speech, validar fallback)

## Riesgos conocidos / cosas a saber para el pitch

- **Web Speech API no funciona en Firefox** ni en algunos Safari. El warning amber se muestra y los scores se calculan solo desde features acústicas. Si el jurado usa Chrome/Edge, OK.
- **Permisos de mic requieren https o localhost**. Vercel da https, OK.
- **OpenAI structured outputs**: el modelo CUMPLE el schema strict, no hay riesgo de JSON malformado. Único error posible es 401/429 — están manejados con retry sin regrabar.
- **Latencia**: la llamada a OpenAI tarda ~3-5 s en el smoke test. La pantalla "Analizando" con 3 steps cubre eso visualmente.
- **Meyda usa ScriptProcessorNode** (deprecated pero soportado en Chrome). Si en Safari moderno se rompe, el fallback manual entra automáticamente — la app no se cae.
- **Si la médica pregunta cómo medimos shimmer/jitter realmente**: ahora `shimmer_aprox` y `pitch_variability_aprox` se calculan sobre frames de Meyda (bufferSize 1024 ≈ 23 ms a 44.1 kHz). Sigue siendo proxy, no shimmer canónico de Praat. La respuesta honesta: "Meyda nos da espectro y RMS frame a frame; calculamos varianza relativa como proxy. Para clínico real iríamos a Praat o algoritmos como YIN/RAPT para F0 puro. La detección de pausas, velocidad del habla y riqueza léxica sí son medidas directas."
