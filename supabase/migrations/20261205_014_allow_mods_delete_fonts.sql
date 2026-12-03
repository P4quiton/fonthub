-- Permitir a los moderadores/admins eliminar fuentes
CREATE POLICY "Mods can delete fonts"
ON public.fonts FOR DELETE TO authenticated
USING (public.get_user_role() IN ('moderator', 'admin'));

-- Dar el permiso explícito a nivel de tabla
GRANT DELETE ON public.fonts TO authenticated;