import { useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes } from 'react-router'

import Header from './components/layout/Header'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import PlaceholderPage from './pages/PlaceholderPage'
import ProtectedRoute from './routes/ProtectedRoute'
import ProfilePage from './pages/ProfilePage'
import CatalogPage from './pages/CatalogPage'
import FontDetailPage from './pages/FontDetailPage'
import EditorPage from './pages/EditorPage'
import PublishFontPage from './pages/PublishFontPage'
import ProjectsPage from './pages/ProjectsPage'
import MyPurchasesPage from './pages/MyPurchasesPage'
import ModerationPage from './pages/ModerationPage'


import {
  getCurrentUser,
  signInWithGoogle,
  signOut,
} from './features/auth/authService'
import { supabase } from './services/supabaseClient'


function AdminRoute({ userRole, loading, children }) {
  if (loading) return <p className="text-center mt-10 font-bold">Comprobando permisos...</p>
  if (userRole !== 'admin' && userRole !== 'moderator') {
    return <PlaceholderPage title="Acceso Denegado" description="No tienes permisos para ver esta página." />
  }
  return children
}


function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [roleInfo, setRoleInfo] = useState({
    userId: null,
    role: null,
  })
  const editorUnsavedChangesRef = useRef(false)


  const handleEditorUnsavedChanges = useCallback((hasChanges) => {
    editorUnsavedChangesRef.current = hasChanges
  }, [])


  // 1. Maneja el inicio/cierre de sesión
  useEffect(() => {
    let active = true

    async function loadUser() {
      try {
        const currentUser = await getCurrentUser()

        if (active) {
          setUser(currentUser)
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

    loadUser()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null)
        setLoading(false)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])


  // 2. Consultar el rol del usuario autenticado.
  const userId = user?.id ?? null

  useEffect(() => {
    let active = true

    async function loadUserRole() {
      if (!userId) {
        return
      }

      const { data, error: roleError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle()

      if (!active) return

      if (roleError) {
        console.error('Error al consultar el rol:', roleError)

        setRoleInfo({
          userId,
          role: null,
        })

        return
      }

      setRoleInfo({
        userId,
        role: data?.role ?? null,
      })
    }

    loadUserRole()

    return () => {
      active = false
    }
  }, [userId])

  // Un rol solo es válido para el usuario consultado.
  const roleLoading = Boolean(
    userId && roleInfo.userId !== userId,
  )

  const userRole =
    userId && roleInfo.userId === userId
      ? roleInfo.role
      : null


  async function handleGoogleLogin(destination = '/') {
    try {
      setError('')
      await signInWithGoogle(destination)
    } catch (err) {
      setError(err.message)
    }
  }


  async function handleLogout() {
    // Antes de cerrar sesión, comprobar si el editor
    // contiene cambios que todavía no se han respaldado.
    if (editorUnsavedChangesRef.current) {
      const confirmed = window.confirm(
        'Tienes cambios pendientes en FontHub Studio.\n\n' +
        'Si cierras sesión, podrías perder el proyecto actual.\n\n' +
        '¿Deseas cerrar sesión de todas formas?',
      )

      if (!confirmed) return
    }

    try {
      setError('')

      await signOut()
      setUser(null)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cerrar sesión.',
      )
    }
  }


  return (
    <div className="flex min-h-screen flex-col">
      <Header user={user} userRole={userRole} onLogout={handleLogout} />

      {error && (
        <p
          role="alert"
          className="mx-auto mt-4 w-full max-w-5xl px-5 font-bold text-red-700"
        >
          {error}
        </p>
      )}

      <div className="flex-1">
        <Routes>
          {/* Páginas públicas */}
          <Route path="/" element={<HomePage />} />

          <Route
            path="/login"
            element={
              <LoginPage
                user={user}
                loading={loading}
                onGoogleLogin={handleGoogleLogin}
                error={error}
              />
            }
          />

          {/* Catálogo público */}
          <Route
            path="/catalogo"
            element={<CatalogPage />}
          />

          {/* Detalle de una fuente del catálogo */}
          <Route
            path="/catalogo/:id"
            element={<FontDetailPage />}
          />

          {/* Páginas privadas */}
          <Route
            element={
              <ProtectedRoute user={user} loading={loading} />
            }
          >
            {/* Editor tipográfico */}
            <Route
              path="/editor"
              element={
                <EditorPage
                  onUnsavedChangesChange={handleEditorUnsavedChanges}
                />
              }
            />

            <Route path="/publicar" element={<PublishFontPage />} />

            <Route
              path="/proyectos"
              element={<ProjectsPage />}
            />

            <Route
              path="/perfil"
              element={<ProfilePage />}
            />

            {/* NUEVA RUTA DE COMPRAS ) */}
            <Route
              path="/compras"
              element={<MyPurchasesPage />}
            />
          </Route>

          {/* NUEVA RUTA DE MODERACION*/}
          <Route
            path="/moderacion"
            element={
              <AdminRoute
                userRole={userRole}
                loading={loading || roleLoading}
              >
                <ModerationPage />
              </AdminRoute>
            }
          />

          {/* Ruta inexistente */}
          <Route
            path="*"
            element={
              <PlaceholderPage
                title="Página no encontrada"
                description="La dirección que buscas no existe en FontHub."
              />
            }
          />


        </Routes>
      </div>

      <footer className="border-t-4 border-black bg-white px-5 py-5 text-center text-sm font-bold">
        FontHub — Plataforma de creación y distribución de fuentes
      </footer>
    </div>
  )
}

export default App
