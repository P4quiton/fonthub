
-- Permiso de lectura requerido por downloads-api.
-- El cliente administrativo usa service_role
-- para consultar fuentes antes de generar URLs firmadas.

GRANT SELECT ON TABLE public.fonts TO service_role;
