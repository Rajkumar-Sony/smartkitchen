import { useEffect, useMemo, useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { CakeSlice, Check, ChefHat, Coffee, Download, ImagePlus, LayoutGrid, Lightbulb, List, Soup, X } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { Button } from '../components/ui/button'
import { CustomSelect } from '../components/CustomSelect'
import { PageTitle, SectionHeading } from '../components/Primitives'
import { useRestaurant } from '../store/restaurant-store'
import { money } from '../lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { persist } from '../api/persist'

const menuTabs = ['All items', 'Small plates', 'Mains', 'Desserts', 'Drinks']
const settingsTabs = ['General', 'Service preferences', 'Team & permissions', 'Notifications', 'Demo controls'] as const
const periods = [
  { id: 'lunch' as const, label: 'Lunch service' },
  { id: 'dinner' as const, label: 'Dinner service' },
  { id: 'late' as const, label: 'Late night' },
]

export function Menu() {
  const { menu, toggleMenu, addMenuItem } = useRestaurant()
  const [category, setCategory] = useState('All items')
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [group, setGroup] = useState('Mains')
  const [portion, setPortion] = useState('')
  const [spiceLevel, setSpiceLevel] = useState('')
  const [dietaryTags, setDietaryTags] = useState('')
  const [allergens, setAllergens] = useState('')
  const [modifierOptions, setModifierOptions] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState('')
  const [savingItem, setSavingItem] = useState(false)
  const visible = menu.filter((item) => category === 'All items' || item.category === category)
  useEffect(() => {
    if (!photoPreview.startsWith('blob:')) return
    return () => URL.revokeObjectURL(photoPreview)
  }, [photoPreview])
  return (
    <div className="page-content">
      <PageTitle eyebrow="Menu management" title="Menu management" description="Update items and availability for today’s service." action={<Button className="button-primary" onClick={() => setAdding(true)}>Add menu item</Button>} />
      <div className="menu-summary">
        <div><span>Menu items</span><strong>{menu.length}</strong></div>
        <div><span>Available now</span><strong>{menu.filter((item) => item.available).length}</strong></div>
        <div><span>Unavailable</span><strong>{menu.filter((item) => !item.available).length}</strong></div>
        <div className="sync-state"><span><Check size={14} /> Synced to guest menu</span><small>Updated just now</small></div>
      </div>
      <Dialog.Root open={adding} onOpenChange={setAdding}><Dialog.Portal><Dialog.Overlay className="menu-dialog-overlay" /><Dialog.Content className="menu-dialog-content" aria-describedby="menu-dialog-description">
        <div className="menu-dialog-heading"><div><Dialog.Title>Add menu item</Dialog.Title><Dialog.Description id="menu-dialog-description">Add the details guests need to choose this dish.</Dialog.Description></div><Dialog.Close asChild><button type="button" className="menu-dialog-close" aria-label="Close add menu item"><X size={18}/></button></Dialog.Close></div>
        <form className="menu-add-form" onSubmit={async (event) => {
          event.preventDefault()
          const amount = Number(price)
          if (!name.trim() || !description.trim() || amount <= 0 || !photo || savingItem) return
          setSavingItem(true)
          const form = new FormData()
          form.set('name', name.trim()); form.set('description', description.trim()); form.set('price', String(amount)); form.set('category', group)
          form.set('portion', portion.trim()); form.set('spiceLevel', spiceLevel); form.set('dietaryTags', dietaryTags); form.set('allergens', allergens); form.set('modifierOptions', modifierOptions); form.set('photo', photo)
          try {
            const response = await fetch('/api/menu', { method: 'POST', credentials: 'same-origin', body: form })
            const result = await response.json().catch(() => ({})) as { message?: string; id?: string }
            if (!response.ok) throw new Error(result.message || 'The menu item could not be saved.')
            const photoUrl = photoPreview
            addMenuItem({ id: result.id, name: name.trim(), description: description.trim(), price: amount, category: group, portion: portion.trim(), spiceLevel: spiceLevel ? spiceLevel as 'Mild' | 'Medium' | 'Hot' : undefined, dietaryTags: dietaryTags.split(',').map((value) => value.trim()).filter(Boolean), allergens: allergens.split(',').map((value) => value.trim()).filter(Boolean), modifierOptions: modifierOptions.split(',').map((value) => value.trim()).filter(Boolean), photoUrl })
            window.dispatchEvent(new Event('smartkitchen:workspace-refresh'))
            toast.success(`${name.trim()} added to the menu`)
            setName(''); setDescription(''); setPrice(''); setPortion(''); setSpiceLevel(''); setDietaryTags(''); setAllergens(''); setModifierOptions(''); setPhoto(null); setPhotoPreview('')
            setAdding(false)
          } catch (failure) { toast.error(failure instanceof Error ? failure.message : 'The menu item could not be saved.') }
          finally { setSavingItem(false) }
        }}>
          <div className="menu-photo-upload">
            {photoPreview ? <><img src={photoPreview} alt="Menu item preview" /><button type="button" aria-label="Remove photo" onClick={() => { setPhoto(null); setPhotoPreview('') }}><X size={16}/></button></> : <label className="menu-photo-pick"><ImagePlus size={22}/><strong>Add a dish photo</strong><span>JPG, PNG or WebP · up to 4 MB</span><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" required onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 4 * 1024 * 1024) { toast.error('Choose a photo under 4 MB'); event.target.value = ''; return } setPhoto(file); setPhotoPreview(URL.createObjectURL(file)) }} /></label>}
          </div>
          <div className="menu-form-fields">
            <label>Item name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="e.g. Truffle mushroom pasta" required /></label>
            <label>Price (₹)<input type="number" inputMode="decimal" min="1" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="0.00" required /></label>
            <label>Category<CustomSelect className="management-custom-select" value={group} onValueChange={setGroup} options={['Small plates', 'Mains', 'Desserts', 'Drinks'].map((item) => ({ value: item, label: item }))} ariaLabel="Category" /></label>
            <label className="menu-form-wide">Guest description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} placeholder="Describe ingredients, flavor, or preparation" required /></label>
            <label>Serving size<input value={portion} onChange={(event) => setPortion(event.target.value)} maxLength={80} placeholder="e.g. One bowl" /></label>
            <label>Spice level<CustomSelect className="management-custom-select" value={spiceLevel} onValueChange={setSpiceLevel} options={[{value:'',label:'Not specified'}, ...['Mild','Medium','Hot'].map((item) => ({ value: item, label: item }))]} ariaLabel="Spice level" /></label>
            <label>Dietary labels<input value={dietaryTags} onChange={(event) => setDietaryTags(event.target.value)} placeholder="e.g. Vegetarian, Vegan" /><small>Separate labels with commas</small></label>
            <label>Allergens<input value={allergens} onChange={(event) => setAllergens(event.target.value)} placeholder="e.g. Dairy, nuts, gluten" /><small>Separate allergens with commas</small></label>
            <label className="menu-form-wide">Custom options<input value={modifierOptions} onChange={(event) => setModifierOptions(event.target.value)} placeholder="e.g. Extra sauce, no onion" /><small>Optional choices for guests; separate with commas</small></label>
          </div>
          <div className="menu-form-actions"><span><strong>Photo is required.</strong> Guests see it on the digital menu.</span><div><Dialog.Close asChild><Button type="button" variant="outline" disabled={savingItem}>Cancel</Button></Dialog.Close><Button className="button-primary" type="submit" disabled={savingItem}>{savingItem ? 'Saving item…' : 'Save menu item'}</Button></div></div>
        </form>
      </Dialog.Content></Dialog.Portal></Dialog.Root>
      <section className="panel menu-manager">
        <div className="panel-inner">
          <div className="menu-list-heading"><SectionHeading title="Menu items" meta="Changes appear on the guest menu" /><div className="menu-view-tabs" role="group" aria-label="Menu item view"><button type="button" aria-pressed={view === 'grid'} className={view === 'grid' ? 'selected' : ''} aria-label="Grid view" title="Grid view" onClick={() => setView('grid')}><LayoutGrid size={17}/><span>Grid</span></button><button type="button" aria-pressed={view === 'list'} className={view === 'list' ? 'selected' : ''} aria-label="List view" title="List view" onClick={() => setView('list')}><List size={17}/><span>List</span></button></div></div>
          <div className="tabs-row" role="group" aria-label="Filter menu by category">{menuTabs.map((item) => <button key={item} type="button" aria-pressed={category === item} className={`tab-button ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
          {view === 'list' ? <div className="menu-table">
            <div className="menu-table-head"><span>Item</span><span>Category</span><span>Price</span><span>Availability</span></div>
            {visible.map((item) => (
              <div className="menu-table-row" key={item.id}>
                <div className="menu-item-cell">{item.photoUrl ? <img className="food-thumb menu-row-photo" src={item.photoUrl} alt="" /> : <span className={`food-thumb thumb-${item.id}`}>{item.name.slice(0, 1)}</span>}<div><strong>{item.name}</strong><small>{item.description}</small></div></div>
                <span className="menu-item-category"><span className="menu-cell-label">Category</span>{item.category}</span>
                <strong className="menu-item-price"><span className="menu-cell-label">Price</span>{money(item.price)}</strong>
                <button type="button" className={`availability-toggle ${item.available ? 'on' : ''}`} onClick={() => toggleMenu(item.id)} aria-label={`Toggle ${item.name} availability`}><i />{item.available ? 'Available' : 'Unavailable'}</button>
              </div>
            ))}
          </div> : <div className="menu-item-grid">{visible.map((item) => <article className="menu-item-card" key={item.id}><div className={`menu-card-photo menu-card-photo-${item.category.toLowerCase().replace(/\s+/g, '-')}`}>{item.photoUrl || item.id === 'pasta' ? <img src={item.photoUrl || '/images/truffle-mushroom-pasta.png'} alt={item.name} /> : <div className="menu-card-illustration" aria-hidden="true">{item.category === 'Drinks' ? <Coffee/> : item.category === 'Desserts' ? <CakeSlice/> : item.category === 'Small plates' ? <Soup/> : <ChefHat/>}<span>{item.category === 'Drinks' ? 'Freshly poured' : item.category === 'Desserts' ? 'Made in house' : item.category === 'Small plates' ? 'Seasonal ingredients' : 'Made to order'}</span></div>}<em className={item.available ? 'available' : ''}>{item.available ? 'Available' : 'Unavailable'}</em></div><div className="menu-card-content"><span>{item.category}</span><h3>{item.name}</h3><p>{item.description}</p>{(item.dietaryTags?.length || item.allergens?.length) ? <small>{item.dietaryTags?.join(' · ')}{item.dietaryTags?.length && item.allergens?.length ? ' · ' : ''}{item.allergens?.length ? `Contains: ${item.allergens.join(', ')}` : ''}</small> : null}<div><strong>{money(item.price)}</strong><button type="button" className={`availability-toggle ${item.available ? 'on' : ''}`} onClick={() => toggleMenu(item.id)} aria-label={`Toggle ${item.name} availability`}><i />{item.available ? 'Available' : 'Unavailable'}</button></div></div></article>)}</div>}
        </div>
      </section>
    </div>
  )
}

export function Insights() {
  const { orders } = useRestaurant()
  const { session } = useAuth()
  const { revenueData, weeklyTotal, servedCount, averageCheck, favorites } = useMemo(() => {
    const start = new Date()
    start.setDate(start.getDate() - 6)
    start.setHours(0, 0, 0, 0)
    const days = Array.from({ length: 7 }, (_, index) => { const date = new Date(start); date.setDate(start.getDate() + index); return date })
    const weekOrders = orders.filter((order) => order.createdAt >= start.getTime())
    const points = days.map((date) => {
      const startTime = date.getTime()
      const endTime = startTime + 24 * 60 * 60 * 1000
      const amount = weekOrders.filter((order) => order.createdAt >= startTime && order.createdAt < endTime).flatMap((order) => order.payments).filter((payment) => payment.outcome === 'approved').reduce((sum, payment) => sum + payment.amount, 0)
      return { day: date.toLocaleDateString('en-IN', { weekday: 'short' }), amount }
    })
    const total = points.reduce((sum, point) => sum + point.amount, 0)
    const completed = weekOrders.filter((order) => order.paymentStatus === 'paid').length
    const itemCounts = new Map<string, number>()
    for (const order of weekOrders) for (const item of order.items) itemCounts.set(item.name, (itemCounts.get(item.name) || 0) + item.qty)
    const topItems = [...itemCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
    return { revenueData: points, weeklyTotal: total, servedCount: completed, averageCheck: completed ? total / completed : 0, favorites: topItems }
  }, [orders])
  const exportWeek = () => {
    const csv = ['day,amount', ...revenueData.map((row) => `${row.day},${row.amount}`)].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${session?.restaurant.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'smartkitchen'}-week.csv`
    link.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="page-content">
      <PageTitle eyebrow="Business performance" title="This week’s service" description="Paid sales and completed checks from the last seven days." action={<><span className="sample-week">Last 7 days</span><Button variant="outline" onClick={exportWeek}><Download size={15} /> Export</Button></>} />
      <div className="metrics-grid insights-metrics">
        <div className="metric-card"><div className="metric-top"><span>Paid sales</span><span className="metric-icon blue">₹</span></div><strong className="metric-value">{money(weeklyTotal)}</strong><div className="metric-foot"><span>Last seven days</span></div></div>
        <div className="metric-card"><div className="metric-top"><span>Checks paid</span><span className="metric-icon blue">◷</span></div><strong className="metric-value">{servedCount}</strong><div className="metric-foot"><span>Completed payments</span></div></div>
        <div className="metric-card"><div className="metric-top"><span>Average paid check</span><span className="metric-icon lavender">₹</span></div><strong className="metric-value">{money(averageCheck)}</strong><div className="metric-foot"><span>Paid sales ÷ checks paid</span></div></div>
        <div className="metric-card"><div className="metric-top"><span>Guest feedback</span><span className="metric-icon sand">☆</span></div><strong className="metric-value">Not collected</strong><div className="metric-foot"><span>Feedback is not enabled</span></div></div>
      </div>
      <div className="insights-grid">
        <section className="panel chart-panel"><div className="panel-inner">
          <SectionHeading title="Sales over time" meta="Paid transactions · daily" />
          <div className="chart-total"><strong>{money(weeklyTotal)}</strong><small>Paid sales in the last seven days</small></div>
          <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={revenueData} margin={{ top: 10, right: 5, left: -20, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e2e4e8" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#697078', fontSize: 12 }} dy={9} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#697078', fontSize: 11 }} tickFormatter={(value) => `₹${Number(value) / 1000}k`} /><Tooltip formatter={(value) => money(Number(value))} /><Bar dataKey="amount" fill="#9B314C" radius={[5, 5, 0, 0]} maxBarSize={38} /></BarChart></ResponsiveContainer></div>
        </div></section>
        <section className="panel insights-side"><div className="panel-inner">
          <SectionHeading title="Guest favorites" meta="Items ordered in the last seven days" />
          <div className="favorite-list">{favorites.map(([label, count], index) => <div className="favorite-row" key={label}><span className={`food-thumb thumb-${label.toLowerCase().includes('paneer') ? 'paneer' : label.toLowerCase().includes('salad') ? 'salad' : 'pasta'}`}>{index + 1}</span><div><strong>{label}</strong><small>{count} items</small></div></div>)}{favorites.length === 0 && <p className="muted-small">No orders yet in this period.</p>}</div>
          <div className="insight-tip"><Lightbulb size={16} /><div><strong>Sales reflect payments</strong><p>Only approved payments are included in these figures.</p></div></div>
        </div></section>
      </div>
    </div>
  )
}

export function Settings() {
  const { session, refresh } = useAuth()
  const { scenario, setScenario, servicePeriod, setServicePeriod, markAllNotificationsRead } = useRestaurant()
  const [section, setSection] = useState<(typeof settingsTabs)[number]>('General')
  const [restaurant, setRestaurant] = useState(session?.restaurant.name || '')
  const [location, setLocation] = useState([session?.restaurant.address, session?.restaurant.city].filter(Boolean).join(', '))
  const [team, setTeam] = useState<Array<{ id: string; role: string; display_name: string; is_active: boolean }>>([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('server')
  const [inviteUrl, setInviteUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const options = ['standard', 'quiet', 'busy', 'error'] as const
  const visibleSettingsTabs = settingsTabs.filter((item) => item !== 'Demo controls' || session?.restaurant.is_demo)
  useEffect(() => {
    setRestaurant(session?.restaurant.name || '')
    setLocation([session?.restaurant.address, session?.restaurant.city].filter(Boolean).join(', '))
  }, [session?.restaurant])
  useEffect(() => {
    if (section !== 'Team & permissions') return
    let active = true
    void fetch('/api/staff/team', { credentials: 'same-origin' }).then((response) => response.json()).then((data: { team?: typeof team }) => { if (active) setTeam(data.team || []) }).catch(() => { if (active) setTeam([]) })
    return () => { active = false }
  }, [section])
  const saveRestaurant = async () => {
    const [address = '', ...cityParts] = location.split(',')
    setSaving(true)
    try { await persist('/settings/restaurant', 'PATCH', { name: restaurant, address: address.trim(), city: cityParts.join(',').trim() }); await refresh(); toast.success('Restaurant details saved') }
    catch (failure) { toast.error(failure instanceof Error ? failure.message : 'Restaurant details could not be saved') }
    finally { setSaving(false) }
  }
  const inviteStaff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      const result = await persist('/staff/invites', 'POST', { email: inviteEmail, role: inviteRole }) as { inviteUrl: string }
      setInviteUrl(result.inviteUrl)
      setInviteEmail('')
      toast.success('Single-use invitation created')
    } catch (failure) { toast.error(failure instanceof Error ? failure.message : 'Invitation could not be created') }
  }
  return (
    <div className="page-content">
      <PageTitle eyebrow="Preferences" title="Settings" description="Manage your restaurant setup and demo experience." />
      <div className="settings-layout">
        <aside className="settings-nav" role="group" aria-label="Settings sections">
          {visibleSettingsTabs.map((item) => <button type="button" aria-pressed={section === item} className={section === item ? 'selected' : ''} key={item} onClick={() => setSection(item)}>{item}</button>)}
        </aside>
        <div className="settings-main">
          {section === 'General' && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Restaurant details</h2>
              <p>Your restaurant details are stored in your private workspace.</p>
              <div className="setting-field"><label htmlFor="restaurant-name">Restaurant name</label><input id="restaurant-name" value={restaurant} onChange={(event) => setRestaurant(event.target.value)} /></div>
              <div className="setting-field"><label htmlFor="restaurant-location">Location</label><input id="restaurant-location" value={location} onChange={(event) => setLocation(event.target.value)} /></div>
              <Button className="button-primary" disabled={saving} onClick={() => void saveRestaurant()}>{saving ? 'Saving…' : 'Save changes'}</Button>
            </div></section>
          )}
          {section === 'Service preferences' && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Service period</h2>
              <p>This label appears on the operations desk and the kitchen display.</p>
              <div className="scenario-options">{periods.map((period) => <button type="button" className={servicePeriod === period.id ? 'scenario-option selected' : 'scenario-option'} key={period.id} onClick={() => setServicePeriod(period.id)}><span><strong>{period.label}</strong></span>{servicePeriod === period.id && <Check size={16} />}</button>)}</div>
            </div></section>
          )}
          {section === 'Team & permissions' && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Service team</h2>
              <p>Invite teammates with a single-use link that expires in seven days.</p>
              <ul className="team-list">{team.map((member) => <li key={member.id}>{member.display_name} · {member.role}{!member.is_active ? ' · inactive' : ''}</li>)}</ul>
              <form className="team-invite-form" onSubmit={(event) => void inviteStaff(event)}>
                <label>Team email<input type="email" required maxLength={254} value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="teammate@restaurant.com" /></label>
                <label>Role<CustomSelect className="management-custom-select" value={inviteRole} onValueChange={setInviteRole} options={['manager','server','kitchen'].map((role) => ({ value: role, label: role[0].toUpperCase() + role.slice(1) }))} ariaLabel="Invitation role" /></label>
                <Button className="button-primary" type="submit">Create invite link</Button>
              </form>
              {inviteUrl && <div className="invite-link-box"><input aria-label="Staff invitation link" readOnly value={inviteUrl} /><Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(inviteUrl); toast.success('Invitation link copied') }}>Copy link</Button></div>}
            </div></section>
          )}
          {section === 'Notifications' && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Notifications</h2>
              <p>The bell lists help requests, late tickets, reservations, and the waitlist.</p>
              <Button variant="outline" onClick={() => { markAllNotificationsRead(); toast.success('Notifications marked read') }}>Mark all read</Button>
            </div></section>
          )}
          {section === 'Demo controls' && session?.restaurant.is_demo && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Demo scenarios</h2>
              <p>Switch the sample data to explore different service conditions.</p>
              <div className="scenario-options">{options.map((item) => <button type="button" className={scenario === item ? 'scenario-option selected' : 'scenario-option'} key={item} onClick={() => setScenario(item)}><span className={`scenario-dot ${item}`} /><span><strong>{item === 'standard' ? 'Standard service' : item === 'quiet' ? 'Quiet evening' : item === 'busy' ? 'Busy service' : 'Error state'}</strong><small>{item === 'standard' ? 'The default dinner shift sample' : item === 'quiet' ? 'A low-volume shift with more open tables' : item === 'busy' ? 'A high-volume service snapshot' : 'Show a simulated connection issue'}</small></span>{scenario === item && <Check size={16} />}</button>)}</div>
              <Button variant="outline" onClick={() => setScenario('standard')}>Return to standard demo view</Button>
            </div></section>
          )}
        </div>
      </div>
    </div>
  )
}
