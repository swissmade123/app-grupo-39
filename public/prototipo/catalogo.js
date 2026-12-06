// Catálogo del diagnóstico leído de Supabase (fuente única).
// Tablas: variable, error, rango, ejercicio, se_corrige_con. Son de lectura pública
// (RLS en 002_seguridad.sql), así que no hace falta haber iniciado sesión.
//
// Si no hay conexión, la página sigue funcionando con la copia que lleva dentro,
// pero lo dice en pantalla: la base de datos es la que manda.
//
// Uso: const cat = await cargarCatalogo(); // null si no se ha podido leer
window.cargarCatalogo = async function () {
  const cfg = window.SWISHMADE_CONFIG || {};
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseKey) return null;
  const sb = window.swishmadeCliente ||
    (window.swishmadeCliente = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey));
  const leer = (t, orden) => sb.from(t).select("*").order(orden);
  try {
    const [variable, error, rango, ejercicio, corrige] = await Promise.all([
      leer("variable", "id_variable"), leer("error", "id_error"), leer("rango", "id_rango"),
      leer("ejercicio", "id_ejercicio"), leer("se_corrige_con", "id_error")]);
    const fallo = [variable, error, rango, ejercicio, corrige].find(r => r.error);
    if (fallo) throw fallo.error;
    if (!error.data.length || !rango.data.length) throw new Error("catálogo vacío");
    const num = x => x == null ? null : Number(x); // numeric llega como texto o número
    rango.data.forEach(r => { r.valor_minimo = num(r.valor_minimo); r.valor_maximo = num(r.valor_maximo); });
    return { variable: variable.data, error: error.data, rango: rango.data,
             ejercicio: ejercicio.data, se_corrige_con: corrige.data };
  } catch (e) {
    console.warn("No se ha podido leer el catálogo de Supabase; se usa la copia local.", e);
    return null;
  }
};
