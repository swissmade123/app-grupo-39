-- =====================================================================
-- SwishMade · 001_tablas.sql
-- Paso del modelo E-R a tablas (doc "Paso del modelo E-R a tablas").
-- 11 tablas: 9 entidades + 2 correspondencias N:M (presenta, se_corrige_con).
-- Nombres en español, minúsculas y sin tildes (norma de la guía).
--
-- Regla 4 (1:N con lado N obligatorio): la clave del lado 1 pasa como FK
-- a la tabla del lado N. Regla 6 (N:M): tabla propia con clave doble.
--
-- ON DELETE:
--   * Datos del usuario (sesion, tiro, medicion, practica, presenta):
--     CASCADE, porque sin su dueño no sirven para nada.
--   * Catálogo (variable, error, ejercicio): RESTRICT, para no poder
--     borrar una regla que ya se ha usado en tiros reales.
-- =====================================================================

-- ---------------------------------------------------------------------
-- USUARIO
-- id_usuario es el uuid de la cuenta de Supabase Auth (decisión 2 del doc
-- de tablas). Así RLS puede comparar cada fila con auth.uid().
-- Si se borra la cuenta de Auth, se borra su perfil y, en cadena, todo lo suyo.
-- ---------------------------------------------------------------------
create table usuario (
  id_usuario        uuid primary key references auth.users (id) on delete cascade,
  nombre            text not null,
  email             text unique,
  fecha_nacimiento  date not null,                       -- la edad decide qué RANGO se aplica
  sexo              text not null check (sexo in ('femenino', 'masculino')),
  altura_cm         numeric(5,1) check (altura_cm between 80 and 250),
  mano_dominante    text check (mano_dominante in ('derecha', 'izquierda')),
  nivel_juego       text,
  objetivo          text
);

-- ---------------------------------------------------------------------
-- SESION  (USUARIO realiza SESION, 1:N, regla 4)
-- ---------------------------------------------------------------------
create table sesion (
  id_sesion            bigint generated always as identity primary key,
  id_usuario           uuid not null references usuario (id_usuario) on delete cascade,
  fecha_hora           timestamptz not null default now(),
  ruta_video_lateral   text not null,                    -- sin vídeo lateral no hay análisis
  ruta_video_frontal   text,
  con_pase             boolean not null default false,
  tipo_tiro            text check (tipo_tiro in ('libre', 'media distancia', 'triple')),
  distancia_canasta_m  numeric(4,2) check (distancia_canasta_m between 0 and 15),
  estado_analisis      text not null default 'pendiente'
                       check (estado_analisis in ('pendiente', 'procesando', 'completado', 'fallido'))
);
create index on sesion (id_usuario);

-- ---------------------------------------------------------------------
-- TIRO  (SESION contiene TIRO, 1:N, regla 4)
-- ---------------------------------------------------------------------
create table tiro (
  id_tiro             bigint generated always as identity primary key,
  id_sesion           bigint not null references sesion (id_sesion) on delete cascade,
  numero_tiro         smallint not null,
  anota               boolean,
  puntuacion_tecnica  smallint check (puntuacion_tecnica between 0 and 100),
  unique (id_sesion, numero_tiro)                        -- no se repite el tiro nº 3 en una sesión
);

-- ---------------------------------------------------------------------
-- VARIABLE  (catálogo de lo que se puede medir)
-- Las medidas sí/no se guardan como 1 = sí, 0 = no, con unidad 'booleano'
-- (decisión 3 del doc de tablas).
-- ---------------------------------------------------------------------
create table variable (
  id_variable  bigint generated always as identity primary key,
  nombre       text not null unique,                     -- p. ej. 'angulo_minimo_rodilla'
  unidad       text not null                             -- 'grados', 's', 'cm', 'booleano'...
);

-- ---------------------------------------------------------------------
-- MEDICION  (TIRO registra MEDICION y VARIABLE es de MEDICION, 1:N y 1:N)
-- ---------------------------------------------------------------------
create table medicion (
  id_medicion  bigint generated always as identity primary key,
  id_tiro      bigint not null references tiro (id_tiro) on delete cascade,
  id_variable  bigint not null references variable (id_variable) on delete restrict,
  valor        numeric not null,
  vista        text not null check (vista in ('lateral', 'frontal'))
);
create index on medicion (id_tiro);
create index on medicion (id_variable);

-- ---------------------------------------------------------------------
-- ERROR  (catálogo de errores del tiro)
-- combinacion: si un error tiene varios rangos, 'todas' = se marca cuando
-- fallan todas sus medidas; 'alguna' = basta con que falle una (aprobado 06/11).
-- ---------------------------------------------------------------------
create table error (
  id_error           bigint generated always as identity primary key,
  nombre             text not null unique,
  descripcion        text,
  fase_tiro          text,
  segmento_corporal  text,
  vista_necesaria    text not null check (vista_necesaria in ('lateral', 'frontal')),
  requiere_pase      boolean not null default false,
  combinacion        text not null default 'todas' check (combinacion in ('todas', 'alguna'))
);

-- ---------------------------------------------------------------------
-- RANGO  (ERROR tiene RANGO 1:N; VARIABLE se mide con RANGO 1:N, propuesta 1A)
-- valor_minimo / valor_maximo = ZONA CORRECTA; vacío = sin límite por ese lado.
-- sexo vacío = vale para los dos; edad_maxima vacía = sin tope.
-- ---------------------------------------------------------------------
create table rango (
  id_rango      bigint generated always as identity primary key,
  id_error      bigint not null references error (id_error) on delete cascade,
  id_variable   bigint not null references variable (id_variable) on delete restrict,
  sexo          text check (sexo in ('femenino', 'masculino')),
  edad_minima   smallint,
  edad_maxima   smallint,
  valor_minimo  numeric,
  valor_maximo  numeric,
  check (edad_maxima is null or edad_minima is null or edad_maxima >= edad_minima),
  check (valor_maximo is null or valor_minimo is null or valor_maximo >= valor_minimo)
);
create index on rango (id_error);
create index on rango (id_variable);

-- ---------------------------------------------------------------------
-- EJERCICIO  (catálogo de ejercicios correctivos)
-- ---------------------------------------------------------------------
create table ejercicio (
  id_ejercicio         bigint generated always as identity primary key,
  nombre               text not null,
  descripcion          text,
  url_video            text,
  nivel_dificultad     smallint check (nivel_dificultad between 1 and 3),
  material_necesario   text,
  series_repeticiones  text
);

-- ---------------------------------------------------------------------
-- PRACTICA  (USUARIO hace PRACTICA y EJERCICIO corresponde a PRACTICA, 1:N)
-- RESTRICT desde ejercicio: no se pierde el historial de prácticas.
-- ---------------------------------------------------------------------
create table practica (
  id_practica          bigint generated always as identity primary key,
  id_usuario           uuid not null references usuario (id_usuario) on delete cascade,
  id_ejercicio         bigint not null references ejercicio (id_ejercicio) on delete restrict,
  fecha                date not null default current_date,
  repeticiones_hechas  smallint check (repeticiones_hechas >= 0),
  completado           boolean not null default false
);
create index on practica (id_usuario);
create index on practica (id_ejercicio);

-- ---------------------------------------------------------------------
-- PRESENTA  (TIRO presenta ERROR, N:M, regla 6)
-- Clave doble: un error no puede aparecer dos veces en el mismo tiro.
-- ---------------------------------------------------------------------
create table presenta (
  id_tiro           bigint not null references tiro (id_tiro) on delete cascade,
  id_error          bigint not null references error (id_error) on delete restrict,
  gravedad          text check (gravedad in ('leve', 'moderada', 'grave')),
  mensaje_feedback  text,
  primary key (id_tiro, id_error)
);
create index on presenta (id_error);

-- ---------------------------------------------------------------------
-- SE_CORRIGE_CON  (ERROR se corrige con EJERCICIO, N:M, regla 6)
-- ---------------------------------------------------------------------
create table se_corrige_con (
  id_error      bigint not null references error (id_error) on delete cascade,
  id_ejercicio  bigint not null references ejercicio (id_ejercicio) on delete cascade,
  prioridad     smallint not null default 1,             -- 1 = el primero que se recomienda
  primary key (id_error, id_ejercicio)
);
create index on se_corrige_con (id_ejercicio);
