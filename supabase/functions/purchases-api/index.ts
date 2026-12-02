import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  // Manejo de CORS
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Método no permitido' }), { status: 405, headers: corsHeaders })
  }

  // 1. Verificar identidad del usuario (JWT)
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Debes iniciar sesión para comprar' }), { status: 401, headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  // Usamos la llave pública solo para validar el token del usuario
  const supabaseAnonKey = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default 
    || Deno.env.get('SUPABASE_ANON_KEY') || ''
  
  // ¡Llave de administrador! Solo se usa dentro de la Edge Function, nunca se expone al frontend
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } }
  })

  const { data: { user }, error: authError } = await supabaseUser.auth.getUser()
  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Sesión inválida' }), { status: 401, headers: corsHeaders })
  }

  // 2. Leer el font_id del body
  const { font_id } = await req.json()
  if (!font_id) {
    return new Response(JSON.stringify({ error: 'Falta el ID de la fuente' }), { status: 400, headers: corsHeaders })
  }

  // Cliente administrador (bypass RLS)
  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

  // 3. Obtener el precio REAL de la base de datos (ignorando lo que envíe el navegador)
  const { data: font, error: fontError } = await supabaseAdmin
    .from('fonts')
    .select('price, status, author_id')
    .eq('id', font_id)
    .single()

  if (fontError || !font || font.status !== 'published') {
    return new Response(JSON.stringify({ error: 'Fuente no encontrada o no publicada' }), { status: 404, headers: corsHeaders })
  }

  if (font.author_id === user.id) {
    return new Response(JSON.stringify({ error: 'No puedes comprar tu propia fuente' }), { status: 400, headers: corsHeaders })
  }

  if (font.price <= 0) {
    return new Response(JSON.stringify({ error: 'Esta fuente es gratuita, usa la descarga directa' }), { status: 400, headers: corsHeaders })
  }

  // 4. Verificar si el usuario ya la compró
  const { data: existingPurchase } = await supabaseAdmin
    .from('purchases')
    .select('id')
    .eq('user_id', user.id)
    .eq('font_id', font_id)
    .eq('status', 'completed')
    .maybeSingle()

  if (existingPurchase) {
    return new Response(JSON.stringify({ message: 'Ya tienes esta fuente', alreadyPurchased: true }), { status: 200, headers: corsHeaders })
  }

  // 5. Simular el pago y registrar la compra
  // (En un caso real, aquí llamarías a Stripe o PayPal)
  const { data: purchase, error: purchaseError } = await supabaseAdmin
    .from('purchases')
    .insert({
      user_id: user.id,
      font_id: font_id,
      amount: font.price,
      status: 'completed',
      completed_at: new Date().toISOString()
    })
    .select()
    .single()

    if (purchaseError) {
    console.error('Error al registrar compra:', purchaseError)
        return new Response(JSON.stringify({ error: 'Error interno al registrar la compra' }), { status: 500, headers: corsHeaders })
  }

  // NUEVO: Notificar al autor de la fuente
  await supabaseAdmin.from('notifications').insert({
    user_id: font.author_id, // El que subió la fuente
    title: '¡Nueva venta!',
    message: `Alguien ha comprado tu fuente "${font.name}" por $${font.price}.`,
    type: 'sale'
  })

  return new Response(
    JSON.stringify({ message: 'Compra exitosa', purchase }), 
    { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
})