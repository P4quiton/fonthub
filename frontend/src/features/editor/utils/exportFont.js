
import { projectToOpenType } from './projectToOpenType'

/**
 * Convierte el nombre de la fuente en un nombre
 * de archivo compatible con Windows y otros SO.
 */
export function createFontFilename(metadata) {
    const family = metadata?.familyName?.trim() || 'FontHub'
    const style = metadata?.styleName?.trim() || 'Regular'

    const name = `${family}-${style}`
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')

    return `${name || 'FontHub'}.otf`
}

/**
 * Genera un archivo OTF utilizable por el formulario
 * de publicación sin descargarlo al dispositivo.
 */
export function createProjectFontFile(project) {
    const font = projectToOpenType(project)
    const arrayBuffer = font.toArrayBuffer()

    const filename = createFontFilename(project.metadata)

    return new File(
        [arrayBuffer],
        filename,
        { type: 'font/otf' },
    )
}

/**
 * Genera y descarga una fuente OTF desde el navegador.
 */

export function downloadProjectFont(project) {
    const file = createProjectFontFile(project)

    const url = URL.createObjectURL(file)
    const link = document.createElement('a')

    link.href = url
    link.download = file.name
    link.style.display = 'none'

    document.body.appendChild(link)

    try {
        link.click()
    } finally {
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    return {
        filename: file.name,
        size: file.size,
    }
}
