import { useEffect, useState } from 'react'
import Card from '../ui/Card'
import { pressableStyles } from '../ui/pressableStyles'
import {
  getNotifications,
  markAsRead,
} from '../../services/notificationsService'
import { supabase } from '../../services/supabaseClient'

function BellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 18H5l1.5-1.7A2 2 0 0 0 7 15V10a5 5 0 1 1 10 0v5a2 2 0 0 0 .5 1.3L19 18h-4" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  )
}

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
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(
            'No se pudo conectar Realtime de notificaciones:',
            status,
            error,
          )
        }
      })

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
        className={`
          ${pressableStyles}
          relative h-12 w-12 rounded-full
          border-[3px] border-[var(--fh-black)]
          bg-[var(--fh-yellow)]
          text-[var(--fh-black)]
        `}
      >
        <span className="fh-halftone-burst absolute inset-0 rounded-full" />
        <span className="relative z-10 flex items-center justify-center">
          <BellIcon />
        </span>

        {unreadCount > 0 && (
          <span
            className="
              absolute -right-1 -top-1 z-20
              flex h-6 min-w-6 items-center justify-center
              rounded-full border-[3px] border-[var(--fh-black)]
              bg-[var(--fh-red)] px-1
              text-[10px] font-black text-white
              shadow-[3px_3px_0_#000]
            "
          >
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <Card
          className="
            absolute right-0 z-50 mt-3 w-[min(22rem,calc(100vw-2rem))]
            overflow-hidden p-0
            bg-[var(--fh-white)]
          "
        >
          <div className="fh-comic-strip relative border-b-[3px] border-[var(--fh-black)] bg-[var(--fh-yellow)] px-4 py-3">
            <div className="relative z-10 flex items-center justify-between gap-3">
              <h3 className="text-base font-black uppercase tracking-wide">
                Notificaciones
              </h3>

              {unreadCount > 0 && (
                <span className="rounded-full border-[2px] border-[var(--fh-black)] bg-white px-2 py-1 text-[10px] font-black">
                  {unreadCount} nueva{unreadCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="border-b-[2px] border-[var(--fh-black)] bg-red-100 px-4 py-3 text-sm font-bold text-red-700"
            >
              {error}
            </p>
          )}

          {loading ? (
            <p className="px-4 py-4 text-sm font-bold text-gray-600">
              Cargando notificaciones...
            </p>
          ) : notifs.length === 0 ? (
            <p className="px-4 py-4 text-sm font-bold text-gray-600">
              No tienes notificaciones.
            </p>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              {notifs.map((notification) => (
                <div
                  key={notification.id}
                  className={`
                    border-b-[2px] border-black/10 px-4 py-4
                    ${!notification.is_read ? 'bg-blue-50' : 'bg-white'}
                  `}
                >
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-sm font-black leading-tight">
                      {notification.title}
                    </h4>

                    {!notification.is_read && (
                      <span className="rounded-full border-[2px] border-[var(--fh-black)] bg-[var(--fh-yellow)] px-2 py-1 text-[10px] font-black">
                        NUEVA
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs leading-5 text-gray-700">
                    {notification.message}
                  </p>

                  {!notification.is_read && (
                    <button
                      type="button"
                      onClick={() => handleRead(notification.id)}
                      className={`
                        ${pressableStyles}
                        mt-3 rounded-[var(--fh-radius)]
                        border-[3px] border-[var(--fh-black)]
                        bg-[var(--fh-blue)] px-3 py-2
                        text-xs font-black text-white
                      `}
                    >
                      Marcar como leída
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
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
        console.error('Error al recuperar la sesión:', err)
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