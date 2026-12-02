import { supabase } from './supabaseClient'

export async function getDownloadUrl(fontId) {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

  const url = new URL(`${supabaseUrl}/functions/v1/downloads-api`)
  url.searchParams.set('id', fontId)

  // Consultar la sesión actual, si existe.
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession()

  if (sessionError) {
    throw new Error('No se pudo comprobar tu sesión.')
  }

  // La clave pública identifica el proyecto.
  // El JWT identifica al usuario autenticado.
  const headers = {
    apikey: supabaseKey,
  }

  // Las descargas gratuitas también funcionan sin sesión.
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers,
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || 'Error al descargar la fuente.')
  }

  if (!data.downloadUrl) {
    throw new Error('El servidor no devolvió un enlace de descarga.')
  }

  return data.downloadUrl
}
