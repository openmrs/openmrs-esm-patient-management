/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '@testing-library/react';
import { useLayoutType } from '@openmrs/esm-framework';
import QueueRoomForm from './queue-room-form.workspace';
import { updateQueueRoom } from './queue-room.resource';

vi.mock('swr', () => ({ useSWRConfig: vi.fn(() => ({ mutate: vi.fn() })) }));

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
const allQueues = Object.values(queuesByLocation).flat();

vi.mock('../../hooks/useQueues', () => ({
  useQueues: vi.fn((locationUuid?: string) => ({
    queues: locationUuid ? (queuesByLocation[locationUuid] ?? []) : allQueues,
  })),
}));

vi.mock('./queue-room.resource', () => ({
  saveQueueRoom: vi.fn(),
  updateQueueRoom: vi.fn().mockResolvedValue({ status: 200 }),
}));

const queueRoom = {
  uuid: 'room-uuid',
  name: 'Room 1',
  description: '',
  queue: { uuid: 'queue-a', display: 'Queue A', location: { uuid: 'location-a', display: 'Location A' } },
};

const renderEditForm = (room = queueRoom) =>
  render(<QueueRoomForm {...({ closeWorkspace: vi.fn(), workspaceProps: { queueRoom: room } } as any)} />);

const queueOptions = () =>
  within(screen.getByLabelText(/^queue$/i))
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('QueueRoomForm in edit mode', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('tablet');
    vi.mocked(updateQueueRoom).mockClear();
  });

  it("shows the location of the room's queue and only that location's queues", () => {
    renderEditForm();

    expect(screen.getByLabelText('Queue location')).toHaveValue('location-a');
    expect(screen.getByLabelText(/^queue$/i)).toHaveValue('queue-a');
    expect(queueOptions()).toEqual(['Select a queue', 'Queue A']);
  });

  it('filters the queues by the location the user picks', async () => {
    const user = userEvent.setup();
    renderEditForm();

    await user.selectOptions(screen.getByLabelText('Queue location'), 'location-b');

    expect(queueOptions()).toEqual(['Select a queue', 'Queue B']);
  });

  it('saves the queue picked for the new location', async () => {
    const user = userEvent.setup();
    renderEditForm();

    await user.selectOptions(screen.getByLabelText('Queue location'), 'location-b');
    await user.selectOptions(screen.getByLabelText(/^queue$/i), 'queue-b');
    await user.click(screen.getByText('Save'));

    await waitFor(() => expect(updateQueueRoom).toHaveBeenCalledWith('room-uuid', 'Room 1', '', 'queue-b'));
  });

  it('clears the queue when the location changes, so the old queue is not saved', async () => {
    const user = userEvent.setup();
    renderEditForm();

    await user.selectOptions(screen.getByLabelText('Queue location'), 'location-b');

    expect(screen.getByLabelText(/^queue$/i)).toHaveValue('');

    await user.click(screen.getByText('Save'));

    expect(await screen.findByText('Queue is required')).toBeInTheDocument();
    expect(updateQueueRoom).not.toHaveBeenCalled();
  });

  it("lists every queue when the room's queue has no location", () => {
    renderEditForm({ ...queueRoom, queue: { uuid: 'queue-a', display: 'Queue A', location: undefined } });

    expect(screen.getByLabelText('Queue location')).toHaveValue('');
    expect(queueOptions()).toEqual(['Select a queue', 'Queue A', 'Queue B']);
  });
});
