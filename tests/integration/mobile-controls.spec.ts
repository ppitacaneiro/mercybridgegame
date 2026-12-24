import { expect, test } from '@playwright/test'

test.describe('mobile', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the game loads with working controls inside a mobile viewport', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mercybridgegame/')

    const canvas = page.locator('#game canvas')
    await expect(canvas).toBeVisible()
    const controls = page.getByRole('navigation', { name: 'Controles táctiles' })
    await expect(controls).toBeVisible()
    await expect(controls.getByRole('button')).toHaveCount(6)

    const controlsBox = await controls.boundingBox()
    expect(controlsBox).not.toBeNull()
    expect(controlsBox!.y + controlsBox!.height).toBeLessThanOrEqual(844 + 1)

    const canvasBox = await canvas.boundingBox()
    expect(canvasBox).not.toBeNull()
    const winterX = canvasBox!.x + canvasBox!.width * 350 / 480
    const winterY = canvasBox!.y + canvasBox!.height * 260 / 320
    const attack = controls.locator('button[data-action="bat"]')
    await expect.poll(async () => {
      await page.touchscreen.tap(winterX, winterY)
      return attack.getAttribute('aria-label')
    }).toBe('Golpear con el paraguas')

    await controls.getByRole('button', { name: 'Iniciar o pausar' }).tap()
    expect(errors).toEqual([])
  })
})

test('desktop layout keeps the touch bar hidden', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/mercybridgegame/')
  await expect(page.locator('#game canvas')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Controles táctiles' })).toBeHidden()
})
