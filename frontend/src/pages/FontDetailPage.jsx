import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router'
import { getCatalog } from '../services/catalogService'
import { getDownloadUrl } from '../services/downloadsService'
import { buyFont } from '../services/purchasesService'
import { supabase } from '../services/supabaseClient'
import Card from '../components/ui/Card'


function FontDetailPage() {
  const { id } = useParams() // Obtiene el ID de la URL
  const [font, setFont] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [hasPurchased, setHasPurchased] = useState(false)
  const [isReporting, setIsReporting] = useState(false)
  const [reportReason, setReportReason] = useState('')
  const [reportMsg, setReportMsg] = useState('')
  const [reportError, setReportError] = useState('')

    useEffect(() => {
    async function loadFontAndCheckPurchase() {
      try {
        const data = await getCatalog('', id)
        if (data.length > 0) {
          const fontData = data[0]
          setFont(fontData)

          if (fontData.price > 0) {
            const { data: { user } } = await supabase.auth.getUser()
            if (user) {
              const { data: purchase } = await supabase
                .from('purchases')
                .select('id')
                .eq('user_id', user.id)
                .eq('font_id', fontData.id)
                .eq('status', 'completed')
                .maybeSingle()
              
              if (purchase) setHasPurchased(true)
            }
          }
        } else {
          setError('Fuente no encontrada.')
        }
      } catch (err) {
        console.error("Error detallado:", err) // <-- Agrega esto para ver el error real en consola
        setError('Error al cargar la fuente.')
      } finally {
        setLoading(false)
      }
    }
    
    loadFontAndCheckPurchase()
  }, [id])


  // --- FUNCIÓN DE DESCARGA ---
  const handleDownload = async () => {
    try {
      setDownloading(true)
      const url = await getDownloadUrl(font.id)
      // Abrimos la URL firmada en una nueva pestaña para forzar la descarga
      window.open(url, '_blank')
    } catch (err) {
      alert(err.message) // Muestra error si es de pago o falla
    } finally {
      setDownloading(false)
    }
  }

  // --- FUNCIÓN DE COMPRA ---
  const handleBuy = async () => {
    try {
      setDownloading(true)
      await buyFont(font.id)
      setHasPurchased(true) // <-- Actualizamos el estado en lugar de recargar
      alert('¡Compra exitosa! Ya puedes descargar la fuente.')
    } catch (err) {
      alert(err.message)
    } finally {
      setDownloading(false)
    }
  }


  // --- FUNCION DE REPORTE ---
    const handleReportSubmit = async (e) => {
    e.preventDefault()
    if (!reportReason.trim()) {
      setReportError('Por favor, escribe un motivo.')
      return
    }

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Debes iniciar sesión para reportar.')

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reports-api`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ font_id: font.id, reason: reportReason })
      })
      
      if (!res.ok) throw new Error('Error al enviar el reporte.')
      
      // Éxito
      setReportMsg('¡Reporte enviado a los moderadores!')
      setIsReporting(false)
      setReportReason('')
      setReportError('')
    } catch (err) {
      setReportError(err.message)
    }
  }

  if (loading) return <p className="text-center mt-10 font-bold">Cargando fuente...</p>
  if (error) return <p className="text-center mt-10 text-red-600 font-bold">{error}</p>
  if (!font) return null

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-12">
      <Link to="/catalogo" className="font-bold text-blue-600 hover:underline mb-6 inline-block">
        ← Volver al catálogo
      </Link>

      <Card className="p-8">
        <h1 className="text-5xl font-black mb-2">{font.name}</h1>
        <p className="text-lg font-bold text-gray-600 mb-6">Diseñada por: {font.profiles?.name}</p>

        <div className="grid md:grid-cols-2 gap-8">
                    {/* Columna Izquierda: Info */}
          <div className="flex flex-col">
            <h2 className="text-2xl font-bold mb-2">Descripción</h2>
            <p className="mb-6">{font.description}</p>

            <h2 className="text-2xl font-bold mb-2">Categoría</h2>
            <p className="mb-6 inline-block bg-purple-200 border-2 border-black px-3 py-1 font-bold rounded">
              {font.categories?.name || 'Sin categoría'}
            </p>

            <h2 className="text-2xl font-bold mb-2">Licencia</h2>
            <p className="mb-2"><strong>{font.licenses?.name}</strong></p>
            <p className="text-sm mb-6">{font.licenses?.description}</p>

                        {/* SECCIÓN DE REPORTES */}
            <div className="mt-auto pt-6 border-t-2 border-gray-200">
              {reportMsg && <p className="text-green-600 font-bold text-sm mb-2">{reportMsg}</p>}
              
              {!isReporting ? (
                <button 
                  onClick={() => setIsReporting(true)} 
                  className="text-red-500 font-bold underline text-sm hover:text-red-700 transition-colors"
                >
                  Reportar esta fuente
                </button>
              ) : (
                <form onSubmit={handleReportSubmit} className="bg-white p-4 border-4 border-black rounded-xl shadow-[4px_4px_0_#000]">
                  <label className="block text-sm font-black mb-2">Motivo del reporte</label>
                  <textarea 
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full border-2 border-black p-2 rounded-lg mb-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-red-500"
                    rows="3"
                    placeholder="Ej. Spam, infracción de copyright, contenido inapropiado..."
                  />
                  
                  {reportError && <p className="text-red-600 text-xs font-bold mb-2">{reportError}</p>}
                  
                  <div className="flex gap-2">
                    <button 
                      type="submit" 
                      className="bg-red-500 text-white font-black px-4 py-2 text-sm rounded-lg border-2 border-black hover:-translate-y-0.5 transition-transform"
                    >
                      Enviar
                    </button>
                    <button 
                      type="button" 
                      onClick={() => { setIsReporting(false); setReportError(''); setReportReason(''); }} 
                      className="bg-gray-200 text-black font-black px-4 py-2 text-sm rounded-lg border-2 border-black hover:bg-gray-300 transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Columna Derecha: Compra/Descarga */}
          <div className="bg-gray-100 border-4 border-black p-6 rounded-xl flex flex-col justify-between">
            <div>
              <h2 className="text-2xl font-bold mb-4">Obtener esta fuente</h2>
              <p className="text-4xl font-black mb-4">{font.price > 0 ? `$${font.price}` : 'Gratis'}</p>
            </div>

            {/* BOTÓN CON LA FUNCIÓN DE DESCARGA */}
            <button 
              onClick={(font.price > 0 && !hasPurchased) ? handleBuy : handleDownload}
              disabled={downloading}
              className="w-full bg-blue-500 text-white font-black py-3 rounded-lg border-4 border-black shadow-[4px_4px_0_#000] hover:translate-y-1 hover:shadow-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {downloading 
                ? 'Procesando...' 
                : (font.price > 0 
                    ? (hasPurchased ? 'Descargar fuente' : 'Comprar fuente') 
                    : 'Descargar gratis')}
            </button>
          </div>
        </div>
      </Card>
    </main>
  )
}

export default FontDetailPage