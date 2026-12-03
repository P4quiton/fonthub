
BEGIN;

-- 1. Impedir que los usuarios borren físicamente
-- publicaciones y su historial relacionado.
REVOKE DELETE ON public.fonts
FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Mods can delete fonts"
ON public.fonts;


-- 2. Evitar modificaciones directas de columnas
-- sensibles, incluyendo status y file_url.
REVOKE UPDATE ON public.fonts
FROM PUBLIC, anon, authenticated;

-- Retirar también cualquier concesión previa
-- por columna sobre campos sensibles.
REVOKE UPDATE (
    status,
    author_id,
    file_url
)
ON public.fonts
FROM PUBLIC, anon, authenticated;

-- Los autores podrán seguir editando ciertos
-- metadatos de sus publicaciones bajo RLS.
GRANT UPDATE (
    name,
    description,
    price,
    category_id,
    license_id,
    tags,
    preview_url
)
ON public.fonts
TO authenticated;


-- 3. La moderación dejará de depender de UPDATE
-- directo del usuario y pasará por el backend
-- con una comprobación explícita de permisos.
DROP POLICY IF EXISTS "Mods can update font status"
ON public.fonts;


-- 4. Evitar publicaciones directas que omitan
-- verify_font_upload y las validaciones del API.
REVOKE INSERT ON public.fonts
FROM PUBLIC, anon, authenticated;


-- 5. Permitir que los moderadores consulten
-- las fuentes suspendidas desde su panel.
DROP POLICY IF EXISTS "Mods can view suspended fonts"
ON public.fonts;

CREATE POLICY "Mods can view suspended fonts"
ON public.fonts
FOR SELECT
TO authenticated
USING (
    status = 'suspended'
    AND public.get_user_role() IN ('admin', 'moderator')
);


-- Permitir que las Edge Functions publiquen
-- y moderen mediante el cliente administrativo.

GRANT SELECT, INSERT, UPDATE
ON public.fonts
TO service_role;


-- 6. Sustituir la política general de los autores
-- por permisos específicos de lectura y edición.

DROP POLICY IF EXISTS "Authors can manage their own fonts"
ON public.fonts;

-- Un autor puede consultar sus propias publicaciones,
-- incluso cuando están suspendidas o retiradas.
CREATE POLICY "Authors can view own fonts"
ON public.fonts
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = author_id
);

-- Un autor solamente puede editar metadatos
-- de sus publicaciones que continúan publicadas.
CREATE POLICY "Authors can edit published fonts"
ON public.fonts
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = author_id
    AND status = 'published'
)
WITH CHECK (
    (SELECT auth.uid()) = author_id
    AND status = 'published'
);


COMMIT;
