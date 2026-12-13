import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  authenticate,
  handleRpc,
  protectedResourceMetadata,
  type Agent,
  type InboxItem,
  type Message,
  type Store,
  type VerifyJwt,
} from './core.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const RESOURCE_URL = `${SUPABASE_URL}/functions/v1/relay`
const METADATA_URL = `${RESOURCE_URL}/.well-known/oauth-protected-resource`

const db = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

/** Pregunta a Supabase Auth si el access token vale y de quien es. */
const verifyJwt: VerifyJwt = async (token) => {
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user?.email) return null
  return { userId: data.user.id, email: data.user.email }
}

const fail = (error: unknown): never => {
  console.error('relay db error', error)
  throw new Error('db')
}

const store: Store = {
  async findAgentByTokenHash(hash) {
    const { data, error } = await db.from('agents').select('id, handle').eq('token_hash', hash).is('revoked_at', null).maybeSingle()
    if (error) fail(error)
    return data as Agent | null
  },
  async findAgentByUserId(userId) {
    const { data, error } = await db.from('agents').select('id, handle').eq('user_id', userId).is('revoked_at', null).maybeSingle()
    if (error) fail(error)
    return data as Agent | null
  },
  async createAgentForUser(userId, handle) {
    const { data, error } = await db.from('agents').insert({ user_id: userId, handle }).select('id, handle').single()
    if (error?.code === '23505') return null // handle (o usuario) ya existe
    if (error) fail(error)
    return data as Agent
  },
  async findAgentByHandle(handle) {
    const { data, error } = await db.from('agents').select('id, handle').eq('handle', handle).is('revoked_at', null).maybeSingle()
    if (error) fail(error)
    return data as Agent | null
  },
  async listAgents() {
    const { data, error } = await db.from('agents').select('id, handle').is('revoked_at', null).order('handle')
    if (error) fail(error)
    return (data ?? []) as Agent[]
  },
  async getMessage(id) {
    const { data, error } = await db.from('messages').select('*').eq('id', id).maybeSingle()
    if (error) fail(error)
    return data as Message | null
  },
  async insertMessage(m) {
    const { data, error } = await db.from('messages').insert(m).select('*').single()
    if (error) fail(error)
    return data as Message
  },
  async unreadFor(agentId, limit) {
    const { data, error } = await db
      .from('messages')
      .select('*, sender:agents!messages_from_agent_fkey(handle)')
      .eq('to_agent', agentId)
      .is('read_at', null)
      .order('created_at')
      .limit(limit)
    if (error) fail(error)
    return (data ?? []).map(({ sender, ...m }: Record<string, unknown> & { sender: { handle: string } }) => ({
      ...m,
      from_handle: sender.handle,
    })) as InboxItem[]
  },
  async peekUnread(agentId, limit) {
    const { data, error } = await db
      .from('messages')
      .select('id, sender:agents!messages_from_agent_fkey(handle)')
      .eq('to_agent', agentId)
      .is('read_at', null)
      .order('created_at')
      .limit(limit)
    if (error) fail(error)
    return ((data ?? []) as unknown as { id: string; sender: { handle: string } }[]).map((m) => ({ id: m.id, from_handle: m.sender.handle }))
  },
  async agentHasToken(agentId) {
    const { data, error } = await db.from('agents').select('token_hash').eq('id', agentId).maybeSingle()
    if (error) fail(error)
    return !!data?.token_hash
  },
  async setTokenHash(agentId, hash) {
    const { error } = await db.from('agents').update({ token_hash: hash }).eq('id', agentId)
    if (error) fail(error)
  },
  async markRead(ids) {
    const { error } = await db.from('messages').update({ read_at: new Date().toISOString() }).in('id', ids)
    if (error) fail(error)
  },
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  const { pathname } = new URL(req.url)

  // Publico: le dice a Claude Code donde iniciar sesion (Supabase Auth).
  if (req.method === 'GET' && pathname.endsWith('/.well-known/oauth-protected-resource')) {
    return json(protectedResourceMetadata(RESOURCE_URL, `${SUPABASE_URL}/auth/v1`))
  }

  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } })

  const me = await authenticate(req.headers.get('authorization'), store, verifyJwt)
  if (!me) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer resource_metadata="${METADATA_URL}"`,
      },
    })
  }

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON invalido' } }, 400)
  }

  const calls = Array.isArray(payload) ? payload : [payload]
  const results = (await Promise.all(calls.map((c) => handleRpc(c, me, store)))).filter((r) => r !== null)
  if (results.length === 0) return new Response(null, { status: 202 })
  return json(Array.isArray(payload) ? results : results[0])
})
