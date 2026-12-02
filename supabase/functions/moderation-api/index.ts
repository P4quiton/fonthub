import { withSupabase } from 'npm:@supabase/server@1'

export default {
  fetch: withSupabase(
    { auth: 'user' },
    async (req, ctx) => {
      if (req.method !== 'POST') return Response.json({ error: 'Método no permitido' }, { status: 405 })

      // 1. Validar que el usuario sea moderador/admin (se apoya en la DB)
      const { data: profile } = await ctx.supabase.from('profiles').select('role').eq('id', ctx.userClaims?.id).single()
      if (profile?.role !== 'admin' && profile?.role !== 'moderator') {
        return Response.json({ error: 'No tienes permisos' }, { status: 403 })
      }

      const { report_id, font_id, action } = await req.json()

       // Obtener datos de la fuente para la notificación
      const { data: fontData } = await ctx.supabase
        .from('fonts').select('name, author_id').eq('id', font_id).single()

      if (action === 'suspend') {
        await ctx.supabase.from('fonts').update({ status: 'suspended' }).eq('id', font_id)
        await ctx.supabase.from('reports').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', report_id)
        // Notificar suspensión
        if (fontData) {
          await ctx.supabase.from('notifications').insert({
            user_id: fontData.author_id,
            title: 'Fuente suspendida',
            message: `Tu fuente "${fontData.name}" ha sido suspendida por un moderador.`,
            type: 'moderation'
          })
        }
        return Response.json({ message: 'Fuente suspendida' })
      } 
      
      if (action === 'dismiss') {
        await ctx.supabase.from('reports').update({ status: 'dismissed', resolved_at: new Date().toISOString() }).eq('id', report_id)
        return Response.json({ message: 'Reporte descartado' })
      }

      // --- NUEVAS ACCIONES ---
      if (action === 'restore') {
        const { error } = await ctx.supabase.from('fonts').update({ status: 'published' }).eq('id', font_id)
        if (error) return Response.json({ error: 'Error al restaurar' }, { status: 500 })
        // NUEVO: Notificar restauración
        if (fontData) {
          await ctx.supabase.from('notifications').insert({
            user_id: fontData.author_id,
            title: 'Fuente restaurada',
            message: `Tu fuente "${fontData.name}" ha sido restaurada y vuelve a estar visible.`,
            type: 'moderation'
          })
        }
        return Response.json({ message: 'Fuente restaurada' })
      }

      if (action === 'delete') {
        // Al borrar la fuente, las compras y reportes asociados se borrarán en cascada
         const { error } = await ctx.supabase.from('fonts').delete().eq('id', font_id)
        if (error) return Response.json({ error: 'Error al eliminar' }, { status: 500 })
        // Notificar eliminación
        if (fontData) {
          await ctx.supabase.from('notifications').insert({
            user_id: fontData.author_id,
            title: 'Fuente eliminada',
            message: `Tu fuente "${fontData.name}" ha sido eliminada permanentemente por un moderador.`,
            type: 'moderation'
          })
        }
        return Response.json({ message: 'Fuente eliminada permanentemente' })
      }

      return Response.json({ error: 'Acción no válida' }, { status: 400 })
    }
  )
}