import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import * as Dialog from '@radix-ui/react-dialog'
import { DropdownMenu } from 'radix-ui'
import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleHelp, Clock3, CreditCard, Minus, Plus, QrCode, ShoppingBag, Sparkles, Wifi } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { MenuPhoto } from '../components/Skeletons'
import { Checkbox } from '../components/Checkbox'
import { Button } from '../components/ui/button'
import { money } from '../lib/utils'
import { lineBalance, tableBalance, useRestaurant } from '../store/restaurant-store'
import { initialTables, menuItems } from '../data/demo'
import type { PaymentAllocation, PaymentMethod } from '../types'

const guestWifiSsid = 'Morrow House'
const guestWifiPassword = 'morrow-guest'
const escapeWifiField = (value: string) => value.replace(/[\\;,:]/g, (character) => `\\${character}`)
const guestWifiQrValue = `WIFI:T:WPA;S:${escapeWifiField(guestWifiSsid)};P:${escapeWifiField(guestWifiPassword)};;`

export function Guest() {
  const { orders, addOrder, requestHelp, setLocale, locale, recordDemoPayment } = useRestaurant()
  const navigate = useNavigate()
  const { tableId = '' } = useParams()
  const [menu, setMenu] = useState(menuItems)
  const tables = initialTables
  const [cart, setCart] = useState<Record<string, number>>({})
  const [feedback, setFeedback] = useState<'order' | 'help' | 'paid' | null>(null)
  const [showCart, setShowCart] = useState(false)
  const [help, setHelp] = useState(false)
  const [checkout, setCheckout] = useState(false)
  const [payMode, setPayMode] = useState<'full' | 'equal' | 'items'>('full')
  const [people, setPeople] = useState(2)
  const [selectedLines, setSelectedLines] = useState<string[]>([])
  const [method, setMethod] = useState<PaymentMethod>('upi')
  const [tipPercent, setTipPercent] = useState(0)
  const [paymentError, setPaymentError] = useState(false)
  const [wifi, setWifi] = useState(false)
  useEffect(() => {
    let active = true
    void fetch(`/api/demo/table/${encodeURIComponent(tableId)}`, { credentials: 'same-origin' })
      .then(async (response) => response.ok ? response.json() : null)
      .then((result: { orders?: typeof orders; menu?: typeof menu } | null) => {
        if (!active || !result) return
        if (result.orders) useRestaurant.setState((state) => ({ orders: [...state.orders.filter((order) => order.tableId !== tableId), ...result.orders!] }))
        if (result.menu) setMenu(result.menu.map((item) => ({ ...menuItems.find((demoItem) => demoItem.id === item.id), ...item })))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [tableId])
  const table = tables.find((item) => item.id === tableId)
  const tableOrders = orders.filter((order) => order.tableId === tableId && order.status !== 'cancelled')
  const total = useMemo(() => menu.reduce((sum, item) => sum + (cart[item.id] || 0) * item.price, 0), [cart, menu])
  const count = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0)
  const due = tableBalance(orders, tableId)
  const names = locale === 'hi'
  const update = (id: string, delta: number) => setCart((state) => ({ ...state, [id]: Math.max(0, (state[id] || 0) + delta) }))
  const submit = () => {
    const items = menu.filter((item) => cart[item.id]).map((item) => ({ name: item.name, qty: cart[item.id], price: item.price }))
    if (items.length) { addOrder(tableId, items, { source: 'qr', fulfillment: 'dineIn', publicDemo: true }); setCart({}); setFeedback('order'); setShowCart(false) }
  }
  const selections: PaymentAllocation[] = selectedLines.map((key) => {
    const [orderId, itemIndex] = key.split(':')
    const order = tableOrders.find((candidate) => candidate.id === orderId)
    return { orderId, itemIndex: Number(itemIndex), amount: order ? lineBalance(order, Number(itemIndex)) : 0 }
  }).filter((allocation) => allocation.amount > 0)
  const amount = payMode === 'items' ? selections.reduce((sum, allocation) => sum + allocation.amount, 0) : payMode === 'equal' ? Math.ceil(due / people) : due
  const tip = Math.round(amount * tipPercent / 100)
  const pay = (outcome: 'approved' | 'declined') => {
    recordDemoPayment({ tableId, amount, tip, method, outcome, allocations: payMode === 'items' ? selections : undefined, publicDemo: true })
    if (outcome === 'approved') { setPaymentError(false); setFeedback('paid'); setCheckout(false) }
    else setPaymentError(true)
  }

  if (!table) return <div className="guest-page guest-missing"><h1>That table isn’t on the floor</h1><p>Check the QR code and try again.</p><Button className="button-primary" onClick={() => navigate('/')}>Back to the restaurant</Button></div>

  const scrollToMenu = () => document.getElementById('guest-menu')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })

  return <div className="guest-page">
    <div className="guest-top"><button className="guest-back" onClick={() => navigate('/')} aria-label="Back to restaurant"><ArrowLeft size={17}/></button><div className="guest-brand-mark">M</div><div className="guest-brand-copy"><strong>Morrow House</strong><span>Indiranagar · Bengaluru</span></div><DropdownMenu.Root><DropdownMenu.Trigger asChild><button className="language-switch" lang={names ? 'hi' : 'en'} aria-label={`Language: ${names ? 'Hindi' : 'English'}`}><span>{names ? 'हिन्दी' : 'EN'}</span><ChevronDown size={16} aria-hidden="true"/></button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content className="custom-menu-content language-menu" align="end" sideOffset={6} collisionPadding={12}><DropdownMenu.RadioGroup value={locale} onValueChange={(value) => setLocale(value === 'hi' ? 'hi' : 'en')}><DropdownMenu.RadioItem className="custom-menu-item language-menu-item" value="en"><span>English</span><DropdownMenu.ItemIndicator className="custom-select-indicator"><Check size={16} aria-hidden="true"/></DropdownMenu.ItemIndicator></DropdownMenu.RadioItem><DropdownMenu.RadioItem className="custom-menu-item language-menu-item" value="hi"><span lang="hi">हिन्दी</span><DropdownMenu.ItemIndicator className="custom-select-indicator"><Check size={16} aria-hidden="true"/></DropdownMenu.ItemIndicator></DropdownMenu.RadioItem></DropdownMenu.RadioGroup></DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div>
    <div className="guest-context"><span>Table {tableId.slice(1)}</span><i/> <span>Dine in</span><span className="guest-open"><i/> Open</span></div>
    <section className="guest-hero"><span className="guest-welcome" lang={names ? 'hi' : 'en'}>{names ? 'आपका स्वागत है' : 'A little something good'}</span><h1 lang={names ? 'hi' : 'en'}>{names ? 'आज क्या अच्छा लगेगा?' : 'Good food, made for sharing.'}</h1><p lang={names ? 'hi' : 'en'}>{names ? 'ताज़ा तैयार, प्यार से परोसा गया।' : 'Take your time. Everything is made fresh, just for you.'}</p><div className="guest-info-row"><span><Clock3 size={14}/> 15–20 min</span><span><Wifi size={14}/> Guest Wi-Fi</span><span><Sparkles size={14}/> Earn rewards</span></div></section>
    {feedback && <div className="order-success"><span><Check size={16}/></span><div><strong>{feedback === 'order' ? 'Order sent to the kitchen' : feedback === 'paid' ? 'Payment recorded · demo' : 'Your server has been notified'}</strong><small>{feedback === 'order' ? 'Your server will be with you shortly.' : feedback === 'paid' ? 'Your remaining table balance has updated.' : 'A team member will be with you shortly.'}</small></div><button onClick={() => setFeedback(null)}>Dismiss</button></div>}
    <div className="guest-category-head"><div><span className="eyebrow">A guest favorite</span><h2>Made with a little extra care</h2></div><button className="guest-arrow" type="button" aria-label="Explore menu" onClick={scrollToMenu}>→</button></div><article className="featured-dish"><div className="featured-image"><MenuPhoto src="/images/truffle-mushroom-pasta.png" alt="Truffle mushroom pasta with herbs and parmesan"/><span className="featured-tag">Bestseller</span></div><div className="featured-copy"><div><strong>Truffle mushroom pasta</strong><p>Wild mushrooms · parmesan cream · fresh herbs</p></div><div className="featured-price-row"><b>{money(420)}</b>{cart.pasta ? <div className="guest-line-stepper"><button type="button" onClick={() => update('pasta', -1)} aria-label="Remove one pasta"><Minus size={14}/></button><b>{cart.pasta}</b><button type="button" onClick={() => update('pasta', 1)} aria-label="Add one pasta"><Plus size={14}/></button></div> : <button className="add-circle" type="button" onClick={() => update('pasta', 1)} aria-label="Add pasta"><Plus size={17}/></button>}</div></div></article>
    <div className="menu-section-head" id="guest-menu"><div><h2>Explore the menu</h2><span>Good things, made fresh</span></div><button type="button" onClick={scrollToMenu}>View all <ArrowRight size={13}/></button></div><div className="guest-menu-list">{menu.filter((item) => item.available && item.id !== 'pasta').map((item) => <div className="guest-menu-item" key={item.id}>{item.photoUrl && <img className="guest-item-photo" src={item.photoUrl} alt={item.name} />}<div><strong>{item.name}</strong>{item.tag && <span className="menu-tag">{item.tag}</span>}<p>{item.description}</p>{(item.dietaryTags?.length || item.allergens?.length) ? <small className="menu-dietary-details">{item.dietaryTags?.join(' · ')}{item.dietaryTags?.length && item.allergens?.length ? ' · ' : ''}{item.allergens?.length ? `Contains: ${item.allergens.join(', ')}` : ''}</small> : null}<b>{money(item.price)}</b></div>{cart[item.id] ? <div className="guest-line-stepper"><button type="button" onClick={() => update(item.id, -1)} aria-label={`Remove one ${item.name}`}><Minus size={14}/></button><b>{cart[item.id]}</b><button type="button" onClick={() => update(item.id, 1)} aria-label={`Add one ${item.name}`}><Plus size={14}/></button></div> : <button className="add-circle" type="button" onClick={() => update(item.id, 1)} aria-label={`Add ${item.name}`}><Plus size={17}/></button>}</div>)}</div>
    <div className="guest-service-cards"><button type="button" onClick={() => setHelp(true)}><span className="service-guest-icon"><CircleHelp size={17}/></span><span><strong>Need a hand?</strong><small>Call your server with one tap</small></span><ArrowRight size={15}/></button><button type="button" onClick={() => setWifi(true)}><span className="service-guest-icon wifi"><Wifi size={17}/></span><span><strong>Stay connected</strong><small>Get the guest Wi-Fi password</small></span><ArrowRight size={15}/></button></div>
    {tableOrders.length > 0 && <section className="guest-bill-card"><div><span className="eyebrow">Your table check</span><strong>{money(due)} <small>remaining</small></strong><p>{tableOrders.length} order{tableOrders.length === 1 ? '' : 's'} · split or pay at the table</p></div><Button className="button-primary" disabled={due <= 0} onClick={() => { setPaymentError(false); setCheckout(true) }}>{due <= 0 ? 'Paid' : 'Review & pay'} <ArrowRight size={16}/></Button></section>}
    <footer className="guest-footer"><span>Good food. Good company. · Powered by smartkitchen</span><b>Morrow House</b></footer>
    {count > 0 && <div className="guest-cart-bar"><button className="cart-count" onClick={() => setShowCart(true)}><ShoppingBag size={17}/><span>{count}</span></button><button className="cart-label" onClick={() => setShowCart(true)}>View your order <small>{count} {count === 1 ? 'item' : 'items'}</small></button><button className="cart-total" onClick={() => setShowCart(true)}>{money(total)} <ArrowRight size={14}/></button></div>}
    {wifi && <Dialog.Root open={wifi} onOpenChange={setWifi}><Dialog.Portal><Dialog.Overlay className="guest-modal-backdrop"/><Dialog.Content className="guest-modal guest-wifi-modal"><span className="service-guest-icon wifi"><Wifi size={20}/></span><Dialog.Title className="guest-dialog-title">Guest Wi-Fi</Dialog.Title><Dialog.Description className="guest-dialog-description">Network <strong>{guestWifiSsid}</strong>. Password <strong>{guestWifiPassword}</strong>.</Dialog.Description><div className="guest-wifi-qr"><QRCodeSVG value={guestWifiQrValue} size={192} level="M" marginSize={4} bgColor="#FFFFFF" fgColor="#242329" title="QR code to connect to Morrow House Wi-Fi" role="img" aria-label="Scan to connect to the Morrow House Wi-Fi network"/><span>Scan with your camera to connect</span></div><Button className="button-primary" onClick={() => { navigator.clipboard?.writeText(guestWifiPassword).catch(() => undefined); setWifi(false) }}>Copy password</Button><Dialog.Close className="guest-dialog-close">Close</Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root>}
    {help && <Dialog.Root open={help} onOpenChange={setHelp}><Dialog.Portal><Dialog.Overlay className="guest-modal-backdrop"/><Dialog.Content className="guest-modal"><span className="service-guest-icon"><CircleHelp size={20}/></span><Dialog.Title className="guest-dialog-title">Would you like a hand?</Dialog.Title><Dialog.Description className="guest-dialog-description">Your server will be notified and come by shortly.</Dialog.Description><Button className="button-primary" onClick={() => { requestHelp(tableId, true); setHelp(false); setFeedback('help') }}>Request assistance</Button><Dialog.Close className="guest-dialog-close">Maybe later</Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root>}
    {showCart && <Dialog.Root open={showCart} onOpenChange={setShowCart}><Dialog.Portal><Dialog.Overlay className="guest-modal-backdrop"/><Dialog.Content className="guest-modal cart-modal"><div className="cart-modal-head"><div><span className="eyebrow">TABLE {tableId.slice(1)}</span><Dialog.Title className="guest-dialog-title">Your order</Dialog.Title></div><Dialog.Close className="cart-close-button">×</Dialog.Close></div><Dialog.Description className="guest-dialog-description sr-only">Review items before sending them to the kitchen.</Dialog.Description>{menu.filter((item) => cart[item.id]).map((item) => <div className="cart-line" key={item.id}><div><strong>{item.name}</strong><small>{money(item.price)} each</small></div><div className="stepper"><button onClick={() => update(item.id, -1)} aria-label={`Remove one ${item.name}`}><Minus size={13}/></button><b>{cart[item.id]}</b><button onClick={() => update(item.id, 1)} aria-label={`Add one ${item.name}`}><Plus size={13}/></button></div></div>)}<div className="cart-subtotal"><span>Subtotal</span><b>{money(total)}</b></div><Button className="button-primary guest-submit" onClick={submit}>Send to kitchen <ArrowRight size={15}/></Button><small className="cart-disclaimer">Payment happens at your table when you’re ready.</small></Dialog.Content></Dialog.Portal></Dialog.Root>}
    {checkout && <Dialog.Root open={checkout} onOpenChange={setCheckout}><Dialog.Portal><Dialog.Overlay className="guest-modal-backdrop"/><Dialog.Content className="guest-modal guest-checkout-modal"><div className="cart-modal-head"><div><span className="eyebrow">TABLE {tableId.slice(1)} · DEMO PAYMENT</span><Dialog.Title className="guest-dialog-title">Settle your check</Dialog.Title></div><Dialog.Close className="cart-close-button">×</Dialog.Close></div><Dialog.Description className="guest-dialog-description">Choose how you would like to split the remaining {money(due)}.</Dialog.Description><div className="guest-split-options">{(['full', 'equal', 'items'] as const).map((mode) => <button className={payMode === mode ? 'selected' : ''} key={mode} onClick={() => setPayMode(mode)}>{mode === 'full' ? 'Pay full bill' : mode === 'equal' ? 'Split equally' : 'Choose items'}</button>)}</div>{payMode === 'equal' && <div className="guest-people-control"><span>People sharing</span><div><button onClick={() => setPeople(Math.max(2, people - 1))} aria-label="Fewer people"><Minus size={15}/></button><b>{people}</b><button onClick={() => setPeople(Math.min(6, people + 1))} aria-label="More people"><Plus size={15}/></button></div></div>}{payMode === 'items' && <div className="guest-select-lines">{tableOrders.flatMap((order) => order.items.map((item, index) => ({ order, item, index }))).filter(({ order, index }) => lineBalance(order, index) > 0).map(({ order, item, index }) => { const key = `${order.id}:${index}`; return <label key={key}><Checkbox checked={selectedLines.includes(key)} onChange={(event) => setSelectedLines((current) => event.target.checked ? [...current, key] : current.filter((value) => value !== key))}/><span>{item.qty} × {item.name}</span><b>{money(lineBalance(order, index))}</b></label>})}</div>}<div className="guest-tip-row"><span>Add a tip</span>{[0, 5, 10].map((percent) => <button key={percent} className={tipPercent === percent ? 'selected' : ''} onClick={() => setTipPercent(percent)}>{percent === 0 ? 'No tip' : `${percent}%`}</button>)}</div><div className="guest-pay-total"><span>{payMode === 'equal' ? `Your share · ${people} ways` : 'Amount due'}</span><strong>{money(amount + tip)}</strong></div><div className="guest-methods"><button className={method === 'upi' ? 'selected' : ''} onClick={() => setMethod('upi')}><QrCode size={17}/> UPI</button><button className={method === 'card' ? 'selected' : ''} onClick={() => setMethod('card')}><CreditCard size={17}/> Card</button><button className={method === 'cash' ? 'selected' : ''} onClick={() => setMethod('cash')}><ShoppingBag size={17}/> Cash</button></div><div className="guest-demo-note">Demo only · No real payment is collected.</div>{paymentError && <p className="guest-payment-error" role="alert">Payment declined. Your check is unchanged. Please retry.</p>}<Button className="button-primary guest-submit" disabled={amount <= 0} onClick={() => pay('approved')}>{method === 'cash' ? 'Simulate cash settlement' : 'Simulate payment'} · {money(amount + tip)}</Button><button className="guest-decline-demo" onClick={() => pay('declined')}>Simulate decline</button></Dialog.Content></Dialog.Portal></Dialog.Root>}
  </div>
}
