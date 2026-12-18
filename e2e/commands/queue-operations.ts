import dayjs from 'dayjs';
import { type APIRequestContext, expect } from '@playwright/test';
import { type QueueEntry } from './types';

// Queues, priorities and statuses differ between distros, so we hardcode neither their UUIDs nor their names. The queue
// status comes from E2E_QUEUE_STATUS_UUID: it has to be one that lists the entry as waiting, rather than in service or
// finished, and nothing in the backend marks which that is. We use the first queue at the login location that allows
// it, along with the first priority that queue allows.

interface TestQueue {
  uuid: string;
  name: string;
  priority: { uuid: string; display: string };
  status: { uuid: string; display: string };
}

/** Finds a queue at the login location that allows the E2E_QUEUE_STATUS_UUID status, with its first allowed priority. */
export const findTestQueue = async (api: APIRequestContext): Promise<TestQueue> => {
  const locationUuid = process.env.E2E_LOGIN_DEFAULT_LOCATION_UUID;
  const statusUuid = process.env.E2E_QUEUE_STATUS_UUID;
  if (!statusUuid) {
    throw new Error('E2E_QUEUE_STATUS_UUID must be set to the UUID of the status for patients waiting in a queue');
  }
  // The backend filters queues by location and pages its results, so ask for just this location's queues and keep
  // reading pages until one matches.
  const pageSize = 50;
  for (let startIndex = 0; ; startIndex += pageSize) {
    const queuesRes = await api.get(
      `queue?location=${locationUuid}&limit=${pageSize}&startIndex=${startIndex}&v=custom:(uuid,name,allowedPriorities:(uuid,display),allowedStatuses:(uuid,display))`,
    );
    await expect(queuesRes.ok()).toBeTruthy();
    const { results: queues } = (await queuesRes.json()) as {
      results: Array<{
        uuid: string;
        name: string;
        allowedPriorities: Array<{ uuid: string; display: string }>;
        allowedStatuses: Array<{ uuid: string; display: string }>;
      }>;
    };

    for (const queue of queues) {
      const [priority] = queue.allowedPriorities;
      const status = queue.allowedStatuses.find((s) => s.uuid === statusUuid);
      if (priority && status) {
        return { uuid: queue.uuid, name: queue.name, priority, status };
      }
    }

    if (queues.length < pageSize) {
      break;
    }
  }

  throw new Error(
    `Expected a queue at location ${locationUuid} that allows the status ${statusUuid} and at least one priority`,
  );
};

/** Adds a patient to a queue. The visit must be active, otherwise the backend rejects the entry. */
export const addQueueEntry = async (
  api: APIRequestContext,
  patientId: string,
  visitUuid: string,
): Promise<QueueEntry> => {
  const queue = await findTestQueue(api);
  const queueEntryRes = await api.post('queue-entry', {
    data: {
      queue: queue.uuid,
      patient: patientId,
      visit: visitUuid,
      priority: queue.priority.uuid,
      status: queue.status.uuid,
      startedAt: dayjs().format('YYYY-MM-DDTHH:mm:ss.SSSZZ'),
    },
  });

  await expect(queueEntryRes.ok()).toBeTruthy();
  return await queueEntryRes.json();
};
