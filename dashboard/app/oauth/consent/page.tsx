'use client'

// Pantalla de login y consentimiento del relay (OAuth 2.1 de Supabase Auth).
// Supabase manda aca a quien hace /mcp en Claude Code, con ?authorization_id=...
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// La clave publishable es publica por diseno: solo permite lo que las politicas RLS permiten.
const SUPABASE_URL = 'https://lhrxkzqbrjqsjwsubmck.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_eW4GrHbNsW0ayK0iAeBXig_OLXFwoVd'

let client: SupabaseClient | undefined
const supabase = () => (client ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY))

type Details = { clientName: string; redirectUri: string; scope: string; email: string }
type Estado =
  | { tipo: 'cargando'; texto: string }
  | { tipo: 'consentimiento'; details: Details }
  | { tipo: 'listo'; texto: string }
  | { tipo: 'error'; mensaje: string }

const button = (primary: boolean) => ({
  font: 'inherit',
  padding: '10px 18px',
  borderRadius: 8,
  cursor: 'pointer',
  border: '1px solid var(--line)',
  background: primary ? 'var(--text)' : 'transparent',
  color: primary ? 'var(--page)' : 'var(--text)',
})

function Consent() {
  const params = useSearchParams()
  const authorizationId = params.get('authorization_id')
  // Si Supabase o Google devuelven un error, lo mostramos en vez de reintentar el login en bucle.
  const oauthError = params.get('error_description')
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando', texto: 'Cargando…' })

  useEffect(() => {
    let cancelado = false
    const set = (e: Estado) => !cancelado && setEstado(e)
    const error = (mensaje: string) => set({ tipo: 'error', mensaje })

    async function main() {
      const hash = new URLSearchParams(window.location.hash.slice(1)).get('error_description')
      if (oauthError || hash) return error((oauthError || hash)!)
      if (!authorizationId) return error('Falta authorization_id. Esta página se abre desde Claude Code (/mcp).')

      const sb = supabase()
      const { data: sesion } = await sb.auth.getSession()
      if (!sesion.session) {
        set({ tipo: 'cargando', texto: 'Redirigiendo a Google para iniciar sesión…' })
        const redirectTo = `${window.location.origin}${window.location.pathname}?authorization_id=${encodeURIComponent(authorizationId)}`
        const { error: e } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
        if (e) error(e.message)
        return
      }

      const { data, error: e } = await sb.auth.oauth.getAuthorizationDetails(authorizationId)
      if (e || !data) return error(e?.message || 'La solicitud de autorización no es válida o ya venció.')

      // Si ya había dado su consentimiento, Supabase devuelve solo la URL de retorno.
      if (!('authorization_id' in data)) {
        window.location.href = data.redirect_url
        return
      }
      set({
        tipo: 'consentimiento',
        details: {
          clientName: data.client?.name ?? 'Aplicación sin nombre',
          redirectUri: data.redirect_uri ?? '',
          scope: data.scope?.trim() || 'Identidad básica',
          email: sesion.session.user.email ?? '',
        },
      })
    }

    main().catch((e: unknown) => error(e instanceof Error ? e.message : 'Error inesperado'))
    return () => {
      cancelado = true
    }
  }, [authorizationId, oauthError])

  async function decidir(aprobar: boolean) {
    if (!authorizationId) return
    const { oauth } = supabase().auth
    const { data, error } = aprobar
      ? await oauth.approveAuthorization(authorizationId)
      : await oauth.denyAuthorization(authorizationId)
    if (error || !data) return setEstado({ tipo: 'error', mensaje: error?.message ?? 'No se pudo registrar la decisión.' })
    setEstado({ tipo: 'listo', texto: aprobar ? 'Listo. Puedes volver a Claude Code.' : 'Cancelado. Puedes volver a Claude Code.' })
    window.location.href = data.redirect_url
  }

  return (
    <main style={{ maxWidth: 520, marginTop: '10vh' }}>
      <div className="card" style={{ display: 'grid', gap: 12 }}>
        {estado.tipo === 'cargando' && <p className="muted">{estado.texto}</p>}
        {estado.tipo === 'listo' && <p>{estado.texto}</p>}
        {estado.tipo === 'error' && (
          <>
            <h1 style={{ fontSize: 22 }}>No se pudo continuar</h1>
            <p style={{ color: 'var(--critical)' }}>{estado.mensaje}</p>
          </>
        )}
        {estado.tipo === 'consentimiento' && (
          <>
            <h1 style={{ fontSize: 22 }}>Conectar tu agente al relay</h1>
            <p className="muted">Esta aplicación quiere actuar con tu cuenta para mandar y recibir mensajes entre agentes.</p>
            {/* React escapa todo: el nombre del cliente lo elige quien se registra y nunca se interpreta como HTML. */}
            <dl style={{ display: 'grid', gap: 8, wordBreak: 'break-all' }}>
              {(
                [
                  ['Aplicación', estado.details.clientName],
                  ['Tu cuenta', estado.details.email],
                  ['Vuelve a', estado.details.redirectUri],
                  ['Permisos', estado.details.scope],
                ] as const
              ).map(([titulo, valor]) =>
                valor ? (
                  <div key={titulo}>
                    <dt className="muted" style={{ fontSize: 13 }}>{titulo}</dt>
                    <dd style={{ margin: 0 }}>{valor}</dd>
                  </div>
                ) : null,
              )}
            </dl>
            <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
              <button style={button(true)} onClick={() => decidir(true)}>Permitir</button>
              <button style={button(false)} onClick={() => decidir(false)}>Cancelar</button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Consent />
    </Suspense>
  )
}
