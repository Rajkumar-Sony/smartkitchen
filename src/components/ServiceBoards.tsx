import { useState } from 'react'
import { toast } from 'sonner'
import { tableNumber } from '../lib/utils'
import { useRestaurant } from '../store/restaurant-store'
import { Button } from './ui/button'
import { CustomSelect } from './CustomSelect'

export function ReservationBoard() {
  const { reservations, tables, seatReservation, setReservationStatus } = useRestaurant()
  const [targets, setTargets] = useState<Record<string, string>>({})
  const openTables = tables.filter((table) => table.status !== 'occupied')

  return (
    <section className="panel service-board">
      <div className="panel-inner">
        <div className="service-board-head">
          <h2>Reservations</h2>
          <p>{reservations.filter((item) => item.status === 'booked').length} still to arrive</p>
        </div>
        <ul className="service-board-list">
          {reservations.map((reservation, index) => {
            const choices = openTables.filter((table) => table.id === reservation.tableId || table.status === 'available' || table.status === 'reserved')
            const chosen = targets[reservation.id] || reservation.tableId || choices[0]?.id || ''
            return (
              <li key={reservation.id} className="rise-in" style={{ animationDelay: `${Math.min(index, 7) * 30}ms` }}>
                <div>
                  <strong>{reservation.name}</strong>
                  <span>Party of {reservation.party} · {reservation.time}{reservation.tableId ? ` · Table ${tableNumber(reservation.tableId)}` : ''}</span>
                </div>
                <em className={`board-status ${reservation.status}`}>{reservation.status}</em>
                {reservation.status === 'booked' && (
                  <div className="board-actions">
                    <label>
                      <span className="sr-only">Table for {reservation.name}</span>
                      <CustomSelect
                        className="board-custom-select"
                        value={chosen}
                        onValueChange={(value) => setTargets((current) => ({ ...current, [reservation.id]: value }))}
                        options={choices.map((table) => ({ value: table.id, label: `Table ${tableNumber(table.id)} · ${table.seats} seats` }))}
                        ariaLabel={`Table for ${reservation.name}`}
                        placeholder="Choose a table"
                      />
                    </label>
                    <Button className="button-primary" disabled={!chosen} onClick={() => { seatReservation(reservation.id, chosen); toast.success(`${reservation.name} seated`, { description: `Table ${tableNumber(chosen)}` }) }}>Seat</Button>
                    <Button variant="outline" onClick={() => setReservationStatus(reservation.id, 'left')}>Left</Button>
                  </div>
                )}
              </li>
            )
          })}
          {reservations.length === 0 && <li className="floor-table-empty">No reservations for this service.</li>}
        </ul>
      </div>
    </section>
  )
}

export function WaitlistBoard() {
  const { waitlist, tables, addToWaitlist, setWaitStatus } = useRestaurant()
  const [name, setName] = useState('')
  const [party, setParty] = useState(2)
  const [targets, setTargets] = useState<Record<string, string>>({})
  const openTables = tables.filter((table) => table.status === 'available')
  const active = waitlist.filter((entry) => entry.status === 'waiting' || entry.status === 'called')

  return (
    <section className="panel service-board">
      <div className="panel-inner">
        <div className="service-board-head">
          <h2>Waitlist</h2>
          <p>{active.length} parties waiting</p>
        </div>
        <form className="waitlist-form" onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) return
          addToWaitlist(name, party)
          toast.success(`${name.trim()} added to the waitlist`)
          setName('')
          setParty(2)
        }}>
          <label>Guest name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Guest name" required /></label>
          <label>Party<input type="number" min={1} max={12} value={party} onChange={(event) => setParty(Number(event.target.value) || 1)} /></label>
          <Button className="button-primary" type="submit">Add party</Button>
        </form>
        <ul className="service-board-list">
          {waitlist.map((entry, index) => {
            const chosen = targets[entry.id] || openTables[0]?.id || ''
            return (
              <li key={entry.id} className="rise-in" style={{ animationDelay: `${Math.min(index, 7) * 30}ms` }}>
                <div>
                  <strong>{entry.name}</strong>
                  <span>Party of {entry.party} · quoted {entry.quotedMinutes} min</span>
                </div>
                <em className={`board-status ${entry.status}`}>{entry.status}</em>
                {(entry.status === 'waiting' || entry.status === 'called') && (
                  <div className="board-actions">
                    {entry.status === 'waiting' && <Button variant="outline" onClick={() => { setWaitStatus(entry.id, 'called'); toast.success(`Called ${entry.name}`) }}>Call</Button>}
                    <label>
                      <span className="sr-only">Table for {entry.name}</span>
                      <CustomSelect
                        className="board-custom-select"
                        value={chosen}
                        onValueChange={(value) => setTargets((current) => ({ ...current, [entry.id]: value }))}
                        options={openTables.length ? openTables.map((table) => ({ value: table.id, label: `Table ${tableNumber(table.id)}` })) : [{ value: '__none', label: 'No open table', disabled: true }]}
                        ariaLabel={`Table for ${entry.name}`}
                        placeholder="No open table"
                      />
                    </label>
                    <Button className="button-primary" disabled={!chosen} onClick={() => { setWaitStatus(entry.id, 'seated', chosen); toast.success(`${entry.name} seated`) }}>Seat</Button>
                    <Button variant="outline" onClick={() => setWaitStatus(entry.id, 'left')}>Left</Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
