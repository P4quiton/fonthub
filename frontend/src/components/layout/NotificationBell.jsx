import { useEffect, useState } from 'react'
import { getNotifications, markAsRead } from '../../services/notificationsService'
import { supabase } from '../../services/supabaseClient'

export default function NotificationBell() {
  const [notifs, setNotifs] = useState([])
  const [isOpen, setIsOpen] = useState(false)
  
  const unreadCount = notifs.filter(n => !n.is_read).length

  useEffect(() => {
    async function load() {
      const data = await getNotifications()
      setNotifs(data)
    }
    load()

    // Opcional: Escuchar en tiempo real si llega una notificación nueva
    const sub = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => {
        load() // Recargar si hay una nueva
      }).subscribe()

    return () => { supabase.removeChannel(sub) }
  }, [])

  const handleOpen = () => {
    setIsOpen(!isOpen)
  }

  const handleRead = async (id) => {
    await markAsRead(id)
    setNotifs(notifs.map(n => n.id === id ? { ...n, is_read: true } : n))
  }

  return (
    <div className="relative">
      <button onClick={handleOpen} className="relative p-2 font-bold hover:bg-yellow-100 rounded-lg transition-colors">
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
          {notifs.length === 0 ? (
            <p className="p-4 text-sm font-bold text-gray-500">No tienes notificaciones.</p>
          ) : (
            notifs.map(n => (
              <div key={n.id} className={`p-3 border-b-2 border-gray-200 ${!n.is_read ? 'bg-blue-50' : 'bg-white'}`}>
                <h4 className="font-bold text-sm">{n.title}</h4>
                <p className="text-xs mt-1 text-gray-700">{n.message}</p>
                {!n.is_read && (
                  <button onClick={() => handleRead(n.id)} className="text-xs text-blue-600 font-bold underline mt-2">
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