import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { getProject } from '../services/projectsService'
import { createProjectFontFile } from '../features/editor/utils/exportFont'
import { supabase } from '../services/supabaseClient'
import Card from '../components/ui/Card'
import JSZip from 'jszip'

function PublishFontPage() {
  const navigate = useNavigate()

  const [searchParams] = useSearchParams()
  const studioProjectId = searchParams.get('project')

  const [studioFile, setStudioFile] = useState(null)
  const [studioLoading, setStudioLoading] = useState(
    Boolean(studioProjectId)
  )
  const [studioError, setStudioError] = useState('')

  const [licenses, setLicenses] = useState([])
  const [formData, setFormData] = useState({
    name: '', description: '', category_id: '', price: 0, license_id: '', tags: ''
  })
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [categories, setCategories] = useState([])


  // Cargar las licencias de la base de datos para el menú desplegable
  useEffect(() => {
    async function fetchLicenses() {

      //Licencias
      const { data } = await supabase.from('licenses').select('id, name')
      if (data && data.length > 0) {
        setLicenses(data)
        setFormData(prev => ({ ...prev, license_id: data[0].id }))
      }

      // Categorías
      const { data: catData } = await supabase.from('categories').select('id, name')
      if (catData && catData.length > 0) {
        setCategories(catData)
        setFormData(prev => ({ ...prev, category_id: catData[0].id }))
      }
    }
    fetchLicenses()
  }, [])

  useEffect(() => {
    if (!studioProjectId) {
      return
    }

    let active = true

    async function loadStudioProject() {
      setStudioLoading(true)
      setStudioError('')
      setStudioFile(null)

      try {
        // Se recupera desde Supabase usando la sesión
        // del propietario, no desde parámetros del navegador.
        const project = await getProject(studioProjectId)

        // Impedir publicar un proyecto sin dibujos.
        const hasDrawing = Object.values(project.glyphs).some(
          (glyph) =>
            glyph.unicode !== 32 &&
            glyph.contours.some(
              (contour) =>
                contour[0]?.type === 'M' &&
                contour.at(-1)?.type === 'Z' &&
                contour.some((command) =>
                  ['L', 'Q', 'C'].includes(command.type)
                )
            )
        )

        if (!hasDrawing) {
          throw new Error(
            'El proyecto necesita al menos un glifo diseñado.'
          )
        }

        // Generar archivo OTF sin descargarlo.
        const generatedFile = createProjectFontFile(project)

        if (!active) return

        setStudioFile(generatedFile)

        // Completar automáticamente el nombre.
        setFormData((previous) => ({
          ...previous,
          name: project.metadata.familyName,
        }))
      } catch (err) {
        if (!active) return

        setStudioError(
          err instanceof Error
            ? err.message
            : 'No se pudo preparar la fuente de Studio.'
        )
      } finally {
        if (active) {
          setStudioLoading(false)
        }
      }
    }

    loadStudioProject()

    return () => {
      active = false
    }
  }, [studioProjectId])

  const selectedFile = studioProjectId ? studioFile : file

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading) return
    if (!selectedFile) return setError('Por favor, sube un archivo tipográfico (TTF/OTF) o un ZIP.')

    setLoading(true)
    setError('')

    try {

      const MAX_FILE_SIZE = 10 * 1024 * 1024

      if (selectedFile.size === 0) {
        throw new Error('El archivo está vacío.')
      }

      if (selectedFile.size > MAX_FILE_SIZE) {
        throw new Error(
          'El archivo supera el límite permitido de 10 MB.'
        )
      }

      // --- VALIDACIÓN DE ARCHIVO ---
      const fileNameLower = selectedFile.name.toLowerCase()


      if (fileNameLower.endsWith('.zip')) {
        // Si es un ZIP, lo leemos en memoria para revisar su contenido

        const zip = await JSZip.loadAsync(selectedFile)

        const MAX_UNCOMPRESSED_SIZE = 30 * 1024 * 1024
        const MAX_ZIP_ENTRIES = 100

        const entries = Object.values(zip.files)
          .filter((entry) => !entry.dir)

        if (entries.length > MAX_ZIP_ENTRIES) {
          throw new Error(
            'El ZIP contiene demasiados archivos.'
          )
        }

        let totalUncompressedSize = 0

        for (const entry of entries) {
          const size = entry._data?.uncompressedSize

          if (
            typeof size !== 'number' ||
            !Number.isFinite(size) ||
            size < 0
          ) {
            throw new Error(
              'No se pudo verificar el tamaño del ZIP.'
            )
          }

          totalUncompressedSize += size

          if (totalUncompressedSize > MAX_UNCOMPRESSED_SIZE) {
            throw new Error(
              'El contenido descomprimido supera el límite de 30 MB.'
            )
          }
        }

        const hasFont = entries.some((entry) =>
          /\.(ttf|otf)$/i.test(entry.name)
        )

        if (!hasFont) {
          throw new Error('El archivo ZIP debe contener al menos un archivo de fuente (.ttf o .otf).')
        }
      } else if (!fileNameLower.endsWith('.ttf') && !fileNameLower.endsWith('.otf')) {
        // Si no es ZIP ni TTF/OTF, lo rechazamos
        throw new Error('Formato no válido. Sube un archivo .ttf, .otf o .zip.')
      }
      // --- FIN DE VALIDACIÓN DEL ARCHIVO


      // 1. Subir el archivo a Supabase Storage

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()

      if (authError || !user) {
        throw new Error('Debes iniciar sesión para publicar una fuente.')
      }


      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession()

      if (sessionError || !session?.access_token) {
        throw new Error(
          'Tu sesión expiró. Inicia sesión nuevamente para publicar.'
        )
      }

      if (session.user.id !== user.id) {
        throw new Error(
          'La sesión cambió. Vuelve a iniciar sesión antes de publicar.'
        )
      }


      const fileExt = selectedFile.name.split('.').pop().toLowerCase()

      // Generar una ruta exclusiva y evitar colisiones.
      const fileName = `${user.id}/${crypto.randomUUID()}.${fileExt}`

      const { error: uploadError } = await supabase.storage
        .from('font-files')
        .upload(fileName, selectedFile, {
          upsert: false,
          contentType:
            fileExt === 'otf'
              ? 'font/otf'
              : fileExt === 'ttf'
                ? 'font/ttf'
                : 'application/zip',
        })


      if (uploadError) throw new Error('Error al subir el archivo: ' + uploadError.message)

      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fonts-api`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },

        body: JSON.stringify({
          ...formData,
          price: Number(formData.price),
          file_url: fileName,
          tags: formData.tags
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean),
        })

      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Error al publicar')
      }

      // 3. Redirigir al catálogo si todo sale bien
      navigate('/catalogo')

    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-12">
      <Card className="p-8">
        <h1 className="text-3xl font-black mb-6">Publicar Nueva Fuente</h1>

        {error && <p className="bg-red-200 text-red-800 font-bold p-3 rounded mb-4">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-4 font-bold">
          <div>
            <label className="block mb-1">Nombre de la fuente</label>
            <input required type="text" className="w-full border-2 border-black p-2 rounded"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })} />
          </div>

          <div>
            <label className="block mb-1">Descripción</label>
            <textarea className="w-full border-2 border-black p-2 rounded" rows="3"
              onChange={e => setFormData({ ...formData, description: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block mb-1">Categoría</label>
              <select className="w-full border-2 border-black p-2 rounded"
                onChange={e => setFormData({ ...formData, category_id: e.target.value })}>
                {categories.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1">Precio (0 para gratis)</label>
              <input type="number" min="0" step="0.01" required className="w-full border-2 border-black p-2 rounded"
                value={formData.price} onChange={e => setFormData({ ...formData, price: Number(e.target.value) })} />
            </div>
          </div>

          <div>
            <label className="block mb-1">Licencia</label>
            <select className="w-full border-2 border-black p-2 rounded" required
              onChange={e => setFormData({ ...formData, license_id: e.target.value })}>
              {licenses.map(lic => (
                <option key={lic.id} value={lic.id}>{lic.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block mb-1">Etiquetas (separadas por coma)</label>
            <input type="text" placeholder="e.g. elegante, moderna, titulos" className="w-full border-2 border-black p-2 rounded"
              onChange={e => setFormData({ ...formData, tags: e.target.value })} />
          </div>

          <div>
            {studioProjectId ? (
              <div className="rounded-lg border-2 border-black bg-blue-100 p-4">
                <p className="font-black">
                  Archivo generado desde FontHub Studio
                </p>

                {studioLoading && (
                  <p role="status" className="mt-2">
                    Recuperando proyecto y generando OTF...
                  </p>
                )}

                {studioError && (
                  <p role="alert" className="mt-2 text-red-800">
                    {studioError}
                  </p>
                )}

                {studioFile && !studioLoading && (
                  <p className="mt-2 break-all">
                    {studioFile.name}
                    {' · '}
                    {(studioFile.size / 1024).toFixed(2)} KB
                  </p>
                )}
              </div>
            ) : (
              <>
                <label
                  htmlFor="font-upload"
                  className="mb-1 block"
                >
                  Archivo de la fuente (.ttf, .otf o .zip)
                </label>

                <input
                  id="font-upload"
                  required
                  type="file"
                  accept=".ttf,.otf,.zip"
                  className="w-full cursor-pointer rounded border-2 border-black p-2"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={
              loading ||
              studioLoading ||
              Boolean(studioProjectId && (!studioFile || studioError))
            }
            className="w-full bg-green-500 text-white font-black py-3 rounded-lg border-4 border-black shadow-[4px_4px_0_#000] hover:translate-y-1 hover:shadow-none transition-all disabled:opacity-50 mt-4">
            {loading ? 'Publicando...' : 'Publicar Fuente'}
          </button>
        </form>
      </Card>
    </main>
  )
}

export default PublishFontPage