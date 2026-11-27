import { useEffect, useMemo, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowLeft, ArrowRight, Check, ChefHat, Coffee, CreditCard, Minus, Plus, QrCode, Search, ShoppingBag, Soup, Utensils, X } from 'lucide-react'
import { MenuPhoto } from '../components/Skeletons'
import { Checkbox } from '../components/Checkbox'
import { CustomSelect } from '../components/CustomSelect'
import { Button } from '../components/ui/button'
import { quoteCheck } from '../lib/check'
import { money, tableNumber } from '../lib/utils'
import { useRestaurant } from '../store/restaurant-store'
import { initialTables, menuItems } from '../data/demo'
import type { MenuItem, PaymentMethod } from '../types'

type CartLine = { key: string; item: MenuItem; qty: number; modifiers: string[] }
const categories = ['Popular', 'Mains', 'Small plates', 'Desserts', 'Drinks']
const checkoutSteps = ['Items', 'Service', 'Review', 'Checkout']

export function Kiosk() {
  const { addOrder, recordDemoPayment } = useRestaurant()
  const [menu, setMenu] = useState(menuItems)
  const [demoMenuReady, setDemoMenuReady] = useState(false)
  const tables = initialTables
  const [category, setCategory] = useState('Popular')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<Record<string, CartLine>>({})
  const [checkoutStep, setCheckoutStep] = useState(0)
  const checkoutStepHeading = useRef<HTMLHeadingElement>(null)
  const previousCheckoutStep = useRef(checkoutStep)
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null)
  const [selectedModifiers, setSelectedModifiers] = useState<string[]>([])
  const [stage, setStage] = useState<'menu' | 'confirmed'>('menu')
  const [fulfillment, setFulfillment] = useState<'dineIn' | 'takeaway'>('dineIn')
  const [tableId, setTableId] = useState('T08')
  const [method, setMethod] = useState<PaymentMethod>('upi')
  const [tipPercent, setTipPercent] = useState(0)
  const [coupon, setCoupon] = useState('')
  const [couponApplied, setCouponApplied] = useState(false)
  const [couponMessage, setCouponMessage] = useState('')
  const [pendingOrderId, setPendingOrderId] = useState('')
  const [paymentError, setPaymentError] = useState(false)
  const [confirmedOrderId, setConfirmedOrderId] = useState('')
  useEffect(() => {
    let active = true
    void fetch('/api/demo/table/T08', { credentials: 'same-origin' })
      .then(async (response) => response.ok ? response.json() : null)
      .then((result: { menu?: typeof menu } | null) => {
        if (!active) return
        if (result?.menu) setMenu(result.menu.map((item) => ({ ...menuItems.find((demoItem) => demoItem.id === item.id), ...item })))
        setDemoMenuReady(true)
      })
      .catch(() => { if (active) setDemoMenuReady(true) })
    return () => { active = false }
  }, [])
  const available = menu.filter((item) => item.available)
  const products = useMemo(() => available.filter((item) => {
    const popularItems = available.filter((candidate) => candidate.tag === 'Popular' || candidate.tag === 'Bestseller')
    const inCategory = category === 'Popular' ? (popularItems.length ? popularItems.includes(item) : true) : item.category === category
    return inCategory && (!query || item.name.toLowerCase().includes(query.toLowerCase()))
  }), [available, category, query])
  const lines = Object.values(cart)
  const subtotal = lines.reduce((sum, line) => sum + line.item.price * line.qty, 0)
  const discount = couponApplied ? Math.min(100, Math.round(subtotal * 0.1)) : 0
  const food = Math.max(0, subtotal - discount)
  const quote = quoteCheck(food)
  const tip = Math.round(quote.total * tipPercent / 100)
  const due = quote.total + tip
  const count = lines.reduce((sum, line) => sum + line.qty, 0)

  useEffect(() => {
    if (previousCheckoutStep.current === checkoutStep) return
    previousCheckoutStep.current = checkoutStep
    const heading = checkoutStepHeading.current
    if (!heading) return
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' })
  }, [checkoutStep])

  if (!demoMenuReady) return <main className="kiosk-page"><div className="auth-loading" role="status">Loading the demo menu…</div></main>

  const add = (item: MenuItem, modifiers: string[] = []) => {
    if (!item.available) return
    setCheckoutStep(0)
    const sorted = [...modifiers].sort()
    const key = `${item.id}-${sorted.join('-') || 'classic'}`
    setCart((state) => ({ ...state, [key]: { key, item, modifiers: sorted, qty: (state[key]?.qty ?? 0) + 1 } }))
  }
  const updateQty = (key: string, delta: number) => setCart((state) => {
    const line = state[key]
    if (!line) return state
    const nextQty = line.qty + delta
    if (nextQty <= 0) { const next = { ...state }; delete next[key]; return next }
    return { ...state, [key]: { ...line, qty: nextQty } }
  })
  const openDetails = (item: MenuItem) => { setDetailItem(item); setSelectedModifiers([]) }
  const applyCoupon = () => {
    if (coupon.trim().toUpperCase() === 'MORROW10') { setCouponApplied(true); setCouponMessage('10% off applied · demo offer') }
    else { setCouponApplied(false); setCouponMessage('Try MORROW10 for a demo offer') }
  }
  const startOrder = () => addOrder(fulfillment === 'dineIn' ? tableId : 'TAKEAWAY', lines.map((line) => ({ name: line.item.name, qty: line.qty, price: line.item.price, modifiers: line.modifiers })), { source: 'kiosk', fulfillment, discountAmount: discount, status: method === 'cash' ? 'new' : 'awaitingPayment', publicDemo: true })
  const completePayment = (outcome: 'approved' | 'declined') => {
    let orderId = pendingOrderId
    if (!orderId) {
      orderId = startOrder()
      if (method !== 'cash') setPendingOrderId(orderId)
    }
    if (method === 'cash') {
      setConfirmedOrderId(orderId)
      setStage('confirmed')
      return
    }
    recordDemoPayment({ tableId: fulfillment === 'dineIn' ? tableId : 'TAKEAWAY', orderId, amount: food, tip, method, outcome, publicDemo: true })
    if (outcome === 'approved') {
      setConfirmedOrderId(orderId)
      setPaymentError(false)
      setStage('confirmed')
    } else setPaymentError(true)
  }
  const resetKiosk = () => {
    setCart({}); setStage('menu'); setPendingOrderId(''); setConfirmedOrderId(''); setPaymentError(false)
    setCoupon(''); setCouponApplied(false); setCouponMessage(''); setTipPercent(0); setCheckoutStep(0)
  }

  return <main className="kiosk-page">
    <header className="kiosk-header">
      <div className="kiosk-brand"><span className="kiosk-brand-mark"><Utensils size={21}/></span><span><strong>smartkitchen</strong><small>GOOD FOOD, MADE FRESH</small></span></div>
      <div className="kiosk-progress" aria-label={`Step ${stage === 'menu' ? 1 : 2} of 2`}><span className={stage === 'menu' ? 'current' : 'done'}>1 <b>Choose</b></span><i/><span className={stage === 'confirmed' ? 'current' : ''}>2 <b>Collect</b></span></div>
      <div className="kiosk-demo-pill"><span/> DEMO · NO CHARGE</div>
    </header>

    <div className="kiosk-body">
    {stage === 'confirmed' ? <section className="kiosk-confirmation">
      <div className="kiosk-confirm-icon"><Check size={42}/></div><span className="kiosk-eyebrow">ORDER CONFIRMED</span><h1>You’re all set.</h1><p>{method === 'cash' ? 'Your order is with the kitchen. Pay at the counter when you collect.' : 'Your order is paid and the kitchen is getting started.'}</p>
      <div className="kiosk-order-number"><small>ORDER NUMBER</small><strong>{confirmedOrderId.replace('ORD-', '#')}</strong><span>{fulfillment === 'takeaway' ? 'Pickup at the counter' : `Dine in · Table ${tableId.slice(1)}`}</span></div>
      <Button className="kiosk-primary" onClick={resetKiosk}>Start a new order <ArrowRight size={18}/></Button>
    </section> : <>
      <div className="kiosk-heading-row">
        <div><span className="kiosk-eyebrow">MADE FOR YOU</span><h1>Order your favorites</h1></div>
        <label className="kiosk-search"><Search size={19}/><input aria-label="Search menu" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the menu"/></label>
      </div>

      {stage === 'menu' && <div className="kiosk-workspace">
        <section className="kiosk-catalog">
          <div className="kiosk-categories" role="tablist" aria-label="Menu categories">{categories.map((name) => <button key={name} role="tab" aria-selected={category === name} className={category === name ? 'active' : ''} onClick={() => setCategory(name)}>{name}</button>)}</div>
          <div className="kiosk-products">{products.map((item) => <article className="kiosk-product" key={item.id}>
            <button className={`kiosk-product-art food-${item.id}`} onClick={() => openDetails(item)} aria-label={`Customize ${item.name}`}>
              {item.photoUrl ? <img src={item.photoUrl} alt={item.name} /> : item.id === 'pasta' ? <MenuPhoto src="/images/truffle-mushroom-pasta.png" alt="Truffle mushroom pasta" /> : <FoodIcon category={item.category}/>}
              {item.tag && <span className="kiosk-product-tag">{item.tag}</span>}
            </button>
            <div className="kiosk-product-copy"><strong>{item.name}</strong><p>{item.description}</p><small>{item.portion ?? 'Made fresh to order'}{item.dietaryTags?.length ? ` · ${item.dietaryTags.join(' · ')}` : ''}{item.allergens?.length ? ` · Contains: ${item.allergens.join(', ')}` : ''}</small><div><b>{money(item.price)}</b><button className="kiosk-customize" onClick={() => openDetails(item)}>Customize</button></div></div>
            <button className="kiosk-add" onClick={() => add(item)} aria-label={`Add ${item.name} to order`}><Plus size={23}/></button>
          </article>)}{products.length === 0 && <div className="kiosk-empty-search">No available menu items found.</div>}</div>
        </section>
        <aside className="kiosk-order-panel" aria-label="Current order and checkout">
          <div className="kiosk-order-panel-head">
            <div><span className="kiosk-eyebrow">CURRENT ORDER</span><h2>Your picks <span>{count}</span></h2></div>
            <span className="kiosk-order-bag"><ShoppingBag size={20}/></span>
          </div>
          <nav className="kiosk-checkout-progress" aria-label={`Checkout step ${checkoutStep + 1} of ${checkoutSteps.length}`}>
            {checkoutSteps.map((label, index) => (
              <button
                type="button"
                key={label}
                className={checkoutStep === index ? 'current' : checkoutStep > index ? 'complete' : ''}
                aria-current={checkoutStep === index ? 'step' : undefined}
                aria-label={`Step ${index + 1}: ${label}`}
                disabled={index > checkoutStep || (!count && index > 0)}
                onClick={() => setCheckoutStep(index)}
              >
                <span>{checkoutStep > index ? <Check size={15} aria-hidden="true"/> : index + 1}</span>
                <strong>{label}</strong>
              </button>
            ))}
          </nav>

          {checkoutStep === 0 && <div className="kiosk-checkout-page">
            <h3 className="kiosk-checkout-page-title" ref={checkoutStepHeading} tabIndex={-1}>Review your items</h3>
            <div className="kiosk-cart-lines" role="region" aria-label="Items in your order" tabIndex={0}>
              {lines.length ? lines.map((line) => <div className="kiosk-cart-line" key={line.key}>
                <div className="kiosk-cart-product"><span className={`kiosk-cart-thumb food-${line.item.id}`}>{line.item.id === 'pasta' ? <MenuPhoto src="/images/truffle-mushroom-pasta.png" alt="" /> : <FoodIcon category={line.item.category}/>}</span><span><strong>{line.item.name}</strong>{line.modifiers.length > 0 && <small>{line.modifiers.join(' · ')}</small>}<b>{money(line.item.price * line.qty)}</b></span></div>
                <div className="kiosk-stepper"><button onClick={() => updateQty(line.key,-1)} aria-label={`Remove one ${line.item.name}`}><Minus size={17}/></button><strong>{line.qty}</strong><button onClick={() => updateQty(line.key,1)} aria-label={`Add one ${line.item.name}`}><Plus size={17}/></button></div>
              </div>) : <div className="kiosk-cart-empty"><span className="kiosk-cart-empty-icon"><ShoppingBag size={23}/></span><strong>Tap a favorite to start</strong><small>Your order will appear here.</small></div>}
            </div>
          </div>}

          {checkoutStep === 1 && <div className="kiosk-checkout-page">
            <h3 className="kiosk-checkout-page-title" ref={checkoutStepHeading} tabIndex={-1}>How would you like it?</h3>
            <div className="kiosk-fulfill">
              <div className="choice-stack" role="radiogroup" aria-label="How would you like it?">
                <label className="choice-card">
                  <input type="radio" name="kiosk-fulfillment" checked={fulfillment === 'dineIn'} onChange={() => setFulfillment('dineIn')} />
                  <Utensils size={18} /><span><strong>Dine in</strong><small>Enjoy your order at Morrow House</small></span>
                </label>
                <label className="choice-card">
                  <input type="radio" name="kiosk-fulfillment" checked={fulfillment === 'takeaway'} onChange={() => setFulfillment('takeaway')} />
                  <ShoppingBag size={18} /><span><strong>Takeaway</strong><small>Pack it up to go</small></span>
                </label>
              </div>
              {fulfillment === 'dineIn' && <label className="kiosk-table-picker">Your table<CustomSelect className="kiosk-custom-select" value={tableId} onValueChange={setTableId} options={tables.map((table) => ({ value: table.id, label: `Table ${tableNumber(table.id)} · ${table.seats} seats` }))} ariaLabel="Your table" /></label>}
            </div>
          </div>}

          {checkoutStep === 3 && <div className="kiosk-checkout-page">
            <h3 className="kiosk-checkout-page-title" ref={checkoutStepHeading} tabIndex={-1}>Checkout</h3>
            <div className="kiosk-pay-head"><h2>Choose payment method</h2><span>DEMO · NO CHARGE</span></div>
            <div className="choice-stack pay-stack" role="radiogroup" aria-label="Choose payment method">
              <label className="choice-card"><input type="radio" name="kiosk-method" checked={method === 'upi'} onChange={() => setMethod('upi')} /><QrCode size={18} /><span><strong>UPI</strong></span></label>
              <label className="choice-card"><input type="radio" name="kiosk-method" checked={method === 'card'} onChange={() => setMethod('card')} /><CreditCard size={18} /><span><strong>Card</strong></span></label>
              <label className="choice-card"><input type="radio" name="kiosk-method" checked={method === 'cash'} onChange={() => setMethod('cash')} /><ShoppingBag size={18} /><span><strong>Cash</strong></span></label>
            </div>
            <div className="kiosk-tip-options">{[0, 5, 10, 15].map((percent) => <button type="button" key={percent} className={tipPercent === percent ? 'selected' : ''} onClick={() => setTipPercent(percent)}>{percent === 0 ? 'No tip' : `${percent}%`}</button>)}</div>
            <div className="kiosk-coupon"><label htmlFor="kiosk-coupon">Offer code</label><div><input id="kiosk-coupon" value={coupon} onChange={(event) => setCoupon(event.target.value)} placeholder="MORROW10" /><button type="button" onClick={applyCoupon}>{couponApplied ? 'Applied' : 'Apply'}</button></div>{couponMessage && <small>{couponMessage}</small>}</div>
            <div className="kiosk-payment-due" aria-label={`Amount due ${money(due)}`}><span>Amount due</span><strong>{money(due)}</strong></div>
            {paymentError && <div className="kiosk-payment-error" role="alert"><strong>Payment didn’t go through</strong><span>Your order is saved. Try again.</span></div>}
          </div>}

          {checkoutStep === 2 && <div className="kiosk-checkout-page kiosk-review-page">
            <h3 className="kiosk-checkout-page-title" ref={checkoutStepHeading} tabIndex={-1}>Review your order</h3>
            <div className="kiosk-review-lines">
              {lines.slice(0, 3).map((line) => <div key={line.key}><span>{line.qty} × {line.item.name}</span><strong>{money(line.item.price * line.qty)}</strong></div>)}
              {lines.length > 3 && <span className="kiosk-review-more">And {lines.length - 3} more item{lines.length - 3 === 1 ? '' : 's'}</span>}
              <button type="button" onClick={() => setCheckoutStep(0)}>Edit items</button>
            </div>
            <div className="kiosk-review-totals">
              <div className="kiosk-total-line"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
              {discount > 0 && <div className="kiosk-total-line discount"><span>Offer</span><strong>−{money(discount)}</strong></div>}
              <div className="kiosk-total-line"><span>Service charge (10%)</span><strong>{money(quote.service)}</strong></div>
              <div className="kiosk-total-line"><span>GST (5%)</span><strong>{money(quote.gst)}</strong></div>
              {tip > 0 && <div className="kiosk-total-line"><span>Tip</span><strong>{money(tip)}</strong></div>}
              <div className="kiosk-total-line total"><span>Total</span><strong>{money(due)}</strong></div>
            </div>
          </div>}

          <div className="kiosk-step-navigation">
            {checkoutStep > 0 && <Button variant="outline" onClick={() => setCheckoutStep(checkoutStep - 1)}><ArrowLeft size={17}/> Back</Button>}
            {checkoutStep < 2 ? <Button className="kiosk-primary" aria-label={checkoutStep === 0 ? 'Continue to service selection' : 'Continue to order review'} disabled={!count} onClick={() => setCheckoutStep(checkoutStep + 1)}>{checkoutStep === 0 ? 'Choose service' : 'Review order'} <ArrowRight size={18}/></Button> : checkoutStep === 2 ? <Button className="kiosk-primary" aria-label="Continue to checkout" disabled={!count} onClick={() => setCheckoutStep(3)}>Checkout <ArrowRight size={18}/></Button> : <Button className="kiosk-primary" disabled={!count} onClick={() => completePayment('approved')}>{paymentError ? 'Retry payment' : method === 'cash' ? 'Confirm order' : 'Confirm payment'} <ArrowRight size={18}/></Button>}
          </div>
        </aside>
      </div>}
    </>}
    </div>

    <footer className="kiosk-footer"><span className="kiosk-footer-help"><i aria-hidden="true"/>Team member available if you need help</span><strong>MORROW HOUSE</strong></footer>
    <Dialog.Root open={Boolean(detailItem)} onOpenChange={(open) => !open && setDetailItem(null)}><Dialog.Portal><Dialog.Overlay className="kiosk-dialog-overlay"/><Dialog.Content className="kiosk-item-dialog"><button className="kiosk-dialog-close" onClick={() => setDetailItem(null)} aria-label="Close item details"><X size={22}/></button>{detailItem && <><div className={`kiosk-dialog-art food-${detailItem.id}`}>{detailItem.photoUrl ? <img src={detailItem.photoUrl} alt={detailItem.name} /> : detailItem.id === 'pasta' ? <MenuPhoto src="/images/truffle-mushroom-pasta.png" alt="Truffle mushroom pasta" /> : <FoodIcon category={detailItem.category}/>}</div><span className="kiosk-eyebrow">{detailItem.category.toUpperCase()}</span><Dialog.Title>{detailItem.name}</Dialog.Title><Dialog.Description>{detailItem.description}</Dialog.Description><div className="kiosk-detail-meta"><span>{detailItem.portion}</span>{detailItem.spiceLevel && <span>{detailItem.spiceLevel} spice</span>}</div>{(detailItem.dietaryTags?.length || detailItem.allergens?.length) ? <p className="menu-dietary-details">{detailItem.dietaryTags?.join(' · ')}{detailItem.dietaryTags?.length && detailItem.allergens?.length ? ' · ' : ''}{detailItem.allergens?.length ? `Contains: ${detailItem.allergens.join(', ')}` : ''}</p> : null}{detailItem.modifierOptions?.length ? <fieldset className="kiosk-modifiers"><legend>Make it yours <small>Optional</small></legend>{detailItem.modifierOptions.map((modifier) => <label key={modifier}><Checkbox checked={selectedModifiers.includes(modifier)} onChange={(event) => setSelectedModifiers((state) => event.target.checked ? [...state, modifier] : state.filter((value) => value !== modifier))}/><span>{modifier}</span></label>)}</fieldset> : null}<div className="kiosk-dialog-bottom"><strong>{money(detailItem.price)}</strong><Button className="kiosk-primary" onClick={() => { add(detailItem, selectedModifiers); setDetailItem(null) }}>Add to order <Plus size={19}/></Button></div></>}</Dialog.Content></Dialog.Portal></Dialog.Root>
  </main>
}

function FoodIcon({ category }: { category: string }) {
  if (category === 'Drinks') return <Coffee size={38} strokeWidth={1.7}/>
  if (category === 'Small plates') return <Soup size={38} strokeWidth={1.7}/>
  return <ChefHat size={38} strokeWidth={1.7}/>
}
