/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { vi, describe, it, expect, beforeEach, type Mock } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { useLayoutType } from '@openmrs/esm-framework';
import { useSWRConfig } from 'swr';
import QueueRoomForm from './queue-room-form.workspace';
import { saveQueueRoom } from './queue-room.resource';

vi.mock('swr', () => ({ useSWRConfig: vi.fn() }));

vi.mock('../../create-queue-entry/hooks/useQueueLocations', () => ({
  useQueueLocations: vi.fn(() => ({
    queueLocations: [
      { id: 'location-a', name: 'Location A' },
      { id: 'location-b', name: 'Location B' },
    ],
  })),
}));

const queuesByLocation: Record<string, Array<{ uuid: string; display: string }>> = {
  'location-a': [{ uuid: 'queue-a', display: 'Queue A' }],
  'location-b': [{ uuid: 'queue-b', display: 'Queue B' }],
};

vi.mock('../../hooks/useQueues', () => ({
  useQueues: vi.fn((locationUuid?: string) => ({ queues: queuesByLocation[locationUuid ?? ''] ?? [] })),
}));

vi.mock('./queue-room.resource', () => ({
  saveQueueRoom: vi.fn().mockResolvedValue({ status: 201 }),
  updateQueueRoom: vi.fn(),
}));

describe('QueueRoomForm location change', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('tablet');
    (useSWRConfig as Mock).mockReturnValue({ mutate: vi.fn() });
    vi.mocked(saveQueueRoom).mockClear();
  });

  it('does not save a queue that belongs to the previously selected location', async () => {
    const user = userEvent.setup();
    render(<QueueRoomForm {...({ closeWorkspace: vi.fn() } as any)} />);

    await user.type(screen.getByLabelText('Queue room name'), 'Room 1');
    await user.selectOptions(screen.getByLabelText('Queue location'), 'location-a');
    await user.selectOptions(screen.getByLabelText(/^queue$/i), 'queue-a');
    await user.selectOptions(screen.getByLabelText('Queue location'), 'location-b');
    await user.click(screen.getByText('Save'));

    expect(saveQueueRoom).not.toHaveBeenCalled();
    expect(await screen.findByText('Queue is required')).toBeInTheDocument();
  });
});
