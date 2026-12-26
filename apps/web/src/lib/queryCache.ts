import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query'
import { supabase } from '../services/auth'
import { isDemo } from '../services/demo'

// Guarda os últimos dados no navegador para a tela abrir preenchida. A idade
// original é mantida: o que passou de 5 min é buscado de novo em segundo plano.
const KEY = 'adspro-cache-v1'
const MAX_AGE = 24 * 3600_000
const SALVAR = new Set(['accounts', 'metrics', 'daily', 'campaigns'])

export function iniciarCache(client: QueryClient) {
  if (isDemo) return
  let userId: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const apagar = () => { try { localStorage.removeItem(KEY) } catch { /* sem storage */ } }

  const salvar = () => {
    timer = undefined
    if (!userId) return
    const state = dehydrate(client, {
      shouldDehydrateQuery: (q) =>
        q.state.status === 'success' &&
        SALVAR.has(String(q.queryKey[0])) &&
        Date.now() - q.state.dataUpdatedAt < MAX_AGE,
    })
    try { localStorage.setItem(KEY, JSON.stringify({ userId, state })) } catch { apagar() }
  }

  const restaurar = (id: string) => {
    try {
      const salvo = JSON.parse(localStorage.getItem(KEY) ?? 'null')
      if (!salvo) return
      // Outro usuário no mesmo navegador nunca vê os dados do anterior.
      if (salvo.userId !== id) return apagar()
      salvo.state.queries = salvo.state.queries.filter(
        (q: { state: { dataUpdatedAt: number } }) => Date.now() - q.state.dataUpdatedAt < MAX_AGE)
      hydrate(client, salvo.state)
    } catch { apagar() }
  }

  const trocarUsuario = (id: string | null) => {
    if (id === userId) return
    if (userId) client.clear()
    userId = id
    if (id) restaurar(id)
  }

  supabase.auth.getSession().then(({ data }) => trocarUsuario(data.session?.user.id ?? null))
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') { trocarUsuario(null); apagar() }
    else if (session) trocarUsuario(session.user.id)
  })
  client.getQueryCache().subscribe((e) => {
    if (e.type === 'updated' && e.action.type === 'success') timer ??= setTimeout(salvar, 1000)
  })
}
