import { createClient } from 'npm:@supabase/supabase-js@2'
import { withSupabase } from 'npm:@supabase/server@1'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const VALID_ACTIONS = [
  'suspend',
  'dismiss',
  'restore',
  'delete',
] as const

type ModerationAction = (typeof VALID_ACTIONS)[number]

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

function isAction(value: unknown): value is ModerationAction {
  return typeof value === 'string' &&
    VALID_ACTIONS.includes(value as ModerationAction)
}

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
        return errorResponse('Usuario no autenticado.', 401)
      }

      // Comprobar el rol desde PostgreSQL.
      const { data: profile, error: profileError } =
        await ctx.supabase
          .from('profiles')
          .select('role')
          .eq('id', userId)
          .maybeSingle()

      if (profileError) {
        console.error('Error consultando rol:', profileError)
        return errorResponse('No se pudo verificar el permiso.', 500)
      }

      if (
        profile?.role !== 'admin' &&
        profile?.role !== 'moderator'
      ) {
        return errorResponse('No tienes permisos.', 403)
      }

      let body: Record<string, unknown>

      try {
        const parsed: unknown = await req.json()

        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return errorResponse('Solicitud no válida.', 400)
        }

        body = parsed as Record<string, unknown>
      } catch {
        return errorResponse('JSON no válido.', 400)
      }

      const { report_id, font_id, action } = body

      if (!isAction(action)) {
        return errorResponse('Acción no válida.', 400)
      }

      if (action === 'suspend' || action === 'dismiss') {
        if (!isUuid(report_id)) {
          return errorResponse('ID de reporte no válido.', 400)
        }
      }

      if (action !== 'dismiss' && !isUuid(font_id)) {
        return errorResponse('ID de fuente no válido.', 400)
      }

      const supabaseUrl = Deno.env.get('SUPABASE_URL')
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

      if (!supabaseUrl || !serviceRoleKey) {
        return errorResponse('Servicio no disponible.', 503)
      }

      // Cliente administrativo exclusivo del servidor.
      const admin = createClient(supabaseUrl, serviceRoleKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })

      // Descartar un reporte sin modificar la fuente.
      if (action === 'dismiss') {
        const { data, error } = await admin
          .from('reports')
          .update({
            status: 'dismissed',
            resolved_at: new Date().toISOString(),
          })
          .eq('id', report_id)
          .eq('status', 'pending')
          .select('id')
          .maybeSingle()

        if (error) {
          console.error('Error descartando reporte:', error)
          return errorResponse('No se pudo descartar el reporte.', 500)
        }

        if (!data) {
          return errorResponse('El reporte no está pendiente.', 409)
        }

        return Response.json({ message: 'Reporte descartado.' })
      }

      // Consultar la fuente mediante el cliente administrativo.
      const { data: font, error: fontError } = await admin
        .from('fonts')
        .select('id, name, author_id, status')
        .eq('id', font_id)
        .maybeSingle()

      if (fontError) {
        console.error('Error consultando fuente:', fontError)
        return errorResponse('No se pudo consultar la fuente.', 500)
      }

      if (!font) {
        return errorResponse('Fuente no encontrada.', 404)
      }


      if (action === 'suspend') {
        // La función SQL valida permisos, bloquea las filas
        // y actualiza fuente y reporte en una transacción.
        // Se utiliza el cliente autenticado para conservar auth.uid().
        const { error: suspensionError } = await ctx.supabase
          .rpc('suspend_reported_font', {
            p_report_id: report_id,
            p_font_id: font.id,
          })

        if (suspensionError) {
          console.error(
            'Error en suspensión transaccional:',
            suspensionError,
          )

          const isBusinessConflict = suspensionError.code === 'P0001'

          return errorResponse(
            isBusinessConflict
              ? 'No se pudo suspender la fuente. Comprueba el reporte y su estado.'
              : 'Ocurrió un error interno al suspender la fuente.',
            isBusinessConflict ? 409 : 500,
          )
        }

        // La suspensión se completó correctamente.
        // La notificación es una operación secundaria.
        const { error: notificationError } = await admin
          .from('notifications')
          .insert({
            user_id: font.author_id,
            title: 'Fuente suspendida',
            message: `Tu fuente "${font.name}" ha sido suspendida.`,
            type: 'moderation',
          })

        if (notificationError) {
          console.error(
            'Error notificando suspensión:',
            notificationError,
          )
        }

        return Response.json({
          message: 'Fuente suspendida y reporte resuelto.',
        })
      }

      // En este punto solamente quedan restore y delete.
      // suspend ya se procesó mediante la función SQL.
      const targetStatus =
        action === 'restore' ? 'published' : 'removed'

      const expectedStatus = 'suspended'

      if (font.status !== expectedStatus) {
        return errorResponse(
          'La fuente no está en un estado válido para esta acción.',
          409,
        )
      }

      const { data: updatedFont, error: updateError } = await admin
        .from('fonts')
        .update({ status: targetStatus })
        .eq('id', font.id)
        .eq('status', expectedStatus)
        .select('id')
        .maybeSingle()

      if (updateError) {
        console.error('Error actualizando fuente:', updateError)
        return errorResponse('No se pudo actualizar la fuente.', 500)
      }

      if (!updatedFont) {
        return errorResponse('La fuente cambió de estado.', 409)
      }

      const notifications = {
        restore: {
          title: 'Fuente restaurada',
          message: `Tu fuente "${font.name}" vuelve a estar publicada.`,
        },
        delete: {
          title: 'Fuente retirada',
          message: `Tu fuente "${font.name}" ha sido retirada del catálogo.`,
        },
      }

      const notification = notifications[action]

      const { error: notificationError } = await admin
        .from('notifications')
        .insert({
          user_id: font.author_id,
          title: notification.title,
          message: notification.message,
          type: 'moderation',
        })

      if (notificationError) {
        console.error('Error creando notificación:', notificationError)
      }

      return Response.json({
        message:
          action === 'delete'
            ? 'Fuente retirada. Se conserva el historial.'
            : `Acción ${action} completada.`,
      })
    },
  ),
}
