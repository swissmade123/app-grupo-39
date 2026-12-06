-- =====================================================================
-- SwishMade · 003_catalogo.sql
-- Datos del catálogo: las 16 variables, 14 errores, 18 rangos, 13 ejercicios
-- y sus relaciones, copiados del prototipo de diagnóstico (prototipo/diagnostico.html).
--
-- Los ids se fijan a mano (overriding system value) para que coincidan con
-- los del prototipo; al final se ajusta el contador para que los nuevos sigan.
--
-- OJO: los umbrales marcados como "propuesta" en el prototipo (tensión de hombro,
-- suelta antes del ápice, suelta baja) y las zonas correctas en general deben
-- validarlos un entrenador antes de darlos por buenos.
-- valor_minimo/valor_maximo = ZONA CORRECTA. Booleanos: 1 = sí, 0 = no.
-- =====================================================================

insert into variable (id_variable, nombre, unidad) overriding system value values
  (1, 'posicion_balon_ombligo', 'cm'),
  (2, 'angulo_minimo_rodilla', 'grados'),
  (3, 'codos_simetricos', 'booleano'),
  (4, 'dos_munecas_flexionan', 'booleano'),
  (5, 'torsion_tronco', 'grados'),
  (6, 'dedos_guia_delante', 'booleano'),
  (7, 'palma_guia_no_lateral', 'booleano'),
  (8, 'pausa_set_point', 's'),
  (9, 'angulo_salida_balon', 'grados'),
  (10, 'codo_bajo_ojos', 'booleano'),
  (11, 'dip_tras_recepcion', 'booleano'),
  (12, 'suelta_antes_apice', 's'),
  (13, 'apertura_codo', 'grados'),
  (14, 'balon_detras_frente', 'booleano'),
  (15, 'palma_hacia_fuera', 'booleano'),
  (16, 'altura_suelta_relativa', 'estaturas');

insert into error (id_error, nombre, descripcion, fase_tiro, segmento_corporal, vista_necesaria, requiere_pase, combinacion) overriding system value values
  (1, 'Tiro desde cadera', 'El balón baja por debajo del ombligo antes de subir y la rodilla apenas flexiona.', 'Preparación', 'Brazos y piernas', 'lateral', false, 'todas'),
  (2, 'Tiro a dos manos', 'Los dos codos trabajan igual y las dos muñecas empujan al soltar.', 'Suelta', 'Brazos', 'frontal', false, 'todas'),
  (3, 'Torsión de tronco', 'Los hombros giran más de 30° respecto a los pies durante el vuelo.', 'Vuelo', 'Tronco', 'frontal', false, 'todas'),
  (4, 'Thumb flick', 'La mano guía empuja el balón con el pulgar al soltar.', 'Follow-through', 'Mano guía', 'frontal', false, 'alguna'),
  (5, 'Pausa en cadena (hitch)', 'El balón llega al set point pero la cadera se para o se retrasa más de 0,2 s.', 'Set point', 'Cadera', 'lateral', false, 'todas'),
  (6, 'Arco plano', 'El balón sale con poco ángulo o el codo acaba por debajo de los ojos.', 'Suelta', 'Brazo de tiro', 'lateral', false, 'alguna'),
  (7, 'Preparación lenta', 'Recibe erguido y baja (dip) cuando ya tiene el balón.', 'Preparación', 'Piernas', 'lateral', true, 'todas'),
  (8, 'Falso two-motion', 'Suspensión larga: suelta en el ápice o bajando y el tiro se queda corto.', 'Suelta', 'Cuerpo entero', 'lateral', false, 'todas'),
  (9, 'Late release (caída)', 'Suelta cuando el cuerpo ya está cayendo.', 'Suelta', 'Cuerpo entero', 'lateral', false, 'todas'),
  (10, 'Tensión de hombro', 'Fuerza el codo a 90° vertical y tensa cuello y hombro, contra el valgo natural.', 'Set point', 'Hombro y codo', 'frontal', false, 'todas'),
  (11, 'Catapulta', 'El balón pasa por detrás de la frente antes de lanzar.', 'Set point', 'Brazos', 'lateral', false, 'todas'),
  (12, 'Tiro de brazos', 'Casi no flexiona las rodillas y todo el impulso sale de los brazos.', 'Piernas', 'Piernas', 'lateral', false, 'todas'),
  (13, 'Rotación exterior de muñeca', 'En el follow-through la palma acaba mirando hacia fuera, no al aro.', 'Follow-through', 'Muñeca', 'frontal', false, 'todas'),
  (14, 'Suelta baja', 'Suelta el balón demasiado bajo para su estatura.', 'Suelta', 'Brazo de tiro', 'lateral', false, 'todas');

insert into rango (id_rango, id_error, id_variable, sexo, edad_minima, edad_maxima, valor_minimo, valor_maximo) overriding system value values
  (1, 1, 1, null, 6, null, 0, null),
  (2, 1, 2, null, 6, null, null, 150),
  (3, 2, 3, null, 6, null, 0, 0),
  (4, 2, 4, null, 6, null, 0, 0),
  (5, 3, 5, null, 6, null, null, 30),
  (6, 4, 6, null, 12, 16, 0, 0),
  (7, 4, 7, null, 12, 16, 0, 0),
  (8, 5, 8, null, 6, null, null, 0.2),
  (9, 6, 9, null, 6, null, 42, null),
  (10, 6, 10, null, 6, null, 0, 0),
  (11, 7, 11, null, 12, null, 0, 0),
  (12, 8, 12, 'femenino', 12, null, 0.05, null),  -- umbral propuesto, validar con entrenador
  (13, 9, 12, 'masculino', 12, null, 0.05, null),  -- umbral propuesto, validar con entrenador
  (14, 10, 13, null, 6, null, 5, null),  -- umbral propuesto, validar con entrenador
  (15, 11, 14, null, 6, null, 0, 0),
  (16, 12, 2, null, 6, null, null, 150),
  (17, 13, 15, null, 6, null, 0, 0),
  (18, 14, 16, 'masculino', 17, null, 1.2, null);  -- umbral propuesto, validar con entrenador

insert into ejercicio (id_ejercicio, nombre, descripcion, nivel_dificultad, material_necesario) overriding system value values
  (1, 'Tiro sentado en silla', 'Sentado en una silla, mantén el balón en el bolsillo alto y tira solo con la extensión, sin coger impulso desde abajo.', 1, 'Silla'),
  (2, 'Form shooting a una mano', 'A 1 metro del aro, tira solo con la mano dominante. La mano guía va escondida en la espalda.', 1, 'Ninguno'),
  (3, 'Tiro sobre la línea de banda', 'Pies y hombros alineados con una línea del suelo. Salta en vertical, sin girar.', 1, 'Una línea del suelo'),
  (4, 'Shadow shooting con moneda', 'Sujeta una moneda entre el pulgar y el índice de la mano guía y haz el gesto. Si la moneda cae, la mano guía ha empujado.', 1, 'Moneda'),
  (5, 'Tiro fluido continuo', 'Recibe el balón ya subiendo y tira en un solo tiempo rítmico. Prohibido pararse.', 2, 'Pasador'),
  (6, 'Tiro por encima de red o escoba', 'Pon un obstáculo alto delante o tira sentado en el suelo para obligarte a dar parábola.', 2, 'Escoba o red'),
  (7, 'Drop de pies a pase rápido', 'Cuando el pase toca tus manos, ya tienes que estar cayendo a la posición de flexión.', 3, 'Pasador'),
  (8, 'Tiros desde rodillas', 'De rodillas, tira solo con core y brazos para soltar pronto y en un solo movimiento.', 1, 'Ninguno'),
  (9, 'Tiro rápido ascendente', 'Tira a tablero buscando soltar antes de llegar al punto más alto del salto.', 2, 'Ninguno'),
  (10, 'Index target', 'Deja el codo algo abierto (10-15° hacia fuera) y céntrate en que solo el índice acabe apuntando al centro del aro.', 1, 'Ninguno'),
  (11, 'Wall shooting', 'De espaldas a una pared, haz el gesto de tiro. Si el balón toca la pared al armar, el set point está demasiado atrás.', 1, 'Pared'),
  (12, 'Sentadilla a tiro', 'En el calentamiento, sentadilla profunda (90°) antes de cada lanzamiento, para crear el hábito de cadena cinética.', 2, 'Ninguno'),
  (13, 'Freeze follow-through', 'Congela la mano 3 segundos tras cada tiro y corrige la muñeca hasta que caiga recta hacia el aro.', 1, 'Ninguno');

-- Error 14 (suelta baja) todavía no tiene ejercicio asignado.
insert into se_corrige_con (id_error, id_ejercicio, prioridad) values
  (1, 1, 1),
  (2, 2, 1),
  (3, 3, 1),
  (4, 4, 1),
  (5, 5, 1),
  (6, 6, 1),
  (7, 7, 1),
  (8, 8, 1),
  (9, 9, 1),
  (10, 10, 1),
  (11, 11, 1),
  (12, 12, 1),
  (13, 13, 1);

-- Ajustar los contadores para que el siguiente id continúe después de los fijados
select setval(pg_get_serial_sequence('variable', 'id_variable'), (select max(id_variable) from variable));
select setval(pg_get_serial_sequence('error', 'id_error'), (select max(id_error) from error));
select setval(pg_get_serial_sequence('rango', 'id_rango'), (select max(id_rango) from rango));
select setval(pg_get_serial_sequence('ejercicio', 'id_ejercicio'), (select max(id_ejercicio) from ejercicio));
