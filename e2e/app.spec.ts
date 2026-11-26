import { expect, test } from '@playwright/test'

const testResetToken = 'smartkitchen-local-e2e-reset-only'

async function openDemo(page: import('@playwright/test').Page) {
  const reset = await page.context().request.get('/api/demo/reset', { headers: { authorization: `Bearer ${testResetToken}` } })
  expect(reset.ok()).toBeTruthy()
  await page.goto('/login')
  const workspaceLoaded = page.waitForResponse((response) => response.url().includes('/api/workspace') && response.status() === 200)
  await page.locator('.demo-account').filter({ hasText: 'Owner' }).getByRole('button', { name: 'Open' }).click()
  await workspaceLoaded
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.brand-name')).toContainText('smartkitchen')
}

const routes = [
  { path: '/', content: 'Restaurant operations' },
  { path: '/pos', content: 'Take an order' },
  { path: '/orders', content: 'Live orders' },
  { path: '/floor', content: 'Your floor, at a glance' },
  { path: '/menu', content: 'Menu management' },
  { path: '/insights', content: 'This week’s service' },
  { path: '/settings', content: 'Settings' },
  { path: '/kitchen', content: 'New orders' },
  { path: '/pickup', content: 'Ready when they are.' },
  { path: '/kiosk', content: 'Order your favorites' },
  { path: '/guest/T08', content: 'Good food, made for sharing.' },
]

test('every route renders with SmartKitchen branding and no uncaught page errors', async ({ page }) => {
  await openDemo(page)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text())
  })

  for (const route of routes) {
    await page.goto(route.path)
    await expect(page.locator('#root')).toContainText(route.content)
    await expect(page.locator('body')).toContainText('smartkitchen')
    await expect(page).toHaveTitle(/smartkitchen/i)
  }

  expect(pageErrors).toEqual([])
})

test('sign-up isolates a new restaurant and role guards protect staff routes', async ({ browser, page }) => {
  await page.goto('/pos')
  await expect(page).toHaveURL(/\/login$/)
  const anonymousWorkspace = await page.context().request.get('/api/workspace')
  expect(anonymousWorkspace.status()).toBe(401)

  const demoWorkspaceLoaded = page.waitForResponse((response) => response.url().includes('/api/workspace') && response.status() === 200)
  await page.locator('.demo-account').filter({ has: page.getByText('Owner', { exact: true }) }).getByRole('button', { name: 'Open' }).click()
  await demoWorkspaceLoaded
  await expect(page).toHaveURL(/\/pos$/)
  const demoWorkspace = await page.evaluate(async () => fetch('/api/workspace').then((response) => response.json()))
  expect(demoWorkspace.restaurant.is_demo).toBe(true)
  expect(await page.evaluate(() => document.cookie)).not.toContain('smartkitchen-auth')

  const signupContext = await browser.newContext({ baseURL: 'http://127.0.0.1:4173' })
  const signupPage = await signupContext.newPage()
  const email = `signup-${Date.now()}@smartkitchen.test`
  await signupPage.goto('/signup')
  await signupPage.getByLabel('Your name').fill('New Restaurant Owner')
  await signupPage.getByLabel('Restaurant name').fill('Separate Kitchen')
  await signupPage.getByLabel('Work email').fill(email)
  await signupPage.getByLabel('Password').fill('RestaurantSafe!2026')
  await signupPage.getByRole('button', { name: 'Create workspace' }).click()
  await expect(signupPage).toHaveURL(/\/$/)
  const workspace = await signupPage.evaluate(async () => fetch('/api/workspace').then((response) => response.json()))
  expect(workspace.restaurant.name).toBe('Separate Kitchen')
  expect(workspace.restaurant.is_demo).toBe(false)
  expect(workspace.restaurant.id).not.toBe(demoWorkspace.restaurant.id)
  expect(workspace.tables).toHaveLength(19)
  expect(workspace.menu).toHaveLength(8)
  expect(workspace.orders).toHaveLength(0)
  await signupContext.close()

  await page.getByRole('button', { name: 'Sign out of smartkitchen' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.locator('.demo-account').filter({ has: page.getByText('Server', { exact: true }) }).getByRole('button', { name: 'Open' }).click()
  await expect(page).toHaveURL(/\/pos$/)
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/$/)

  await page.getByRole('button', { name: 'Sign out of smartkitchen' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.locator('.demo-account').filter({ has: page.getByText('Kitchen', { exact: true }) }).getByRole('button', { name: 'Open' }).click()
  await expect(page).toHaveURL(/\/kitchen$/)
  await page.goto('/')
  await expect(page).toHaveURL(/\/kitchen$/)
})

test('POS orders move through kitchen and pickup to completion', async ({ page }) => {
  await openDemo(page)
  await page.goto('/pos')
  await page.getByRole('button', { name: 'Takeaway' }).click()
  await page.getByRole('button', { name: /Charred paneer/ }).click()
  await page.getByRole('button', { name: /Send to kitchen/ }).click()

  const orderCard = page.locator('.order-card').filter({ hasText: 'Takeaway' })
  await expect(orderCard).toBeVisible()
  const orderId = (await orderCard.locator('.order-title-row strong').textContent())!
  await orderCard.getByRole('button', { name: /Start prep/ }).click()
  await page.getByRole('link', { name: /Open kitchen display/ }).click()

  const ticket = page.locator('.ticket').filter({ hasText: orderId })
  await expect(ticket).toBeVisible()
  await ticket.getByRole('button', { name: /Mark ready/ }).click()
  await ticket.getByRole('link', { name: 'Go to pickup' }).click()

  const pickupTicket = page.locator('.pickup-ticket').filter({ hasText: `#${orderId.replace('ORD-', '')}` })
  await expect(pickupTicket).toBeVisible()
  await pickupTicket.getByRole('button', { name: 'Mark picked up' }).click()
  await expect(page.getByRole('status')).toContainText('picked up')
})

test('kiosk checkout handles a simulated card payment and confirms the order', async ({ page }) => {
  await openDemo(page)
  await page.goto('/kiosk')
  await page.getByRole('button', { name: 'Add Truffle mushroom pasta to order' }).click()
  await page.getByRole('button', { name: 'Continue to service selection' }).click()
  await expect(page.getByRole('heading', { name: 'How would you like it?' })).toBeFocused()
  await page.getByRole('radio', { name: /Takeaway/ }).check()
  await page.getByRole('button', { name: 'Continue to order review' }).click()
  await page.getByRole('button', { name: 'Continue to checkout' }).click()
  await page.getByRole('radio', { name: /Card/ }).check()
  await page.getByRole('button', { name: /Confirm payment/ }).click()

  await expect(page.getByRole('heading', { name: 'You’re all set.' })).toBeVisible()
  await expect(page.getByText(/ORDER NUMBER/)).toBeVisible()
  await expect(page.locator('body')).toContainText('Pickup at the counter')
})

test('guest QR order, assistance, locale switch, and declined payment are handled', async ({ page }) => {
  await openDemo(page)
  await page.goto('/guest/T08')
  await page.getByRole('button', { name: 'Add pasta' }).click()
  await page.getByRole('button', { name: /View your order/ }).click()
  const orderSaved = page.waitForResponse((response) => response.url().includes('/api/demo/orders') && response.status() === 201)
  await page.getByRole('button', { name: /Send to kitchen/ }).click()
  await expect(page.getByText('Order sent to the kitchen')).toBeVisible()
  const publicOrder = await (await orderSaved).json()
  expect(publicOrder.id).toMatch(/^ORD-/)

  await page.getByRole('button', { name: /Need a hand/ }).click()
  const assistanceDialog = page.getByRole('dialog', { name: 'Would you like a hand?' })
  await expect(assistanceDialog).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request assistance' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(assistanceDialog).toHaveCount(0)
  await page.getByRole('button', { name: /Need a hand/ }).click()
  const requestSaved = page.waitForResponse((response) => response.url().includes('/api/demo/requests') && response.status() === 201)
  await page.getByRole('button', { name: 'Request assistance' }).click()
  const publicRequest = await (await requestSaved).json()
  expect(publicRequest.tableId).toBe('T08')
  await expect(page.getByText('Your server has been notified')).toBeVisible()

  await page.getByRole('button', { name: 'Language: English' }).click()
  await page.getByText('हिन्दी', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'आज क्या अच्छा लगेगा?' })).toBeVisible()

  await page.getByRole('button', { name: 'Review & pay' }).click()
  const declinedPayment = page.waitForResponse((response) => response.url().includes('/api/demo/payments') && response.status() === 201)
  await page.getByRole('button', { name: 'Simulate decline' }).click()
  await declinedPayment
  await expect(page.getByRole('alert')).toContainText('Payment declined')
  await expect(page.getByRole('dialog', { name: 'Settle your check' })).toBeVisible()
  await page.getByRole('button', { name: /Simulate payment/ }).click()
  await expect(page.getByText('Payment recorded · demo')).toBeVisible()
})

test('reservation and waitlist seating update their service boards', async ({ page }) => {
  await openDemo(page)
  await page.goto('/?tab=reservations')
  const reservation = page.locator('.service-board-list li').filter({ hasText: 'Meera Shah' })
  await reservation.getByRole('button', { name: 'Seat' }).click()
  await expect(reservation.locator('.board-status')).toHaveText('seated')

  await page.goto('/?tab=waitlist')
  await page.getByLabel('Guest name').fill('New Test Guest')
  await page.getByRole('button', { name: 'Add party' }).click()
  const guest = page.locator('.service-board-list li').filter({ hasText: 'New Test Guest' })
  await expect(guest.locator('.board-status')).toHaveText('waiting')
  await guest.getByRole('button', { name: 'Call' }).click()
  await expect(guest.locator('.board-status')).toHaveText('called')
})

test('floor transfer carries the open check to the destination table', async ({ page }) => {
  await openDemo(page)
  await page.goto('/?table=T08')
  await page.getByRole('button', { name: 'Transfer' }).click()
  const dialog = page.getByRole('dialog', { name: 'Transfer table 8' })
  await dialog.getByRole('button', { name: /Table 15/ }).click()
  await dialog.getByRole('button', { name: 'Transfer check' }).click()

  await page.getByRole('button', { name: 'Table 15, Occupied, 4 seats' }).click()
  await expect(page.getByRole('table', { name: 'Current check' })).toContainText('Truffle mushroom pasta')
})

test('menu availability reaches the guest menu', async ({ page }) => {
  await openDemo(page)
  await page.goto('/menu')
  const cake = page.locator('.menu-table-row').filter({ hasText: 'Basque cheesecake' })
  await cake.getByRole('button', { name: 'Toggle Basque cheesecake availability' }).click()
  await expect(cake.getByRole('button', { name: 'Toggle Basque cheesecake availability' })).toHaveText('Available')
  await page.locator('.sidebar a[href="/guest/T08"]').evaluate((element) => (element as HTMLAnchorElement).click())
  await page.waitForURL('**/guest/T08')
  await expect(page.locator('.guest-menu-list')).toContainText('Basque cheesecake')
})

test('settings error scenario appears on overview', async ({ page }) => {
  await openDemo(page)
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Demo controls' }).click()
  await page.getByRole('button', { name: /Error state/ }).click()
  await page.getByRole('link', { name: 'Overview' }).click()
  await expect(page.getByText('Live sync temporarily unavailable')).toBeVisible()
})

test('an invalid guest table shows a recovery message', async ({ page }) => {
  await openDemo(page)
  await page.goto('/guest/T99')
  await expect(page.getByRole('heading', { name: 'That table isn’t on the floor' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to the restaurant' }).click()
  await expect(page.getByRole('heading', { name: 'Restaurant operations' })).toBeVisible()
})

test('key layouts fit common viewport widths without document-level horizontal overflow', async ({ page }) => {
  await openDemo(page)
  for (const viewport of [
    { width: 320, height: 700 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1194, height: 834 },
    { width: 1440, height: 900 },
  ]) {
    for (const path of ['/', '/kiosk', '/guest/T08', '/kitchen', '/pickup']) {
      await page.setViewportSize(viewport)
      await page.goto(path)
      const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }))
      expect(widths.document, `${path} at ${viewport.width}px`).toBeLessThanOrEqual(widths.viewport)
    }
  }
})

test('workspace search opens from the keyboard and exposes named controls', async ({ page }) => {
  await openDemo(page)
  await page.getByRole('button', { name: 'Search', exact: true }).waitFor({ state: 'visible' })
  const prevented = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true, cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(prevented).toBe(true)
  await expect(page.getByRole('dialog', { name: 'Search the workspace' })).toBeVisible()
  await expect(page.getByPlaceholder('Jump to a page, table, or dish')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Search the workspace' })).toHaveCount(0)
})

test('anonymous guest orders stay inside the public demo and cannot open staff data', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173' })
  const page = await context.newPage()
  const reset = await context.request.get('/api/demo/reset', { headers: { authorization: `Bearer ${testResetToken}` } })
  expect(reset.ok()).toBeTruthy()
  await page.goto('/guest/T08')
  await page.getByRole('button', { name: 'Add pasta' }).click()
  await page.getByRole('button', { name: /View your order/ }).click()
  const orderSaved = page.waitForResponse((response) => response.url().includes('/api/demo/orders') && response.status() === 201)
  await page.getByRole('button', { name: /Send to kitchen/ }).click()
  const order = await (await orderSaved).json()
  const publicTable = await context.request.get('/api/demo/table/T08')
  expect((await publicTable.json()).orders.some((entry: { id: string }) => entry.id === order.id)).toBe(true)
  expect((await context.request.get('/api/workspace')).status()).toBe(401)
  const privateWrite = await context.request.post('/api/demo/orders', { data: { tableId: 'T08', source: 'counter', fulfillment: 'dineIn', items: [{ menuItemId: 'pasta', quantity: 1 }], discountPaise: 0 } })
  expect(privateWrite.status()).toBe(400)
  await context.close()
})
