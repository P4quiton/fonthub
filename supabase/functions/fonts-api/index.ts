import { withSupabase } from 'npm:@supabase/server@1'
import { createClient } from 'npm:@supabase/supabase-js@2'
const MAX_NAME_LENGTH = 150
const MAX_DESCRIPTION_LENGTH = 2000
const MAX_PRICE = 100000
const MAX_TAGS = 10

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 })
}

export default {
  fetch: withSupabase(
    { auth: 'user' },
    async (req, ctx) => {
      if (req.method !== 'POST') {
        return Response.json(
          { error: 'Método no permitido' },
          { status: 405 },
        )
      }

      const userId = ctx.userClaims?.id

      if (!userId) {
        return Response.json(
          { error: 'Usuario no autenticado' },
          { status: 401 },
        )
      }

      let body: Record<string, unknown>

      try {
        const parsed: unknown = await req.json()

        if (
          !parsed ||
          typeof parsed !== 'object' ||
          Array.isArray(parsed)
        ) {
          return badRequest('El cuerpo de la solicitud no es válido.')
        }

        body = parsed as Record<string, unknown>
      } catch {
        return badRequest('El cuerpo debe contener JSON válido.')
      }

      // Validar nombre.
      if (
        typeof body.name !== 'string' ||
        !body.name.trim() ||
        body.name.trim().length > MAX_NAME_LENGTH
      ) {
        return badRequest('El nombre de la fuente no es válido.')
      }

      // Validar descripción.
      if (
        body.description !== undefined &&
        (
          typeof body.description !== 'string' ||
          body.description.length > MAX_DESCRIPTION_LENGTH
        )
      ) {
        return badRequest('La descripción no es válida.')
      }

      // Validar categoría y licencia.
      if (!isUuid(body.category_id) || !isUuid(body.license_id)) {
        return badRequest('La categoría o licencia no es válida.')
      }

      // Validar precio.
      if (
        typeof body.price !== 'number' ||
        !Number.isFinite(body.price) ||
        body.price < 0 ||
        body.price > MAX_PRICE ||
        Math.abs(
          body.price * 100 - Math.round(body.price * 100)
        ) > 0.000001
      ) {
        return badRequest('El precio no es válido.')
      }



      // Validar etiquetas.
      if (
        !Array.isArray(body.tags) ||
        body.tags.length > MAX_TAGS ||
        !body.tags.every(
          (tag) =>
            typeof tag === 'string' &&
            tag.trim().length > 0 &&
            tag.trim().length <= 40
        )
      ) {
        return badRequest('Las etiquetas no son válidas.')
      }

      // Solo admitir archivos en la carpeta del autor.
      const filePath = body.file_url

      if (typeof filePath !== 'string') {
        return badRequest('La ruta del archivo no es válida.')
      }

      const parts = filePath.split('/')

      if (
        parts.length !== 2 ||
        parts[0] !== userId ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(otf|ttf|zip)$/i
          .test(parts[1])
      ) {
        return badRequest(
          'El archivo debe estar en tu carpeta de usuario.',
        )
      }

      // Verificación real de existencia y propiedad
      // desde PostgreSQL, sin confiar en el frontend.
      const { data: ownsFile, error: verifyError } =
        await ctx.supabase.rpc('verify_font_upload', {
          file_path: filePath,
        })

      if (verifyError) {
        console.error('Error verificando archivo:', verifyError)

        return Response.json(
          { error: 'No se pudo verificar el archivo.' },
          { status: 500 },
        )
      }

      if (ownsFile !== true) {
        return Response.json(
          { error: 'El archivo no existe o no te pertenece.' },
          { status: 403 },
        )
      }


      // Cliente administrativo exclusivo del backend.
      // Nunca enviar esta clave al navegador.
      const supabaseUrl = Deno.env.get('SUPABASE_URL')
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

      if (!supabaseUrl || !serviceRoleKey) {
        console.error('Falta configuración privada de Supabase.')

        return Response.json(
          { error: 'Servicio de publicación no disponible.' },
          { status: 503 },
        )
      }

      const supabaseAdmin = createClient(
        supabaseUrl,
        serviceRoleKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        },
      )


      // Registrar publicación con la identidad verificada.
      const { data, error } = await supabaseAdmin
        .from('fonts')
        .insert({
          author_id: userId,
          name: (body.name as string).trim(),
          description: body.description || '',
          category_id: body.category_id,
          price: body.price,
          license_id: body.license_id,
          file_url: filePath,
          tags: (body.tags as string[]).map((tag) => tag.trim()),
          status: 'published',
        })
        .select()
        .single()


      if (error) {
        // El archivo ya está asociado a otra publicación.

        if (error.code === '23505') {
          const duplicateFile =
            error.message?.includes('fonts_file_url_unique_idx') ||
            error.details?.includes('file_url')

          return Response.json(
            {
              error: duplicateFile
                ? 'Este archivo ya está asociado a una publicación.'
                : 'Ya existe una publicación con esos datos.',
            },
            { status: 409 },
          )
        }


        console.error('Error al publicar fuente:', error)

        return Response.json(
          { error: 'No se pudo registrar la publicación.' },
          { status: 500 },
        )
      }

      // NUEVO: Notificar al autor que se publicó

      // La publicación ya fue registrada correctamente.
      // La notificación es una operación secundaria.
      const { error: notificationError } = await supabaseAdmin
        .from('notifications')
        .insert({
          user_id: userId,
          title: 'Publicación exitosa',
          message: `Tu fuente "${body.name}" ha sido publicada correctamente.`,
          type: 'success',
        })

      if (notificationError) {
        console.error(
          'No se pudo crear la notificación de publicación:',
          notificationError,
        )
      }


      return Response.json(
        { message: 'Fuente publicada', font: data },
        { status: 201 },
      )
    },
  ),
}
