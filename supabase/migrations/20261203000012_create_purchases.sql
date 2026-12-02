CREATE TABLE public.purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    font_id UUID REFERENCES public.fonts(id) ON DELETE CASCADE NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    UNIQUE(user_id, font_id) -- Evita compras duplicadas
);

-- Habilitar RLS
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;

-- 1. Política: Los compradores pueden ver sus propias compras
CREATE POLICY "Users can view own purchases"
ON public.purchases FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

-- 2. Política: Los autores pueden ver las ventas de sus fuentes
CREATE POLICY "Authors can view sales of their fonts"
ON public.purchases FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.fonts 
    WHERE fonts.id = purchases.font_id 
    AND fonts.author_id = (SELECT auth.uid())
  )
);

-- 3. IMPORTANTE: No damos permisos de INSERT ni UPDATE al rol authenticated.
-- Las compras solo se insertarán usando el service_role desde la Edge Function.
GRANT SELECT ON public.purchases TO authenticated;