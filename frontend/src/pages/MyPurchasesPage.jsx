import { useEffect, useState } from 'react'
import { supabase } from '../services/supabaseClient'
import Card from '../components/ui/Card'
import { Link } from 'react-router'

function MyPurchasesPage() {
  const [purchases, setPurchases] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      // Gracias al RLS, esto solo traerá las compras del usuario actual
      const { data } = await supabase.from('purchases')
        .select('id, amount, created_at, fonts(id, name, profiles(name))')
        .eq('status', 'completed')
        .order('created_at', { ascending: false })
      
      if (data) setPurchases(data)
      setLoading(false)
    }
    load()
  }, [])

  if (loading) return <p className="text-center mt-10 font-bold">Cargando...</p>

  return (
    <main className="mx-auto max-w-5xl px-5 py-12">
      <h1 className="text-4xl font-black mb-8">Mis Compras</h1>
      {purchases.length === 0 ? (
        <p className="font-medium text-lg">Aún no has comprado ninguna fuente.</p>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {purchases.map(p => (
            <Card key={p.id} className="flex flex-col justify-between">
              <div>
                <h2 className="text-2xl font-black">{p.fonts?.name}</h2>
                <p className="text-sm font-bold text-gray-600">Por: {p.fonts?.profiles?.name || 'Anónimo'}</p>
                <p className="mt-2 font-bold text-green-600">Pagado: ${p.amount}</p>
              </div>
              <Link to={`/catalogo/${p.fonts?.id}`} className="block mt-4 bg-blue-500 text-white text-center py-2 rounded border-2 border-black font-bold hover:bg-blue-600">
                Ir a la fuente
              </Link>
            </Card>
          ))}
        </div>
      )}
    </main>
  )
}
export default MyPurchasesPage