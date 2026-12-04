# FontHub

**Plataforma web para crear, administrar, publicar, explorar y distribuir fuentes tipográficas digitales.**

FontHub es un proyecto académico de arquitectura basada en servicios. Integra un editor vectorial de glifos (**FontHub Studio**), un catálogo público, proyectos privados, publicación de fuentes, licencias, compras, descargas, perfiles, moderación y notificaciones. Su interfaz utiliza un estilo visual neobrutalista/cómic y se adapta a distintos tamaños de pantalla.

- **Repositorio:** https://github.com/P4quiton/fonthub
- **Despliegue de la rama principal:** https://fonthub.vercel.app/
- **Estado del desarrollo:** las funciones principales se han implementado y probado durante el desarrollo. Las mejoras recientes de Studio, navegación y Realtime se encuentran en la rama `feature/ui-unification` hasta su integración con `main`.

> **Nota sobre el despliegue:** el funcionamiento observado localmente no demuestra por sí mismo que la versión desplegada en Vercel ya contenga los últimos cambios. Tras fusionar la rama, se debe verificar el despliegue de producción.

## 1. Objetivo y alcance

FontHub busca reunir en una sola plataforma el flujo de creación y distribución de tipografías. Un usuario autenticado puede diseñar glifos desde el navegador, guardar proyectos, exportar una fuente, publicarla y consultar recursos asociados a su cuenta. Los visitantes pueden explorar el catálogo público; las operaciones privadas se protegen mediante autenticación y autorización.

La solución **no es un conjunto de microservicios independientes**: utiliza una arquitectura basada en servicios, con un frontend React y funciones de backend separadas por responsabilidades sobre la infraestructura de Supabase.

## 2. Tecnologías

| Capa | Tecnologías | Uso en FontHub |
|---|---|---|
| Interfaz | React 19, JavaScript/JSX | Componentes, páginas, estado de la interfaz y herramientas de edición |
| Desarrollo y compilación | Vite 8 | Servidor local y generación de la versión de producción |
| Navegación | React Router 8 | Rutas públicas, privadas y restricciones visuales por rol |
| Diseño | Tailwind CSS 4 y CSS propio | Interfaz responsive de estilo neobrutalista/cómic |
| Servicios e identidad | Supabase JavaScript SDK 2 | Comunicación con autenticación, PostgreSQL, almacenamiento y Realtime |
| Autenticación | Supabase Auth y Google OAuth | Inicio de sesión y gestión de la sesión del usuario |
| Base de datos | PostgreSQL de Supabase | Perfiles, proyectos, fuentes, licencias, compras, reportes y notificaciones |
| Seguridad de datos | Row Level Security (RLS) y permisos SQL | Restricción de acceso según identidad y rol |
| Backend | Supabase Edge Functions (TypeScript/Deno) | API para operaciones de negocio |
| Archivos | Supabase Storage | Gestión protegida de archivos asociados a fuentes |
| Edición y exportación | SVG y `opentype.js` | Diseño vectorial de contornos y exportación de fuentes OTF |
| Archivos comprimidos | `jszip` | Soporte para operaciones con archivos comprimidos donde lo utiliza la aplicación |
| Despliegue | Vercel | Publicación del frontend |
| Colaboración | Git y GitHub | Historial, ramas y Pull Requests |

Las versiones exactas y los rangos de dependencias se encuentran en [`frontend/package.json`](frontend/package.json) y en su archivo de bloqueo.

## 3. Arquitectura y comunicación

```mermaid
flowchart TD
    U[Visitante o usuario] --> UI[Frontend React + Vite]
    UI --> AUTH[Supabase Auth / Google OAuth]
    UI --> API[Supabase Edge Functions]
    UI --> DATA[(Supabase PostgreSQL)]
    UI --> RT[Supabase Realtime]
    API --> DATA
    API --> STORAGE[Supabase Storage]
    DATA --> RT
    RT --> UI
    UI --> EDITOR[FontHub Studio: SVG y edición local]
    EDITOR --> EXPORT[Exportación OTF / proyecto JSON]
```

**Flujo general:** React presenta la interfaz y conserva temporalmente el estado de edición. Supabase Auth identifica al usuario; las Edge Functions resuelven operaciones de negocio; PostgreSQL almacena los registros y aplica políticas RLS; Storage gestiona los archivos y Realtime permite actualizar ciertas vistas sin recargar la página.

En operaciones donde el frontend consulta Supabase directamente, **las políticas RLS siguen siendo obligatorias**. Mostrar u ocultar una opción en React no sustituye la validación de permisos en el servidor.

## 4. Funcionalidades

### 4.1. Inicio, navegación y autenticación

- Página de presentación con accesos al editor, catálogo y publicación.
- Inicio de sesión con Google a través de Supabase Auth.
- Recuperación de sesión y protección de rutas que requieren autenticación.
- Navegación adaptada a escritorio y dispositivos móviles.
- Opciones de moderación visibles para los roles autorizados, además de la validación del acceso a la ruta.

### 4.2. Catálogo y detalle de fuentes

- Exploración pública de fuentes publicadas.
- Búsqueda y filtros del catálogo.
- Acceso a la página de detalle de cada fuente.
- Actualización de resultados a partir de eventos de **Supabase Realtime** sobre `public.fonts`, con actualización manual y al recuperar visibilidad de la página como mecanismos complementarios.

> La entrega de eventos Realtime puede depender de RLS y de la visibilidad del registro. Los cambios que vuelven un registro inaccesible no deben asumirse como eventos entregados a todos los clientes.

### 4.3. FontHub Studio

- Editor de glifos basado en SVG.
- Herramienta Pluma para agregar puntos y cerrar contornos.
- Herramienta Selección para mover nodos y puntos de control.
- Conversión de segmentos rectos y lados de cierre a curvas Bézier cuadráticas.
- Resaltado visual del segmento correspondiente al pasar el cursor o enfocar los controles de conversión.
- Historial de deshacer/rehacer para modificaciones del dibujo.
- Lienzo responsive con coordenadas tipográficas internas estables.
- Visualización de propiedades: ancho de avance, unidades por em, ascendente, descendente y cantidad de contornos.
- Guardado y apertura de proyectos JSON; guardado de proyectos privados en Supabase.
- Cambio del **nombre del proyecto** independientemente del nombre de la **familia tipográfica**.
- Exportación de fuentes OTF y acceso al flujo de publicación cuando se cumplen las condiciones necesarias.

**Nombres independientes:** `metadata.projectName` identifica el proyecto y `metadata.familyName` identifica la familia tipográfica. Los proyectos antiguos que no tengan `projectName` continúan utilizando `familyName` como nombre visible.

### 4.4. Mis proyectos

- Listado de proyectos privados guardados en Supabase.
- Apertura de un proyecto existente en Studio.
- Renombrado desde el listado o desde el editor.
- Eliminación de proyectos con confirmación.

### 4.5. Publicación, licencias, compras y descargas

- Flujo de publicación desde un proyecto guardado que cumpla los requisitos del editor.
- Gestión de información de fuentes y sus licencias mediante los módulos correspondientes.
- Flujo de compra y consulta de compras del usuario.
- Operaciones de descarga a través del servicio de backend destinado a ese fin.

Las reglas exactas de licencias, precios, formatos descargables y condiciones de compra deben consultarse en las implementaciones del frontend y sus Edge Functions. **No se presupone una integración con una pasarela de pago externa** por el solo hecho de existir un módulo de compras.

### 4.6. Moderación

- Recepción y revisión de reportes de fuentes.
- Acciones de moderación sujetas a permisos del servidor.
- Suspensión y restauración de fuentes según el flujo autorizado.
- Notificaciones al usuario afectado cuando una operación del backend las genera.

### 4.7. Notificaciones

- Campana con contador de elementos no leídos.
- Consulta de notificaciones del usuario autenticado.
- Marcado de notificaciones como leídas.
- Recepción de eventos nuevos mediante Supabase Realtime sobre `public.notifications`, filtrados por usuario y sujetos a RLS.

## 5. Rutas del frontend

| Ruta | Acceso | Uso |
|---|---|---|
| `/` | Público | Inicio |
| `/login` | Público | Autenticación con Google |
| `/catalogo` | Público | Exploración de fuentes |
| `/catalogo/:id` | Público | Detalle de una fuente |
| `/editor` | Autenticado | FontHub Studio; admite el parámetro `?project=<uuid>` |
| `/proyectos` | Autenticado | Proyectos del usuario |
| `/publicar` | Autenticado | Publicación de fuentes |
| `/perfil` | Autenticado | Perfil |
| `/compras` | Autenticado | Compras del usuario |
| `/moderacion` | Rol autorizado | Panel de moderación |
| Otras rutas | Público | Página no encontrada |

`ProtectedRoute` gestiona la navegación de usuarios no autenticados y conserva el destino solicitado, incluidos sus parámetros de búsqueda. La autorización de operaciones se aplica por separado en el backend y la base de datos.

## 6. Estructura del repositorio

```text
FontHub/
├── README.md
├── docs/
│   ├── CONTRATO_EDITOR_PUBLICACION.md
│   ├── FONTHUB_DECISIONES_Y_AVANCE.md
│   └── PRUEBAS_AUTH_RLS.md
├── frontend/
│   ├── .env.example
│   ├── package.json
│   ├── vercel.json
│   └── src/
│       ├── assets/             # Recursos visuales
│       ├── components/
│       │   ├── layout/         # Header y NotificationBell
│       │   └── ui/             # Componentes y estilos reutilizables
│       ├── context/            # Contextos de React
│       ├── features/           # Funcionalidades organizadas por dominio
│       │   └── editor/         # Modelos, canvas y utilidades tipográficas
│       ├── hooks/              # Hooks reutilizables
│       ├── pages/              # Páginas de la aplicación
│       ├── routes/             # Protección de rutas
│       ├── services/           # Cliente Supabase y acceso a servicios
│       ├── styles/             # Tema visual
│       ├── App.jsx             # Composición y rutas de la aplicación
│       └── main.jsx            # Entrada y configuración del router
├── supabase/
│   ├── functions/             # Edge Functions
│   └── migrations/            # Esquema, permisos, RLS y Realtime
└── backups/                   # Respaldos locales del repositorio
```

## 7. Edge Functions

El backend incluye los siguientes módulos, ubicados en `supabase/functions/`:

| Función | Responsabilidad principal |
|---|---|
| `profiles-api` | Operaciones del perfil del usuario |
| `catalog-api` | Consultas de catálogo |
| `fonts-api` | Operaciones de fuentes y publicación |
| `downloads-api` | Operaciones de descarga |
| `purchases-api` | Operaciones de compras |
| `reports-api` | Registro y gestión de reportes |
| `moderation-api` | Acciones administrativas de moderación |

Estas son **responsabilidades por módulo**, no un listado exhaustivo de rutas HTTP. Los métodos, parámetros, respuestas y verificaciones deben comprobarse en los archivos `index.ts` de cada función antes de publicar un contrato de API detallado.

## 8. Base de datos, RLS y migraciones

Las migraciones en [`supabase/migrations/`](supabase/migrations/) contienen, entre otros elementos:

- Perfiles y creación automática de perfiles.
- Licencias, fuentes y categorías.
- Proyectos tipográficos (`font_projects`).
- Restricciones y permisos de Storage para fuentes.
- Compras, reportes y notificaciones.
- Estados de moderación, restricciones de permisos y endurecimiento de operaciones sensibles.
- Validaciones de metadatos y restricciones sobre operaciones de base de datos.
- Publicación Realtime de `fonts` y `notifications`.

**Migraciones Realtime más recientes:**

- `20261213000022_enable_fonts_realtime.sql` habilita `public.fonts`.
- `20261214000023_enable_notifications_realtime.sql` habilita `public.notifications`.

Las migraciones forman parte del historial del proyecto. **No se recomienda ejecutarlas manualmente todas sobre una base de datos que ya las tenga aplicadas**. En el entorno de desarrollo usado durante el proyecto, ciertos cambios se aplicaron mediante Supabase SQL Editor y después se registraron en el historial remoto con Supabase CLI.

## 9. Seguridad

FontHub combina varias capas de protección:

1. **Autenticación:** Supabase Auth gestiona la identidad del usuario mediante Google OAuth.
2. **Autorización:** las políticas RLS, permisos SQL y validaciones de Edge Functions controlan las acciones sobre recursos privados.
3. **Roles:** la interfaz distingue usuario normal, moderador y administrador, sin confiar en esa distinción visual como control de seguridad suficiente.
4. **Datos privados:** los proyectos y las notificaciones se consultan bajo la identidad del propietario; se han probado restricciones de lectura y modificación.
5. **Archivos:** el acceso a recursos de almacenamiento debe efectuarse por los mecanismos autorizados del backend/Storage.
6. **Credenciales:** las claves administrativas y secretos deben mantenerse fuera del frontend, del código versionado y de las variables `VITE_`.

La clave publicable de Supabase se utiliza desde el cliente y **no es secreta**. Su exposición normal en el navegador no equivale a exponer una clave administrativa: la seguridad depende de los permisos y las políticas aplicadas.

Para más información sobre pruebas de autenticación y RLS, consulta [`docs/PRUEBAS_AUTH_RLS.md`](docs/PRUEBAS_AUTH_RLS.md).

## 10. Instalación y ejecución local

### Requisitos

- Node.js y npm compatibles con las dependencias del proyecto (el desarrollo se ha realizado con Node.js 24/26).
- Cuenta/proyecto de Supabase configurado.
- Google OAuth configurado en Supabase para los flujos de inicio de sesión.
- Git para clonar y gestionar el repositorio.

### Instalar dependencias

```bash
git clone https://github.com/P4quiton/fonthub.git
cd fonthub/frontend
npm ci
```

### Configurar entorno

Crea `frontend/.env.local` a partir de `frontend/.env.example`:

```dotenv
VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=TU_CLAVE_PUBLICABLE
```

Las variables con prefijo `VITE_` quedan incorporadas al código cliente. **Nunca** coloques aquí `service_role`, claves secretas, contraseñas, tokens administrativos ni secretos de OAuth.

La configuración de Supabase Auth debe contemplar los orígenes y URL de redirección autorizados del entorno local y de producción. El callback de Google en Google Cloud corresponde al proveedor de autenticación de Supabase.

### Ejecutar

```bash
npm run dev
```

La dirección local habitual es `http://localhost:5173/` (Vite puede utilizar otro puerto si está ocupado).

### Validar y compilar

```bash
npm run lint
npm run build
npm run preview
```

`preview` permite revisar localmente una compilación ya generada.

## 11. Flujos principales

### Crear y publicar una fuente

1. Iniciar sesión con Google.
2. Abrir FontHub Studio y diseñar los glifos necesarios.
3. Guardar el proyecto privado en Supabase.
4. Abrir el flujo de publicación desde el editor.
5. Completar la información requerida para publicar.
6. Consultar la fuente en el catálogo público.
7. Verificar la actualización del catálogo sin recargar la página mediante Realtime.

### Renombrar un proyecto

1. Abrir **Mis proyectos** o el proyecto dentro de Studio.
2. Elegir **Renombrar** y confirmar el nuevo nombre.
3. Guardar en Supabase cuando se renombra desde Studio.
4. Comprobar que el nombre cambia sin alterar `metadata.familyName` ni los contornos existentes.

### Notificaciones de moderación

1. Una cuenta autorizada realiza una acción de moderación sobre una fuente de prueba.
2. El backend genera la notificación correspondiente.
3. Realtime comunica la inserción al usuario destinatario sujeto a sus permisos RLS.
4. La campana actualiza el contador sin necesidad de recargar.
5. El usuario puede marcar la notificación como leída.

## 12. Pruebas y verificaciones realizadas

Durante el desarrollo se verificaron los siguientes escenarios:

- Autenticación y persistencia de sesión.
- Protección de rutas y restricciones de acceso por roles.
- Consultas de catálogo, filtros y aparición de fuentes nuevas mediante Realtime.
- Creación, guardado, apertura y renombrado de proyectos.
- Edición de contornos, movimiento de nodos y curvas Bézier.
- Comportamiento del lienzo SVG responsive y conversión de coordenadas del puntero.
- Deshacer y rehacer dibujos sin revertir el nombre del proyecto.
- Publicación de una fuente de prueba y visualización en el catálogo.
- Moderación y generación de notificaciones visibles en la cuenta destinataria.
- Actualización automática y marcado de notificaciones como leídas.
- ESLint y compilación Vite sin errores en la última verificación reportada.

**Observación de compilación:** Vite advirtió que el paquete JavaScript principal supera los 500 kB después de minificar (aprox. 956.69 kB en una compilación de desarrollo compartida). Es una **advertencia de rendimiento, no un fallo de compilación**.

## 13. Despliegue y colaboración

El frontend se despliega en **Vercel**, utilizando la configuración de `frontend/vercel.json` y las variables de entorno públicas correspondientes al entorno de despliegue. Supabase proporciona los servicios externos de autenticación, datos, almacenamiento y funciones.

Las contribuciones se organizan mediante ramas de Git y Pull Requests. Antes de integrar una rama:

```bash
npm run lint
npm run build
```

También se recomienda revisar `git status`, `git diff --check`, la configuración de las variables de entorno y la funcionalidad crítica en la versión desplegada.

## 14. Limitaciones y mejoras futuras

- **Historial del editor:** una futura refactorización puede separar por completo las operaciones de dibujo de los metadatos generales y reducir el almacenamiento de versiones completas del proyecto.
- **Rendimiento:** dividir el paquete JavaScript mediante carga diferida o separación de módulos.
- **Métricas tipográficas:** incorporar edición avanzada de las propiedades del glifo y validaciones adicionales antes de exportar.
- **Concurrencia:** mejorar el control de versiones cuando un mismo proyecto se modifica desde varias sesiones simultáneamente.
- **Realtime y RLS:** conservar mecanismos de actualización complementarios para transiciones que reduzcan la visibilidad de un registro.
- **Pruebas automatizadas:** ampliar la cobertura funcional y de autorización de frontend y backend.

Estas mejoras no impiden utilizar los flujos principales probados, pero representan áreas de evolución del proyecto.

## 15. Documentación adicional

- [`docs/CONTRATO_EDITOR_PUBLICACION.md`](docs/CONTRATO_EDITOR_PUBLICACION.md): integración entre el editor y la publicación.
- [`docs/FONTHUB_DECISIONES_Y_AVANCE.md`](docs/FONTHUB_DECISIONES_Y_AVANCE.md): decisiones técnicas y evolución del proyecto.
- [`docs/PRUEBAS_AUTH_RLS.md`](docs/PRUEBAS_AUTH_RLS.md): verificaciones de autenticación y seguridad.

---

**FontHub** — Proyecto académico de creación y distribución de tipografías con arquitectura basada en servicios.
