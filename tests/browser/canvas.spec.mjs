import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('도형을 그리고 실행 취소·다시 실행한 뒤 다시 열어도 복원된다', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '사각형 그리기' }).click()
  const canvas = page.getByLabel('그리기 캔버스')
  const box = await canvas.boundingBox()
  if (!box) throw new Error('Canvas is not visible')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 100, y + 80, { steps: 10 })
  await page.mouse.up()

  const shape = canvas.locator(':scope > svg[id]')
  await expect(shape).toHaveCount(1)
  const id = await shape.getAttribute('id')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(shape).toHaveCount(0)
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect(shape).toHaveAttribute('id', id ?? '')
  await page.reload()
  await expect(shape).toHaveAttribute('id', id ?? '')
})

const stored = 'nijoow-drawing.canvas.v1'
const drawingsOn = (page) => page.getByLabel('그리기 캔버스').locator(':scope > svg[id]')

async function drag(page, x, y, toX, toY) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(toX, toY, { steps: 8 })
  await page.mouse.up()
}

async function drawFirstRectangle(page) {
  await page.getByRole('button', { name: '사각형 그리기' }).click()
  await drag(page, 220, 200, 340, 300)
  await expect(drawingsOn(page)).toHaveCount(1)
}

async function storageCount(page, expected) {
  await page.waitForFunction(
    ([key, count]) => JSON.parse(localStorage.getItem(key))?.drawings.length === count,
    [stored, expected],
  )
}

test('다른 탭에 추가된 도형을 오래된 탭이 덮어쓰지 않으며 현재 탭을 SVG로 저장할 수 있다', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await drawFirstRectangle(page)
  await storageCount(page, 1)
  const stale = await context.newPage()
  await stale.goto('/')
  await expect(drawingsOn(stale)).toHaveCount(1)
  const stalePath = drawingsOn(stale).locator('path')
  const originalPath = await stalePath.getAttribute('d')

  await page.getByRole('button', { name: '연필', exact: true }).click()
  await drag(page, 450, 200, 540, 270)
  await expect(drawingsOn(page)).toHaveCount(2)
  await storageCount(page, 2)
  const latest = await page.evaluate((key) => localStorage.getItem(key), stored)

  await drag(stale, 280, 250, 300, 320)
  await expect(stalePath).not.toHaveAttribute('d', originalPath)
  await expect(stale.getByText('다른 탭의 저장본을 보호하기', { exact: false })).toBeVisible()
  await expect(drawingsOn(stale)).toHaveCount(1)
  expect(await stale.evaluate((key) => localStorage.getItem(key), stored)).toBe(latest)
  const [download] = await Promise.all([
    stale.waitForEvent('download'),
    stale.getByRole('button', { name: '이 탭 그림을 SVG로 저장' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('nijoow-drawing-recovery.svg')
  const svg = await readFile(await download.path(), 'utf8')
  expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
  expect(svg).toContain(await stalePath.getAttribute('d'))
  expect(svg.match(/<path /g)).toHaveLength(1)

  await stale.reload()
  await expect(drawingsOn(stale)).toHaveCount(2)
  await expect(stale.getByText('다른 탭의 저장본을 보호하기', { exact: false })).not.toBeVisible()
  await stale.getByRole('button', { name: '연필', exact: true }).click()
  await drag(stale, 560, 310, 660, 360)
  await storageCount(stale, 3)
  await page.reload()
  await expect(drawingsOn(page)).toHaveCount(3)
})

test('빈 캔버스 두 탭에서 동시에 편집하면 한 탭만 저장한다', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([page.goto('/'), other.goto('/')])
  await Promise.all([drawFirstRectangle(page), drawFirstRectangle(other)])
  await expect
    .poll(async () => {
      const flags = await Promise.all(
        [page, other].map((tab) => tab.getByText('다른 탭의 저장본을 보호하기', { exact: false }).isVisible()),
      )
      return flags.filter(Boolean).length
    })
    .toBe(1)
  const savedId = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drawings[0].id, stored)
  const firstId = await drawingsOn(page).getAttribute('id')
  const secondId = await drawingsOn(other).getAttribute('id')
  expect(secondId).not.toBe(firstId)
  expect([firstId, secondId]).toContain(savedId)
})

test('선 굵기를 마우스로 조절하다 Escape를 눌러도 다음 편집은 저장된다', async ({ page }) => {
  await page.goto('/')
  await drawFirstRectangle(page)
  await storageCount(page, 1)
  const width = page.getByRole('slider', { name: '선 굵기' })
  await expect(width).toHaveValue('1')
  const slider = await width.boundingBox()
  if (!slider) throw new Error('Stroke width is not visible')
  await page.mouse.move(slider.x + 12, slider.y + slider.height / 2)
  await page.mouse.down()
  await page.mouse.move(slider.x + slider.width * 0.73, slider.y + slider.height / 2, { steps: 8 })
  await expect(width).not.toHaveValue('1')
  await page.keyboard.press('Escape')
  await expect(width).toBeHidden()
  await page.mouse.up()
  await page.getByRole('button', { name: '속성', exact: true }).click()
  await expect(width).toHaveValue('1')
  await width.press('ArrowRight')
  await expect(width).toHaveValue('2')
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))?.drawings[0]?.strokeWidth === 2, stored)
  await page.reload()
  await page.mouse.click(280, 250)
  await expect(width).toHaveValue('2')
})
