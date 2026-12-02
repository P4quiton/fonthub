-- IMPORTANTE:
-- Aplicar después de actualizar y probar downloads-api.
-- Desplegar la nueva fonts-api antes de probar publicaciones.
-- El frontend debe utilizar carpetas por usuario.
--
-- Los archivos antiguos no se mueven ni eliminan.

BEGIN;

-- Eliminar la política antigua que permite subir
-- a cualquier ruta dentro del bucket.
DROP POLICY IF EXISTS
    "Usuarios logueados pueden subir fuentes"
ON storage.objects;

-- Exigir que la primera carpeta corresponda
-- al usuario autenticado.
CREATE POLICY "Users upload fonts to own folder"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'font-files'
    AND (storage.foldername(name))[1] =
        (SELECT auth.uid())::text
    AND owner_id =
        (SELECT auth.uid())::text
);

-- Eliminar lectura general para impedir que
-- se generen URLs firmadas sin autorización.
DROP POLICY IF EXISTS
    "Permitir generar URLs firmadas"
ON storage.objects;

-- Verificar desde fonts-api que un archivo
-- realmente existe y pertenece al usuario autenticado.
--
-- SECURITY DEFINER permite consultar storage.objects
-- sin conceder acceso directo a otros archivos.
-- La función debe crearse desde SQL Editor con
-- un rol administrativo de confianza.

CREATE OR REPLACE FUNCTION public.verify_font_upload(
    file_path TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        auth.uid() IS NOT NULL
        AND COALESCE(
            file_path ~* (
                '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-' ||
                '[0-9a-f]{4}-[0-9a-f]{12}/' ||
                '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-' ||
                '[0-9a-f]{4}-[0-9a-f]{12}\.(otf|ttf|zip)$'
            ),
            FALSE
        )
        AND EXISTS (
            SELECT 1
            FROM storage.objects AS o
            WHERE o.bucket_id = 'font-files'
              AND o.name = file_path
              AND o.owner_id = (SELECT auth.uid())::text
              AND split_part(o.name, '/', 1) =
                  (SELECT auth.uid())::text
        );
$$;

-- No permitir ejecutar la función de forma anónima.
REVOKE ALL ON FUNCTION
    public.verify_font_upload(TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    public.verify_font_upload(TEXT)
TO authenticated;

COMMIT;