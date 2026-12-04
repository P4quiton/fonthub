import { supabase } from './supabaseClient'
import {
    parseFontProject,
    serializeFontProject,
} from '../features/editor/utils/projectStorage'

const TABLE = 'font_projects'

async function requireUser() {
    const { data, error } = await supabase.auth.getUser()

    if (error) throw error

    if (!data.user) {
        throw new Error('Debes iniciar sesión para administrar proyectos.')
    }

    return data.user
}

function prepareProject(project) {
    const json = serializeFontProject(project)

    // Verifica estructura y límite de 5 MB.
    return parseFontProject(json)
}

function validateProjectId(projectId) {
    if (
        typeof projectId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)
    ) {
        throw new Error('El identificador del proyecto no es válido.')
    }
}

export async function listProjects() {
    const user = await requireUser()

    const { data, error } = await supabase
        .from(TABLE)
        .select('id, name, created_at, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })

    if (error) throw error

    return data ?? []
}

export async function getProject(projectId) {
    validateProjectId(projectId)
    const user = await requireUser()

    const { data, error } = await supabase
        .from(TABLE)
        .select('project_data')
        .eq('id', projectId)
        .eq('user_id', user.id)
        .maybeSingle()

    if (error) throw error

    if (!data) {
        throw new Error('No se encontró el proyecto en tu cuenta.')
    }

    return prepareProject(data.project_data)
}

export async function saveProject(project) {
    const user = await requireUser()
    const validatedProject = prepareProject(project)

    validateProjectId(validatedProject.id)


    const name = (
        validatedProject.metadata.projectName ??
        validatedProject.metadata.familyName
    ).trim()

    if (!name || name.length > 150) {
        throw new Error(
            'El nombre del proyecto debe tener entre 1 y 150 caracteres.',
        )
    }


    const { data: existing, error: lookupError } = await supabase
        .from(TABLE)
        .select('id')
        .eq('id', validatedProject.id)
        .eq('user_id', user.id)
        .maybeSingle()

    if (lookupError) throw lookupError

    const payload = {
        name,
        project_data: validatedProject,
    }

    if (existing) {
        const { data, error } = await supabase
            .from(TABLE)
            .update(payload)
            .eq('id', validatedProject.id)
            .eq('user_id', user.id)
            .select('id, updated_at')
            .maybeSingle()

        if (error) throw error

        if (!data) {
            throw new Error('El proyecto ya no está disponible para actualizarse.')
        }

        return { ...data, created: false }
    }

    const { data, error } = await supabase
        .from(TABLE)
        .insert({
            id: validatedProject.id,
            user_id: user.id,
            ...payload,
        })
        .select('id, updated_at')
        .single()

    if (error) {
        if (error.code === '23505') {
            throw new Error(
                'El identificador ya pertenece a otro proyecto. ' +
                'Crea una copia con un nuevo identificador antes de guardarlo.',
            )
        }

        throw error
    }

    return { ...data, created: true }
}

export async function deleteProject(projectId) {
    validateProjectId(projectId)
    const user = await requireUser()

    const { data, error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', projectId)
        .eq('user_id', user.id)
        .select('id')
        .maybeSingle()

    if (error) throw error

    if (!data) {
        throw new Error('No se encontró el proyecto para eliminarlo.')
    }

    return true
}
