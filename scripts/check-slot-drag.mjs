import { chromium, devices } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const SESSION = '11111111-cccc-0000-0000-000000000001';

async function signIn(page) {
	await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
	await page.getByText(/Sign in|登入/).waitFor({ timeout: 30000 });
	await page.getByRole('button', { name: /^(Coach|教練)$/ }).click();
	await page.waitForURL(/\/app/, { timeout: 20000 });
}

async function openBuilder(page) {
	await page.goto(`${BASE}/app/sessions/${SESSION}`, { waitUntil: 'networkidle' });
	await page.locator('.slot-card').first().waitFor({ timeout: 30000 });
	while ((await page.locator('.slot-card').count()) < 3) {
		await page.locator('.add-slot-row .chip').first().click();
		await page.getByRole('button', { name: /Confirm slot|確認欄位/ }).click();
		await page.waitForTimeout(250);
		if ((await page.locator('.slot-card.slot-expanded').count()) > 0) {
			await page.locator('.slot-card.slot-expanded .slot-summary').click();
			await page.waitForTimeout(150);
		}
	}
}

async function names(page) {
	return page.locator('.slot-card strong').allInnerTexts();
}

async function safeBox(page, index) {
	const card = page.locator('.slot-card').nth(index);
	await card.evaluate((node) => node.scrollIntoView({ block: 'center' }));
	await page.waitForTimeout(80);
	const box = await card.boundingBox();
	if (!box) throw new Error(`missing card ${index}`);
	const navTop = await page.evaluate(() => {
		const nav = document.querySelector('nav.nav');
		return nav ? nav.getBoundingClientRect().top : window.innerHeight;
	});
	if (box.y + 24 > navTop - 8) {
		await page.evaluate(() => window.scrollBy(0, 80));
		await page.waitForTimeout(80);
	}
	return (await card.boundingBox()) ?? box;
}

async function longPressDrag(page, fromIndex, toIndex) {
	const source = await safeBox(page, fromIndex);
	const target = await page.locator('.slot-card').nth(toIndex).boundingBox();
	if (!target) throw new Error('missing target');
	const startX = source.x + source.width / 2;
	const startY = source.y + 24;
	const endX = target.x + target.width / 2;
	const endY = Math.min(target.y + 24, (await page.evaluate(() => window.innerHeight)) - 90);
	const before = (await names(page)).join('|');
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchStart',
		touchPoints: [{ x: startX, y: startY }]
	});
	await page.waitForTimeout(420);
	if ((await page.locator('body.slot-dragging').count()) === 0) {
		throw new Error(`card ${fromIndex} did not lift`);
	}
	for (let i = 1; i <= 8; i += 1) {
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [
				{
					x: startX + ((endX - startX) * i) / 8,
					y: startY + ((endY - startY) * i) / 8
				}
			]
		});
		await page.waitForTimeout(35);
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await page.waitForTimeout(300);
	const after = (await names(page)).join('|');
	if (after === before) throw new Error(`card ${fromIndex} -> ${toIndex} did not reorder`);
}

async function swipeScroll(page) {
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.waitForTimeout(80);
	const card = await page.locator('.slot-card').first().boundingBox();
	if (!card) throw new Error('missing first card for swipe');
	const x = card.x + card.width / 2;
	const y = card.y + 24;
	const before = await page.evaluate(() => window.scrollY);
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchStart',
		touchPoints: [{ x, y }]
	});
	for (let i = 1; i <= 6; i += 1) {
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x, y: y - i * 18 }]
		});
		await page.waitForTimeout(20);
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await page.waitForTimeout(200);
	const after = await page.evaluate(() => window.scrollY);
	if (after <= before) throw new Error('quick swipe did not scroll');
	if ((await page.locator('.slot-card.slot-expanded').count()) !== 0) {
		throw new Error('quick swipe expanded a card');
	}
}

async function tapExpand(page) {
	await page.evaluate(() => window.scrollTo(0, 0));
	await safeBox(page, 0);
	const pattern = await page.locator('.slot-card').first().locator('.slot-pattern').boundingBox();
	if (!pattern) throw new Error('missing pattern label');
	await page.touchscreen.tap(pattern.x + 8, pattern.y + pattern.height / 2);
	await page.waitForTimeout(200);
	if ((await page.locator('.slot-card.slot-expanded').count()) !== 1) {
		throw new Error('tap did not expand');
	}
	const expandedPattern = await page
		.locator('.slot-card.slot-expanded')
		.locator('.slot-pattern')
		.boundingBox();
	if (!expandedPattern) throw new Error('missing expanded pattern label');
	await page.touchscreen.tap(expandedPattern.x + 8, expandedPattern.y + expandedPattern.height / 2);
}

async function run(label, device) {
	const browser = await chromium.launch({
		executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
		args: ['--no-sandbox', '--disable-dev-shm-usage']
	});
	const context = await browser.newContext({ ...device, locale: 'en-US' });
	const page = await context.newPage();
	await signIn(page);
	await openBuilder(page);
	await longPressDrag(page, 0, 2);
	await longPressDrag(page, 2, 0);
	await longPressDrag(page, 1, 2);
	await swipeScroll(page);
	await tapExpand(page);
	await browser.close();
	console.log(`${label}: drag, swipe, and tap passed`);
}

await run('iPhone 13', devices['iPhone 13']);
await run('Pixel 7', devices['Pixel 7']);
