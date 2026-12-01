
import assert from 'node:assert/strict'

import { createFontProject } from '../src/features/editor/models/createFontProject.js'

import {
  serializeFontProject,
  parseFontProject,
  createProjectFilename,
} from '../src/features/editor/utils/projectStorage.js'

// Crear proyecto.
const project = createFontProject({
  familyName: 'Mi fuente de prueba',
  styleName: 'Regular',
  author: 'FontHub',
})

// Simular una letra A con curvas Bézier.
project.glyphs['65'].contours = [[
  { type: 'M', x: 100, y: 100 },
  { type: 'Q', x1: 300, y1: 700, x: 500, y: 100 },
  { type: 'Q', x1: 300, y1: -100, x: 100, y: 100 },
  { type: 'Z' },
]]

// Guardar como JSON.
const json = serializeFontProject(project)

// Recuperar desde JSON.
const restoredProject = parseFontProject(json)

// Verificar que todo se conservó.
assert.deepEqual(restoredProject, project)

assert.equal(
  restoredProject.id,
  project.id,
)

assert.equal(
  restoredProject.metadata.familyName,
  'Mi fuente de prueba',
)

assert.equal(
  restoredProject.glyphs['65'].contours[0][1].type,
  'Q',
)

// Verificar nombre de archivo.
assert.equal(
  createProjectFilename(project),
  'Mi-fuente-de-prueba-proyecto.json',
)

// Rechazar JSON incorrecto.
assert.throws(
  () => parseFontProject('{invalid'),
  /JSON válido/,
)

// Rechazar proyectos incompletos.
assert.throws(
  () => parseFontProject('{"metadata":{}}'),
  /datos esenciales/,
)

// Rechazar contornos inválidos.
const invalidProject = structuredClone(project)
invalidProject.glyphs['65'].contours[0][1].x1 = 'incorrecto'

assert.throws(
  () => serializeFontProject(invalidProject),
  /contorno inválido/,
)

console.log('Guardado y recuperación JSON correctos')
console.log('Proyecto:', restoredProject.metadata.familyName)
console.log('Glifos:', Object.keys(restoredProject.glyphs).length)
console.log('Curvas Bézier: conservadas')
console.log('Validación de archivos: correcta')
