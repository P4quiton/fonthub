
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
) {
  return Response.json(body, {
    status,
    headers: {
      ...corsHeaders,
      'Cache-Control': 'no-store',
    },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    })
  }

  if (req.method !== 'GET') {
    return jsonResponse(
      { error: 'Método no permitido' },
      405,
    )
  }

  const url = new URL(req.url)
  const fontId = url.searchParams.get('id')

  if (!fontId || !UUID_PATTERN.test(fontId)) {
    return jsonResponse(
      { error: 'ID de fuente no válido' },
      400,
    )
  }

  // Estas credenciales permanecen exclusivamente
  // dentro de la Edge Function.

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !secretKey) {
    console.error('Falta la configuración privada de Supabase.')

    return jsonResponse(
      { error: 'Servicio de descargas no disponible' },
      503,
    )
  }

  const supabaseAdmin = createClient(
    supabaseUrl,
    secretKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  )

  try {
    // Consultar exclusivamente fuentes publicadas.
    const { data: font, error: fontError } = await supabaseAdmin
      .from('fonts')
      .select('id, name, price, file_url, author_id')
      .eq('id', fontId)
      .eq('status', 'published')
      .maybeSingle()

    if (fontError) {
      console.error('Error consultando la fuente:', fontError)

      return jsonResponse(
        { error: 'No se pudo consultar la fuente' },
        500,
      )
    }

    if (!font) {
      return jsonResponse(
        { error: 'Fuente no encontrada' },
        404,
      )
    }

    const price = Number(font.price)

    if (!Number.isFinite(price) || price < 0) {
      return jsonResponse(
        { error: 'El precio de la fuente no es válido' },
        500,
      )
    }

    // Las fuentes gratuitas se pueden descargar sin sesión.
    // Para las de pago, comprobar identidad y autorización.
    if (price > 0) {
      const authorization = req.headers.get('Authorization')
      const tokenMatch = authorization?.match(/^Bearer\s+(\S+)$/i)
      const token = tokenMatch?.[1]

      if (!token) {
        return jsonResponse(
          { error: 'Debes iniciar sesión para descargar esta fuente.' },
          401,
        )
      }

      // Comprobar la identidad con Supabase Auth.
      // No confiamos en un user_id enviado por el navegador.
      const {
        data: { user },
        error: authError,
      } = await supabaseAdmin.auth.getUser(token)

      if (authError || !user) {
        return jsonResponse(
          { error: 'Tu sesión no es válida o ha expirado.' },
          401,
        )
      }

      // El autor puede descargar su propia fuente.
      const isAuthor = font.author_id === user.id

      if (!isAuthor) {
        // Consultar únicamente las compras de este usuario
        // para esta fuente, con estado completed.
        const {
          data: purchase,
          error: purchaseError,
        } = await supabaseAdmin
          .from('purchases')
          .select('id')
          .eq('user_id', user.id)
          .eq('font_id', fontId)
          .eq('status', 'completed')
          .maybeSingle()

        if (purchaseError) {
          console.error(
            'Error verificando la compra:',
            purchaseError,
          )

          return jsonResponse(
            { error: 'No se pudo verificar tu compra.' },
            500,
          )
        }

        if (!purchase) {
          return jsonResponse(
            { error: 'No has comprado esta fuente.' },
            403,
          )
        }
      }
    }


    if (
      typeof font.file_url !== 'string' ||
      !font.file_url.trim()
    ) {
      return jsonResponse(
        { error: 'La fuente no tiene un archivo válido' },
        500,
      )
    }

    // Crear URL firmada con permisos exclusivos
    // del backend, después de validar la descarga.
    const { data, error: signedUrlError } = await supabaseAdmin
      .storage
      .from('font-files')
      .createSignedUrl(font.file_url, 60, {
        download: true,
      })

    if (signedUrlError || !data?.signedUrl) {
      console.error(
        'Error generando URL firmada:',
        signedUrlError,
      )

      return jsonResponse(
        { error: 'No se pudo generar el enlace de descarga' },
        500,
      )
    }

    const filename = font.file_url.split('/').at(-1)

    return jsonResponse({
      downloadUrl: data.signedUrl,
      filename,
    })
  } catch (error) {
    console.error('Error inesperado en downloads-api:', error)

    return jsonResponse(
      { error: 'Error interno del servicio de descargas' },
      500,
    )
  }
})
