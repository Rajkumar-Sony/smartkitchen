import { handle } from '@hono/vercel'
import { createServerClient } from '@supabase/ssr'
import { Hono, type Context } from 'hono'
import { z } from 'zod'

type ApiEnv = { Variables: { supabase: ReturnType<typeof createServerClient>; user: { id: string; email?: string }; membership: { restaurant_id: string; role: string; display_name: string }; restaurant: { id: string; name: string; is_demo: boolean } } }
type DbTable = { id: string; public_id: string; seats: number; status: string; guests: number; server_name: string; seated_at: string | null; shape: string; row_num: number; column_num: number }
type DbMenuItem = { public_id: string; name: string; category: string; description: string; price_paise: number; is_available: boolean; modifier_options: string[]; portion: string; spice_level: 'Mild' | 'Medium' | 'Hot' | null; dietary_tags: string[]; allergens: string[]; photo_url: string | null }
type DbOrder = { id: string; public_id: string; table_id: string | null; status: string; source: string; fulfillment: string; server_name: string; payment_status: string; discount_paise: number; created_at: string; order_items: { id: string; name_snapshot: string; quantity: number; unit_price_paise: number; note: string | null; modifiers: string[] }[]; payments: { id: string; method: string; outcome: string; amount_paise: number; tip_paise: number; created_at: string; payment_allocations?: { order_item_id: string; amount_paise: number }[] }[] }
type DbRequest = { id: string; table_id: string; kind: string; status: string; created_at: string }
type DbReservation = { id: string; guest_name: string; party_size: number; reserved_at: string; table_id: string | null; status: string }
type DbWaitlist = { id: string; guest_name: string; party_size: number; quoted_minutes: number; status: string; created_at: string }
const app = new Hono<ApiEnv>().basePath('/api')
const authBody = z.object({ email: z.string().email().max(254), password: z.string().min(12).max(128) })
const inviteTokenSchema = z.string().min(24).max(256).optional()
const signupBody = authBody.extend({ displayName: z.string().trim().min(2).max(80), restaurantName: z.string().trim().min(2).max(100).optional(), inviteToken: inviteTokenSchema }).refine((body) => body.inviteToken || body.restaurantName, { message: 'Restaurant name is required.' })
const signinBody = authBody.extend({ inviteToken: inviteTokenSchema })
const orderBody = z.object({ tableId: z.string().regex(/^T\d{2}$/).nullable(), source: z.enum(['counter','kiosk','qr']), fulfillment: z.enum(['dineIn','takeaway']), items: z.array(z.object({ menuItemId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(50), note: z.string().max(240).optional(), modifiers: z.array(z.string().max(80)).max(12).optional() })).min(1).max(50), discountPaise: z.number().int().min(0).max(100_000_000).default(0) })
const publicDemoOrderBody = orderBody.extend({ requiresPayment: z.boolean().default(false) })
const statusBody = z.object({ status: z.enum(['awaitingPayment','new','preparing','ready','served','pickedUp','cancelled']) })

function config() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase is not configured. See .env.example.')
  return { url, key }
}

function readCookie(header: string | undefined, target: string) {
  const entry = (header || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${target}=`))
  if (!entry) return undefined
  const value = entry.slice(target.length + 1)
  try { return decodeURIComponent(value) } catch { return undefined }
}

async function tokenHash(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function acceptInvite(c: Context<ApiEnv>, supabase: ApiEnv['Variables']['supabase'], token: string) {
  const { data, error } = await supabase.rpc('accept_staff_invite', { p_token_hash: await tokenHash(token) })
  if (error) return c.json({ error: 'invite_rejected', message: error.message.includes('invite_email_mismatch') ? 'This invite belongs to a different email address.' : 'This invite link is invalid, expired, or already used.' }, 400)
  const target = (data as { restaurantId: string }).restaurantId
  c.header('Set-Cookie', `smartkitchen-restaurant=${encodeURIComponent(target)}; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`, { append: true })
  return null
}

function supabaseFor(c: Context<ApiEnv>) {
  const { url, key } = config()
  return createServerClient(url, key, {
    cookieOptions: { name: 'smartkitchen-auth', path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: true },
    cookies: {
      getAll: () => (c.req.header('cookie') || '').split(';').filter(Boolean).map((part) => {
        const [name, ...value] = part.trim().split('=')
        let decoded = value.join('=')
        try { decoded = decodeURIComponent(decoded) } catch { /* Supabase will reject malformed opaque cookie values. */ }
        return { name, value: decoded }
      }),
      setAll: (cookies) => cookies.forEach(({ name, value, options }) => {
        const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options?.path || '/'}`, 'SameSite=Lax']
        if (options?.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`)
        if (options?.expires) parts.push(`Expires=${options.expires.toUTCString()}`)
        if (options?.httpOnly !== false) parts.push('HttpOnly')
        if (options?.secure || process.env.NODE_ENV === 'production') parts.push('Secure')
        c.header('Set-Cookie', parts.join('; '), { append: true })
      }),
    },
  })
}

app.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  const path = c.req.path
  if (path.endsWith('/health') || path.endsWith('/demo/reset')) return next()
  const origin = c.req.header('origin')
  const host = c.req.header('host')
  if (['POST','PUT','PATCH','DELETE'].includes(c.req.method) && origin && host) {
    try { if (new URL(origin).host !== host) return c.json({ error: 'origin_rejected' }, 403) } catch { return c.json({ error: 'origin_rejected' }, 403) }
  }
  c.set('supabase', supabaseFor(c))
  await next()
})
app.onError((_error, c) => {
  console.error('[api] request failed', c.req.method, c.req.path)
  return c.json({ error: 'internal_error', message: 'Something went wrong. Please try again.' }, 500)
})

app.get('/health', (c) => c.json({ ok: true, service: 'smartkitchen-api', timestamp: new Date().toISOString() }))

app.get('/auth/session', async (c) => {
  const supabase = c.get('supabase')
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return c.json({ user: null })
  const preferredRestaurant = readCookie(c.req.header('cookie'), 'smartkitchen-restaurant')
  let membershipQuery = supabase.from('memberships').select('restaurant_id,role,display_name').eq('user_id', user.id).eq('is_active', true).order('created_at').limit(1)
  if (preferredRestaurant) membershipQuery = membershipQuery.eq('restaurant_id', preferredRestaurant)
  const { data: membership, error: membershipError } = await membershipQuery.maybeSingle()
  if (membershipError || !membership) return c.json({ user: null })
  const { data: restaurant } = await supabase.from('restaurants').select('id,name,address,city,is_demo').eq('id', membership.restaurant_id).single()
  const { data: profile } = await supabase.from('profiles').select('display_name').eq('id', user.id).single()
  if (!restaurant) return c.json({ user: null })
  return c.json({ user: { id: user.id, email: user.email, name: profile?.display_name || membership.display_name }, role: membership.role, restaurant })
})

app.post('/auth/signup', async (c) => {
  const parsed = signupBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'invalid_input', message: 'Enter a valid name, restaurant, email, and password of at least 12 characters.' }, 400)
  const { email, password, displayName, restaurantName, inviteToken } = parsed.data
  const supabase = c.get('supabase')
  const { data, error } = await supabase.auth.signUp({ email: email.toLowerCase(), password, options: { data: { display_name: displayName, ...(restaurantName ? { restaurant_name: restaurantName } : {}), ...(inviteToken ? { staff_invite_pending: true } : {}) } } })
  if (error) return c.json({ error: 'signup_failed', message: error.message }, 400)
  if (!data.session) return c.json({ confirmationRequired: true, message: inviteToken ? 'Check your email to confirm your account, then sign in to finish joining the team.' : 'Check your email to confirm your account, then sign in.' }, 201)
  if (inviteToken) {
    const inviteError = await acceptInvite(c, supabase, inviteToken)
    if (inviteError) return inviteError
  }
  return c.json({ confirmationRequired: false }, 201)
})

app.post('/auth/signin', async (c) => {
  const parsed = signinBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'invalid_input', message: 'Enter a valid email and password.' }, 400)
  const supabase = c.get('supabase')
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email.toLowerCase(), password: parsed.data.password })
  if (error) return c.json({ error: 'signin_failed', message: 'Email or password is incorrect.' }, 401)
  if (parsed.data.inviteToken) {
    const inviteError = await acceptInvite(c, supabase, parsed.data.inviteToken)
    if (inviteError) return inviteError
  }
  return c.json({ ok: true })
})

app.post('/auth/signout', async (c) => {
  const { error } = await c.get('supabase').auth.signOut()
  if (error) return c.json({ error: 'signout_failed', message: 'Unable to end this session.' }, 400)
  c.header('Set-Cookie', 'smartkitchen-restaurant=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax', { append: true })
  return c.json({ ok: true })
})

const requireUser = async (c: Context<ApiEnv>) => {
  const supabase = c.get('supabase')
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return { response: c.json({ error: 'unauthorized', message: 'Sign in to continue.' }, 401) }
  const preferredRestaurant = readCookie(c.req.header('cookie'), 'smartkitchen-restaurant')
  let membershipQuery = supabase.from('memberships').select('restaurant_id,role,display_name').eq('user_id', user.id).eq('is_active', true).order('created_at').limit(1)
  if (preferredRestaurant) membershipQuery = membershipQuery.eq('restaurant_id', preferredRestaurant)
  const { data: membership } = await membershipQuery.maybeSingle()
  if (!membership) return { response: c.json({ error: 'workspace_required', message: 'This account is not assigned to a restaurant.' }, 403) }
  return { user, membership, supabase }
}

app.get('/workspace', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  const { supabase, membership, user } = auth
  const rid = membership.restaurant_id
  const [restaurant, profile, settings, tables, menu, orders, requests, reservations, waitlist, reads] = await Promise.all([
    supabase.from('restaurants').select('id,name,address,city,is_demo').eq('id', rid).single(),
    supabase.from('profiles').select('display_name').eq('id', user.id).single(),
    supabase.from('restaurant_settings').select('service_period').eq('restaurant_id', rid).single(),
    supabase.from('restaurant_tables').select('*').eq('restaurant_id', rid).order('public_id'),
    supabase.from('menu_items').select('*').eq('restaurant_id', rid).order('category').order('name'),
    supabase.from('orders').select('*,order_items(*),payments(*,payment_allocations(*))').eq('restaurant_id', rid).order('created_at', { ascending: false }).limit(250),
    supabase.from('guest_requests').select('*').eq('restaurant_id', rid).order('created_at', { ascending: false }),
    supabase.from('reservations').select('*').eq('restaurant_id', rid).order('reserved_at'),
    supabase.from('waitlist_entries').select('*').eq('restaurant_id', rid).order('created_at', { ascending: false }),
    supabase.from('notification_reads').select('notification_id').eq('restaurant_id', rid).eq('user_id', user.id),
  ])
  for (const result of [restaurant, settings, tables, menu, orders, requests, reservations, waitlist, reads]) if (result.error) return c.json({ error: 'workspace_load_failed', message: 'Could not load restaurant data.' }, 500)
  const tableRows = (tables.data || []) as DbTable[]
  const orderRows = (orders.data || []) as DbOrder[]
  const menuRows = (menu.data || []) as DbMenuItem[]
  const requestRows = (requests.data || []) as DbRequest[]
  const reservationRows = (reservations.data || []) as DbReservation[]
  const waitlistRows = (waitlist.data || []) as DbWaitlist[]
  const readRows = (reads.data || []) as { notification_id: string }[]
  const tableTotals = new Map<string, number>()
  for (const order of orderRows) if (order.table_id && !['cancelled','served','pickedUp'].includes(order.status)) {
    const gross = (order.order_items || []).reduce((sum: number, item: { quantity: number; unit_price_paise: number }) => sum + item.quantity * item.unit_price_paise, 0)
    const paid = (order.payments || []).filter((payment: { outcome: string }) => payment.outcome === 'approved').reduce((sum: number, payment: { amount_paise: number }) => sum + payment.amount_paise, 0)
    const total = gross - order.discount_paise - paid
    tableTotals.set(order.table_id, (tableTotals.get(order.table_id) || 0) + Math.max(0, Math.round(total / 100)))
  }
  return c.json({
    user: { id: user.id, email: user.email, name: profile.data?.display_name || membership.display_name },
    role: membership.role,
    restaurant: restaurant.data,
    servicePeriod: settings.data?.service_period || 'dinner',
    tables: tableRows.map((row) => ({ id: row.public_id, seats: row.seats, status: row.status, guests: row.guests, server: row.server_name, since: row.seated_at ? Date.parse(row.seated_at) : Date.now(), total: tableTotals.get(row.id) || 0, shape: row.shape, row: row.row_num, column: row.column_num })),
    menu: menuRows.map((row) => ({ id: row.public_id, name: row.name, category: row.category, description: row.description, price: row.price_paise / 100, available: row.is_available, modifierOptions: row.modifier_options, portion: row.portion, spiceLevel: row.spice_level || undefined, dietaryTags: row.dietary_tags, allergens: row.allergens, photoUrl: row.photo_url || undefined })),
    orders: orderRows.map((row) => ({ id: row.public_id, tableId: tableRows.find((table) => table.id === row.table_id)?.public_id || 'TAKEAWAY', status: row.status, items: (row.order_items || []).map((item: { id: string; name_snapshot: string; quantity: number; unit_price_paise: number; note: string | null; modifiers: string[] }) => ({ name: item.name_snapshot, qty: item.quantity, price: item.unit_price_paise / 100, note: item.note || undefined, modifiers: item.modifiers })), createdAt: Date.parse(row.created_at), server: row.server_name, source: row.source, fulfillment: row.fulfillment, paymentStatus: row.payment_status, payments: (row.payments || []).map((payment: { id: string; method: string; outcome: string; amount_paise: number; tip_paise: number; created_at: string; payment_allocations?: { order_item_id: string; amount_paise: number }[] }) => ({ id: payment.id, method: payment.method, outcome: payment.outcome, amount: payment.amount_paise / 100, tip: payment.tip_paise / 100, createdAt: Date.parse(payment.created_at), allocations: (payment.payment_allocations || []).map((allocation) => ({ orderId: row.public_id, itemIndex: (row.order_items || []).findIndex((item: { id: string }) => item.id === allocation.order_item_id), amount: allocation.amount_paise / 100 })) })), discountAmount: row.discount_paise / 100 })),
    requests: requestRows.map((row) => ({ id: row.id, tableId: tableRows.find((table) => table.id === row.table_id)?.public_id || '', kind: row.kind, status: row.status, createdAt: Date.parse(row.created_at) })),
    reservations: reservationRows.map((row) => ({ id: row.id, name: row.guest_name, party: row.party_size, time: new Date(row.reserved_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), tableId: tableRows.find((table) => table.id === row.table_id)?.public_id, status: row.status })),
    waitlist: waitlistRows.map((row) => ({ id: row.id, name: row.guest_name, party: row.party_size, quotedMinutes: row.quoted_minutes, status: row.status, createdAt: Date.parse(row.created_at) })),
    readNotificationIds: readRows.map((row) => row.notification_id),
  })
})

app.post('/orders', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager','server'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Kitchen accounts cannot create orders.' }, 403)
  const parsed = orderBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'invalid_input', message: 'Check the order items and quantities.' }, 400)
  const { data, error } = await auth.supabase.rpc('create_restaurant_order', { p_restaurant_id: auth.membership.restaurant_id, p_table_public_id: parsed.data.tableId, p_source: parsed.data.source, p_fulfillment: parsed.data.fulfillment, p_items: parsed.data.items, p_discount_paise: parsed.data.discountPaise })
  if (error) return c.json({ error: 'order_create_failed', message: 'The order could not be saved. Check that every item is still available.' }, 400)
  return c.json(data, 201)
})

app.get('/demo/table/:id', async (c) => {
  const tableId = z.string().regex(/^T\d{2}$/).safeParse(c.req.param('id'))
  if (!tableId.success) return c.json({ error: 'table_not_found', message: 'That table is not available in the public demo.' }, 404)
  const { data, error } = await c.get('supabase').rpc('get_public_demo_table', { p_table_public_id: tableId.data })
  if (error) return c.json({ error: 'demo_table_unavailable', message: 'This demo table could not be loaded.' }, 404)
  return c.json(data)
})

app.post('/demo/orders', async (c) => {
  const parsed = publicDemoOrderBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'invalid_input', message: 'Check the order items and quantities.' }, 400)
  if (!['kiosk','qr'].includes(parsed.data.source) || (parsed.data.source === 'qr' && (parsed.data.fulfillment !== 'dineIn' || !parsed.data.tableId))) return c.json({ error: 'public_demo_source_rejected', message: 'That order cannot be submitted from this demo.' }, 400)
  const { data, error } = await c.get('supabase').rpc('create_restaurant_order', {
    p_restaurant_id: null,
    p_table_public_id: parsed.data.tableId,
    p_source: parsed.data.source,
    p_fulfillment: parsed.data.fulfillment,
    p_items: parsed.data.items,
    p_discount_paise: parsed.data.discountPaise,
    p_public_demo: true,
    p_requires_payment: parsed.data.requiresPayment,
  })
  if (error) return c.json({ error: 'demo_order_create_failed', message: error.message.includes('menu_item_unavailable') ? 'One of those items is no longer available.' : 'The demo order could not be saved.' }, 400)
  return c.json(data, 201)
})

app.post('/demo/payments', async (c) => {
  const input = z.object({ orderId: z.string().min(1).max(64), method: z.enum(['upi','card','cash']), amount: z.number().finite().min(0).max(1_000_000), tip: z.number().finite().min(0).max(100_000).default(0), outcome: z.enum(['approved','declined']) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the payment amount and method.' }, 400)
  const { data, error } = await c.get('supabase').rpc('record_restaurant_payment', {
    p_restaurant_id: null,
    p_order_public_id: input.data.orderId,
    p_method: input.data.method,
    p_amount_paise: Math.round(input.data.amount * 100),
    p_tip_paise: Math.round(input.data.tip * 100),
    p_outcome: input.data.outcome,
    p_public_demo: true,
  })
  if (error) return c.json({ error: 'demo_payment_failed', message: error.message.includes('payment_exceeds_balance') ? 'The payment is larger than the remaining balance.' : 'The demo payment could not be recorded.' }, 400)
  return c.json(data, 201)
})

app.post('/demo/requests', async (c) => {
  const input = z.object({ tableId: z.string().regex(/^T\d{2}$/) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Choose a valid demo table.' }, 400)
  const { data, error } = await c.get('supabase').rpc('create_public_demo_request', { p_table_public_id: input.data.tableId })
  if (error) return c.json({ error: 'demo_request_failed', message: 'The demo team could not be notified.' }, 400)
  return c.json(data, 201)
})

app.patch('/orders/:id/status', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  const parsed = statusBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'invalid_status', message: 'This order status is not supported.' }, 400)
  const { error } = await auth.supabase.rpc('set_restaurant_order_status', { p_restaurant_id: auth.membership.restaurant_id, p_order_public_id: c.req.param('id'), p_status: parsed.data.status })
  if (error) return c.json({ error: 'order_update_failed', message: error.message.includes('kitchen_status_update_only') ? 'Kitchen accounts can update preparation status only.' : 'The order could not be updated from its current status.' }, 400)
  return c.json({ ok: true })
})

app.post('/payments', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  const input = z.object({ orderId: z.string().min(1).max(64), method: z.enum(['upi','card','cash']), amount: z.number().finite().min(0).max(1_000_000), tip: z.number().finite().min(0).max(100_000).default(0), outcome: z.enum(['approved','declined']) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the payment amount and method.' }, 400)
  const { data, error } = await auth.supabase.rpc('record_restaurant_payment', { p_restaurant_id: auth.membership.restaurant_id, p_order_public_id: input.data.orderId, p_method: input.data.method, p_amount_paise: Math.round(input.data.amount * 100), p_tip_paise: Math.round(input.data.tip * 100), p_outcome: input.data.outcome })
  if (error) return c.json({ error: 'payment_failed', message: error.message.includes('online_simulator_demo_only') ? 'Online payment simulation is available in the isolated demo only.' : error.message.includes('payment_exceeds_balance') ? 'The payment is larger than the remaining balance.' : 'The payment could not be recorded.' }, 400)
  return c.json(data, 201)
})

app.patch('/menu/:id/availability', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Manager access is required.' }, 403)
  const input = z.object({ available: z.boolean() }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Availability must be true or false.' }, 400)
  const { error } = await auth.supabase.from('menu_items').update({ is_available: input.data.available }).eq('restaurant_id', auth.membership.restaurant_id).eq('public_id', c.req.param('id'))
  if (error) return c.json({ error: 'menu_update_failed', message: 'The menu item could not be updated.' }, 400)
  return c.json({ ok: true })
})

const resetDemo = async (c: Context<ApiEnv>) => {
  if (process.env.NODE_ENV === 'production') return c.json({ error: 'not_found' }, 404)
  const token = process.env.CRON_SECRET
  if (!token || c.req.header('authorization') !== `Bearer ${token}`) return c.json({ error: 'unauthorized' }, 401)
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return c.json({ error: 'not_configured' }, 503)
  const { createClient } = await import('@supabase/supabase-js')
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const { error } = await admin.rpc('reset_demo_tenant')
  if (error) return c.json({ error: 'reset_failed' }, 500)
  return c.json({ ok: true, resetAt: new Date().toISOString() })
}
app.get('/demo/reset', resetDemo)
app.post('/demo/reset', resetDemo)

app.patch('/tables/:id', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager','server'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Staff access is required.' }, 403)
  const input = z.object({ status: z.enum(['available','occupied','reserved']).optional(), guests: z.number().int().min(0).max(40).optional(), server: z.string().trim().min(1).max(80).optional() }).strict().safeParse(await c.req.json().catch(() => null))
  if (!input.success || Object.keys(input.data).length === 0) return c.json({ error: 'invalid_input', message: 'Check the table update.' }, 400)
  const changes = { ...(input.data.status ? { status: input.data.status } : {}), ...(input.data.guests !== undefined ? { guests: input.data.guests } : {}), ...(input.data.server ? { server_name: input.data.server } : {}), ...(input.data.status === 'available' ? { guests: 0, server_name: '—', seated_at: null } : input.data.status === 'occupied' ? { seated_at: new Date().toISOString() } : {}) }
  const { error } = await auth.supabase.from('restaurant_tables').update(changes).eq('restaurant_id', auth.membership.restaurant_id).eq('public_id', c.req.param('id'))
  if (error) return c.json({ error: 'table_update_failed', message: 'The table could not be updated.' }, 400)
  return c.json({ ok: true })
})

app.post('/tables/transfer', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager','server'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Staff access is required.' }, 403)
  const input = z.object({ fromId: z.string().regex(/^T\d{2}$/), toId: z.string().regex(/^T\d{2}$/) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Choose two valid tables.' }, 400)
  const { error } = await auth.supabase.rpc('transfer_restaurant_check', { p_restaurant_id: auth.membership.restaurant_id, p_from_table: input.data.fromId, p_to_table: input.data.toId })
  if (error) return c.json({ error: 'transfer_failed', message: error.message.includes('table_not_available') ? 'The destination table is no longer available.' : 'The check could not be transferred.' }, 409)
  return c.json({ ok: true })
})

app.post('/requests', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  const input = z.object({ tableId: z.string().regex(/^T\d{2}$/), kind: z.string().trim().min(1).max(80) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the service request.' }, 400)
  const { data: table } = await auth.supabase.from('restaurant_tables').select('id').eq('restaurant_id', auth.membership.restaurant_id).eq('public_id', input.data.tableId).maybeSingle()
  if (!table) return c.json({ error: 'table_not_found', message: 'That table is not in this workspace.' }, 404)
  const { error } = await auth.supabase.from('guest_requests').insert({ restaurant_id: auth.membership.restaurant_id, table_id: table.id, kind: input.data.kind })
  if (error) return c.json({ error: 'request_create_failed', message: 'The request could not be saved.' }, 400)
  return c.json({ ok: true }, 201)
})

app.patch('/requests/:id', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager','server'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Staff access is required.' }, 403)
  const input = z.object({ status: z.enum(['open','done']) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the request status.' }, 400)
  const { error } = await auth.supabase.from('guest_requests').update({ status: input.data.status }).eq('restaurant_id', auth.membership.restaurant_id).eq('id', c.req.param('id'))
  if (error) return c.json({ error: 'request_update_failed', message: 'The request could not be updated.' }, 400)
  return c.json({ ok: true })
})

app.post('/waitlist', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager','server'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Staff access is required.' }, 403)
  const input = z.object({ name: z.string().trim().min(1).max(100), party: z.number().int().min(1).max(40) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the guest name and party size.' }, 400)
  const { error } = await auth.supabase.from('waitlist_entries').insert({ restaurant_id: auth.membership.restaurant_id, guest_name: input.data.name, party_size: input.data.party })
  if (error) return c.json({ error: 'waitlist_create_failed', message: 'The guest could not be added.' }, 400)
  return c.json({ ok: true }, 201)
})

app.patch('/waitlist/:id', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager','server'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Staff access is required.' }, 403)
  const input = z.object({ status: z.enum(['waiting','called','seated','left']) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the waitlist status.' }, 400)
  const { error } = await auth.supabase.from('waitlist_entries').update({ status: input.data.status }).eq('restaurant_id', auth.membership.restaurant_id).eq('id', c.req.param('id'))
  if (error) return c.json({ error: 'waitlist_update_failed', message: 'The guest status could not be updated.' }, 400)
  return c.json({ ok: true })
})

app.patch('/reservations/:id', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager','server'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Staff access is required.' }, 403)
  const input = z.object({ status: z.enum(['booked','seated','left']) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the reservation status.' }, 400)
  const { error } = await auth.supabase.from('reservations').update({ status: input.data.status }).eq('restaurant_id', auth.membership.restaurant_id).eq('id', c.req.param('id'))
  if (error) return c.json({ error: 'reservation_update_failed', message: 'The reservation could not be updated.' }, 400)
  return c.json({ ok: true })
})

app.patch('/settings/service-period', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Manager access is required.' }, 403)
  const input = z.object({ servicePeriod: z.enum(['lunch','dinner','late']) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Choose a supported service period.' }, 400)
  const { error } = await auth.supabase.from('restaurant_settings').update({ service_period: input.data.servicePeriod, updated_at: new Date().toISOString() }).eq('restaurant_id', auth.membership.restaurant_id)
  if (error) return c.json({ error: 'settings_update_failed', message: 'The service period could not be saved.' }, 400)
  return c.json({ ok: true })
})

app.post('/menu', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Manager access is required.' }, 403)
  const form = await c.req.formData().catch(() => null)
  if (!form) return c.json({ error: 'invalid_input', message: 'Submit the menu item details and photo.' }, 400)
  const list = (value: FormDataEntryValue | null, max = 12) => typeof value === 'string' ? value.split(',').map((part) => part.trim()).filter(Boolean).slice(0, max) : []
  const raw = { name: form.get('name'), description: form.get('description'), category: form.get('category'), price: Number(form.get('price')), portion: form.get('portion'), spiceLevel: form.get('spiceLevel') || null, dietaryTags: list(form.get('dietaryTags')), allergens: list(form.get('allergens')), modifierOptions: list(form.get('modifierOptions')) }
  const input = z.object({ name: z.string().trim().min(1).max(120), description: z.string().trim().min(1).max(500), price: z.number().finite().min(1).max(1_000_000), category: z.string().trim().min(1).max(60), portion: z.string().trim().max(80), spiceLevel: z.enum(['Mild','Medium','Hot']).nullable(), dietaryTags: z.array(z.string().max(40)).max(8), allergens: z.array(z.string().max(40)).max(12), modifierOptions: z.array(z.string().max(80)).max(12) }).safeParse(raw)
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the name, category, and price.' }, 400)
  const photo = form.get('photo')
  if (!(photo instanceof File) || photo.size < 1 || photo.size > 4 * 1024 * 1024 || !['image/jpeg','image/png','image/webp'].includes(photo.type)) return c.json({ error: 'invalid_photo', message: 'Add a JPG, PNG, or WebP photo under 4 MB.' }, 400)
  const imageHeader = new Uint8Array(await photo.slice(0, 12).arrayBuffer())
  const isJpeg = imageHeader[0] === 0xff && imageHeader[1] === 0xd8 && imageHeader[2] === 0xff
  const isPng = imageHeader[0] === 0x89 && imageHeader[1] === 0x50 && imageHeader[2] === 0x4e && imageHeader[3] === 0x47 && imageHeader[4] === 0x0d && imageHeader[5] === 0x0a && imageHeader[6] === 0x1a && imageHeader[7] === 0x0a
  const isWebp = String.fromCharCode(...imageHeader.slice(0, 4)) === 'RIFF' && String.fromCharCode(...imageHeader.slice(8, 12)) === 'WEBP'
  if (!(photo.type === 'image/jpeg' && isJpeg) && !(photo.type === 'image/png' && isPng) && !(photo.type === 'image/webp' && isWebp)) return c.json({ error: 'invalid_photo', message: 'This file is not a valid JPG, PNG, or WebP image.' }, 400)
  const publicId = `custom-${crypto.randomUUID()}`
  const extension = photo.type === 'image/jpeg' ? 'jpg' : photo.type === 'image/png' ? 'png' : 'webp'
  const objectPath = `${auth.membership.restaurant_id}/${publicId}.${extension}`
  const { data: uploaded, error: uploadError } = await auth.supabase.storage.from('menu-item-photos').upload(objectPath, new Uint8Array(await photo.arrayBuffer()), { contentType: photo.type, upsert: false, cacheControl: '3600' })
  if (uploadError || !uploaded) return c.json({ error: 'photo_upload_failed', message: 'The photo could not be uploaded. Try another image.' }, 400)
  const photoUrl = auth.supabase.storage.from('menu-item-photos').getPublicUrl(uploaded.path).data.publicUrl
  const { error } = await auth.supabase.from('menu_items').insert({ restaurant_id: auth.membership.restaurant_id, public_id: publicId, name: input.data.name, category: input.data.category, description: input.data.description, price_paise: Math.round(input.data.price * 100), is_available: true, modifier_options: input.data.modifierOptions, portion: input.data.portion, spice_level: input.data.spiceLevel, dietary_tags: input.data.dietaryTags, allergens: input.data.allergens, photo_url: photoUrl })
  if (error) {
    await auth.supabase.storage.from('menu-item-photos').remove([uploaded.path])
    return c.json({ error: 'menu_create_failed', message: 'The menu item could not be saved.' }, 400)
  }
  return c.json({ ok: true, id: publicId }, 201)
})

app.post('/notifications/read', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  const input = z.object({ ids: z.array(z.string().min(1).max(180)).min(1).max(100) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Select valid notifications.' }, 400)
  const rows = input.data.ids.map((notification_id) => ({ user_id: auth.user.id, restaurant_id: auth.membership.restaurant_id, notification_id }))
  const { error } = await auth.supabase.from('notification_reads').upsert(rows, { onConflict: 'user_id,restaurant_id,notification_id' })
  if (error) return c.json({ error: 'notifications_update_failed', message: 'Notification state could not be saved.' }, 400)
  return c.json({ ok: true })
})

app.patch('/settings/restaurant', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Manager access is required.' }, 403)
  const input = z.object({ name: z.string().trim().min(2).max(100), address: z.string().trim().max(160), city: z.string().trim().max(100) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Check the restaurant name and location.' }, 400)
  const { error } = await auth.supabase.from('restaurants').update(input.data).eq('id', auth.membership.restaurant_id)
  if (error) return c.json({ error: 'restaurant_update_failed', message: 'Restaurant details could not be saved.' }, 400)
  return c.json({ ok: true })
})

app.get('/staff/team', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Manager access is required.' }, 403)
  const { data, error } = await auth.supabase.from('memberships').select('id,role,display_name,is_active').eq('restaurant_id', auth.membership.restaurant_id).order('created_at')
  if (error) return c.json({ error: 'team_load_failed', message: 'The team could not be loaded.' }, 500)
  return c.json({ team: data || [] })
})

app.post('/staff/invites', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  if (!['owner','manager'].includes(auth.membership.role)) return c.json({ error: 'forbidden', message: 'Manager access is required.' }, 403)
  const input = z.object({ email: z.string().email().max(254), role: z.enum(['manager','server','kitchen']) }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_input', message: 'Enter a valid email and staff role.' }, 400)
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`
  const token_hash = await tokenHash(token)
  const { error } = await auth.supabase.from('staff_invites').insert({ restaurant_id: auth.membership.restaurant_id, email: input.data.email.toLowerCase(), role: input.data.role, token_hash, expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), created_by: auth.user.id })
  if (error) return c.json({ error: 'invite_create_failed', message: 'A team invitation could not be created.' }, 400)
  const inviteUrl = new URL(`/signup?invite=${encodeURIComponent(token)}`, c.req.url).toString()
  return c.json({ inviteUrl, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() }, 201)
})

app.post('/staff/invites/accept', async (c) => {
  const auth = await requireUser(c)
  if ('response' in auth) return auth.response
  const input = z.object({ token: inviteTokenSchema }).safeParse(await c.req.json().catch(() => null))
  if (!input.success || !input.data.token) return c.json({ error: 'invalid_input', message: 'The invitation link is invalid.' }, 400)
  const inviteError = await acceptInvite(c, auth.supabase, input.data.token)
  if (inviteError) return inviteError
  return c.json({ ok: true })
})

const handleRequest = handle(app)
export const GET = handleRequest
export const HEAD = handleRequest
export const POST = handleRequest
export const PUT = handleRequest
export const PATCH = handleRequest
export const DELETE = handleRequest
export const OPTIONS = handleRequest
export { app }
