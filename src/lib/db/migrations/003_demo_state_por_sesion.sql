-- Un Francisco por sesión (D16). Cada navegador guarda su demo en su propia fila de demo_state, con
-- user_id = 's:<uuid>' (la cookie demo_session). Esas filas no son usuarios de la tabla users, así que
-- se quita la llave foránea. La fila 'francisco' sigue siendo la de WhatsApp, el MCP público y quien graba.
--
-- Después de correrla en Supabase, poner DEMO_PER_SESSION=1 en Vercel y hacer Redeploy.

alter table demo_state drop constraint if exists demo_state_user_id_fkey;

-- Para limpiar sesiones viejas después del hackathon:
--   delete from demo_state where user_id like 's:%' and updated_at < now() - interval '7 days';
