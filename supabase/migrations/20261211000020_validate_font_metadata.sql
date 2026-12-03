
BEGIN;

-- Validar que el precio esté dentro
-- del rango permitido por FontHub.

ALTER TABLE public.fonts
ADD CONSTRAINT fonts_price_range_check
CHECK (
    price >= 0
    AND price <= 100000
);


-- Validar la longitud del nombre.

ALTER TABLE public.fonts
ADD CONSTRAINT fonts_name_length_check
CHECK (
    LENGTH(BTRIM(name)) BETWEEN 1 AND 150
);


-- Validar la longitud de la descripción.

ALTER TABLE public.fonts
ADD CONSTRAINT fonts_description_length_check
CHECK (
    description IS NULL
    OR LENGTH(description) <= 2000
);

COMMIT;
