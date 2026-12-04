import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
    listProjects,
    getProject,
    saveProject,
    deleteProject,
} from '../services/projectsService'
import { pressableStyles } from '../components/ui/pressableStyles'

const buttonBase = [
    pressableStyles,
    'rounded-lg border-2 border-black px-4 py-2',
    'font-black text-black',
].join(' ')

function formatDate(value) {
    if (!value) return 'Fecha no disponible'

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return 'Fecha no disponible'
    }

    return date.toLocaleString('es-MX', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

function ProjectsPage() {
    const [projects, setProjects] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [deletingId, setDeletingId] = useState(null)
    const [renamingId, setRenamingId] = useState(null)
    const [renameDraft, setRenameDraft] = useState('')
    const [savingRename, setSavingRename] = useState(false)


    useEffect(() => {
        let active = true

        async function loadProjects() {
            try {
                const data = await listProjects()

                if (active) {
                    setProjects(data)
                }
            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'No se pudieron cargar los proyectos.',
                    )
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        loadProjects()

        return () => {
            active = false
        }
    }, [])

    function openRename(project) {
        if (savingRename || deletingId) return

        setRenamingId(project.id)
        setRenameDraft(project.name)
        setError('')
        setMessage('')
    }

    function cancelRename() {
        if (savingRename) return

        setRenamingId(null)
        setRenameDraft('')
    }

    async function handleRename(event, project) {
        event.preventDefault()

        if (savingRename || deletingId) return

        const newName = renameDraft.trim()

        if (!newName || newName.length > 150) {
            setError('El nombre debe tener entre 1 y 150 caracteres.')
            return
        }

        if (newName === project.name) {
            cancelRename()
            return
        }

        setSavingRename(true)
        setError('')
        setMessage('')

        try {
            // Recuperar la versión actual del proyecto
            // antes de modificar su nombre.
            const currentProject = await getProject(project.id)

            const updatedProject = {
                ...currentProject,
                metadata: {
                    ...currentProject.metadata,
                    projectName: newName,
                },
                updatedAt: new Date().toISOString(),
            }

            await saveProject(updatedProject)

            setProjects((previous) =>
                previous.map((item) =>
                    item.id === project.id
                        ? { ...item, name: newName }
                        : item,
                ),
            )

            setMessage(`Proyecto renombrado: ${newName}`)
            setRenamingId(null)
            setRenameDraft('')
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'No se pudo cambiar el nombre del proyecto.',
            )
        } finally {
            setSavingRename(false)
        }
    }

    async function handleDelete(project) {
        if (deletingId) return

        const confirmed = window.confirm(
            `¿Eliminar "${project.name}" de Supabase?\n\n` +
            'Esta acción es permanente. ' +
            'No eliminará los archivos JSON que hayas descargado.',
        )

        if (!confirmed) return

        setError('')
        setMessage('')
        setDeletingId(project.id)

        try {
            await deleteProject(project.id)

            setProjects((current) =>
                current.filter((item) => item.id !== project.id),
            )

            setMessage(`Proyecto eliminado: ${project.name}`)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'No se pudo eliminar el proyecto.',
            )
        } finally {
            setDeletingId(null)
        }
    }

    return (
        <main className="mx-auto w-full max-w-6xl px-5 py-10">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-5">
                <div>
                    <span className="inline-block rounded-md border-2 border-black bg-yellow-300 px-3 py-1 text-xs font-black uppercase">
                        FontHub Studio
                    </span>

                    <h1 className="mt-4 text-3xl font-black sm:text-4xl">
                        Mis proyectos
                    </h1>

                    <p className="mt-2 font-medium">
                        Administra tus proyectos tipográficos guardados en la nube.
                    </p>
                </div>

                <Link
                    to="/editor"
                    className={`${buttonBase} bg-yellow-300`}
                >
                    + Nuevo proyecto
                </Link>
            </div>

            <div aria-live="polite">
                {error && (
                    <p
                        role="alert"
                        className="mb-5 rounded-lg border-2 border-red-700 bg-red-100 p-4 font-bold text-red-800"
                    >
                        {error}
                    </p>
                )}

                {message && (
                    <p className="mb-5 rounded-lg border-2 border-black bg-green-100 p-4 font-bold">
                        {message}
                    </p>
                )}
            </div>

            {loading ? (
                <p className="font-bold">Cargando proyectos...</p>
            ) : projects.length === 0 ? (
                <section className="rounded-xl border-2 border-black bg-yellow-100 p-8 text-center shadow-[5px_5px_0_#000]">
                    <h2 className="text-2xl font-black">
                        Todavía no tienes proyectos guardados
                    </h2>

                    <p className="mt-3 font-medium">
                        Crea una fuente en FontHub Studio.
                        Próximamente podrás guardarla directamente en tu cuenta.
                    </p>

                    <Link
                        to="/editor"
                        className={`${buttonBase} mt-6 bg-white`}
                    >
                        Ir al editor
                    </Link>
                </section>
            ) : (
                <>
                    <p className="mb-5 font-bold">
                        {projects.length} proyecto(s) guardado(s)
                    </p>

                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {projects.map((project) => (
                            <article
                                key={project.id}
                                className="flex flex-col rounded-xl border-2 border-black bg-white p-5 shadow-[5px_5px_0_#000]"
                            >
                                <div className="mb-4">
                                    <span className="rounded-md border-2 border-black bg-purple-200 px-2 py-1 text-xs font-black">
                                        PROYECTO PRIVADO
                                    </span>
                                </div>

                                <h2 className="break-words text-xl font-black">
                                    {project.name}
                                </h2>

                                <p className="mt-3 text-sm font-medium">
                                    Última modificación:
                                </p>

                                <p className="text-sm font-bold">
                                    {formatDate(project.updated_at)}
                                </p>

                                {renamingId === project.id && (
                                    <form
                                        onSubmit={(event) => handleRename(event, project)}
                                        className="mt-4 rounded-xl border-[3px] border-black bg-yellow-50 p-4"
                                    >
                                        <label
                                            htmlFor={`rename-${project.id}`}
                                            className="block text-sm font-black"
                                        >
                                            Nuevo nombre del proyecto
                                        </label>

                                        <input
                                            id={`rename-${project.id}`}
                                            type="text"
                                            maxLength={150}
                                            required
                                            disabled={savingRename}
                                            value={renameDraft}
                                            onChange={(event) => setRenameDraft(event.target.value)}
                                            className="mt-2 w-full rounded-lg border-[3px] border-black bg-white px-3 py-2 font-semibold focus-visible:outline-4 focus-visible:outline-blue-600"
                                        />

                                        <div className="mt-3 flex flex-wrap gap-2">
                                            <button
                                                type="submit"
                                                disabled={savingRename}
                                                className={`${buttonBase} bg-green-300 disabled:opacity-50`}
                                            >
                                                {savingRename ? 'Guardando...' : 'Guardar nombre'}
                                            </button>

                                            <button
                                                type="button"
                                                onClick={cancelRename}
                                                disabled={savingRename}
                                                className={`${buttonBase} bg-white disabled:opacity-50`}
                                            >
                                                Cancelar
                                            </button>
                                        </div>
                                    </form>
                                )}

                                <div className="mt-auto flex flex-wrap gap-3 pt-6">
                                    <Link
                                        to={`/editor?project=${encodeURIComponent(project.id)}`}
                                        className={`${buttonBase} bg-blue-200`}
                                    >
                                        Abrir en editor
                                    </Link>

                                    <button
                                        type="button"
                                        disabled={savingRename || deletingId !== null}
                                        onClick={() =>
                                            renamingId === project.id
                                                ? cancelRename()
                                                : openRename(project)
                                        }
                                        className={`${buttonBase} bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50`}
                                    >
                                        {renamingId === project.id ? 'Cerrar edición' : '✎ Renombrar'}
                                    </button>

                                    <button
                                        type="button"
                                        disabled={deletingId !== null || savingRename}
                                        onClick={() => handleDelete(project)}
                                        className={`${buttonBase} bg-red-200 disabled:cursor-not-allowed disabled:opacity-50`}
                                    >
                                        {deletingId === project.id
                                            ? 'Eliminando...'
                                            : 'Eliminar'}
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                </>
            )}
        </main>
    )
}

export default ProjectsPage
