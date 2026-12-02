import { supabase } from './supabaseClient'

export async function getNotifications() {
  const { data } = await supabase.from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)
  return data || []
}

export async function markAsRead(id) {
  await supabase.from('notifications').update({ is_read: true }).eq('id', id)
}