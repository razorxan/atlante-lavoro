import { expect, test, type Page } from '@playwright/test'

/** Percorso principale sul bundle reale (richiede web/public/data/bundle.json generato dalla pipeline). */

// L'introduzione compare alla prima visita: i test di percorso partono come chi l'ha già vista
test.beforeEach(async ({ page }, info) => {
  if (!info.title.includes('first visit')) {
    await page.addInitScript(() => localStorage.setItem('atlante-intro-vista', '1'))
  }
})

/** Apre la pagina e passa alla treemap (la vista iniziale è l'universo). */
async function openMap(page: Page, url = '/') {
  await page.goto(url)
  await page.getByRole('radio', { name: 'Mappa' }).click()
}

function collectErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  return errors
}

test('opens on all employed people split into the nine major groups', async ({ page }) => {
  const errors = collectErrors(page)
  await openMap(page)
  await expect(page.locator('.tm-group')).toHaveCount(9)
  await expect(page.getByText('Professioni tecniche').first()).toBeVisible()
  await expect(page.getByText(/occupati 2025 \(ISTAT\)/)).toBeVisible()
  expect(errors).toEqual([])
})

test('drills down to a unit profession and back up via breadcrumb', async ({ page }) => {
  await openMap(page)
  await page.locator('.tm-group', { hasText: 'Artigiani, operai specializzati e agricoltori' }).first().click()
  await expect(page).toHaveURL(/#\/6$/)
  await expect(page.getByText('Area non proporzionale agli occupati')).toBeVisible()
  await openMap(page, '/#/6.5.1')
  await page.locator('.tm-tile', { hasText: 'Pasticcieri e cioccolatai' }).click()
  await expect(page.getByRole('complementary', { name: /Scheda: Pasticcieri/ })).toBeVisible()
  await page.getByRole('button', { name: 'Tutti gli occupati' }).click()
  await expect(page.locator('.tm-group')).toHaveCount(9)
})

test('finds a profession by a job title it lists among its denominations', async ({ page }) => {
  await page.goto('/')
  await page.getByPlaceholder(/Cerca una professione/).fill('pasticciere')
  await page.getByRole('option').first().click()
  await expect(page.getByRole('complementary', { name: /Scheda:/ })).toBeVisible()
  await expect(page.getByRole('complementary', { name: /Scheda:/ })).toContainText('pasticciere')
})

test('shows unavailable data as unavailable, never as zero', async ({ page }) => {
  await openMap(page, '/#/2.7')
  await page.getByRole('button', { name: /Apri la scheda di Specialisti in scienze informatiche|Apri la scheda/ }).first().click()
  const detail = page.getByRole('complementary', { name: /Scheda:/ })
  await expect(detail).toContainText('non pubblicati')
})

test('a local profile recolours the map, explains results and can be erased', async ({ page }) => {
  await openMap(page)
  await page.getByRole('button', { name: 'Trova il tuo posto' }).click()
  const row = page.locator('.ls-row', { hasText: 'Uso della posta elettronica' })
  await row.getByRole('radio', { name: 'meno, peso 3' }).click()
  await expect(page.locator('.result').first()).toBeVisible()
  await expect(page.getByText('Compatibilità con il tuo profilo')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('atlante-profilo-v2'))).toContain('icp_email')

  await page.getByRole('button', { name: 'Cancella il profilo' }).click()
  await page.getByRole('button', { name: 'sì, cancella' }).click()
  await expect(page.locator('.result')).toHaveCount(0)
  const stored = await page.evaluate(() => localStorage.getItem('atlante-profilo-v2'))
  expect(stored === null || !stored.includes('icp_email')).toBe(true)
})

test('the list view is a keyboard-navigable tree', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Elenco' }).click()
  const tree = page.getByRole('tree')
  await expect(tree.getByRole('treeitem')).toHaveCount(9)
  await tree.getByRole('treeitem').first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(tree.getByRole('treeitem').first()).toHaveAttribute('aria-expanded', 'true')
})

test('changing the colour metric shows its legend with source and hatching for missing data', async ({ page }) => {
  await openMap(page, '/#/2')
  await page.getByLabel('Colore').selectOption('retribuzione_media_annua')
  const legend = page.getByRole('complementary', { name: 'Legenda del colore' })
  await expect(legend).toContainText('Retribuzione lorda media annua')
  await expect(legend).toContainText('Eurostat')
  await expect(legend).toContainText('non disponibile')
})

test('expanding a node in the list view moves the map focus too', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Elenco' }).click()
  await page.getByRole('treeitem').first().click()
  await expect(page).toHaveURL(/#\/1$/)
  await page.getByRole('radio', { name: 'Mappa' }).click()
  await expect(page.getByRole('navigation', { name: 'Percorso nella gerarchia' })).toContainText('Legislatori')
})

test('first visit explains how to start and leads straight to the profile', async ({ page }) => {
  await page.goto('/')
  const intro = page.getByRole('dialog', { name: 'Tutte le professioni italiane, in un universo' })
  await expect(intro).toBeVisible()
  await intro.getByRole('button', { name: 'Trova il tuo posto' }).click()
  await expect(intro).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Il tuo profilo' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Come si usa' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('the universe places professions by similarity and shows the closest ones on selection', async ({ page }) => {
  const errors = collectErrors(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('img', { name: /Universo di \d+ unità professionali/ })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Per gruppo' })).toBeChecked()
  await page.getByRole('combobox', { name: /Cerca una professione/ }).fill('pasticciere')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: /Scheda: Pasticcieri e cioccolatai/ })).toBeVisible()
  await expect(page.locator('.ulabel-neighbour')).toHaveCount(5)
  expect(errors).toEqual([])
})

test('galaxies are the major groups, sized and labelled with employment, and can be entered', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }) // niente rotazione automatica: etichette ferme
  await page.goto('/')
  const galaxy = page.getByRole('button', { name: /^Professioni tecniche/ })
  await expect(galaxy).toContainText('mln occupati')
  await galaxy.click()
  await expect(page).toHaveURL(/#\/3$/)
  await expect(page.getByRole('button', { name: /Professioni tecniche nelle scienze della salute/ })).toBeVisible()
  await page.getByRole('radio', { name: 'Per somiglianza' }).click()
  await expect(page.getByText('Stelle vicine = giornate di lavoro simili')).toBeVisible()
})
