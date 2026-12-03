import { useEffect, useState } from 'react'
import { supabase } from '../services/supabaseClient'
import Card from '../components/ui/Card'

function ModerationPage() {
  const [activeTab, setActiveTab] = useState('reports') // 'reports' o 'suspended'
  const [reports, setReports] = useState([])
  const [suspendedFonts, setSuspendedFonts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fontToDelete, setFontToDelete] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)


  useEffect(() => {
    let active = true

    async function loadModerationData() {
      try {
        let result

        if (activeTab === 'reports') {
          result = await supabase
            .from('reports')
            .select('id, reason, details, created_at, fonts(id, name)')
            .eq('status', 'pending')
        } else {
          result = await supabase
            .from('fonts')
            .select('id, name, profiles(name)')
            .eq('status', 'suspended')
        }

        if (!active) return

        if (result.error) {
          setError(result.error.message)
          return
        }

        setError('')

        if (activeTab === 'reports') {
          setReports(result.data ?? [])
        } else {
          setSuspendedFonts(result.data ?? [])
        }
      } catch (err) {
        if (active) {
          setError(err.message)
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadModerationData()

    return () => {
      active = false
    }
  }, [activeTab, reloadKey])

  const handleAction = async (action, id, fontId = null) => {
    const confirmationMessages = {
      suspend:
        '¿Deseas suspender esta fuente y resolver el reporte? La publicación dejará de estar disponible en el catálogo.',
      dismiss:
        '¿Deseas descartar este reporte sin modificar la fuente?',
      restore:
        '¿Deseas restaurar esta fuente? Volverá a aparecer en el catálogo público.',
    }

    // La retirada ya tiene su propio cuadro
    // de confirmación en la interfaz.
    if (action !== 'delete') {
      const message = confirmationMessages[action]

      if (!message || !window.confirm(message)) {
        return
      }
    }

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/moderation-api`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          report_id: activeTab === 'reports' ? id : null,
          font_id: activeTab === 'reports' ? fontId : id,
          action
        })
      })
      if (!res.ok) throw new Error('Error al procesar la acción')

      setLoading(true)
      setError('')
      setReloadKey((previous) => previous + 1)
      setFontToDelete(null) // Limpiar el estado de borrado
    } catch (err) {
      alert(err.message)
    }
  }

  if (loading) return <p className="text-center mt-10 font-bold">Cargando panel...</p>
  if (error) return <p className="text-center mt-10 text-red-600 font-bold">Acceso denegado o error: {error}</p>

  return (
    <main className="mx-auto max-w-5xl px-5 py-12">
      <h1 className="text-4xl font-black mb-8">Panel de Moderación</h1>

      {/* Selector de Pestañas */}
      <div className="flex gap-4 mb-8">
        <button
          onClick={() => {
            if (activeTab !== 'reports') {
              setLoading(true)
              setError('')
              setActiveTab('reports')
            }
          }}
          className={`font-black px-4 py-2 border-4 border-black rounded-xl transition-all ${activeTab === 'reports' ? 'bg-yellow-300 shadow-none translate-y-1' : 'bg-white shadow-[4px_4px_0_#000]'}`}
        >
          Reportes Pendientes
        </button>
        <button
          onClick={() => {
            if (activeTab !== 'suspended') {
              setLoading(true)
              setError('')
              setActiveTab('suspended')
            }
          }}
          className={`font-black px-4 py-2 border-4 border-black rounded-xl transition-all ${activeTab === 'suspended' ? 'bg-yellow-300 shadow-none translate-y-1' : 'bg-white shadow-[4px_4px_0_#000]'}`}
        >
          Fuentes Suspendidas
        </button>
      </div>

      {/* VISTA 1: REPORTES */}
      {activeTab === 'reports' && (
        <div className="grid gap-6">
          {reports.length === 0 ? (
            <p className="font-bold text-green-600">No hay reportes pendientes.</p>
          ) : (
            reports.map((r) => (
              <Card key={r.id} className="border-l-8 border-red-500">
                <h2 className="text-2xl font-black">Fuente reportada: {r.fonts?.name}</h2>
                <p className="mt-2"><strong>Motivo:</strong> {r.reason}</p>
                <div className="mt-4 flex gap-4">
                  <button onClick={() => handleAction('suspend', r.id, r.fonts.id)} className="bg-red-500 text-white font-bold px-4 py-2 rounded border-2 border-black hover:bg-red-600">
                    Suspender Fuente
                  </button>
                  <button onClick={() => handleAction('dismiss', r.id)} className="bg-gray-200 text-black font-bold px-4 py-2 rounded border-2 border-black hover:bg-gray-300">
                    Descartar Reporte
                  </button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* VISTA 2: FUENTES SUSPENDIDAS */}
      {activeTab === 'suspended' && (
        <div className="grid gap-6">
          {suspendedFonts.length === 0 ? (
            <p className="font-bold text-green-600">No hay fuentes suspendidas.</p>
          ) : (
            suspendedFonts.map((font) => (
              <Card key={font.id} className="border-l-8 border-gray-500 bg-gray-50">
                <h2 className="text-2xl font-black">{font.name}</h2>
                <p className="text-sm font-bold text-gray-600">Autor: {font.profiles?.name}</p>
                {/* BOTONES O CONFIRMACIÓN DE BORRADO */}
                {fontToDelete === font.id ? (
                  <div className="mt-4 p-4 bg-red-100 border-4 border-red-500 rounded-xl">
                    <p className="font-bold text-red-700 mb-4 text-sm">
                      ¿Estás seguro de que quieres retirar esta fuente del catálogo? Dejará de estar disponible para el público, pero se conservarán los registros de compras y reportes asociados.
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAction('delete', font.id)}
                        className="bg-red-700 text-white font-bold px-4 py-2 rounded border-2 border-black hover:bg-red-800 transition-colors"
                      >
                        Sí, retirar fuente
                      </button>
                      <button
                        onClick={() => setFontToDelete(null)}
                        className="bg-gray-200 text-black font-bold px-4 py-2 rounded border-2 border-black hover:bg-gray-300 transition-colors"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex gap-4">
                    <button
                      onClick={() => handleAction('restore', font.id)}
                      className="bg-green-500 text-white font-bold px-4 py-2 rounded border-2 border-black hover:bg-green-600 transition-colors"
                    >
                      Restaurar
                    </button>
                    <button
                      onClick={() => setFontToDelete(font.id)}
                      className="bg-red-700 text-white font-bold px-4 py-2 rounded border-2 border-black hover:bg-red-800 transition-colors"
                    >
                      Retirar del catálogo
                    </button>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}
    </main>
  )
}
export default ModerationPage