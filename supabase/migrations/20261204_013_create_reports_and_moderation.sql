-- 1. Crear la tabla de reportes
CREATE TABLE public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    font_id UUID REFERENCES public.fonts(id) ON DELETE CASCADE NOT NULL,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

-- Habilitar RLS
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- 2. Función auxiliar para obtener el rol del usuario actual
-- (Esto evita hacer consultas anidadas complejas en las políticas RLS)
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT role FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

-- 3. Políticas de RLS para Reportes
-- Cualquier usuario autenticado puede crear un reporte
CREATE POLICY "Authenticated users can create reports"
ON public.reports FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid()) = reporter_id);

-- Solo los moderadores y admins pueden ver los reportes
CREATE POLICY "Mods can view reports"
ON public.reports FOR SELECT TO authenticated
USING (public.get_user_role() IN ('moderator', 'admin'));

-- Solo los moderadores y admins pueden actualizar el estado de un reporte
CREATE POLICY "Mods can update reports"
ON public.reports FOR UPDATE TO authenticated
USING (public.get_user_role() IN ('moderator', 'admin'));

-- Dar permisos a los roles
GRANT INSERT ON public.reports TO authenticated;
GRANT SELECT, UPDATE ON public.reports TO authenticated;

-- 4. Permitir a los moderadores suspender/restablecer fuentes (Actualizar fonts)
CREATE POLICY "Mods can update font status"
ON public.fonts FOR UPDATE TO authenticated
USING (public.get_user_role() IN ('moderator', 'admin'));

-- 5. (Opcional para pruebas) Convertir tu cuenta en administrador
-- IMPORTANTE: Ejecuta esto manualmente en el SQL Editor de Supabase si quieres ser admin.
-- UPDATE public.profiles SET role = 'admin' WHERE id = 'TU_USER_ID_AQUI';