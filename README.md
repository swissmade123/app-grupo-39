# SwishMade

Aplicación web que analiza la biomecánica del tiro en baloncesto. Cualquier persona se graba tirando, la app mide su postura y le da feedback: errores detectados, ejercicios para corregirlos y seguimiento de su progreso.

Proyecto de la asignatura de Tecnología (INEF, 2º curso).

## Cómo funciona

| Pieza | Qué hace | Dónde |
| --- | --- | --- |
| Web estática | HTML + JavaScript, sin compilar | este repositorio |
| Base de datos | PostgreSQL con seguridad por filas (RLS) | Supabase |
| Publicación | Cada cambio en `main` se publica solo | Cloudflare (`app-grupo-39`) |
| Detección de postura, balón y manos | MediaPipe (Pose, Object Detector y Hand Landmarker) en el propio navegador; el vídeo no sale del dispositivo | `public/prototipo/mp/` |

## Estructura

```
public/                    Lo que se publica en la web (y nada más)
  index.html               Portada: enlaza los tres prototipos y comprueba la conexión con Supabase
  config.js                URL de Supabase y clave PUBLICABLE (nunca la secreta)
  404.html                 Página de "no encontrada"
  prototipo/
    analizador.html        Analizador de vídeo (vista lateral; análisis rápido o preciso)
    diagnostico.html       Diagnóstico a mano (sin enlace en la portada): herramienta del grupo para probar umbrales y los fallos frontales
    catalogo.js            Lee el catálogo de errores, rangos y ejercicios de Supabase (lo usan diagnóstico y analizador)
    progreso.html          Progreso del tirador: cuentas (Supabase Auth) y datos en sesion/tiro/medicion/presenta/practica
    mp/                    Modelos y librería de MediaPipe servidos desde aquí
supabase/migraciones/
  001_tablas.sql           Las 11 tablas del modelo E-R
  002_seguridad.sql        Políticas RLS: catálogo público de solo lectura, datos de cada usuario privados
  003_catalogo.sql         Variables, errores, rangos y ejercicios del prototipo
docs/modelo-er.png         Diagrama entidad-relación (Canva)
wrangler.jsonc             Le dice a Cloudflare que publique solo public/
CLAUDE.md                  Normas del proyecto para Claude Code
```

## Modelo de datos

![Modelo entidad-relación](docs/modelo-er.png)

Tablas: `usuario`, `sesion`, `tiro`, `medicion`, `variable`, `error`, `rango`, `ejercicio`, `practica`, `presenta` (tiro N:M error) y `se_corrige_con` (error N:M ejercicio).

## Probarlo en local

El analizador necesita servirse por http (no funciona abriendo el archivo con doble clic, porque el navegador bloquea los módulos desde `file://`):

```
python3 -m http.server 8000 --directory public
```

y abrir http://localhost:8000.

## Seguridad

- En el repositorio solo va la clave **publicable** de Supabase (`sb_publishable_...`). Es pública por diseño; lo que protege los datos son las políticas RLS.
- La clave **secreta** (`sb_secret_...` o `service_role`) nunca se sube: salta todas las políticas.
- El plan gratuito de Supabase pausa el proyecto tras 7 días sin uso. Antes de exponer, abrir la app unas horas antes.

## Aviso

Los umbrales de los errores del catálogo son una primera propuesta y deben validarlos un entrenador.
