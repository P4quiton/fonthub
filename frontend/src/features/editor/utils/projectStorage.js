
const MAX_PROJECT_SIZE = 5 * 1024 * 1024

function isObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  )
}

function isValidCommand(command) {
  if (!isObject(command)) return false

  const coordinates = {
    M: ['x', 'y'],
    L: ['x', 'y'],
    Q: ['x1', 'y1', 'x', 'y'],
    C: ['x1', 'y1', 'x2', 'y2', 'x', 'y'],
    Z: [],
  }

  const required = coordinates[command.type]

  return (
    required !== undefined &&
    required.every((key) => Number.isFinite(command[key]))
  )
}

export function validateFontProject(project) {
  if (!isObject(project)) {
    throw new Error('El archivo no contiene un proyecto válido.')
  }

  if (
    typeof project.id !== 'string' ||
    !isObject(project.metadata) ||
    !isObject(project.metrics) ||
    !isObject(project.glyphs)
  ) {
    throw new Error('Faltan datos esenciales del proyecto.')
  }

  const { metadata, metrics, glyphs } = project


  if (metadata.projectName !== undefined) {
    if (
      typeof metadata.projectName !== 'string' ||
      !metadata.projectName.trim() ||
      metadata.projectName.trim().length > 150
    ) {
      throw new Error(
        'El nombre del proyecto debe tener entre 1 y 150 caracteres.',
      )
    }
  }


  if (
    typeof metadata.familyName !== 'string' ||
    !metadata.familyName.trim() ||
    typeof metadata.styleName !== 'string'
  ) {
    throw new Error('Los metadatos de la fuente son inválidos.')
  }

  const metricNames = [
    'unitsPerEm',
    'ascender',
    'descender',
    'capHeight',
    'xHeight',
  ]

  if (
    !metricNames.every((name) =>
      Number.isFinite(metrics[name])
    ) ||
    metrics.unitsPerEm <= 0 ||
    metrics.ascender <= metrics.descender
  ) {
    throw new Error('Las métricas tipográficas son inválidas.')
  }

  const entries = Object.entries(glyphs)

  if (entries.length === 0) {
    throw new Error('El proyecto no contiene glifos.')
  }

  for (const [key, glyph] of entries) {
    if (
      !isObject(glyph) ||
      !Number.isInteger(glyph.unicode) ||
      glyph.unicode < 0 ||
      glyph.unicode > 0x10ffff ||
      key !== String(glyph.unicode) ||
      typeof glyph.name !== 'string' ||
      !glyph.name ||
      !Number.isFinite(glyph.advanceWidth) ||
      glyph.advanceWidth <= 0 ||
      !Array.isArray(glyph.contours)
    ) {
      throw new Error(`El glifo ${key} es inválido.`)
    }

    for (const contour of glyph.contours) {
      if (
        !Array.isArray(contour) ||
        contour.length < 2 ||
        contour[0]?.type !== 'M' ||
        contour.at(-1)?.type !== 'Z' ||
        !contour.every(isValidCommand) ||
        contour.slice(1, -1).some(
          (command) =>
            command.type === 'M' || command.type === 'Z',
        )
      ) {
        throw new Error(
          `El glifo ${key} contiene un contorno inválido.`,
        )
      }
    }
  }

  return true
}

export function serializeFontProject(project) {
  validateFontProject(project)

  return JSON.stringify(project, null, 2)
}

export function parseFontProject(json) {
  if (typeof json !== 'string') {
    throw new Error('El contenido debe ser texto JSON.')
  }

  if (new Blob([json]).size > MAX_PROJECT_SIZE) {
    throw new Error('El archivo supera el límite de 5 MB.')
  }

  let project

  try {
    project = JSON.parse(json)
  } catch {
    throw new Error('El archivo no contiene JSON válido.')
  }

  validateFontProject(project)

  return project
}

export function createProjectFilename(project) {
  const family = project.metadata.familyName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return `${family || 'FontHub'}-proyecto.json`
}

export function downloadFontProject(project) {
  const json = serializeFontProject(project)
  const filename = createProjectFilename(project)

  const blob = new Blob(
    [json],
    { type: 'application/json' },
  )

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename

  document.body.appendChild(link)

  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return filename
}
