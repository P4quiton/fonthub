
BEGIN;

-- 1. Restringir la ejecución de get_user_role().
-- Las políticas de moderación usan el rol authenticated.

REVOKE EXECUTE ON FUNCTION public.get_user_role()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_user_role()
TO authenticated, service_role;

-- 2. Los reportes solo pueden modificarse
-- mediante las operaciones administrativas
-- autorizadas del backend.

REVOKE UPDATE ON TABLE public.reports
FROM PUBLIC, anon, authenticated;

-- Eliminar también cualquier permiso de
-- actualización concedido por columna.
REVOKE UPDATE (status, resolved_at)
ON TABLE public.reports
FROM PUBLIC, anon, authenticated;

-- Quitar la política que permitía modificar
-- directamente reportes desde el cliente.
DROP POLICY IF EXISTS "Mods can update reports"
ON public.reports;

-- 3. Notificaciones: los destinatarios solo pueden
-- modificar el indicador de lectura.

REVOKE UPDATE ON TABLE public.notifications
FROM PUBLIC, anon, authenticated;

GRANT UPDATE (is_read)
ON TABLE public.notifications
TO authenticated;


-- 4. Impedir que usuarios comunes creen notificaciones
-- mediante INSERT directo.

REVOKE INSERT ON TABLE public.notifications
FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Mods can insert notifications"
ON public.notifications;


-- Permisos exclusivos para operaciones
-- autorizadas desde las Edge Functions.

GRANT SELECT, UPDATE
ON public.reports
TO service_role;

GRANT SELECT, INSERT
ON public.notifications
TO service_role;


COMMIT;
