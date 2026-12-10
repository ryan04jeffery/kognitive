import { expect, expectAccessible, startDemoAs, test } from './fixtures'

test('a visitor gets their own sandbox and can browse live auctions', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Run a live auction')
  await expectAccessible(page)

  await startDemoAs(page, /Alice Martin/)
  await expect(page.getByRole('heading', { name: 'Auctions', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
  await expectAccessible(page)

  // Client-side routes survive a full reload (the server answers them with the app).
  await page.locator('a[href*="/auctions/"]').first().click()
  await expect(page.getByRole('heading', { name: 'Bid history' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Bid history' })).toBeVisible()
})

test('a bidder can bid on their own team’s lots, and only those', async ({ page }) => {
  await startDemoAs(page, /Alice Martin/)
  await expect(page.getByRole('heading', { name: 'Auctions', level: 1 })).toBeVisible()

  // The seed history is random, so find a bidder with a team lot they aren't already leading.
  const biddable = page.locator('a[href*="/auctions/"]:not(:has-text("You’re leading"))', {
    hasText: 'your team',
  })
  for (const next of [/Bruno Costa/, /Chloé Dubois/, /Dev Patel/, /Emma Wilson/]) {
    await page.locator('a[href*="/auctions/"]').first().waitFor()
    if ((await biddable.count()) > 0) break
    await page.getByRole('button', { name: 'Demo controls' }).click()
    await page.getByRole('menuitem', { name: 'Switch persona' }).hover()
    await page.getByRole('menuitem', { name: next }).click()
    await expect(page.getByRole('heading', { name: 'Auctions', level: 1 })).toBeVisible()
  }
  await biddable.first().click()
  await page.getByRole('button', { name: 'Place bid' }).click()
  await expect(page.getByText(/You’re the highest bidder at/)).toBeVisible()

  await page.getByRole('link', { name: 'All auctions' }).click()
  await page.locator('a[href*="/auctions/"]:not(:has-text("your team"))').first().click()
  await expect(page.getByText(/This lot is for .+ only/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Place bid' })).toHaveCount(0)
})

test('an announcement from the admin reaches a bidder live', async ({ page, context }) => {
  const sandboxUrl = await startDemoAs(page, /Morgan Reyes/)
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('Bids per hour')).toBeVisible()
  await expectAccessible(page)

  // A second tab in the same sandbox, signed in as a bidder.
  const bidder = await context.newPage()
  await bidder.goto(sandboxUrl)
  await bidder.getByRole('button', { name: /Bruno Costa/ }).click()
  await expect(bidder.getByRole('heading', { name: 'Auctions', level: 1 })).toBeVisible()

  const title = `Doors open in 5 minutes ${Date.now()}`
  await page.getByRole('button', { name: 'Send announcement' }).click()
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Message').fill('Bring your KogBucks.')
  await page.getByRole('button', { name: 'Send to everyone' }).click()
  await expect(page.getByText('Announcement sent to everyone')).toBeVisible()

  await expect(bidder.getByText(title)).toBeVisible()
})
