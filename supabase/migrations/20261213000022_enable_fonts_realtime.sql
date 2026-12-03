
-- Habilitar actualizaciones Realtime para el catálogo.
-- No modifica permisos ni políticas RLS existentes.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'fonts'
  ) THEN
    ALTER PUBLICATION supabase_realtime
      ADD TABLE public.fonts;
  END IF;
END;
$$;
