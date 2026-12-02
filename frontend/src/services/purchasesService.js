import { supabase } from './supabaseClient'

export async function buyFont(fontId) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Debes iniciar sesión para comprar')

  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/purchases-api`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ font_id: fontId })
  })

  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Error en la compra')
  return data
}