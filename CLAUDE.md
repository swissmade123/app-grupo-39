# CLAUDE.md · SwishMade

Normas para trabajar en este repositorio con Claude Code.

## El equipo y cómo trabajamos
- Somos un grupo de estudiantes. Responde siempre en español.
- Explica el porqué de cada decisión: tenemos que entender y defender el proyecto.
- Propón primero un borrador y luego itera; cambios pequeños y concretos.
- Critica con honestidad y señala errores.
- En biomecánica, basa los criterios en fuentes contrastadas y di cuándo algo debe validarlo un entrenador.

## Pila
- Web estática: HTML + JavaScript sin paso de compilación. Sin frameworks salvo acuerdo del grupo.
- Supabase (PostgreSQL + Auth). supabase-js se carga por CDN con versión fija.
- Cloudflare publica `main` con `npx wrangler deploy`: `wrangler.jsonc` sube solo la carpeta `public/` (archivos estáticos). Sin paso de compilación.
- MediaPipe tasks-vision 0.10.14 servido desde `public/prototipo/mp/` (los modelos van renombrados a `.wasm`: pose lite para el análisis rápido, pose full y manos para el preciso, efficientdet_lite0 para el balón). Ningún archivo puede pasar de 25 MB (límite de Cloudflare): por eso no usamos pose heavy.

## Base de datos
- Nombres en español, minúsculas, sin tildes ni espacios (`snake_case`).
- Todo cambio de esquema es una migración nueva y numerada en `supabase/migraciones/` (`004_...sql`).
  Nunca se edita una migración que ya está aplicada.
- **Ningún cambio de esquema se aplica en Supabase sin la aprobación explícita del grupo.**
- Todas las tablas llevan RLS. Catálogo (`variable`, `error`, `rango`, `ejercicio`, `se_corrige_con`): lectura pública, sin escritura desde la web. Datos de usuario: solo su dueño (`auth.uid()`).
- `usuario.id_usuario` es el uuid de Supabase Auth.
- ON DELETE: CASCADE en datos del usuario, RESTRICT en el catálogo.
- `rango.valor_minimo`/`valor_maximo` = zona correcta; vacío = sin límite. Booleanos como 1 = sí, 0 = no.
- `error.combinacion`: `todas` (fallan todas sus medidas) o `alguna` (basta una).

## Claves y secretos
- En el repo solo la URL del proyecto y la clave **publicable** (`public/config.js`).
- Nunca la clave secreta / service_role, ni contraseñas, ni `.env`.
- Proyecto de Supabase en región Europa y plan Free (coste 0). Rechazar cualquier opción con coste.

## Flujo de trabajo
- `main` está protegida: todo entra por pull request. Una tarea = una rama = un PR.
- Claude no fusiona PRs: avisa y el grupo fusiona tras revisarlo.

## Cosas a tener en cuenta
- El catálogo (error, rango, ejercicio, se_corrige_con) lo leen de Supabase `diagnostico.html` y `analizador.html` al abrirse, con `public/prototipo/catalogo.js`. Supabase es la fuente: un cambio de rangos es una migración nueva. Las páginas llevan una copia solo de respaldo para cuando no hay conexión (y lo dicen en pantalla); conviene actualizarla también, pero ya no decide nada si hay conexión.
- `diagnostico.html` ya no sale en la portada (no guarda nada y el usuario usa el Analizador). Se deja en el repo como herramienta del grupo para probar medidas y umbrales a mano.
- Lo que aún NO está en la base de datos: el paso de gravedad de cada variable (`PASO` / `VARIABLE.paso`), la puntuación técnica (100 − 8/15/25) y las etiquetas de pantalla de las variables.
- Las sesiones se guardan desde `public/prototipo/analizador.html` (botón "Guardar"): cada vídeo = 1 sesión; el analizador busca los tiros del vídeo (muñeca por encima de la nariz, hasta 2 min) y cada uno es un `tiro`; `ruta_video_lateral` = nombre del archivo (el vídeo no se sube). También se puede "Grabar en directo" con la cámara: análisis rápido tiro a tiro mientras se tira, nota en pantalla y en voz alta; al parar se revisa y guarda igual (`ruta_video_lateral` = `en directo <fecha>`). `progreso.html` las lee con cuentas de Supabase Auth; ya no hay entrada manual de sesiones (las antiguas llevan `ruta_video_lateral = 'manual: sin vídeo'`). Las prácticas sí se apuntan a mano en Progreso.
- Ángulo de cámara: al pulsar "Subir vídeo" o "Grabar en directo" el usuario elige en un desplegable desde dónde se grabó: de lado (90°), en diagonal (45°) o de frente (0°). No se detecta solo: con la profundidad 3D de MediaPipe salió 57° en un vídeo casi de lado; solo queda un aviso con el ancho de hombros en 2D. Cada medida vale en una franja (`ANG_MEDIDA`): alturas y tiempos desde cualquier ángulo; rodilla y catapulta 60-90°; ángulo de salida 70-90°; apertura del codo 0-30°; torsión y dos codos 0-60°. Fuera de su franja no se mide y la página dice desde dónde grabarse. Como `sesion.ruta_video_lateral` es obligatoria, un vídeo a menos de 45° se guarda con `ruta_video_lateral = 'sin vídeo lateral'` y el archivo en `ruta_video_frontal`; `medicion.vista` = familia de la medida (lateral o frontal). El ángulo en sí no se guarda (necesitaría migración).
- Banco de vídeos reales (`banco-videos/` en la carpeta del proyecto; resultados en los archivos del proyecto): todo cambio de medidas o umbrales se prueba con esos vídeos antes de fusionar. Al buscar tiros solo cuenta el tirador (`anclaTirador`: mediana de caderas de todo el vídeo), no el compañero que pasa. `MARGEN` perdona el error de medida de una variable (suelta-ápice: 2 fotogramas) sin tocar el rango de Supabase; `RAZONABLE` tacha valores imposibles (rodilla < 60°, altura de suelta fuera de 0,8-1,7). La altura de suelta es el centro del balón (o muñeca + 0,06 estaturas si no se ve).
- Las medidas del analizador usan los `id_variable` fijos de `003_catalogo.sql`; una variable nueva necesita su cálculo en el analizador y su campo en `VARIABLE` del diagnóstico.
- En Supabase > Authentication > URL Configuration, la Site URL debe ser la web publicada; si no, el correo de confirmación lleva a `localhost`.
- `public/prototipo/prueba-3d.html` (sin enlace en la portada, como `diagnostico.html`): prueba de concepto del tiro en 3D con 2-3 móviles. Sincroniza con una palmada (sonido), calibra las cámaras con el propio cuerpo (sin conos) y triangula; la vista 3D enseña al tirador real recortado (máscara de MediaPipe) de la cámara más cercana al ángulo de vista; la matemática está en `public/prototipo/tri3d.js` y se prueba con `node pruebas/tri3d.prueba.mjs 2|3` (tirador sintético). No guarda nada ni toca el esquema.
