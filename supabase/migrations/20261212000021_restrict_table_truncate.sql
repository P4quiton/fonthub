
BEGIN;

-- Evitar que los clientes públicos o autenticados
-- puedan vaciar tablas sensibles mediante TRUNCATE.
--
-- Esta operación no está controlada por las
-- políticas RLS de PostgreSQL.

REVOKE TRUNCATE
ON TABLE
    public.fonts,
    public.profiles,
    public.purchases,
    public.reports,
    public.notifications
FROM PUBLIC, anon, authenticated;

COMMIT;
