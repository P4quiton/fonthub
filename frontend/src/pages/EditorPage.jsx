import { useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate, useSearchParams } from 'react-router'
import { createFontProject } from '../features/editor/models/createFontProject'
import GlyphCanvas from '../features/editor/components/GlyphCanvas'
import { pressableStyles } from '../components/ui/pressableStyles'
import { lineToQuadratic, closeToQuadratic } from '../features/editor/utils/bezierUtils'
import { moveContourNode } from '../features/editor/utils/moveContourNode'
import { downloadProjectFont } from '../features/editor/utils/exportFont'
import { downloadFontProject, parseFontProject } from '../features/editor/utils/projectStorage'
import { getProject, saveProject } from '../services/projectsService'


/**
 * Representa el contenido editable del proyecto.
 *
 * Excluimos updatedAt porque cambiar esa fecha
 * no significa que la geometría sea diferente.
 */
function getProjectSnapshot(project) {
    return JSON.stringify({
        id: project.id,
        metadata: project.metadata,
        metrics: project.metrics,
        glyphs: project.glyphs,
    })
}

function hasPublishableGlyphs(project) {
    return Object.values(project.glyphs).some((glyph) => {
        if (glyph.unicode === 32) return false

        return glyph.contours.some((contour) => {
            const hasStart = contour[0]?.type === 'M'
            const hasEnd = contour.at(-1)?.type === 'Z'

            const hasDrawing = contour.some((command) =>
                ['L', 'Q', 'C'].includes(command.type)
            )

            return hasStart && hasEnd && hasDrawing
        })
    })
}

function EditorPage({ onUnsavedChangesChange }) {
    const [searchParams] = useSearchParams()
    const cloudProjectId = searchParams.get('project')
    const navigate = useNavigate()
    const [cloudLoading, setCloudLoading] = useState(Boolean(cloudProjectId))
    const [cloudError, setCloudError] = useState('')
    const [savingCloud, setSavingCloud] = useState(false)
    const [cloudSavedSnapshot, setCloudSavedSnapshot] = useState(null)
    const [project, setProject] = useState(() => createFontProject())
    const [isRenaming, setIsRenaming] = useState(false)
    const [projectNameDraft, setProjectNameDraft] = useState('')
    const [renameError, setRenameError] = useState('')
    const [past, setPast] = useState([])
    const [future, setFuture] = useState([])
    const [selectedUnicode, setSelectedUnicode] = useState(65)
    const [hoveredSegment, setHoveredSegment] = useState(null)
    const [exportMessage, setExportMessage] = useState('')
    const [exportError, setExportError] = useState('')
    const [projectMessage, setProjectMessage] = useState('')
    const [projectError, setProjectError] = useState('')
    const fileInputRef = useRef(null)
    const navigationDialogRef = useRef(null)
    const loadedCloudProjectRef = useRef(null)
    const internalNavigationRef = useRef(false)

    const [savedSnapshot, setSavedSnapshot] = useState(() => getProjectSnapshot(project))
    const [backupRequested, setBackupRequested] = useState(false)
    const currentSnapshot = useMemo(() => getProjectSnapshot(project), [project])

    const hasUnsavedChanges = currentSnapshot !== (cloudSavedSnapshot ?? savedSnapshot)

    const canPublish =
        !cloudLoading &&
        !cloudError &&
        !savingCloud &&
        cloudSavedSnapshot !== null &&
        cloudSavedSnapshot === currentSnapshot &&
        hasPublishableGlyphs(project)


    const shouldProtectNavigation = hasUnsavedChanges || savingCloud

    const cloudProjectReady =
        !cloudProjectId ||
        (
            !cloudLoading &&
            !cloudError &&
            project.id === cloudProjectId
        )

    const editorLocked = !cloudProjectReady


    useEffect(() => {
        // Informar a App si el proyecto tiene
        // modificaciones pendientes.
        onUnsavedChangesChange?.(shouldProtectNavigation)

        return () => {
            // Cuando el editor se desmonta, ya no hay
            // un proyecto abierto que proteger aquí.
            onUnsavedChangesChange?.(false)
        }
    }, [shouldProtectNavigation, onUnsavedChangesChange])


    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            shouldProtectNavigation &&
            !(
                internalNavigationRef.current &&
                nextLocation.pathname === '/editor' &&
                nextLocation.search === ''
            ) &&
            (
                currentLocation.pathname !== nextLocation.pathname ||
                currentLocation.search !== nextLocation.search
            ),
    )

    useEffect(() => {
        if (blocker.state !== 'blocked') return

        const dialog = navigationDialogRef.current
        if (!dialog) return

        const previousFocus = document.activeElement

        const buttons = Array.from(
            dialog.querySelectorAll('button:not([disabled])'),
        )

        const firstButton = buttons[0]
        const lastButton = buttons.at(-1)

        // Enfocar la opción segura al abrir el diálogo.
        firstButton?.focus()

        function handleDialogKeyDown(event) {
            if (event.key === 'Escape') {
                event.preventDefault()
                blocker.reset()
                return
            }

            if (event.key !== 'Tab' || buttons.length === 0) {
                return
            }

            // Mantener el foco dentro del diálogo.
            if (event.shiftKey) {
                if (
                    document.activeElement === firstButton ||
                    !dialog.contains(document.activeElement)
                ) {
                    event.preventDefault()
                    lastButton.focus()
                }
            } else if (
                document.activeElement === lastButton ||
                !dialog.contains(document.activeElement)
            ) {
                event.preventDefault()
                firstButton.focus()
            }
        }

        document.addEventListener(
            'keydown',
            handleDialogKeyDown,
        )

        return () => {
            document.removeEventListener(
                'keydown',
                handleDialogKeyDown,
            )

            // Restaurar el foco cuando sea posible.
            if (previousFocus?.isConnected) {
                previousFocus.focus()
            }
        }
    }, [blocker])

    const glyphs = Object.values(project.glyphs)
    const selectedGlyph = project.glyphs[String(selectedUnicode)]

    const [editorSession, setEditorSession] = useState(0)

    function clearCloudProjectFromUrl() {
        loadedCloudProjectRef.current = null

        if (!cloudProjectId) return

        internalNavigationRef.current = true
        navigate('/editor', { replace: true })
    }

    useEffect(() => {
        internalNavigationRef.current = false
    }, [cloudProjectId])

    useEffect(() => {
        if (!cloudProjectId) return

        if (loadedCloudProjectRef.current === cloudProjectId) {
            return
        }

        let active = true

        async function loadCloudProject() {
            try {
                const restoredProject = await getProject(cloudProjectId)

                if (!active) return

                const firstUnicode = Object.keys(restoredProject.glyphs)
                    .map(Number)
                    .sort((a, b) => a - b)[0]

                const restoredSnapshot = getProjectSnapshot(restoredProject)
                setProject(restoredProject)
                setIsRenaming(false)
                setProjectNameDraft('')
                setRenameError('')
                setSavedSnapshot(getProjectSnapshot(restoredProject))
                setCloudSavedSnapshot(restoredSnapshot)

                setSelectedUnicode(
                    restoredProject.glyphs['65'] ? 65 : firstUnicode,
                )

                setPast([])
                setFuture([])
                setEditorSession((previous) => previous + 1)

                setBackupRequested(false)
                setProjectError('')
                setProjectMessage(
                    `Proyecto recuperado desde Supabase: ${restoredProject.metadata.projectName ?? restoredProject.metadata.familyName}`
                )

                loadedCloudProjectRef.current = cloudProjectId
            } catch (error) {
                if (!active) return

                setCloudError(
                    error instanceof Error
                        ? error.message
                        : 'No se pudo recuperar el proyecto.',
                )
            } finally {
                if (active) {
                    setCloudLoading(false)
                }
            }
        }

        loadCloudProject()

        return () => {
            active = false
        }
    }, [cloudProjectId])

    useEffect(() => {
        if (!shouldProtectNavigation) return

        function handleBeforeUnload(event) {
            event.preventDefault()
            event.returnValue = ''
        }

        window.addEventListener(
            'beforeunload',
            handleBeforeUnload,
        )

        return () => {
            window.removeEventListener(
                'beforeunload',
                handleBeforeUnload,
            )
        }
    }, [shouldProtectNavigation])


    function handleContourComplete(commands) {
        const glyphKey = String(selectedUnicode)
        const currentGlyph = project.glyphs[glyphKey]

        if (!currentGlyph) return

        const updatedProject = {
            ...project,
            updatedAt: new Date().toISOString(),
            glyphs: {
                ...project.glyphs,
                [glyphKey]: {
                    ...currentGlyph,
                    contours: [
                        ...currentGlyph.contours,
                        commands,
                    ],
                },
            },
        }

        setPast((previous) => [...previous.slice(-49), project])
        setFuture([])
        setProject(updatedProject)
    }


    function handleNodeMove(contourIndex, commandIndex, x, y, pointType = 'anchor') {
        const glyphKey = String(selectedUnicode)
        const currentGlyph = project.glyphs[glyphKey]

        if (!currentGlyph) return

        const updatedContours = moveContourNode(
            currentGlyph.contours,
            contourIndex,
            commandIndex,
            x,
            y,
            pointType,
        )

        // No registrar un cambio si nada se modificó.
        if (updatedContours === currentGlyph.contours) {
            return
        }

        const updatedProject = {
            ...project,
            updatedAt: new Date().toISOString(),
            glyphs: {
                ...project.glyphs,
                [glyphKey]: {
                    ...currentGlyph,
                    contours: updatedContours,
                },
            },
        }

        // Un movimiento terminado = una entrada al historial.
        setPast((previous) => [
            ...previous.slice(-49),
            project,
        ])

        setFuture([])
        setProject(updatedProject)
    }


    function handleConvertSegment(contourIndex, commandIndex) {
        const glyphKey = String(selectedUnicode)
        const currentGlyph = project.glyphs[glyphKey]

        if (!currentGlyph) return

        const currentContour = currentGlyph.contours[contourIndex]
        const currentCommand = currentContour?.[commandIndex]

        // Solo convertir segmentos rectos.
        if (currentCommand?.type !== 'L') return

        const convertedContour = lineToQuadratic(
            currentContour,
            commandIndex,
        )

        if (convertedContour === currentContour) return

        const updatedContours = currentGlyph.contours.map(
            (contour, index) =>
                index === contourIndex ? convertedContour : contour,
        )

        const updatedProject = {
            ...project,
            updatedAt: new Date().toISOString(),
            glyphs: {
                ...project.glyphs,
                [glyphKey]: {
                    ...currentGlyph,
                    contours: updatedContours,
                },
            },
        }

        // Registrar la conversión en el historial.
        setPast((previous) => [...previous.slice(-49), project])
        setFuture([])
        setProject(updatedProject)
    }


    function handleConvertClosingSegment(contourIndex) {
        const glyphKey = String(selectedUnicode)
        const currentGlyph = project.glyphs[glyphKey]

        if (!currentGlyph) return

        const currentContour = currentGlyph.contours[contourIndex]

        if (!currentContour) return

        const convertedContour = closeToQuadratic(currentContour)

        // No registrar cambios si no se realizó la conversión.
        if (convertedContour === currentContour) return

        const updatedContours = currentGlyph.contours.map(
            (contour, index) =>
                index === contourIndex ? convertedContour : contour,
        )

        const updatedProject = {
            ...project,
            updatedAt: new Date().toISOString(),
            glyphs: {
                ...project.glyphs,
                [glyphKey]: {
                    ...currentGlyph,
                    contours: updatedContours,
                },
            },
        }

        // Permitir deshacer y rehacer la conversión.
        setPast((previous) => [...previous.slice(-49), project])
        setFuture([])
        setProject(updatedProject)
    }


    function handleExportFont() {
        setExportMessage('')
        setExportError('')

        try {
            const { filename } = downloadProjectFont(project)

            setExportMessage(
                `Descarga iniciada: ${filename}`,
            )
        } catch (error) {
            console.error('Error al exportar la fuente:', error)

            setExportError(
                error instanceof Error
                    ? error.message
                    : 'No se pudo exportar la fuente.',
            )
        }
    }

    async function handleSaveCloudProject() {
        if (savingCloud || editorLocked) return

        setSavingCloud(true)
        setProjectMessage('')
        setProjectError('')
        setCloudError('')

        // Guardamos una referencia exacta al contenido enviado.
        const snapshotToSave = currentSnapshot

        try {
            const result = await saveProject(project)

            // Confirmar únicamente la versión que Supabase recibió.
            setSavedSnapshot(snapshotToSave)
            setCloudSavedSnapshot(snapshotToSave)
            setBackupRequested(false)

            setProjectMessage(
                result.created
                    ? 'Proyecto creado y guardado correctamente en Supabase.'
                    : 'Cambios guardados correctamente en Supabase.',
            )
        } catch (error) {
            console.error('Error al guardar en Supabase:', error)

            setProjectError(
                error instanceof Error
                    ? error.message
                    : 'No se pudo guardar el proyecto en la nube.',
            )
        } finally {
            setSavingCloud(false)
        }
    }


    function handleSaveProject() {
        setProjectMessage('')
        setProjectError('')

        try {
            const filename = downloadFontProject(project)

            // Tomamos como referencia el contenido exportado.
            // La descarga se inició, pero el navegador no
            // confirma que el archivo quedó en el disco.
            setSavedSnapshot(currentSnapshot)
            setBackupRequested(true)

            setProjectMessage(
                `Descarga solicitada: ${filename}. ` +
                'Comprueba que el archivo JSON exista en tu carpeta de descargas.',
            )
        } catch (error) {
            console.error('Error al guardar proyecto:', error)

            setProjectError(
                error instanceof Error
                    ? error.message
                    : 'No se pudo guardar el proyecto.',
            )
        }
    }



    async function handleOpenProject(event) {
        const file = event.target.files?.[0]

        if (!file) return

        setProjectMessage('')
        setProjectError('')

        try {
            // Limitar el tamaño antes de leer el archivo.
            if (file.size > 5 * 1024 * 1024) {
                throw new Error(
                    'El archivo supera el límite de 5 MB.',
                )
            }

            if (!file.name.toLowerCase().endsWith('.json')) {
                throw new Error(
                    'Selecciona un archivo de proyecto JSON.',
                )
            }

            const content = await file.text()

            // La validación ocurre antes de modificar el editor.
            const restoredProject = parseFontProject(content)

            if (hasUnsavedChanges) {
                const confirmed = window.confirm(
                    'Tienes cambios sin guardar en el proyecto actual.\n\n' +
                    'Si abres otro proyecto, perderás esos cambios.\n\n' +
                    '¿Deseas continuar?',
                )

                if (!confirmed) return
            }

            const firstUnicode = Object.keys(
                restoredProject.glyphs,
            )
                .map(Number)
                .sort((a, b) => a - b)[0]

            clearCloudProjectFromUrl()
            setProject(restoredProject)
            setIsRenaming(false)
            setProjectNameDraft('')
            setRenameError('')
            setSavedSnapshot(getProjectSnapshot(restoredProject))
            setCloudSavedSnapshot(null)
            setEditorSession((previous) => previous + 1)
            setBackupRequested(false)
            setSelectedUnicode(
                restoredProject.glyphs['65']
                    ? 65
                    : firstUnicode,
            )

            // El historial anterior no pertenece al proyecto abierto.
            setPast([])
            setFuture([])

            setExportMessage('')
            setExportError('')

            setProjectMessage(
                `Proyecto abierto: ${restoredProject.metadata.projectName ?? restoredProject.metadata.familyName}`
            )
        } catch (error) {
            console.error('Error al abrir proyecto:', error)

            setProjectError(
                error instanceof Error
                    ? error.message
                    : 'No se pudo abrir el proyecto.',
            )
        } finally {
            // Permite seleccionar el mismo archivo nuevamente.
            event.target.value = ''
        }
    }

    function handleRenameProject() {
        const newName = projectNameDraft.trim()

        if (!newName || newName.length > 150) {
            setRenameError(
                'El nombre debe tener entre 1 y 150 caracteres.',
            )
            return
        }

        const currentName = (
            project.metadata.projectName ??
            project.metadata.familyName
        ).trim()

        if (newName !== currentName) {
            const updatedMetadata = {
                ...project.metadata,
                projectName: newName,
            }

            setProject((previous) => ({
                ...previous,
                metadata: updatedMetadata,
                updatedAt: new Date().toISOString(),
            }))

            // Mantener el nombre actualizado en los estados
            // del historial para que Deshacer/Rehacer solo
            // afecten a la edición de glifos.
            setPast((previous) =>
                previous.map((snapshot) => ({
                    ...snapshot,
                    metadata: {
                        ...snapshot.metadata,
                        projectName: newName,
                    },
                })),
            )

            setFuture((previous) =>
                previous.map((snapshot) => ({
                    ...snapshot,
                    metadata: {
                        ...snapshot.metadata,
                        projectName: newName,
                    },
                })),
            )
        }

        setIsRenaming(false)
        setRenameError('')
    }

    function openRenameProject() {
        setProjectNameDraft(
            project.metadata.projectName ??
            project.metadata.familyName,
        )
        setRenameError('')
        setIsRenaming(true)
    }


    function handleNewProject() {
        if (hasUnsavedChanges) {
            const confirmed = window.confirm(
                'Tienes cambios pendientes.\n\n' +
                'Si creas un nuevo proyecto, perderás los cambios actuales.\n\n' +
                '¿Deseas continuar?',
            )

            if (!confirmed) return
        }

        const newProject = createFontProject()
        clearCloudProjectFromUrl()

        setProject(newProject)
        setIsRenaming(false)
        setProjectNameDraft('')
        setRenameError('')
        setSavedSnapshot(getProjectSnapshot(newProject))
        setCloudSavedSnapshot(null)
        setEditorSession((previous) => previous + 1)
        setBackupRequested(false)
        setSelectedUnicode(65)

        setPast([])
        setFuture([])

        setExportMessage('')
        setExportError('')
        setProjectError('')
        setProjectMessage('Nuevo proyecto creado. Todavía no tiene un respaldo JSON.')
    }



    function handleUndo() {
        if (past.length === 0) return

        const previousProject = past[past.length - 1]

        setPast((previous) => previous.slice(0, -1))
        setFuture((previous) => [project, ...previous])
        setProject(previousProject)
    }

    function handleRedo() {
        if (future.length === 0) return

        const nextProject = future[0]

        setFuture((previous) => previous.slice(1))
        setPast((previous) => [...previous.slice(-49), project])
        setProject(nextProject)
    }

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
            {cloudLoading && (
                <p
                    role="status"
                    className="mb-5 rounded-lg border-2 border-black bg-blue-100 p-4 font-bold"
                >
                    Recuperando proyecto desde Supabase...
                </p>
            )}

            {cloudError && (
                <p
                    role="alert"
                    className="mb-5 rounded-lg border-2 border-red-700 bg-red-100 p-4 font-bold text-red-800"
                >
                    Error al abrir proyecto: {cloudError}
                </p>
            )}
            {blocker.state === 'blocked' && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                >
                    <div
                        ref={navigationDialogRef}
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="unsaved-navigation-title"
                        aria-describedby="unsaved-navigation-description"
                        className="w-full max-w-md rounded-xl border-4 border-black bg-white p-6 shadow-[8px_8px_0_#000]"
                    >
                        <div className="mb-4 flex items-center gap-3">
                            <span
                                aria-hidden="true"
                                className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-black bg-yellow-300 text-2xl"
                            >
                                !
                            </span>

                            <h2
                                id="unsaved-navigation-title"
                                className="text-2xl font-black"
                            >
                                Cambios sin guardar
                            </h2>
                        </div>

                        <p
                            id="unsaved-navigation-description"
                            className="mb-6 font-medium text-gray-700"
                        >
                            Hay cambios pendientes o una operación de guardado en curso.
                            Si abandonas el editor, podrías perder modificaciones
                            que todavía no se han guardado correctamente.
                        </p>

                        <div className="flex flex-wrap justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => blocker.reset()}
                                className={`
                                    ${pressableStyles}
                                    cursor-pointer rounded-lg border-2 border-black
                                    bg-green-200 px-4 py-3 text-sm font-black
                                    hover:bg-green-300
                                `}
                            >
                                Permanecer en el editor
                            </button>

                            <button
                                type="button"
                                onClick={() => blocker.proceed()}
                                className={`
                                    ${pressableStyles}
                                    cursor-pointer rounded-lg border-2 border-black
                                    bg-red-300 px-4 py-3 text-sm font-black
                                    hover:bg-red-400
                                `}
                            >
                                Salir sin guardar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Encabezado */}
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <span className="rounded-lg border-2 border-black bg-yellow-300 px-3 py-1 text-xs font-black">
                        FONTHUB STUDIO
                    </span>

                    <h1 className="mt-4 text-3xl font-black sm:text-4xl">
                        Editor de fuentes
                    </h1>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                        <p className="font-black">
                            {project.metadata.projectName ??
                                project.metadata.familyName}
                        </p>

                        <button
                            type="button"
                            onClick={openRenameProject}
                            disabled={editorLocked || savingCloud}
                            className={`
                                ${pressableStyles}
                                rounded-lg border-2 border-black
                                bg-yellow-300 px-3 py-1
                                text-xs font-black
                                disabled:cursor-not-allowed
                                disabled:opacity-50
                            `}
                        >
                            ✎ Renombrar
                        </button>
                    </div>

                    <p className="mt-2 text-sm font-medium text-gray-700">
                        Familia tipográfica: {project.metadata.familyName}
                        {' · '}
                        {project.metadata.styleName}
                    </p>

                    {isRenaming && (
                        <form
                            onSubmit={(event) => {
                                event.preventDefault()
                                handleRenameProject()
                            }}
                            className="mt-4 max-w-md rounded-xl border-[3px] border-black bg-white p-4 shadow-[var(--fh-shadow)]"
                        >
                            <label
                                htmlFor="studio-project-name"
                                className="block text-sm font-black"
                            >
                                Nombre del proyecto
                            </label>

                            <input
                                id="studio-project-name"
                                type="text"
                                maxLength={150}
                                value={projectNameDraft}
                                onChange={(event) => {
                                    setProjectNameDraft(event.target.value)
                                    setRenameError('')
                                }}
                                className="mt-2 w-full rounded-lg border-[3px] border-black bg-white px-3 py-2 font-semibold focus-visible:outline-4 focus-visible:outline-blue-600"
                                autoFocus
                            />

                            {renameError && (
                                <p role="alert" className="mt-2 text-sm font-bold text-red-700">
                                    {renameError}
                                </p>
                            )}

                            <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                    type="submit"
                                    className="rounded-lg border-2 border-black bg-green-300 px-4 py-2 text-sm font-black"
                                >
                                    Confirmar nombre
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsRenaming(false)
                                        setRenameError('')
                                    }}
                                    className="rounded-lg border-2 border-black bg-gray-200 px-4 py-2 text-sm font-black"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </form>
                    )}

                </div>

                <span className="rounded-lg border-2 border-black bg-white px-4 py-2 text-sm font-bold">
                    {editorLocked
                        ? cloudError
                            ? 'No se pudo abrir el proyecto'
                            : 'Recuperando proyecto de Supabase...'
                        : savingCloud
                            ? 'Guardando proyecto en Supabase...'
                            : hasUnsavedChanges
                                ? 'Cambios pendientes'
                                : cloudSavedSnapshot === currentSnapshot
                                    ? 'Guardado en Supabase · Sin cambios'
                                    : backupRequested
                                        ? 'Descarga JSON solicitada · Verifica el archivo'
                                        : 'Proyecto local · Sin cambios pendientes'}
                </span>
            </div>

            <div
                className="mb-5 flex flex-wrap items-center gap-3"
                inert={editorLocked || savingCloud}
                aria-busy={editorLocked || savingCloud}
            >

                <button
                    type="button"
                    onClick={handleNewProject}
                    className={`
                        ${pressableStyles}
                        cursor-pointer rounded-lg border-2 border-black
                        bg-yellow-200 px-4 py-2 text-sm font-black
                        hover:bg-yellow-300
                    `}
                >
                    Nuevo proyecto
                </button>

                <button
                    type="button"
                    onClick={handleUndo}
                    disabled={past.length === 0}
                    className={`
                        ${pressableStyles}
                        rounded-lg border-2 border-black bg-white
                        px-4 py-2 text-sm font-bold
                        enabled:cursor-pointer
                        disabled:cursor-not-allowed disabled:opacity-40
                        disabled:hover:translate-x-0
                        disabled:hover:translate-y-0
                        disabled:hover:shadow-[4px_4px_0_#000]
                    `}
                >
                    ↶ Deshacer dibujo
                </button>

                <button
                    type="button"
                    onClick={handleRedo}
                    disabled={future.length === 0}
                    className={`
                        ${pressableStyles}
                        rounded-lg border-2 border-black bg-white
                        px-4 py-2 text-sm font-bold
                        enabled:cursor-pointer
                        disabled:cursor-not-allowed disabled:opacity-40
                        disabled:hover:translate-x-0
                        disabled:hover:translate-y-0
                        disabled:hover:shadow-[4px_4px_0_#000]
                    `}
                >
                    ↷ Rehacer dibujo
                </button>


                <button
                    type="button"
                    onClick={handleSaveProject}
                    className={`
                        ${pressableStyles}
                        cursor-pointer rounded-lg border-2 border-black
                        bg-blue-200 px-4 py-2 text-sm font-black
                        hover:bg-blue-300
                    `}
                >
                    Guardar proyecto
                </button>

                <button
                    type="button"
                    onClick={handleSaveCloudProject}
                    disabled={savingCloud || editorLocked}
                    className={`
                        ${pressableStyles}
                        rounded-lg border-2 border-black
                        bg-cyan-200 px-4 py-2 text-sm font-black
                        enabled:cursor-pointer
                        enabled:hover:bg-cyan-300
                        disabled:cursor-not-allowed
                        disabled:opacity-50
                    `}
                >
                    {savingCloud
                        ? 'Guardando en Supabase...'
                        : 'Guardar en la nube'}
                </button>

                <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`
                        ${pressableStyles}
                        cursor-pointer rounded-lg border-2 border-black
                        bg-purple-200 px-4 py-2 text-sm font-black
                        hover:bg-purple-300
                    `}
                >
                    Abrir proyecto
                </button>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleOpenProject}
                    className="sr-only"
                    aria-label="Seleccionar proyecto JSON"
                />


                <button
                    type="button"
                    onClick={handleExportFont}
                    className={`
                        ${pressableStyles}
                        cursor-pointer rounded-lg border-2 border-black
                        bg-green-300 px-4 py-2 text-sm font-black
                        hover:bg-green-400
                    `}
                >
                    ↓ Exportar OTF
                </button>

                <button
                    type="button"
                    disabled={!canPublish}
                    onClick={() => {
                        navigate(
                            `/publicar?project=${encodeURIComponent(project.id)}`
                        )
                    }}
                    className={`
                        ${pressableStyles}
                        rounded-lg border-2 border-black
                        bg-pink-300 px-4 py-2 text-sm font-black
                        enabled:cursor-pointer
                        enabled:hover:bg-pink-400
                        disabled:cursor-not-allowed
                        disabled:opacity-50
                    `}
                    title={
                        canPublish
                            ? 'Publicar esta fuente en FontHub'
                            : 'Guarda en Supabase un proyecto con glifos diseñados y sin cambios pendientes.'
                    }
                >
                    Publicar fuente
                </button>

                <span className="text-sm font-semibold text-slate-600">
                    Historial: {past.length} cambios anteriores
                </span>
            </div>

            {exportMessage && (
                <p
                    role="status"
                    className="mb-5 rounded-lg border-2 border-black bg-green-100 p-3 text-sm font-bold"
                >
                    {exportMessage}
                </p>
            )}

            {exportError && (
                <p
                    role="alert"
                    className="mb-5 rounded-lg border-2 border-red-700 bg-red-100 p-3 text-sm font-bold text-red-800"
                >
                    {exportError}
                </p>
            )}

            {projectMessage && (
                <p
                    role="status"
                    className="mb-5 rounded-lg border-2 border-black bg-blue-100 p-3 text-sm font-bold"
                >
                    {projectMessage}
                </p>
            )}

            {projectError && (
                <p
                    role="alert"
                    className="mb-5 rounded-lg border-2 border-red-700 bg-red-100 p-3 text-sm font-bold text-red-800"
                >
                    {projectError}
                </p>
            )}

            <div
                className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]"
                inert={editorLocked || savingCloud}
                aria-busy={editorLocked || savingCloud}
            >
                {/* Área principal */}
                <section className="min-w-0">
                    <div className="rounded-xl border-4 border-black bg-white shadow-[6px_6px_0_#000]">
                        {/* Barra del lienzo */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-black bg-yellow-100 p-4">
                            <div>
                                <h2 className="text-xl font-black">
                                    Glifo: {selectedGlyph.name}
                                </h2>

                                <p className="text-xs font-medium">
                                    Unicode: U+{selectedGlyph.unicode.toString(16).toUpperCase().padStart(4, '0')}
                                </p>
                            </div>

                            <span className="rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold">
                                Vista de diseño
                            </span>
                        </div>

                        {/* Lienzo vectorial responsive */}
                        <div className="min-w-0 p-3 sm:p-4">
                            <GlyphCanvas
                                key={`${editorSession}-${selectedUnicode}`}
                                glyph={selectedGlyph}
                                metrics={project.metrics}
                                onContourComplete={handleContourComplete}
                                onNodeMove={handleNodeMove}
                                hoveredSegment={
                                    hoveredSegment?.unicode === selectedUnicode
                                        ? hoveredSegment
                                        : null
                                }
                            />
                        </div>
                    </div>

                    {/* Leyenda */}
                    <div className="mt-6 flex flex-wrap gap-4 text-xs font-bold">
                        <span className="text-blue-700">● Ascendente</span>
                        <span className="text-green-700">● Mayúsculas</span>
                        <span className="text-purple-700">● Altura x</span>
                        <span className="text-red-700">● Línea base</span>
                        <span className="text-amber-700">● Ancho</span>
                    </div>
                </section>

                {/* Panel lateral */}
                <aside className="space-y-6">
                    <section className="rounded-xl border-4 border-black bg-white p-4 shadow-[5px_5px_0_#000]">
                        <h2 className="mb-4 text-xl font-black">
                            Caracteres
                        </h2>

                        <div className="grid grid-cols-3 gap-3">
                            {glyphs.map((glyph) => (
                                <button
                                    key={glyph.unicode}
                                    type="button"
                                    onClick={() => setSelectedUnicode(glyph.unicode)}
                                    aria-pressed={selectedUnicode === glyph.unicode}
                                    className={`
                                        ${pressableStyles}
                                        cursor-pointer rounded-lg border-2 border-black
                                        p-3 font-black
                                        ${selectedUnicode === glyph.unicode
                                            ? 'bg-yellow-300'
                                            : 'bg-white hover:bg-yellow-100'
                                        }
                                    `}
                                >
                                    {glyph.unicode === 32 ? '␣' : glyph.name}
                                </button>
                            ))}
                        </div>

                        <p className="mt-4 text-xs font-medium text-gray-600">
                            Selecciona el carácter que deseas editar.
                        </p>
                    </section>

                    <section className="rounded-xl border-4 border-black bg-blue-100 p-4 shadow-[5px_5px_0_#000]">
                        <h2 className="mb-4 text-xl font-black">
                            Propiedades
                        </h2>

                        <dl className="space-y-3 text-sm">
                            <div className="flex justify-between gap-3">
                                <dt className="font-bold">Ancho del glifo</dt>
                                <dd>{selectedGlyph.advanceWidth}</dd>
                            </div>

                            <div className="flex justify-between gap-3">
                                <dt className="font-bold">Unidades por em</dt>
                                <dd>{project.metrics.unitsPerEm}</dd>
                            </div>

                            <div className="flex justify-between gap-3">
                                <dt className="font-bold">Ascendente</dt>
                                <dd>{project.metrics.ascender}</dd>
                            </div>

                            <div className="flex justify-between gap-3">
                                <dt className="font-bold">Descendente</dt>
                                <dd>{project.metrics.descender}</dd>
                            </div>

                            <div className="flex justify-between gap-3">
                                <dt className="font-bold">Contornos</dt>
                                <dd>{selectedGlyph.contours.length}</dd>
                            </div>
                        </dl>
                    </section>

                    {/* Herramientas para convertir segmentos a curvas */}
                    <section className="rounded-xl border-4 border-black bg-white p-4 shadow-[5px_5px_0_#000]">
                        <h2 className="mb-3 text-xl font-black">
                            Curvas Bézier
                        </h2>

                        <p className="mb-4 text-sm font-medium text-gray-600">
                            Convierte un segmento recto en una curva cuadrática.
                        </p>

                        <div className="flex flex-col gap-3">
                            {selectedGlyph.contours.flatMap(
                                (contour, contourIndex) =>
                                    contour.map((command, commandIndex) => {
                                        if (command.type !== 'L') return null

                                        return (
                                            <button
                                                key={`${contourIndex}-${commandIndex}`}
                                                type="button"
                                                onClick={() =>
                                                    handleConvertSegment(
                                                        contourIndex,
                                                        commandIndex,
                                                    )
                                                }
                                                className={`
                                                    ${pressableStyles}
                                                    cursor-pointer rounded-lg border-2 border-black
                                                    bg-purple-100 px-3 py-2 text-sm font-bold
                                                `}
                                                onMouseEnter={() =>
                                                    setHoveredSegment({
                                                        unicode: selectedUnicode,
                                                        contourIndex,
                                                        commandIndex,
                                                        closing: false,
                                                    })
                                                }
                                                onMouseLeave={() => setHoveredSegment(null)}
                                                onFocus={() =>
                                                    setHoveredSegment({
                                                        unicode: selectedUnicode,
                                                        contourIndex,
                                                        commandIndex,
                                                        closing: false,
                                                    })
                                                }
                                                onBlur={() => setHoveredSegment(null)}
                                            >
                                                Curvar contorno {contourIndex + 1},
                                                segmento {commandIndex}
                                            </button>
                                        )
                                    }),
                            )}
                        </div>

                        {/* Conversión del segmento de cierre */}
                        <div className="mt-3 flex flex-col gap-3">
                            {selectedGlyph.contours.map((contour, contourIndex) => {
                                const first = contour[0]
                                const last = contour.at(-1)
                                const previous = contour.at(-2)

                                const canCurveClosing =
                                    first?.type === 'M' &&
                                    last?.type === 'Z' &&
                                    previous &&
                                    ['M', 'L', 'Q', 'C'].includes(previous.type) &&
                                    (
                                        previous.x !== first.x ||
                                        previous.y !== first.y
                                    )

                                if (!canCurveClosing) return null

                                return (
                                    <button
                                        key={`closing-${contourIndex}`}
                                        type="button"
                                        onClick={() =>
                                            handleConvertClosingSegment(contourIndex)
                                        }
                                        className={`
                                            ${pressableStyles}
                                            cursor-pointer rounded-lg border-2 border-black
                                            bg-orange-100 px-3 py-2 text-sm font-bold
                                        `}
                                        onMouseEnter={() =>
                                            setHoveredSegment({
                                                unicode: selectedUnicode,
                                                contourIndex,
                                                closing: true,
                                            })
                                        }
                                        onMouseLeave={() => setHoveredSegment(null)}
                                        onFocus={() =>
                                            setHoveredSegment({
                                                unicode: selectedUnicode,
                                                contourIndex,
                                                closing: true,
                                            })
                                        }
                                        onBlur={() => setHoveredSegment(null)}
                                    >
                                        Curvar lado de cierre del contorno {contourIndex + 1}
                                    </button>
                                )
                            })}
                        </div>

                        {selectedGlyph.contours.every((contour) => {
                            const first = contour[0]
                            const last = contour.at(-1)
                            const previous = contour.at(-2)

                            const hasStraightSegment = contour.some(
                                (command) => command.type === 'L',
                            )

                            const hasClosingSegment =
                                first?.type === 'M' &&
                                last?.type === 'Z' &&
                                previous &&
                                ['M', 'L', 'Q', 'C'].includes(previous.type) &&
                                (
                                    previous.x !== first.x ||
                                    previous.y !== first.y
                                )

                            return !hasStraightSegment && !hasClosingSegment
                        }) && (
                                <p className="text-sm font-medium text-gray-500">
                                    No hay segmentos rectos disponibles.
                                </p>
                            )}
                    </section>

                </aside>
            </div>
        </main>
    )
}

export default EditorPage
