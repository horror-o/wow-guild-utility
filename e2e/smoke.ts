import { expect, test, type Page } from '@playwright/test'

// Thursday 17 December 2026, noon in Adelaide: Team A raids tonight.
const NOW = new Date('2026-12-17T01:30:00Z')

// Players in fake-supabase.ts.
const RAIDER = 'dela'
const LEADER = 'corvin'
const OFFICER = 'brenn'
const MEMBER = 'lio'

visit('raids', '/')
visit('raids-20', '/?raid=hyjal')
visit('raids-40', '/?raid=onyxia')
visit('raids-raider', '/', RAIDER)
visit('sign-up', '/?raid=hyjal', RAIDER, async (page) => {
  await page.getByLabel('Character').selectOption('dela-mossfoot')
  await page.getByRole('button', { name: 'Sign up', exact: true }).click()
})
visit('characters', '/me', RAIDER)
visit('availability', '/availability', RAIDER)
visit('availability-change', '/availability', RAIDER, async (page) => {
  const weekA = page.getByRole('tab', { name: /Week A/ })
  await weekA.click()
  await expect(weekA).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('button', { name: 'Saturday 2:00 pm' }).click()
})
visit('availability-member', '/availability', MEMBER)
visit('raids-officer', '/', OFFICER)
// A raid with no notes yet, so both start out folded away.
visit('raid-notes', '/?raid=onyxia', OFFICER, async (page) => {
  const notes = page.locator('.note-lines')
  await expect(notes.getByRole('textbox')).toHaveCount(0)
  for (const [label, note] of [
    ['Notes for everyone', 'Tentative over the holidays'],
    ['Leader notes', 'Short on healers'],
  ]) {
    await notes.getByRole('button', { name: label }).click()
    await notes.getByLabel(label).fill(note)
    await notes.getByRole('button', { name: 'Save note' }).click()
    await expect(notes.getByRole('textbox')).toHaveCount(0)
  }
  await expect(notes.getByRole('button')).toHaveText([/: Tentative over the holidays$/, /: Leaders: Short on healers$/])
  // Closing without saving keeps the note as it was.
  await notes.getByRole('button', { name: 'Edit leader notes' }).click()
  await notes.getByLabel('Leader notes').fill('Never mind')
  await notes.getByRole('button', { name: 'Close' }).click()
  await expect(notes.getByRole('button').last()).toHaveText(/: Leaders: Short on healers$/)
  // The whole card shows without scrolling.
  expect(await page.locator('.raid-card-body').evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)
})
// The date reads the same whatever language the browser is in.
visit('raid-edit', '/', OFFICER, async (page) => {
  await page.getByRole('button', { name: 'Edit raid' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit raid' })
  const date = editor.getByRole('button', { name: 'Date: Thu 17 Dec 2026' })
  await date.click()
  await page.keyboard.press('Escape')
  await editor.locator('input[type="date"]').fill('2027-01-10')
  await expect(editor.getByRole('button', { name: 'Date: Sun 10 Jan 2027' })).toBeVisible()
})
visit('team-change', '/', OFFICER, async (page) => {
  await page.getByRole('button', { name: 'Fenna Thornbark, Feral Druid' }).click()
  await page.getByRole('button', { name: 'Healer', exact: true }).click()
  await page.getByRole('button', { name: 'Move to reserves' }).click()
})
visit('roster', '/roster', OFFICER)
visit('roster-change', '/roster', OFFICER, async (page) => {
  await page.getByText('Gorm', { exact: true }).click()
  await page.getByRole('button', { name: 'Tank', exact: true }).first().click()
})
visit('roster-healers', '/roster', OFFICER, (page) => page.getByRole('button', { name: 'Healers' }).click())
visit('best-times', '/best-times', OFFICER)
visit('best-times-healers', '/best-times', OFFICER, (page) => page.getByRole('button', { name: 'Healers' }).click())
visit('best-times-person', '/best-times', OFFICER, async (page) => {
  await page.getByRole('button', { name: 'Dela Swiftmane' }).click()
  await expect(page.getByRole('dialog').getByText(/free/).first()).toBeVisible()
})
visit('best-times-leader', '/best-times', LEADER, async (page) => {
  await expect(page.getByText('Ashka Stonehide')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ashka Stonehide' })).toHaveCount(0)
})
visit('plans', '/plans', OFFICER)
visit('plan-change', '/plans', OFFICER, async (page) => {
  await page.getByText('Hyjal draft').click()
  await expect(page.locator('h1')).toContainText('Hyjal draft')
  await page.getByRole('button', { name: 'Add' }).first().click()
})
visit('pings', '/pings', OFFICER)
visit('pings-week-a', '/pings', OFFICER, async (page) => {
  await page.getByRole('button', { name: /changed availability/ }).click()
  await page.getByRole('tab', { name: /Week A/ }).click()
})
visit('your-pings', '/your-pings', RAIDER)
visit('your-pings-none', '/your-pings', MEMBER)
visit('not-found', '/nowhere')

/**
 * Opens a page, signed in as `player` or signed out, and does `act` there. The
 * page must show no errors, and look and read as it did on the last run.
 */
function visit(name: string, path: string, player?: string, act?: (page: Page) => Promise<void>) {
  test(name, async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text())
    })

    await page.clock.setFixedTime(NOW)
    await page.addInitScript((id) => {
      // No laying of the table on the first visit, and no walkthroughs.
      sessionStorage.setItem('tf-table-laid', '1')
      if (!id) return
      localStorage.setItem('e2e-player', id)
      for (const tour of ['signup', 'availability']) localStorage.setItem(`tf-walkthrough:${tour}:${id}`, '1')
    }, player)
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.locator('.loading-rule')).toHaveCount(0)
    // Text shifts as the fonts arrive, so wait for them before clicking or measuring.
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    await act?.(page)

    // A window as tall as the page. Playwright's fullPage option shrinks the
    // window for a moment, which flips the page to its phone layout and back.
    const { width, height } = page.viewportSize()!
    const tall = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.setViewportSize({ width, height: Math.max(height, tall) })
    await page.mouse.move(0, 0)
    await expect.soft(page).toHaveScreenshot(`${name}.png`)

    const markup = (await page.locator('#root').innerHTML()).replaceAll('><', '>\n<')
    const calls = await page.evaluate(() => (window as unknown as { fakeCalls: unknown[] }).fakeCalls)
    const record = [await page.title(), markup, ...calls.map((call) => JSON.stringify(call))]
    expect.soft(`${record.join('\n')}\n`).toMatchSnapshot(`${name}.html`)
    expect(problems).toEqual([])
  })
}
