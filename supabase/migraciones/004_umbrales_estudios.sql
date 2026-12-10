-- 004 · Umbrales revisados con estudios publicados (2026-12-10)
-- Documento: "Umbrales del tiro comparados con estudios" (hilo "Mejorar la aplicación SwishMade").
-- Solo cambian VALORES del catálogo (rango y una descripción de error): no hay cambio de
-- esquema y el modelo E-C no cambia. Validado por ref como entrenador.

-- Arco plano: ángulo de salida mínimo 42° -> 45°.
-- Estudios: recomendado 49-55° (Knudson 1993); triples anotados ~53° frente a ~48° fallados
-- (Cabarkapa et al. 2022). 45° deja margen al error de medida del analizador (±3-5°).
update rango set valor_minimo = 45 where id_rango = 9 and id_error = 6 and id_variable = 9;

-- Falso two-motion (mujeres) y late release (hombres): antes había que soltar >= 0,05 s antes
-- del ápice; ahora basta con soltar en el ápice o antes (>= 0 s). Los estudios ven normal soltar
-- en el ápice, sobre todo en tiros cortos (Miller y Bartlett 1993; Okazaki et al. 2015).
update rango set valor_minimo = 0 where id_rango in (12, 13) and id_variable = 12;

update error set descripcion = 'Suspensión larga: suelta ya bajando, después del ápice, y el tiro se queda corto.'
 where id_error = 8;
