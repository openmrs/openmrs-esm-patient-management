import { expect, type Page } from '@playwright/test';
import { type Visit } from '@openmrs/esm-framework';
import { addQueueEntry, startVisit } from '../commands';
import { type QueueEntry } from '../commands/types';
import { test } from '../core';
import { ServiceQueuesPage } from '../pages';

// Expanding a queue entry renders the Current visit tab. Its vitals and visit note buttons launch the chart's
// encounter workspace, which hosts the form owned by the vitals and notes apps. Those apps' configs only load once
// their extensions do, so this also guards against the expanded row blanking the page while it waits on them.

let activeVisit: Visit;
let queueEntry: QueueEntry;

test.beforeEach(async ({ api, patient }) => {
  // A queue entry needs an active visit.
  activeVisit = await startVisit(api, patient.uuid);
  queueEntry = await addQueueEntry(api, patient.uuid, activeVisit.uuid);
});

// Void what we created, newest first. (The `patient` fixture deletes the patient itself, visits and all.) Each is
// guarded so that a setup failure part-way through still tears down whatever did get created.
test.afterEach(async ({ api }) => {
  for (const path of [
    queueEntry?.uuid && `queue-entry/${queueEntry.uuid}`,
    activeVisit?.uuid && `visit/${activeVisit.uuid}`,
  ]) {
    if (path) {
      await api.delete(path);
    }
  }
});

const expandQueueEntry = async (page: Page, patientName: string) => {
  const serviceQueuesPage = new ServiceQueuesPage(page);

  await serviceQueuesPage.gotoWaitingList();
  // Filter rather than scan the table: the server may already have more entries than fit on a page.
  await page.getByRole('searchbox', { name: /filter table/i }).fill(patientName);
  const patientRow = page.getByRole('row').filter({ has: page.getByRole('link', { name: patientName }) });
  await expect(patientRow).toBeVisible();
  await patientRow.getByRole('button', { name: /expand current row/i }).click();
};

test('Expand a queue entry and open the vitals and visit note workspaces from its Current visit tab', async ({
  page,
  patient,
}) => {
  const [firstName, lastName] = patient.person.display.split(' ');
  const workspace = page.locator('#omrs-workspaces-container');

  await test.step("When I expand the patient's queue entry on the waiting list", async () => {
    await expandQueueEntry(page, `${firstName} ${lastName}`);
  });

  await test.step('Then I should see the Current visit tab, with the page still rendered', async () => {
    await expect(page.getByRole('tab', { name: /current visit/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /visit note form/i })).toBeVisible();
  });

  await test.step('When I click "Record vitals"', async () => {
    // The vitals extension also renders a "Vitals history" link, so match the button by its full name.
    await page.getByRole('button', { name: /^record vitals$/i }).click();
  });

  await test.step('Then the vitals form opens in the workspace', async () => {
    await expect(workspace.getByText(/record vitals and biometrics/i).first()).toBeVisible();
    await expect(page.getByText(/An error has occurred/i)).toHaveCount(0);
  });

  await test.step('When I close the workspace', async () => {
    // Nothing has been entered, so there are no unsaved changes to confirm discarding.
    await workspace
      .getByRole('banner', { name: /workspace header/i })
      .getByRole('button', { name: /^close$/i })
      .click();
    await expect(workspace.getByText(/record vitals and biometrics/i)).toHaveCount(0);
  });

  await test.step('And I click "Visit note form"', async () => {
    await page.getByRole('button', { name: /visit note form/i }).click();
  });

  await test.step('Then the visit note form opens in the workspace', async () => {
    await expect(workspace.getByText(/add visit note/i).first()).toBeVisible();
    await expect(workspace.getByPlaceholder(/write any notes here/i)).toBeVisible();
    await expect(page.getByText(/An error has occurred/i)).toHaveCount(0);
  });
});

test('Saving a visit note from the Current visit tab refreshes the visit summary', async ({ page, patient }) => {
  const [firstName, lastName] = patient.person.display.split(' ');
  const workspace = page.locator('#omrs-workspaces-container');

  await test.step("When I expand the patient's queue entry on the waiting list", async () => {
    await expandQueueEntry(page, `${firstName} ${lastName}`);
    await expect(page.getByRole('tab', { name: /current visit/i })).toBeVisible();
    await expect(page.getByText(/there are no encounters for this visit/i)).toBeVisible();
  });

  await test.step('And I write a visit note and save the form', async () => {
    await page.getByRole('button', { name: /visit note form/i }).click();
    // The form won't save without a primary diagnosis.
    const diagnosisSearch = workspace.getByPlaceholder(/search for a diagnosis/i);
    await diagnosisSearch.fill('Asthma');
    await expect(workspace.getByRole('button', { name: 'Asthma', exact: true })).toBeVisible();
    await diagnosisSearch.press('ArrowDown');
    await page.keyboard.press('Enter');
    // Carbon hides the checkbox input behind its styled box, so click its label instead.
    const primaryCheckbox = workspace.getByRole('group', { name: 'Asthma' }).getByRole('checkbox', { name: 'Primary' });
    await workspace.locator(`label[for="${await primaryCheckbox.getAttribute('id')}"]`).click();
    await expect(primaryCheckbox).toBeChecked();
    await workspace.getByPlaceholder(/write any notes here/i).fill('Note added from the service queues app');
    await workspace.getByRole('button', { name: /save and close/i }).click();
    await expect(page.getByText(/visit note saved/i)).toBeVisible();
  });

  await test.step('Then the visit summary shows the new encounter without a page reload', async () => {
    // The summary is fed by the visit that the Current visit tab fetched, so it only changes if the tab refetches it.
    const currentVisit = page.getByRole('tabpanel', { name: /current visit/i });
    await expect(currentVisit.getByText('Visit Note', { exact: true })).toBeVisible();
    await expect(currentVisit.getByText(/there are no encounters for this visit/i)).toHaveCount(0);
  });
});
