import { AxeBuilder } from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'

/**
 * Collects console errors, warnings and uncaught exceptions from every page in the test, and fails
 * the test if there were any. A CSP violation shows up here ("Refused to load ..."), so this is
 * what proves the production security headers don't break the app.
 */
export const test = base.extend<{ consoleProblems: string[] }>({
  consoleProblems: [
    async ({ context }, use) => {
      const problems: string[] = []
      const watch = (page: Page) => {
        page.on('console', (msg) => {
          if (msg.type() === 'error' || msg.type() === 'warning') problems.push(msg.text())
        })
        page.on('pageerror', (err) => problems.push(String(err)))
      }
      context.pages().forEach(watch)
      context.on('page', watch)
      await use(problems)
      expect(problems, 'console errors or warnings').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

/** Fails with the list of WCAG 2.1 AA violations on the current page, if any. */
export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

/** Landing page -> new demo sandbox -> past the welcome dialog -> signed in as `persona`. */
export async function startDemoAs(page: Page, persona: RegExp) {
  await page.goto('/')
  await page.getByRole('button', { name: /explore the live demo/i }).click()
  await page.getByRole('dialog', { name: /welcome/i }).waitFor()
  await page.getByRole('button', { name: 'Start exploring' }).click()
  await page.getByText('Who would you like to be?').waitFor()
  const sandboxUrl = page.url()
  await page.getByRole('button', { name: persona }).click()
  return sandboxUrl
}
