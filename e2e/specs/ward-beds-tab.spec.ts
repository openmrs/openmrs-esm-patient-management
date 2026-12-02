import { expect } from '@playwright/test';
import { bedLocation, deleteBed, generateBedType, retireBedType } from '../commands';
import { type Bed, type BedType } from '../commands/types';
import { wardTest as test } from '../core';
import { WardPage } from '../pages';
import { BedAdministrationPage } from '../pages/bed-administration-page';

let bed: Bed;
let bedType: BedType;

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
    await expect(page.getByRole('button', { name: /^Add bed$/ })).toBeVisible();
  });

  await test.step('And I click the "Add bed" button', async () => {
    await page
      .locator('[class*="headerActions"]')
      .getByRole('button', { name: /^Add bed$/ })
      .click();
  });

  await test.step('And I enter the bed details', async () => {
    const bedNumber = `W_${Date.now().toString().slice(-6)}`.slice(0, 10);
    const randomPosition = () => Math.floor(Math.random() * 90) + 1;
    await bedAdministration.bedNumberInput().fill(bedNumber);
    await bedAdministration.bedRowInput().fill(randomPosition().toString());
    await bedAdministration.bedColumnInput().fill(randomPosition().toString());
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
    (bed as any).uuid = bedBody.uuid as string;
    await expect(page.getByText('Bed created successfully')).toBeVisible();
  });

  await test.step('And I open the Ward view tab', async () => {
    await wardPage.openWardViewTab();
    await expect(page.locator(`#bed-${bed.bedNumber}`)).toBeVisible();
  });
});
