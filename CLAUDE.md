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
- MediaPipe tasks-vision 0.10.14 servido desde `public/prototipo/mp/` (el modelo va renombrado a `.wasm`).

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
- El catálogo de errores está copiado en `public/prototipo/diagnostico.html` y `public/prototipo/analizador.html`. Si cambian rangos, cambiarlo en los dos (y en una migración) hasta que lean de Supabase.
- `public/prototipo/progreso.html` guarda en Supabase con cuentas (correo y contraseña de Supabase Auth). Las sesiones apuntadas a mano llevan `ruta_video_lateral = 'manual: sin vídeo'` y sus medidas y errores van en el tiro nº 1.
- En Supabase > Authentication > URL Configuration, la Site URL debe ser la web publicada; si no, el correo de confirmación lleva a `localhost`.
