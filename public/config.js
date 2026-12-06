// Conexión con Supabase.
// La URL del proyecto y la "publishable key" son PÚBLICAS por diseño: cualquiera
// puede verlas en el navegador. Lo que protege los datos son las políticas RLS
// de supabase/migraciones/002_seguridad.sql.
// NUNCA pongas aquí la "secret key" (o service_role): esa salta RLS.
window.SWISHMADE_CONFIG = {
  supabaseUrl: "https://bhlwsazwpdxwzkwypxzg.supabase.co",
  supabaseKey: "sb_publishable_4YWetLb_e6r9mHLp21-_gA_Up2bvcZV"
};
