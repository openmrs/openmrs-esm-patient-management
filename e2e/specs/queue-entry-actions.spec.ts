import dayjs from 'dayjs';
import { expect, type Page } from '@playwright/test';
import { type Visit } from '@openmrs/esm-framework';
import { addQueueEntry, endVisit, startVisit } from '../commands';
import { test } from '../core';
import { ServiceQueuesPage } from '../pages';

let visit: Visit;

// The waiting list is paginated, so filter it down to the test patient before looking for their row.
async function openWaitingListFor(page: Page, patientName: string) {
  await new ServiceQueuesPage(page).gotoWaitingList();
  await page.getByRole('searchbox', { name: /filter table/i }).fill(patientName);
}

// The In Service section is next to the waiting list table, whose rows also have a link and an actions menu.
function getInServiceSection(page: Page) {
  return page
    .getByRole('tabpanel', { name: 'Waiting list' })
    .locator('> div')
    .filter({ has: page.getByRole('heading', { name: 'In Service' }) });
}

// The In Service section shows only three cards until "View all" is clicked.
async function showAllInServiceCards(page: Page) {
  const inServiceSection = getInServiceSection(page);
  const viewAllButton = inServiceSection.getByRole('button', { name: 'View all' });
  // Wait until the cards have loaded, so "View all" is there if it is needed.
  await inServiceSection.getByRole('button', { name: 'Actions menu' }).first().waitFor();
  if (await viewAllButton.isVisible()) {
    await viewAllButton.click();
  }
}

test.beforeEach(async ({ api, patient }) => {
  visit = await startVisit(api, patient.uuid);
  await addQueueEntry(api, patient.uuid, visit.uuid);
});

test.afterEach(async ({ api, patient }) => {
  // Calling a patient creates a new entry. Explicitly end every open entry for this patient
  // as a safeguard before ending the visit, which also closes its open queue entries.
  const response = await api.get(`queue-entry?patient=${patient.uuid}&isEnded=false`);
  expect(response.ok()).toBeTruthy();
  const { results } = await response.json();
  for (const entry of results) {
    await api.post(`queue-entry/${entry.uuid}`, { data: { endedAt: dayjs().format('YYYY-MM-DDTHH:mm:ss.SSSZZ') } });
  }
  if (visit) {
    await endVisit(api, visit.uuid);
  }
});

test('Call a waiting patient, then undo the call', async ({ page, patient }) => {
  const patientName = patient.person.display;
  const patientRow = page.getByRole('row').filter({ has: page.getByRole('link', { name: patientName }) });
  const inServiceCard = getInServiceSection(page)
    .locator('div')
    .filter({ has: page.getByRole('link', { name: new RegExp(patientName) }) })
    .filter({ has: page.getByRole('button', { name: 'Actions menu' }) })
    .last();

  await test.step('When I open the waiting list', async () => {
    await openWaitingListFor(page, patientName);
  });

  await test.step('Then the patient is in the waiting list', async () => {
    await expect(patientRow).toBeVisible();
  });

  await test.step('When I call the patient and confirm', async () => {
    await patientRow.getByRole('button', { name: 'Call', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Serve', exact: true }).click();
  });

  await test.step("Then the patient's chart opens and they are in service", async () => {
    await expect(page.getByText('Patient attending service')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`patient/${patient.uuid}/chart`));
  });

  await test.step('When I go back to the waiting list', async () => {
    await openWaitingListFor(page, patientName);
  });

  await test.step('Then the patient is shown as in service', async () => {
    await expect(page.getByRole('heading', { name: 'In Service' })).toBeVisible();
    await showAllInServiceCards(page);
    await expect(inServiceCard).toBeVisible();
  });

  await test.step('When I undo the call', async () => {
    // "Undo transition" is only offered once the in-service entry's link to the previous entry has loaded,
    // which can lag just after the call, so reload the list until it is offered.
    await expect(async () => {
      await openWaitingListFor(page, patientName);
      await showAllInServiceCards(page);
      await inServiceCard.getByRole('button', { name: 'Actions menu' }).press('Enter');
      await expect(page.getByRole('menuitem', { name: 'Undo transition' })).toBeVisible({ timeout: 5000 });
    }).toPass();
    await page.getByRole('menuitem', { name: 'Undo transition' }).press('Enter');
    await page.getByRole('dialog').getByRole('button', { name: 'Undo transition', exact: true }).click();
  });

  await test.step('Then the patient is waiting again', async () => {
    await expect(page.getByText('Queue entry transition undo success')).toBeVisible();
    await expect(patientRow).toBeVisible();
    await expect(inServiceCard).toHaveCount(0);
  });
});

test('Remove a patient from the queue', async ({ page, patient }) => {
  const patientName = patient.person.display;
  const patientRow = page.getByRole('row').filter({ has: page.getByRole('link', { name: patientName }) });

  await test.step('When I open the waiting list', async () => {
    await openWaitingListFor(page, patientName);
    await expect(patientRow).toBeVisible();
  });

  await test.step('And I remove the patient from the queue', async () => {
    // The waiting list refreshes on its own, which can close the menu, so reopen it until the item is chosen.
    // The menus are opened with the keyboard because the floating help button can cover them near the bottom of the page.
    await expect(async () => {
      await patientRow.getByRole('button', { name: /options/i }).press('Enter');
      await page.getByRole('menuitem', { name: 'Remove patient' }).press('Enter', { timeout: 5000 });
    }).toPass();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click();
  });

  await test.step('Then the patient is no longer in the waiting list', async () => {
    await expect(page.getByText('Patient removed from queue successfully')).toBeVisible();
    await expect(patientRow).toHaveCount(0);
  });
});
