import { supabase } from './supabaseClient'

export async function getNotifications() {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, title, message, type, is_read, created_at')
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    console.error('Error consultando notificaciones:', error)
    throw new Error('No se pudieron cargar las notificaciones.')
  }

  return data ?? []
}

export async function markAsRead(id) {
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error('La notificación no es válida.')
  }

  const { data, error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id)
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('Error actualizando notificación:', error)
    throw new Error('No se pudo marcar la notificación como leída.')
  }

  if (!data) {
    throw new Error('La notificación no existe o no tienes acceso.')
  }

  return true
}
