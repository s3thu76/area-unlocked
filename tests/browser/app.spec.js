import { test as base, expect } from '@playwright/test';
import { pretendOutsideWorld } from './outside-world.js';

/** Every test also fails if the page reports an error, whatever else it was checking. */
const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await use(page);
    expect(errors).toEqual([]);
  },
});

const score = (page) => page.locator('#score');
const isPhone = (page) => page.viewportSize().width < 900;

/** Tick areas in the list, which works the same on every device. */
async function unlock(page, ...names) {
  await page.getByRole('button', { name: 'Choose from a list' }).click();
  const list = page.getByRole('dialog', { name: 'Pick from a list' });
  for (const name of names) {
    await list.getByLabel('Search neighbourhoods').fill(name);
    await list
      .getByRole('checkbox', { name: new RegExp(`^${name}`) })
      .first()
      .check();
  }
  await list.getByRole('button', { name: 'Close' }).click();
}

/** On a phone, the analysis is in a sheet that has to be opened first. */
async function openAnalysis(page) {
  if (isPhone(page)) await page.locator('#sheet-handle').click();
}

test.describe('starting', () => {
  test('offers nine cities and asks nobody for anything yet', async ({ page }) => {
    const asked = await pretendOutsideWorld(page);
    await page.goto('/');
    await expect(page.locator('#city-list button')).toHaveCount(9);
    await expect(page.getByRole('heading', { name: 'Area Unlocked' })).toBeVisible();
    expect(asked).toEqual([]);
  });

  test('uses your location, and gives you the first area for free', async ({ page, context }) => {
    await pretendOutsideWorld(page);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 40.7233, longitude: -74.003 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.locator('#city-name')).toHaveText('New York');
    await expect(score(page)).toHaveText('1 of 273 unlocked');
    await expect(page.locator('#toast')).toContainText('SoHo');
  });

  test('says what to do when location is refused', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (_, refuse) =>
        refuse({ code: 1, PERMISSION_DENIED: 1 });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.locator('#start-message')).toContainText('Pick a city below instead');
    await expect(page.locator('#city-list button').first()).toBeEnabled();
  });
});

test.describe('unlocking', () => {
  test('a tap on the map unlocks an area, and it is still there next time', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'New York' }).click();
    await expect(score(page)).toHaveText('0 of 273 unlocked');

    const { width, height } = page.viewportSize();
    const spot = isPhone(page) ? [width * 0.28, height * 0.52] : [width * 0.25, height * 0.55];
    if (isPhone(page)) await page.touchscreen.tap(...spot);
    else await page.mouse.click(...spot);
    await expect(score(page)).toHaveText('1 of 273 unlocked');

    await page.reload();
    await page.getByRole('button', { name: 'Continue New York' }).click();
    await expect(score(page)).toHaveText('1 of 273 unlocked');
  });

  test('dragging moves the map and unlocks nothing', async ({ page }) => {
    test.skip(isPhone(page), 'needs a mouse');
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'London' }).click();
    await page.mouse.move(400, 400);
    await page.mouse.down();
    await page.mouse.move(250, 330, { steps: 8 });
    await page.mouse.up();
    await page.mouse.wheel(0, -300);
    await expect(score(page)).toHaveText('0 of 251 unlocked');
  });

  test('three areas are enough for a verdict', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'New York' }).click();
    await unlock(page, 'SoHo', 'East Village', 'Astoria', 'Bushwick', 'Greenpoint');
    await expect(score(page)).toHaveText('5 of 273 unlocked');
    await openAnalysis(page);
    await expect(page.locator('#handle-type')).toHaveText('The Last Train Home');
    await expect(page.getByRole('heading', { name: 'What you keep missing' })).toBeVisible();
    await expect(page.locator('.suggestions button')).toHaveCount(3);
  });

  test('clearing a map asks first', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Durham' }).click();
    await unlock(page, 'Duke Forest');
    await openAnalysis(page);
    await page.getByRole('button', { name: 'Clear this map' }).click();
    await expect(score(page)).toHaveText('1 of 64 unlocked');
    await page.getByRole('button', { name: 'Tap again to clear' }).click();
    await expect(score(page)).toHaveText('0 of 64 unlocked');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Durham' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue Durham' })).toBeHidden();
  });

  test('a look at another city keeps the one to continue with', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Durham' }).click();
    await unlock(page, 'Duke Forest');
    await page.getByRole('button', { name: 'Change city' }).click();
    await page.getByRole('button', { name: 'Chicago' }).click();
    await expect(score(page)).toHaveText('0 of 98 unlocked');
    await page.reload();
    await page.getByRole('button', { name: 'Continue Durham' }).click();
    await expect(score(page)).toHaveText('1 of 64 unlocked');
  });
});

test.describe('any other city', () => {
  test('is built on the spot', async ({ page }) => {
    const asked = await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByLabel('Any other city').fill('testville');
    await page.getByRole('button', { name: 'Open' }).click();
    await expect(page.locator('#city-name')).toHaveText('Testville');
    await expect(score(page)).toHaveText('0 of 49 unlocked');
    await unlock(page, 'Suburb Aa', 'Suburb Ab', 'Suburb Ac');
    await expect(score(page)).toHaveText('3 of 49 unlocked');
    expect(asked.some((url) => url.includes('overpass'))).toBe(false);
  });

  test('that does not exist gets a clear answer', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByLabel('Any other city').fill('Nowhereville');
    await page.getByRole('button', { name: 'Open' }).click();
    await expect(page.locator('#start-message')).toContainText('No city called "Nowhereville"');
  });

  test('has to wait when the map service is down', async ({ page }) => {
    await pretendOutsideWorld(page, { places: false });
    await page.goto('/');
    await page.getByLabel('Any other city').fill('testville');
    await page.getByRole('button', { name: 'Open' }).click();
    await expect(page.locator('#start-message')).toContainText("isn't answering right now");
  });
});

test('works without any outside service', async ({ page }) => {
  await pretendOutsideWorld(page, { tiles: false, places: false, search: false });
  await page.goto('/');
  await page.getByRole('button', { name: 'Singapore' }).click();
  await unlock(page, 'Orchard', 'Little India', 'Bugis');
  await expect(score(page)).toHaveText('3 of 81 unlocked');
});

test.describe('sharing', () => {
  test('a link shows the same map to someone else, who can then start their own', async ({
    page,
  }) => {
    await pretendOutsideWorld(page);
    await page.addInitScript(() => {
      window.copied = [];
      const writeText = async (text) => window.copied.push(text);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText } });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Chicago' }).click();
    await unlock(page, 'Loop', 'Wrigleyville', 'Logan Square');
    await openAnalysis(page);
    await page.getByRole('button', { name: 'Copy my map link' }).click();
    const [link] = await page.evaluate(() => window.copied);
    expect(link).toContain('#chi.');

    await page.evaluate(() => localStorage.clear());
    await page.goto('about:blank');
    await page.goto(link);
    await expect(score(page)).toHaveText('3 of 98 unlocked');
    await expect(page.locator('#note')).toContainText("someone else's Chicago");
    await page.getByRole('button', { name: 'Start mine' }).click();
    await expect(score(page)).toHaveText('0 of 98 unlocked');
  });

  test('the picture is the size LinkedIn shows in full', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Mumbai' }).click();
    await unlock(page, 'Colaba', 'Fort', 'Bandra West', 'Juhu');
    await openAnalysis(page);
    await page.getByRole('button', { name: 'Make my picture' }).click();
    const picture = page.getByRole('img', { name: /4 of 99 Mumbai neighbourhoods unlocked/ });
    await expect(picture).toBeVisible();
    const size = await picture.evaluate((image) => [image.naturalWidth, image.naturalHeight]);
    expect(size).toEqual([1080, 1350]);
  });

  test('closing the picture leaves everything where it was', async ({ page }) => {
    await pretendOutsideWorld(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Durham' }).click();
    await unlock(page, 'Duke', 'Trinity Park', 'Downtown');
    await openAnalysis(page);
    const about = page.locator('details', { hasText: 'About the data' });
    await about.locator('summary').click();

    const button = page.getByRole('button', { name: 'Make my picture' });
    await button.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Your picture' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    await expect(about).toHaveAttribute('open', '');
  });
});

test('nothing is wider than the screen', async ({ page }) => {
  await pretendOutsideWorld(page);
  await page.goto('/');
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await overflow()).toBe(0);
  await page.getByRole('button', { name: 'Chennai' }).click();
  await unlock(page, 'Mylapore', 'Adyar', 'Guindy');
  await openAnalysis(page);
  expect(await overflow()).toBe(0);
});
