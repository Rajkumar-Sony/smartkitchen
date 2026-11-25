import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Check, Download, Lightbulb, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { Button } from '../components/ui/button'
import { CustomSelect } from '../components/CustomSelect'
import { PageTitle, SectionHeading } from '../components/Primitives'
import { useRestaurant } from '../store/restaurant-store'
import { money } from '../lib/utils'

const revenueData = [
  { day: 'Mon', amount: 17800 },
  { day: 'Tue', amount: 22100 },
  { day: 'Wed', amount: 19400 },
  { day: 'Thu', amount: 26300 },
  { day: 'Fri', amount: 31800 },
  { day: 'Sat', amount: 38600 },
  { day: 'Sun', amount: 30200 },
]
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
  const [name, setName] = useState('')
  const [price, setPrice] = useState('240')
  const [group, setGroup] = useState('Mains')
  const visible = menu.filter((item) => category === 'All items' || item.category === category)
  return (
    <div className="page-content">
      <PageTitle eyebrow="Menu management" title="Menu management" description="Update items and availability for today’s service." action={<Button className="button-primary" onClick={() => setAdding((value) => !value)}>{adding ? 'Close' : 'Add menu item'}</Button>} />
      <div className="menu-summary">
        <div><span>Menu items</span><strong>{menu.length}</strong></div>
        <div><span>Available now</span><strong>{menu.filter((item) => item.available).length}</strong></div>
        <div><span>Unavailable</span><strong>{menu.filter((item) => !item.available).length}</strong></div>
        <div className="sync-state"><span><Check size={14} /> Synced to guest menu</span><small>Updated just now</small></div>
      </div>
      {adding && (
        <form className="menu-add-form" onSubmit={(event) => {
          event.preventDefault()
          const amount = Number(price)
          if (!name.trim() || amount <= 0) return
          addMenuItem({ name, price: amount, category: group })
          toast.success(`${name.trim()} added to the menu`)
          setName('')
          setAdding(false)
        }}>
          <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label>Price<input type="number" min={1} value={price} onChange={(event) => setPrice(event.target.value)} required /></label>
          <label>Category<CustomSelect className="management-custom-select" value={group} onValueChange={setGroup} options={['Small plates', 'Mains', 'Desserts', 'Drinks'].map((item) => ({ value: item, label: item }))} ariaLabel="Category" /></label>
          <Button className="button-primary" type="submit">Save item</Button>
        </form>
      )}
      <section className="panel menu-manager">
        <div className="panel-inner">
          <SectionHeading title="Menu items" meta="Changes appear on the guest menu" />
          <div className="tabs-row" role="group" aria-label="Filter menu by category">{menuTabs.map((item) => <button key={item} type="button" aria-pressed={category === item} className={`tab-button ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
          <div className="menu-table">
            <div className="menu-table-head"><span>Item</span><span>Category</span><span>Price</span><span>Availability</span></div>
            {visible.map((item) => (
              <div className="menu-table-row" key={item.id}>
                <div className="menu-item-cell"><span className={`food-thumb thumb-${item.id}`}>{item.name.slice(0, 1)}</span><div><strong>{item.name}</strong><small>{item.description}</small></div></div>
                <span className="menu-item-category"><span className="menu-cell-label">Category</span>{item.category}</span>
                <strong className="menu-item-price"><span className="menu-cell-label">Price</span>{money(item.price)}</strong>
                <button type="button" className={`availability-toggle ${item.available ? 'on' : ''}`} onClick={() => toggleMenu(item.id)} aria-label={`Toggle ${item.name} availability`}><i />{item.available ? 'Available' : 'Unavailable'}</button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

export function Insights() {
  const exportWeek = () => {
    const csv = ['day,amount', ...revenueData.map((row) => `${row.day},${row.amount}`)].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'morrow-house-week.csv'
    link.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="page-content">
      <PageTitle eyebrow="Business performance" title="This week’s service" description="Sales, order volume and guest feedback for the sample week." action={<><span className="sample-week">Sample week</span><Button variant="outline" onClick={exportWeek}><Download size={15} /> Export</Button></>} />
      <div className="metrics-grid insights-metrics">
        <div className="metric-card"><div className="metric-top"><span>Gross sales</span><TrendingUp size={16} /></div><strong className="metric-value">₹1,86,200</strong><div className="metric-foot"><span className="trend-up"><ArrowUpRight size={14} /> 8.4%</span><span>vs previous week</span></div></div>
        <div className="metric-card"><div className="metric-top"><span>Orders served</span><span className="metric-icon blue">◷</span></div><strong className="metric-value">428</strong><div className="metric-foot"><span className="trend-up"><ArrowUpRight size={14} /> 5.2%</span><span>vs previous week</span></div></div>
        <div className="metric-card"><div className="metric-top"><span>Average check</span><span className="metric-icon lavender">₹</span></div><strong className="metric-value">₹435</strong><div className="metric-foot"><span className="trend-down"><ArrowDownRight size={14} /> 1.3%</span><span>vs previous week</span></div></div>
        <div className="metric-card"><div className="metric-top"><span>Guest rating</span><span className="metric-icon sand">☆</span></div><strong className="metric-value">4.8 <small>/ 5</small></strong><div className="metric-foot"><span className="trend-up">↑ 0.2</span><span>from 186 reviews</span></div></div>
      </div>
      <div className="insights-grid">
        <section className="panel chart-panel"><div className="panel-inner">
          <SectionHeading title="Sales over time" meta="Sample data · daily" />
          <div className="chart-total"><strong>₹1,86,200</strong><span className="trend-up"><ArrowUpRight size={14} /> 8.4%</span><small>Gross sales this week</small></div>
          <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={revenueData} margin={{ top: 10, right: 5, left: -20, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e2e4e8" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#697078', fontSize: 12 }} dy={9} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#697078', fontSize: 11 }} tickFormatter={(value) => `₹${Number(value) / 1000}k`} /><Tooltip formatter={(value) => money(Number(value))} /><Bar dataKey="amount" fill="#9B314C" radius={[5, 5, 0, 0]} maxBarSize={38} /></BarChart></ResponsiveContainer></div>
        </div></section>
        <section className="panel insights-side"><div className="panel-inner">
          <SectionHeading title="Guest favorites" meta="Most ordered this week" />
          <div className="favorite-list">{[['Truffle mushroom pasta', '126 orders', 'pasta'], ['Charred paneer', '98 orders', 'paneer'], ['House salad', '74 orders', 'salad']].map(([label, orders, id], index) => <div className="favorite-row" key={label}><span className={`food-thumb thumb-${id}`}>{index + 1}</span><div><strong>{label}</strong><small>{orders}</small></div></div>)}</div>
          <div className="insight-tip"><Lightbulb size={16} /><div><strong>Peak service hour</strong><p>The busiest hour in this sample is 7 PM.</p></div></div>
        </div></section>
      </div>
    </div>
  )
}

export function Settings() {
  const { scenario, setScenario, reset, servicePeriod, setServicePeriod, markAllNotificationsRead } = useRestaurant()
  const [section, setSection] = useState<(typeof settingsTabs)[number]>('General')
  const [restaurant, setRestaurant] = useState('Morrow House')
  const [location, setLocation] = useState('Indiranagar, Bengaluru')
  const options = ['standard', 'quiet', 'busy', 'error'] as const
  return (
    <div className="page-content">
      <PageTitle eyebrow="Preferences" title="Settings" description="Manage your restaurant setup and demo experience." />
      <div className="settings-layout">
        <aside className="settings-nav" role="group" aria-label="Settings sections">
          {settingsTabs.map((item) => <button type="button" aria-pressed={section === item} className={section === item ? 'selected' : ''} key={item} onClick={() => setSection(item)}>{item}</button>)}
        </aside>
        <div className="settings-main">
          {section === 'General' && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Restaurant details</h2>
              <p>These details stay on this device.</p>
              <div className="setting-field"><label htmlFor="restaurant-name">Restaurant name</label><input id="restaurant-name" value={restaurant} onChange={(event) => setRestaurant(event.target.value)} /></div>
              <div className="setting-field"><label htmlFor="restaurant-location">Location</label><input id="restaurant-location" value={location} onChange={(event) => setLocation(event.target.value)} /></div>
              <Button className="button-primary" onClick={() => toast.success('Restaurant details saved on this device')}>Save changes</Button>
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
              <p>The people assigned to tables in this demo.</p>
              <ul className="team-list">{['Asha · Floor', 'Marco · Floor', 'Sam · Floor'].map((person) => <li key={person}>{person}</li>)}</ul>
            </div></section>
          )}
          {section === 'Notifications' && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Notifications</h2>
              <p>The bell lists help requests, late tickets, reservations, and the waitlist.</p>
              <Button variant="outline" onClick={() => { markAllNotificationsRead(); toast.success('Notifications marked read') }}>Mark all read</Button>
            </div></section>
          )}
          {section === 'Demo controls' && (
            <section className="panel settings-card"><div className="panel-inner">
              <h2>Demo scenarios</h2>
              <p>Switch the sample data to explore different service conditions.</p>
              <div className="scenario-options">{options.map((item) => <button type="button" className={scenario === item ? 'scenario-option selected' : 'scenario-option'} key={item} onClick={() => setScenario(item)}><span className={`scenario-dot ${item}`} /><span><strong>{item === 'standard' ? 'Standard service' : item === 'quiet' ? 'Quiet evening' : item === 'busy' ? 'Busy service' : 'Error state'}</strong><small>{item === 'standard' ? 'The default dinner shift sample' : item === 'quiet' ? 'A low-volume shift with more open tables' : item === 'busy' ? 'A high-volume service snapshot' : 'Show a simulated connection issue'}</small></span>{scenario === item && <Check size={16} />}</button>)}</div>
              <Button variant="outline" onClick={reset}>Reset demo to default</Button>
            </div></section>
          )}
        </div>
      </div>
    </div>
  )
}
