
-- FontHub: proyectos tipográficos editables.
-- Independientes de las fuentes publicadas.

CREATE TABLE public.font_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    name TEXT NOT NULL
        CHECK (length(btrim(name)) BETWEEN 1 AND 150),

    project_data JSONB NOT NULL,

    CONSTRAINT font_projects_data_check CHECK (
        (
            jsonb_typeof(project_data) = 'object'
            AND jsonb_typeof(project_data -> 'id') = 'string'
            AND project_data ->> 'id' = id::text
            AND jsonb_typeof(project_data -> 'metadata') = 'object'
            AND jsonb_typeof(project_data -> 'metrics') = 'object'
            AND jsonb_typeof(project_data -> 'glyphs') = 'object'
        ) IS TRUE
    ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Facilitar la consulta de proyectos por propietario.
CREATE INDEX idx_font_projects_user_updated
ON public.font_projects (user_id, updated_at DESC);

-- Activar RLS explícitamente, aunque exista
-- la función automática rls_auto_enable.
ALTER TABLE public.font_projects
ENABLE ROW LEVEL SECURITY;

-- Retirar permisos predeterminados.
REVOKE ALL ON public.font_projects
FROM PUBLIC, anon, authenticated;

-- Solo los usuarios autenticados pueden
-- consultar y crear sus proyectos.
GRANT SELECT, INSERT
ON public.font_projects
TO authenticated;

-- Permitir actualizar únicamente los datos editables.
-- No permitir cambiar user_id ni fechas desde el cliente.
GRANT UPDATE (name, project_data)
ON public.font_projects
TO authenticated;

GRANT DELETE
ON public.font_projects
TO authenticated;

-- Consultar únicamente proyectos propios.
CREATE POLICY "Users can read own projects"
ON public.font_projects
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);

-- Crear proyectos solamente para la cuenta actual.
CREATE POLICY "Users can create own projects"
ON public.font_projects
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

-- Modificar únicamente proyectos propios.
CREATE POLICY "Users can update own projects"
ON public.font_projects
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

-- Eliminar únicamente proyectos propios.
CREATE POLICY "Users can delete own projects"
ON public.font_projects
FOR DELETE
TO authenticated
USING ((SELECT auth.uid()) = user_id);

-- Actualizar automáticamente la fecha de modificación.
CREATE FUNCTION public.set_font_project_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_font_projects_updated_at
BEFORE UPDATE ON public.font_projects
FOR EACH ROW
EXECUTE FUNCTION public.set_font_project_updated_at();
