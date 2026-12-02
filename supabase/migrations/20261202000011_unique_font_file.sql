
-- FontHub: impedir que dos publicaciones
-- utilicen el mismo archivo de Storage.
--
-- No elimina ni modifica publicaciones existentes.

BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS
    fonts_file_url_unique_idx
ON public.fonts (file_url);

COMMIT;
