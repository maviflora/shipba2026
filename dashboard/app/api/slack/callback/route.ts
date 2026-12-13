import { exchangeCode, linkSlack } from '@/lib/slack'

export const dynamic = 'force-dynamic'

const back = (request: Request, result: string) =>
  new Response(null, {
    status: 302,
    headers: {
      location: new URL(`/?slack=${result}`, request.url).toString(),
      'set-cookie': 'slack_state=; Path=/api/slack; Max-Age=0',
    },
  })

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const cookie = /(?:^|;\s*)slack_state=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1]
  const code = params.get('code')
  if (!code || !cookie || params.get('state') !== cookie) return back(request, 'error')
  try {
    linkSlack(await exchangeCode(request, code))
    return back(request, 'ok')
  } catch {
    return back(request, 'error')
  }
}
