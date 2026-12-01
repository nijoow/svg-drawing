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
