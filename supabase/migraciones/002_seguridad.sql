-- =====================================================================
-- SwishMade · 002_seguridad.sql
-- Seguridad por filas (RLS) en TODAS las tablas, como pide la guía.
--
-- Por qué: la web publica la "publishable key" de Supabase, que cualquiera
-- puede ver en el código de la página. Lo que protege los datos no es esa
-- clave sino estas políticas: la base de datos solo deja leer o escribir
-- las filas que cumplen la condición.
--
-- Dos grupos de tablas:
--   * Catálogo (variable, error, rango, ejercicio, se_corrige_con):
--     lectura pública, porque son las reglas de la app y no son datos
--     personales. Nadie puede escribir desde la web; se cambian con
--     migraciones nuevas.
--   * Datos de cada usuario (usuario, sesion, tiro, medicion, practica,
--     presenta): cada persona solo ve y toca lo suyo. Las tablas que no
--     tienen id_usuario (tiro, medicion, presenta) lo buscan subiendo
--     por la cadena tiro -> sesion -> usuario.
--
-- (select auth.uid()) entre paréntesis es la forma que recomienda Supabase:
-- se calcula una vez por consulta y no una vez por fila.
-- =====================================================================

alter table usuario        enable row level security;
alter table sesion         enable row level security;
alter table tiro           enable row level security;
alter table medicion       enable row level security;
alter table variable       enable row level security;
alter table error          enable row level security;
alter table rango          enable row level security;
alter table ejercicio      enable row level security;
alter table practica       enable row level security;
alter table presenta       enable row level security;
alter table se_corrige_con enable row level security;

-- ---------------------------------------------------------------------
-- Permisos de tabla (RLS filtra filas, pero antes hace falta el permiso).
-- anon = visitante sin cuenta; authenticated = usuario que ha entrado.
-- ---------------------------------------------------------------------
grant select on variable, error, rango, ejercicio, se_corrige_con to anon, authenticated;
grant select, insert, update, delete on usuario, sesion, tiro, medicion, practica, presenta to authenticated;

-- ---------------------------------------------------------------------
-- CATÁLOGO: solo lectura para todos
-- ---------------------------------------------------------------------
create policy "catalogo: leer" on variable       for select to anon, authenticated using (true);
create policy "catalogo: leer" on error          for select to anon, authenticated using (true);
create policy "catalogo: leer" on rango          for select to anon, authenticated using (true);
create policy "catalogo: leer" on ejercicio      for select to anon, authenticated using (true);
create policy "catalogo: leer" on se_corrige_con for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------
-- USUARIO: cada uno su propio perfil
-- ---------------------------------------------------------------------
create policy "usuario: el suyo" on usuario for all to authenticated
  using      (id_usuario = (select auth.uid()))
  with check (id_usuario = (select auth.uid()));

-- ---------------------------------------------------------------------
-- SESION y PRACTICA: tienen id_usuario directamente
-- ---------------------------------------------------------------------
create policy "sesion: las suyas" on sesion for all to authenticated
  using      (id_usuario = (select auth.uid()))
  with check (id_usuario = (select auth.uid()));

create policy "practica: las suyas" on practica for all to authenticated
  using      (id_usuario = (select auth.uid()))
  with check (id_usuario = (select auth.uid()));

-- ---------------------------------------------------------------------
-- TIRO: es suyo si la sesión es suya
-- ---------------------------------------------------------------------
create policy "tiro: los de sus sesiones" on tiro for all to authenticated
  using (exists (
    select 1 from sesion s
    where s.id_sesion = tiro.id_sesion and s.id_usuario = (select auth.uid())))
  with check (exists (
    select 1 from sesion s
    where s.id_sesion = tiro.id_sesion and s.id_usuario = (select auth.uid())));

-- ---------------------------------------------------------------------
-- MEDICION y PRESENTA: son suyas si el tiro es de una sesión suya
-- ---------------------------------------------------------------------
create policy "medicion: las de sus tiros" on medicion for all to authenticated
  using (exists (
    select 1 from tiro t join sesion s on s.id_sesion = t.id_sesion
    where t.id_tiro = medicion.id_tiro and s.id_usuario = (select auth.uid())))
  with check (exists (
    select 1 from tiro t join sesion s on s.id_sesion = t.id_sesion
    where t.id_tiro = medicion.id_tiro and s.id_usuario = (select auth.uid())));

create policy "presenta: los errores de sus tiros" on presenta for all to authenticated
  using (exists (
    select 1 from tiro t join sesion s on s.id_sesion = t.id_sesion
    where t.id_tiro = presenta.id_tiro and s.id_usuario = (select auth.uid())))
  with check (exists (
    select 1 from tiro t join sesion s on s.id_sesion = t.id_sesion
    where t.id_tiro = presenta.id_tiro and s.id_usuario = (select auth.uid())));
