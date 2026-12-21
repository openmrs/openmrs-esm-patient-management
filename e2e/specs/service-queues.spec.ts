import { expect } from '@playwright/test';
import { findTestQueue, startVisit, getPatientIdentifierStr } from '../commands';
import { test } from '../core';
import { ServiceQueuesPage } from '../pages';

test('Add patient with visit to queue', async ({ api, page, patient }) => {
  await startVisit(api, patient.uuid);
  const queue = await findTestQueue(api);
  const serviceQueuesPage = new ServiceQueuesPage(page);
  const firstName = patient.person.display.split(' ')[0];
  const lastName = patient.person.display.split(' ')[1];

  await test.step('When I go to the Service queues page', async () => {
    await serviceQueuesPage.goto();
  });

  await test.step('Then I should see the clinic overview tab selected with the queues table', async () => {
    await expect(page.getByRole('tab', { name: /clinic overview/i })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('table', { name: /queues/i })).toBeVisible();
  });

  await test.step('When I open the waiting list tab', async () => {
    await page.getByRole('tab', { name: /waiting list/i }).click();
  });

  await test.step('And I click on the “Add a patient to this list” button', async () => {
    await page.getByRole('button', { name: 'Add a patient to this list', exact: true }).click();
  });

  await test.step('And I search for the patient', async () => {
    await page.getByTestId('patientSearchBar').click();
    await page.getByTestId('patientSearchBar').fill(getPatientIdentifierStr(patient));
  });

  await test.step('Then the patient should appear in search result', async () => {
    await expect(page.getByRole('button', { name: `${firstName} ${lastName} Male` })).toBeVisible();
  });

  await test.step('When I click on the patient', async () => {
    await page.getByRole('button', { name: `${firstName} ${lastName} Male` }).click();
  });

  await test.step('Then I should be in the "add patient to queue" form', async () => {
    await expect(page.getByText('Queue Location', { exact: true })).toBeVisible();
  });

  await test.step('When I click on the "Back to search results" button', async () => {
    await page.getByRole('button', { name: 'Back to search results' }).click();
  });

  await test.step('Then the patient should appear in search result again', async () => {
    await expect(page.getByRole('button', { name: `${firstName} ${lastName} Male` })).toBeVisible();
  });

  await test.step('When I click on the patient', async () => {
    await page.getByRole('button', { name: `${firstName} ${lastName} Male` }).click();
  });

  await test.step('When I fill out the form and submit', async () => {
    const workspace = page.locator('#omrs-workspaces-container');
    await page
      .getByRole('group', { name: 'Queue Location' })
      .getByLabel('')
      .selectOption(process.env.E2E_LOGIN_DEFAULT_LOCATION_UUID);
    await page.getByRole('group', { name: 'Service' }).getByLabel('').selectOption({ label: queue.name });
    await workspace.getByRole('radio', { name: queue.priority.display, exact: true }).check();
    await workspace.getByRole('button', { name: 'Add patient to queue' }).click();
  });

  await test.step('Then I should see a success message and see the patient in the queue table', async () => {
    await expect(page.getByText(/Queue entry added successfully/i)).toBeVisible();
    await expect(page.getByRole('link', { name: `${firstName} ${lastName}` })).toBeVisible();
  });

  await test.step('Then the row with the patient name should contain the selected priority', async () => {
    const patientRow = page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: `${firstName} ${lastName}` }) });
    await expect(patientRow).toContainText(queue.priority.display);
  });

  await test.step("When I click on the patient's chart", async () => {
    await page.getByRole('link', { name: `${firstName} ${lastName}` }).click();
  });

  await test.step('Then the queue and its priority should be present on the page', async () => {
    await expect(page.getByText(queue.name)).toBeVisible();
    await expect(page.getByText(queue.priority.display)).toBeVisible();
  });
});

test.describe('Manage queues tab', () => {
  let createdQueueUuid: string | undefined;

  test.afterEach(async ({ api }) => {
    if (createdQueueUuid) {
      await api.delete(`queue/${createdQueueUuid}`);
      createdQueueUuid = undefined;
    }
  });

  test('Add a queue from the Manage queues tab', async ({ page }) => {
    const serviceQueuesPage = new ServiceQueuesPage(page);
    const queueName = `Test Queue ${Date.now()}`;

    await test.step('When I go to the Service queues page and open the Manage queues tab', async () => {
      await serviceQueuesPage.goto();
      await page.getByRole('tab', { name: /manage queues/i }).click();
      await expect(page.getByRole('heading', { name: 'Queues' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Queue rooms' })).toBeVisible();
    });

    await test.step('And I click the "Add queue" button', async () => {
      await page.getByRole('button', { name: /^add queue$/i }).click();
    });

    await test.step('And I fill out the queue form and submit', async () => {
      const workspace = page.locator('#omrs-workspaces-container');
      await workspace.getByLabel(/queue name/i).fill(queueName);
      await workspace.getByLabel(/select a service type/i).selectOption({ index: 1 });
      await workspace.getByLabel(/select a location/i).selectOption(process.env.E2E_LOGIN_DEFAULT_LOCATION_UUID);
      await workspace.getByLabel(/description/i).fill('Queue created in e2e test');

      const createQueuePromise = page.waitForResponse(
        (res) => res.url().includes('/ws/rest/v1/queue') && res.request().method() === 'POST',
      );
      await workspace.getByRole('button', { name: /^save$/i }).click();
      const createQueueResponse = await createQueuePromise;
      const createdQueue = await createQueueResponse.json();
      expect(createdQueue.uuid, 'Expected queue POST response to include UUID').toBeTruthy();
      createdQueueUuid = createdQueue.uuid;
    });

    await test.step('Then I should see a success message and the new queue in the table', async () => {
      await expect(page.getByText('Queue created', { exact: true })).toBeVisible();
      await expect(page.getByRole('table', { name: /queues/i })).toContainText(queueName);
    });
  });
});
