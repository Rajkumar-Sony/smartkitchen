import { createClient } from '@supabase/supabase-js'
import { demoCredentials } from '../shared/demo-credentials'

const url = process.env.SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceRoleKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.')

const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const roleFor = (role: string) => role.toLowerCase() as 'owner' | 'manager' | 'server' | 'kitchen'

async function findOrCreateUser(email: string, password: string, name: string, restaurantName: string) {
  const { data: page, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (listError) throw listError
  const existing = page.users.find((user) => user.email?.toLowerCase() === email.toLowerCase())
  if (existing) {
    const { data, error } = await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true, user_metadata: { display_name: name, restaurant_name: restaurantName } })
    if (error || !data.user) throw error || new Error(`Could not refresh ${email}`)
    return data.user
  }
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name, restaurant_name: restaurantName } })
  if (error || !data.user) throw error || new Error(`Could not create ${email}`)
  return data.user
}

const ownerCredential = demoCredentials[0]
const owner = await findOrCreateUser(ownerCredential.email, ownerCredential.password, 'Demo Owner', 'Morrow House')
const { data: ownerMembership, error: ownerMembershipError } = await admin.from('memberships').select('restaurant_id').eq('user_id', owner.id).eq('role', 'owner').limit(1).maybeSingle()
if (ownerMembershipError || !ownerMembership) throw ownerMembershipError || new Error('Demo owner has no restaurant membership. Apply database migrations first.')
const restaurantId = ownerMembership.restaurant_id
const { error: venueError } = await admin.from('restaurants').update({ name: 'Morrow House', address: '12 Church Street', city: 'Bengaluru', timezone: 'Asia/Kolkata', is_demo: true }).eq('id', restaurantId)
if (venueError) throw venueError

for (const credential of demoCredentials.slice(1)) {
  const user = await findOrCreateUser(credential.email, credential.password, `Demo ${credential.role}`, `Demo ${credential.role}'s Kitchen`)
  const { data: memberships, error } = await admin.from('memberships').select('restaurant_id,role').eq('user_id', user.id)
  if (error) throw error
  for (const membership of memberships || []) {
    if (membership.restaurant_id === restaurantId) continue
    const { data: restaurant } = await admin.from('restaurants').select('name').eq('id', membership.restaurant_id).maybeSingle()
    if (restaurant?.name === `Demo ${credential.role}'s Kitchen`) {
      const { error: deleteError } = await admin.from('restaurants').delete().eq('id', membership.restaurant_id)
      if (deleteError) throw deleteError
    } else {
      throw new Error(`Refusing to replace an unexpected workspace for ${credential.email}.`)
    }
  }
  const { error: membershipError } = await admin.from('memberships').upsert({ restaurant_id: restaurantId, user_id: user.id, role: roleFor(credential.role), display_name: `Demo ${credential.role}`, is_active: true }, { onConflict: 'restaurant_id,user_id' })
  if (membershipError) throw membershipError
}

const { error: resetError } = await admin.rpc('seed_demo_state', { target_restaurant: restaurantId })
if (resetError) throw resetError
console.log(`Seeded the isolated Morrow House demo tenant with ${demoCredentials.length} role accounts.`)
