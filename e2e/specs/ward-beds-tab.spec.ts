import { expect, type APIRequestContext } from '@playwright/test';
import { bedLocation, deleteBed, generateBedType, retireBedType } from '../commands';
import { type Bed, type BedType } from '../commands/types';
import { wardTest as test } from '../core';
import { WardPage } from '../pages';
import { BedAdministrationPage } from '../pages/bed-administration-page';

let bed: Bed;
let bedType: BedType;

const getAvailableBedPosition = async (api: APIRequestContext, locationUuid: string) => {
  const occupiedPositions = new Set<string>();
  let startIndex = 0;
  let hasNextPage = true;

  while (hasNextPage) {
    const response = await api.get(
      `/openmrs/ws/rest/v1/bed?locationUuid=${locationUuid}&v=full&startIndex=${startIndex}`,
    );
    expect(response.ok()).toBeTruthy();
    const { results, links } = (await response.json()) as {
      results: Array<{ row: number; column: number }>;
      links?: Array<{ rel: string }>;
    };
    results.forEach(({ row, column }) => occupiedPositions.add(`${row}:${column}`));
    startIndex += results.length;
    hasNextPage = results.length > 0 && Boolean(links?.some((link) => link.rel === 'next'));
  }

  for (let row = 1; row <= 100; row++) {
    for (let column = 1; column <= 100; column++) {
      if (!occupiedPositions.has(`${row}:${column}`)) {
        return { row, column };
      }
    }
  }

  throw new Error(`No available bed position found for location ${locationUuid}`);
};

test.beforeEach(async ({ api }) => {
  bedType = await generateBedType(api);
});

test.afterEach(async ({ api }) => {
  if (bedType?.uuid) {
    await retireBedType(api, bedType.uuid, 'Retired during automated testing');
  }
  if (bed?.uuid) {
    await deleteBed(api, bed);
  }
});

test('Add a bed from the Beds tab and see it in the ward view', async ({ page, api }) => {
  const wardPage = new WardPage(page);
  const bedAdministration = new BedAdministrationPage(page);
  const location = await bedLocation(api);

  await test.step('When I visit the ward page', async () => {
    await wardPage.goTo();
  });

  await test.step('And I open the Beds tab', async () => {
    await wardPage.openBedsTab();
    await expect(page.locator('[class*="headerActions"]').getByRole('button', { name: /^Add bed$/ })).toBeVisible();
  });

  await test.step('And I click the "Add bed" button', async () => {
    await page
      .locator('[class*="headerActions"]')
      .getByRole('button', { name: /^Add bed$/ })
      .click();
  });

  await test.step('And I enter the bed details', async () => {
    const bedNumber = `W_${Date.now().toString().slice(-6)}`.slice(0, 10);
    const { row, column } = await getAvailableBedPosition(api, location.uuid);
    await bedAdministration.bedNumberInput().fill(bedNumber);
    await bedAdministration.bedRowInput().fill(row.toString());
    await bedAdministration.bedColumnInput().fill(column.toString());
    await bedAdministration.occupancyStatusInput().selectOption({ value: 'AVAILABLE' });
    await bedAdministration.bedTypeInput().selectOption(bedType.name);
    bed = { bedNumber } as Bed;
  });

  await test.step('Then the location defaults to the current ward', async () => {
    await expect(bedAdministration.bedLocationInput()).toHaveValue(location.display);
  });

  await test.step('And I save the bed', async () => {
    const bedResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/bed') && res.request().method() === 'POST',
    );
    await bedAdministration.saveAndCloseButton().click();
    const bedResponse = await bedResponsePromise;
    const bedBody = await bedResponse.json();
    expect(bedBody.uuid, 'Expected bed POST response to include UUID').toBeTruthy();
    bed.uuid = bedBody.uuid;
    await expect(page.getByText('Bed created successfully')).toBeVisible();
  });

  await test.step('And I open the Ward view tab', async () => {
    await wardPage.openWardViewTab();
    await expect(page.locator(`#bed-${bed.bedNumber}`)).toBeVisible();
  });
});
