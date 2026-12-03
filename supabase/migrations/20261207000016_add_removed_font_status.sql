
-- Permitir retirar publicaciones sin borrar su historial.
-- No modifica las fuentes existentes.

BEGIN;

ALTER TABLE public.fonts
DROP CONSTRAINT fonts_status_check;

ALTER TABLE public.fonts
ADD CONSTRAINT fonts_status_check
CHECK (
    status IN (
        'published',
        'suspended',
        'draft',
        'removed'
    )
);

COMMIT;
