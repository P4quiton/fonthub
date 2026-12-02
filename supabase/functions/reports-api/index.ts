import { withSupabase } from 'npm:@supabase/server@1'

export default {
  fetch: withSupabase(
    { auth: 'user' },
    async (req, ctx) => {
      if (req.method !== 'POST') return Response.json({ error: 'Método no permitido' }, { status: 405 })

      const userId = ctx.userClaims?.id
      if (!userId) return Response.json({ error: 'No autenticado' }, { status: 401 })

      const { font_id, reason, details } = await req.json()
      if (!font_id || !reason) return Response.json({ error: 'Faltan datos' }, { status: 400 })

      const { error } = await ctx.supabase.from('reports').insert({
        reporter_id: userId,
        font_id,
        reason,
        details: details || ''
      })

      if (error) return Response.json({ error: 'Error al enviar reporte' }, { status: 500 })
      return Response.json({ message: 'Reporte enviado' }, { status: 201 })
    }
  )
}