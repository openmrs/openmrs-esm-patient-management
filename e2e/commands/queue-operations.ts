import dayjs from 'dayjs';
import { type APIRequestContext, expect } from '@playwright/test';
import { type QueueEntry } from './types';

// Queues, priorities and statuses differ between backends, so rather than hardcoding their UUIDs we look them up. The
// queue is any one at the login location that allows these priority and status, which the UI also shows by name.
const priorityName = 'Not Urgent';
const statusName = 'Waiting';

interface TestQueue {
  uuid: string;
  name: string;
  priority: { uuid: string; display: string };
  status: { uuid: string; display: string };
}

/** Finds a queue at the login location that accepts the "Not Urgent" priority and the "Waiting" status. */
export const findTestQueue = async (api: APIRequestContext): Promise<TestQueue> => {
  const locationUuid = process.env.E2E_LOGIN_DEFAULT_LOCATION_UUID;
  const queuesRes = await api.get(
    'queue?v=custom:(uuid,name,location:(uuid),allowedPriorities:(uuid,display),allowedStatuses:(uuid,display))',
  );
  await expect(queuesRes.ok()).toBeTruthy();
  const { results: queues } = (await queuesRes.json()) as {
    results: Array<{
      uuid: string;
      name: string;
      location: { uuid: string };
      allowedPriorities: Array<{ uuid: string; display: string }>;
      allowedStatuses: Array<{ uuid: string; display: string }>;
    }>;
  };

  for (const queue of queues) {
    const priority = queue.allowedPriorities.find((p) => p.display === priorityName);
    const status = queue.allowedStatuses.find((s) => s.display === statusName);
    if (queue.location?.uuid === locationUuid && priority && status) {
      return { uuid: queue.uuid, name: queue.name, priority, status };
    }
  }

  throw new Error(
    `Expected a queue at location ${locationUuid} that allows the "${priorityName}" priority and the "${statusName}" status`,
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
