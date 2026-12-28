// Renders public/app-icon.svg to the PNG icons the home-screen app needs.
// Usage: node scripts/make-icons.mjs  (needs Playwright's Chromium installed)
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const pub = fileURLToPath(new URL('../public/', import.meta.url))
const svg = await readFile(pub + 'app-icon.svg', 'utf8')
const browser = await chromium.launch()
for (const [name, size] of [['icon-180.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>html,body{margin:0}</style><img width="${size}" height="${size}"
    src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`)
  await page.screenshot({ path: pub + name })
  await page.close()
  console.log('wrote public/' + name)
}
await browser.close()
