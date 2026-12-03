
import { withSupabase } from 'npm:@supabase/server@1'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MAX_REASON_LENGTH = 200
const MAX_DETAILS_LENGTH = 2000

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

export default {
  fetch: withSupabase(
    { auth: 'user' },
    async (req, ctx) => {
      if (req.method !== 'POST') {
        return errorResponse('Método no permitido.', 405)
      }

      const userId = ctx.userClaims?.id

      if (!userId) {
        return errorResponse('Debes iniciar sesión.', 401)
      }

      let body: Record<string, unknown>

      try {
        const parsed: unknown = await req.json()

        if (
          !parsed ||
          typeof parsed !== 'object' ||
          Array.isArray(parsed)
        ) {
          return errorResponse('Solicitud no válida.', 400)
        }

        body = parsed as Record<string, unknown>
      } catch {
        return errorResponse('JSON no válido.', 400)
      }

      const { font_id, reason, details } = body

      if (
        typeof font_id !== 'string' ||
        !UUID_PATTERN.test(font_id)
      ) {
        return errorResponse('ID de fuente no válido.', 400)
      }

      if (
        typeof reason !== 'string' ||
        !reason.trim() ||
        reason.trim().length > MAX_REASON_LENGTH
      ) {
        return errorResponse('Motivo no válido.', 400)
      }

      if (
        details !== undefined &&
        (
          typeof details !== 'string' ||
          details.length > MAX_DETAILS_LENGTH
        )
      ) {
        return errorResponse('Detalles no válidos.', 400)
      }

      // Solo aceptar reportes de fuentes publicadas.
      const { data: font, error: fontError } = await ctx.supabase
        .from('fonts')
        .select('id, author_id')
        .eq('id', font_id)
        .eq('status', 'published')
        .maybeSingle()

      if (fontError) {
        console.error('Error consultando fuente:', fontError)
        return errorResponse('No se pudo consultar la fuente.', 500)
      }

      if (!font) {
        return errorResponse('Fuente no encontrada.', 404)
      }

      // No permitir que un autor reporte su propia fuente.
      if (font.author_id === userId) {
        return errorResponse(
          'No puedes reportar tu propia fuente.',
          400,
        )
      }

      const { error: insertError } = await ctx.supabase
        .from('reports')
        .insert({
          reporter_id: userId,
          font_id,
          reason: reason.trim(),
          details: typeof details === 'string'
            ? details.trim()
            : '',
        })

      if (insertError) {
        console.error('Error creando reporte:', insertError)
        return errorResponse('No se pudo enviar el reporte.', 500)
      }

      return Response.json(
        { message: 'Reporte enviado correctamente.' },
        { status: 201 },
      )
    },
  ),
}
