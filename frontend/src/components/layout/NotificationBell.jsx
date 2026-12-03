import { useEffect, useState } from 'react'
import {
  getNotifications,
  markAsRead,
} from '../../services/notificationsService'
import { supabase } from '../../services/supabaseClient'

// Cada usuario tiene su propia instancia del buzón.
function NotificationInbox({ userId }) {
  const [notifs, setNotifs] = useState([])
  const [isOpen, setIsOpen] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function loadNotifications() {
      try {
        const data = await getNotifications()

        if (active) {
          setNotifs(data)
          setError('')
          setLoading(false)
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Error al cargar las notificaciones.',
          )
          setLoading(false)
        }
      }
    }

    loadNotifications()

    const channel = supabase
      .channel(`notifications-${userId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          loadNotifications()
        },
      )
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [userId])

  const unreadCount = notifs.filter(
    (notification) => !notification.is_read,
  ).length

  async function handleRead(id) {
    try {
      await markAsRead(id)

      setNotifs((previous) =>
        previous.map((notification) =>
          notification.id === id
            ? { ...notification, is_read: true }
            : notification,
        ),
      )

      setError('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la notificación.',
      )
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label="Notificaciones"
        className="relative p-2 font-bold hover:bg-yellow-100 rounded-lg transition-colors"
      >
        🔔

        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center border-2 border-black">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-white border-4 border-black rounded-xl shadow-[4px_4px_0_#000] z-50 max-h-96 overflow-y-auto">
          <div className="p-3 border-b-4 border-black bg-yellow-300 font-black">
            Notificaciones
          </div>

          {error && (
            <p role="alert" className="p-3 text-sm text-red-700 font-bold">
              {error}
            </p>
          )}

          {loading ? (
            <p className="p-4 text-sm font-bold text-gray-500">
              Cargando notificaciones...
            </p>
          ) : notifs.length === 0 ? (
            <p className="p-4 text-sm font-bold text-gray-500">
              No tienes notificaciones.
            </p>
          ) : (
            notifs.map((notification) => (
              <div
                key={notification.id}
                className={`p-3 border-b-2 border-gray-200 ${!notification.is_read
                    ? 'bg-blue-50'
                    : 'bg-white'
                  }`}
              >
                <h4 className="font-bold text-sm">
                  {notification.title}
                </h4>

                <p className="text-xs mt-1 text-gray-700">
                  {notification.message}
                </p>

                {!notification.is_read && (
                  <button
                    type="button"
                    onClick={() => handleRead(notification.id)}
                    className="text-xs text-blue-600 font-bold underline mt-2"
                  >
                    Marcar como leída
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default function NotificationBell() {
  const [userId, setUserId] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (active) {
          setUserId(session?.user?.id ?? null)
          setLoading(false)
        }
      },
    )

    async function loadSession() {
      try {
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession()

        if (error) throw error

        if (active) {
          setUserId(session?.user?.id ?? null)
        }
      } catch (err) {
        console.error(
          'Error al recuperar la sesión:',
          err,
        )
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadSession()

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  if (loading || !userId) {
    return null
  }

  return (
    <NotificationInbox
      key={userId}
      userId={userId}
    />
  )
}
