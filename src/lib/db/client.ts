// Cliente de Supabase, solo para el servidor (usa la llave secreta).
// Si faltan las variables devuelve null, así `npm run dev` corre sin llaves y se usa el estado en memoria.
// OJO: PostgREST devuelve las columnas numeric como número JSON. Para leer montos pide el texto
// en el select, por ejemplo .select('name, balance::text, target::text'), y nunca los pases por number.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null | undefined;

export function getDb(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  cached = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return cached;
}
