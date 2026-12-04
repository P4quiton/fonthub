import { useEffect, useState } from 'react'
import { supabase } from '../services/supabaseClient'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'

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
      <section className="fh-halftone-burst relative mb-8 overflow-hidden rounded-xl border-[3px] border-[var(--fh-black)] bg-[var(--fh-yellow)] p-6 shadow-[var(--fh-shadow)] sm:p-8">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-block rounded-lg border-2 border-black bg-white px-3 py-1 text-xs font-black uppercase">
            FontHub • Administración
          </span>

          <h1 className="mt-4 text-3xl font-black sm:text-4xl">
            Panel de Moderación
          </h1>

          <p className="mt-3 font-semibold">
            Revisa reportes, administra publicaciones suspendidas
            y ayuda a mantener segura la comunidad.
          </p>
        </div>
      </section>


      {/* Selector de pestañas */}
      <div
        className="mb-8 flex flex-wrap gap-4"
        role="tablist"
        aria-label="Secciones de moderación"
      >
        <Button
          variant={activeTab === 'reports' ? 'primary' : 'neutral'}
          role="tab"
          aria-selected={activeTab === 'reports'}
          onClick={() => {
            if (activeTab !== 'reports') {
              setLoading(true)
              setError('')
              setActiveTab('reports')
            }
          }}
        >
          Reportes pendientes
        </Button>

        <Button
          variant={activeTab === 'suspended' ? 'primary' : 'neutral'}
          role="tab"
          aria-selected={activeTab === 'suspended'}
          onClick={() => {
            if (activeTab !== 'suspended') {
              setLoading(true)
              setError('')
              setActiveTab('suspended')
            }
          }}
        >
          Fuentes suspendidas
        </Button>
      </div>

      {/* VISTA 1: REPORTES */}
      {activeTab === 'reports' && (
        <div className="grid gap-6">
          {reports.length === 0 ? (
            <p className="font-bold text-green-600">No hay reportes pendientes.</p>
          ) : (
            reports.map((r) => (
              <Card
                key={r.id}
                className="overflow-hidden border-l-[8px] border-l-[var(--fh-coral)]"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-md border-2 border-black bg-[var(--fh-coral)] px-3 py-1 text-xs font-black uppercase">
                    Reporte pendiente
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-black sm:text-2xl">
                  {r.fonts?.name ?? 'Fuente no disponible'}
                </h2>

                <div className="mt-4 space-y-3">
                  <div className="rounded-lg border-2 border-black bg-[var(--fh-cream)] p-3">
                    <p className="text-sm font-black">Motivo del reporte</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                      {r.reason}
                    </p>
                  </div>

                  {r.details && (
                    <div className="rounded-lg border-2 border-black bg-blue-50 p-3">
                      <p className="text-sm font-black">Detalles adicionales</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                        {r.details}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <Button
                    variant="danger"
                    onClick={() => handleAction('suspend', r.id, r.fonts?.id)}
                    disabled={!r.fonts?.id}
                  >
                    Suspender fuente
                  </Button>

                  <Button
                    variant="neutral"
                    onClick={() => handleAction('dismiss', r.id)}
                  >
                    Descartar reporte
                  </Button>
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
              <Card
                key={font.id}
                className="overflow-hidden border-l-[8px] border-l-gray-500"
              >
                <span className="inline-block rounded-md border-2 border-black bg-gray-200 px-3 py-1 text-xs font-black uppercase">
                  Fuente suspendida
                </span>

                <h2 className="mt-4 text-xl font-black sm:text-2xl">
                  {font.name}
                </h2>

                <p className="mt-2 text-sm font-semibold text-gray-700">
                  Autor: {font.profiles?.name || 'Sin nombre registrado'}
                </p>

                {fontToDelete === font.id ? (
                  <div
                    className="mt-5 rounded-xl border-[3px] border-red-600 bg-red-50 p-4"
                    role="group"
                    aria-label="Confirmar retirada de fuente"
                  >
                    <p className="font-black text-red-800">
                      ¿Retirar esta fuente del catálogo?
                    </p>

                    <p className="mt-2 text-sm text-red-900">
                      La publicación dejará de estar disponible para el público,
                      pero se conservarán los registros de compras y reportes.
                    </p>

                    <div className="mt-4 flex flex-wrap gap-3">
                      <Button
                        variant="danger"
                        onClick={() => handleAction('delete', font.id)}
                      >
                        Sí, retirar fuente
                      </Button>

                      <Button
                        variant="neutral"
                        onClick={() => setFontToDelete(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button
                      variant="success"
                      onClick={() => handleAction('restore', font.id)}
                    >
                      Restaurar
                    </Button>

                    <Button
                      variant="danger"
                      onClick={() => setFontToDelete(font.id)}
                    >
                      Retirar del catálogo
                    </Button>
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