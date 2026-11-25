import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRightLeft, CircleCheck, CircleHelp, Plus, Receipt, Scissors, UsersRound, WalletCards, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Checkbox } from './Checkbox'
import { quoteCheck } from '../lib/check'
import { lineBalance, tableBalance, useRestaurant } from '../store/restaurant-store'
import { elapsedLong, money, tableNumber } from '../lib/utils'
import type { PaymentMethod, RestaurantOrder, RestaurantTable } from '../types'
import { Button } from './ui/button'
import { StatusPill } from './Primitives'

type TableRequest = { id: string; tableId: string; kind: string; status: 'open' | 'done'; createdAt: number }
type DialogKind = 'transfer' | 'split' | 'settle' | null

export function TableCheckPanel({
  table,
  orders,
  tableRequests = [],
  onAcknowledge,
  onSeatOrClose,
}: {
  table: RestaurantTable
  orders: RestaurantOrder[]
  tableRequests?: TableRequest[]
  onAcknowledge?: (id: string) => void
  onSeatOrClose: (tableId: string) => void
}) {
  const navigate = useNavigate()
  const { tables, recordDemoPayment, settleTable, transferCheck } = useRestaurant()
  const [dialog, setDialog] = useState<DialogKind>(null)
  const [destination, setDestination] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('upi')
  const [splitMode, setSplitMode] = useState<'equal' | 'items'>('equal')
  const [people, setPeople] = useState(2)
  const [selectedLines, setSelectedLines] = useState<string[]>([])
  const lines = orders.flatMap((order) => order.items.map((item, index) => ({
    key: `${order.id}:${index}`,
    orderId: order.id,
    itemIndex: index,
    name: item.name,
    qty: item.qty,
    amount: item.qty * item.price,
    due: lineBalance(order, index),
  })))
  const foodDue = tableBalance(orders, table.id)
  const quote = quoteCheck(foodDue)
  const openTables = tables.filter((candidate) => candidate.status === 'available' && candidate.id !== table.id)
  const equalShare = Math.ceil(foodDue / people)
  const itemShare = lines.filter((line) => selectedLines.includes(line.key)).reduce((sum, line) => sum + line.due, 0)
  const occupied = table.status === 'occupied'
  const covers = occupied ? table.guests : table.seats

  const closeDialog = () => setDialog(null)
  const payShare = () => {
    const amount = splitMode === 'equal' ? equalShare : itemShare
    if (amount <= 0) return
    recordDemoPayment({
      tableId: table.id,
      amount,
      method,
      outcome: 'approved',
      allocations: splitMode === 'items' ? lines.filter((line) => selectedLines.includes(line.key)).map((line) => ({ orderId: line.orderId, itemIndex: line.itemIndex, amount: line.due })) : undefined,
    })
    toast.success('Split recorded', { description: `${money(amount)} applied to table ${tableNumber(table.id)}` })
    closeDialog()
  }

  return (
    <div className="check-rail">
      <div className="check-rail-head">
        <span className="check-rail-icon" aria-hidden><UsersRound size={18} /></span>
        <div>
          <h2 className="tabular-nums">Table {tableNumber(table.id)}</h2>
          <p>{covers} covers{occupied ? ` · Open for ${elapsedLong(table.since)}` : ''}</p>
        </div>
        <StatusPill status={table.status === 'available' ? 'available' : table.status} />
        {occupied && (
          <button type="button" className="check-transfer" onClick={() => { setDestination(openTables[0]?.id ?? ''); setDialog('transfer') }}>
            Transfer
          </button>
        )}
      </div>

      {occupied ? (
        <>
          <div className="check-lines" role="table" aria-label="Current check">
            <div className="check-lines-head" role="row">
              <span role="columnheader">Item</span>
              <span role="columnheader">Qty</span>
              <span role="columnheader">Amount</span>
            </div>
            {lines.length ? lines.map((line) => (
              <div className="check-line" role="row" key={line.key}>
                <span role="cell">{line.name}</span>
                <span role="cell" className="tabular-nums">{line.qty}</span>
                <span role="cell" className="tabular-nums">{money(line.amount)}</span>
              </div>
            )) : <p className="check-lines-empty">No items on this check yet.</p>}
          </div>
          <div className="check-totals">
            <div><span>Subtotal</span><strong className="tabular-nums">{money(foodDue)}</strong></div>
            <div><span>Service charge (10%)</span><strong className="tabular-nums">{money(quote.service)}</strong></div>
            <div><span>GST (5%)</span><strong className="tabular-nums">{money(quote.gst)}</strong></div>
            <div className="check-grand"><span>Total</span><strong className="tabular-nums">{money(quote.total)}</strong></div>
          </div>
          {tableRequests.map((request) => (
            <div className="help-request" key={request.id}>
              <span className="help-ico"><CircleHelp size={16} /></span>
              <div>
                <strong>{request.kind}</strong>
                <small>Guest asked {elapsedLong(request.createdAt)} ago</small>
              </div>
              {onAcknowledge ? <Button size="sm" variant="outline" onClick={() => onAcknowledge(request.id)}>Done</Button> : null}
            </div>
          ))}
          <div className="check-actions">
            <Button variant="outline" onClick={() => navigate(`/pos?table=${table.id}`)}><Plus size={16} /> Add items</Button>
            <Button variant="outline" disabled={foodDue <= 0} onClick={() => setDialog('split')}><Scissors size={16} /> Split check</Button>
            <Button className="button-primary" onClick={() => setDialog('settle')}><WalletCards size={16} /> Settle check</Button>
          </div>
        </>
      ) : (
        <div className="available-detail">
          <div className="available-illustration"><UsersRound size={24} /></div>
          <strong>{table.status === 'reserved' ? 'Held for a reservation' : 'Ready for the next guests'}</strong>
          <p>{table.status === 'reserved' ? `Table ${tableNumber(table.id)} is reserved. Seat the party when they arrive.` : `Table ${tableNumber(table.id)} is clear and seats ${table.seats}.`}</p>
          <Button className="button-primary" onClick={() => onSeatOrClose(table.id)}>Seat guests</Button>
        </div>
      )}

      <Dialog.Root open={dialog !== null} onOpenChange={(open) => !open && closeDialog()}>
        <Dialog.Portal>
          <Dialog.Overlay className="ops-overlay" />
          <Dialog.Content className="ops-dialog">
            <Dialog.Close className="ops-dialog-close" aria-label="Close"><X size={16} /></Dialog.Close>
            {dialog === 'transfer' && (
              <>
                <Dialog.Title>Transfer table {tableNumber(table.id)}</Dialog.Title>
                <Dialog.Description>Move this party and the open check to an open table.</Dialog.Description>
                {openTables.length ? (
                  <div className="ops-choice-list" role="listbox" aria-label="Open tables">
                    {openTables.map((candidate) => (
                      <button type="button" key={candidate.id} className={destination === candidate.id ? 'selected' : ''} onClick={() => setDestination(candidate.id)}>
                        <ArrowRightLeft size={15} /> Table {tableNumber(candidate.id)} <small>{candidate.seats} seats</small>
                      </button>
                    ))}
                  </div>
                ) : <p className="check-lines-empty">Every other table is occupied or reserved.</p>}
                <Button className="button-primary" disabled={!destination} onClick={() => { transferCheck(table.id, destination); toast.success(`Moved to table ${tableNumber(destination)}`); closeDialog() }}>Transfer check</Button>
              </>
            )}
            {dialog === 'split' && (
              <>
                <Dialog.Title>Split check</Dialog.Title>
                <Dialog.Description>Record one share now. The rest stays on the table.</Dialog.Description>
                <div className="ops-choice-list" role="group" aria-label="Split method">
                  <button type="button" className={splitMode === 'equal' ? 'selected' : ''} onClick={() => setSplitMode('equal')}>Split equally</button>
                  <button type="button" className={splitMode === 'items' ? 'selected' : ''} onClick={() => setSplitMode('items')}>Choose items</button>
                </div>
                {splitMode === 'equal' ? (
                  <div className="split-people">
                    <span>People sharing</span>
                    <div>
                      <button type="button" onClick={() => setPeople((value) => Math.max(2, value - 1))} aria-label="Fewer people">−</button>
                      <b>{people}</b>
                      <button type="button" onClick={() => setPeople((value) => Math.min(8, value + 1))} aria-label="More people">+</button>
                    </div>
                  </div>
                ) : (
                  <div className="split-items">
                    {lines.filter((line) => line.due > 0).map((line) => (
                      <label key={line.key}>
                        <Checkbox checked={selectedLines.includes(line.key)} onChange={(event) => setSelectedLines((current) => event.target.checked ? [...current, line.key] : current.filter((key) => key !== line.key))} />
                        <span>{line.qty} × {line.name}</span>
                        <b>{money(line.due)}</b>
                      </label>
                    ))}
                  </div>
                )}
                <div className="pay-method" role="radiogroup" aria-label="Payment method">
                  {(['upi', 'card', 'cash'] as const).map((item) => (
                    <label key={item} className={method === item ? 'selected' : ''}>
                      <input type="radio" name="split-method" checked={method === item} onChange={() => setMethod(item)} />
                      {item === 'upi' ? 'UPI' : item === 'card' ? 'Card' : 'Cash'}
                    </label>
                  ))}
                </div>
                <Button className="button-primary" disabled={(splitMode === 'equal' ? equalShare : itemShare) <= 0} onClick={payShare}>
                  Record {money(splitMode === 'equal' ? equalShare : itemShare)}
                </Button>
              </>
            )}
            {dialog === 'settle' && (
              <>
                <Dialog.Title>Settle table {tableNumber(table.id)}</Dialog.Title>
                <Dialog.Description>Demo payment only. Nothing is charged.</Dialog.Description>
                <div className="settle-total"><Receipt size={16} /> <span>Guest total</span> <strong>{money(quote.total)}</strong></div>
                <div className="pay-method" role="radiogroup" aria-label="Payment method">
                  {(['upi', 'card', 'cash'] as const).map((item) => (
                    <label key={item} className={method === item ? 'selected' : ''}>
                      <input type="radio" name="settle-method" checked={method === item} onChange={() => setMethod(item)} />
                      {item === 'upi' ? 'UPI' : item === 'card' ? 'Card' : 'Cash'}
                    </label>
                  ))}
                </div>
                <Button className="button-primary" onClick={() => { settleTable(table.id, method); toast.success('Check settled', { description: `Table ${tableNumber(table.id)} is clear` }); closeDialog() }}>
                  <CircleCheck size={16} /> Settle · {money(quote.total)}
                </Button>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
