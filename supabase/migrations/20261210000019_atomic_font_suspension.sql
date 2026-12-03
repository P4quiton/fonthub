
BEGIN;

CREATE OR REPLACE FUNCTION public.suspend_reported_font(
    p_report_id uuid,
    p_font_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid;
    v_report_id uuid;
    v_font_status text;
BEGIN
    -- Obtener la identidad autenticada.
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Usuario no autenticado';
    END IF;

    -- Comprobar privilegios administrativos.
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_user_id
          AND role IN ('admin', 'moderator')
    ) THEN
        RAISE EXCEPTION 'Permisos insuficientes';
    END IF;

    -- Bloquear la fuente durante la transacción.
    SELECT status
    INTO v_font_status
    FROM public.fonts
    WHERE id = p_font_id
    FOR UPDATE;

    IF NOT FOUND OR v_font_status <> 'published' THEN
        RAISE EXCEPTION
            'La fuente no existe o no está publicada';
    END IF;

    -- Verificar y bloquear el reporte correspondiente.
    SELECT id
    INTO v_report_id
    FROM public.reports
    WHERE id = p_report_id
      AND font_id = p_font_id
      AND status = 'pending'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'El reporte no existe o no está pendiente';
    END IF;

    -- Ambas operaciones son parte
    -- de una sola transacción.
    UPDATE public.fonts
    SET status = 'suspended'
    WHERE id = p_font_id;

    UPDATE public.reports
    SET
        status = 'resolved',
        resolved_at = NOW()
    WHERE id = v_report_id;
END;
$$;

-- Restringir el uso de la función.
REVOKE ALL
ON FUNCTION public.suspend_reported_font(uuid, uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.suspend_reported_font(uuid, uuid)
TO authenticated;

COMMIT;
