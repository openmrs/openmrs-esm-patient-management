import React from 'react';
import { vi, describe, expect, it, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getDefaultsFromConfigSchema, launchWorkspace2, useConfig } from '@openmrs/esm-framework';
import { type ConfigObject, configSchema } from '../../config-schema';
import { useQueueRooms, useQueuesMutable } from '../queue-admin.resource';
import ManageQueues from './manage-queues.component';

const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockUseQueuesMutable = vi.mocked(useQueuesMutable);
const mockUseQueueRooms = vi.mocked(useQueueRooms);

vi.mock('../queue-admin.resource', () => ({
  useQueuesMutable: vi.fn(),
  useQueueRooms: vi.fn(),
}));

describe('ManageQueues', () => {
  beforeEach(() => {
    mockLaunchWorkspace2.mockClear();
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema<ConfigObject>(configSchema));
    mockUseQueuesMutable.mockReturnValue({
      queues: [
        {
          uuid: 'queue-1',
          name: 'Alpha Queue',
          display: 'Alpha Queue',
          description: 'Alpha service queue',
          service: { uuid: 'service-1', display: 'Triage' },
          location: { uuid: 'loc-1', display: 'Outpatient Clinic' },
          allowedPriorities: [],
          allowedStatuses: [],
        },
        {
          uuid: 'queue-2',
          name: 'Zulu Queue',
          display: 'Zulu Queue',
          description: 'Zulu service queue',
          service: { uuid: 'service-2', display: 'Consultation' },
          location: { uuid: 'loc-1', display: 'Outpatient Clinic' },
          allowedPriorities: [],
          allowedStatuses: [],
        },
      ],
      isLoading: false,
      error: undefined,
    } as unknown as ReturnType<typeof useQueuesMutable>);
    mockUseQueueRooms.mockReturnValue({
      queueRooms: [
        {
          uuid: 'room-1',
          name: 'Room A',
          display: 'Room A',
          description: 'Primary triage room',
          queue: { uuid: 'queue-1', display: 'Alpha Queue' },
        },
        {
          uuid: 'room-2',
          name: 'Room Z',
          display: 'Room Z',
          description: 'Secondary consultation room',
          queue: { uuid: 'queue-2', display: 'Zulu Queue' },
        },
      ],
      isLoading: false,
      error: undefined,
    } as unknown as ReturnType<typeof useQueueRooms>);
  });

  it('lists queues and queue rooms with add and edit actions', async () => {
    const user = userEvent.setup();
    render(<ManageQueues />);

    expect(screen.getByRole('heading', { name: 'Queues' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Queue rooms' })).toBeInTheDocument();

    const queuesTable = screen.getByRole('table', { name: 'Queues' });
    const queueRoomsTable = screen.getByRole('table', { name: 'Queue rooms' });
    expect(within(queuesTable).getByText('Alpha service queue')).toBeInTheDocument();
    expect(within(queuesTable).getByText('Zulu service queue')).toBeInTheDocument();
    expect(within(queueRoomsTable).getByText('Room A')).toBeInTheDocument();
    expect(within(queueRoomsTable).getByText('Room Z')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add queue$/i }));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-service-form');

    await user.click(screen.getByRole('button', { name: /add queue room/i }));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-room-workspace');

    await user.click(within(queuesTable).getAllByRole('button', { name: /options/i })[0]);
    await user.click(screen.getByText('Edit'));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-service-form', {
      queue: expect.objectContaining({ uuid: 'queue-1', name: 'Alpha Queue' }),
    });

    await user.click(within(queueRoomsTable).getAllByRole('button', { name: /options/i })[0]);
    await user.click(screen.getByText('Edit'));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-room-workspace', {
      queueRoom: expect.objectContaining({ uuid: 'room-1', name: 'Room A' }),
    });
  });

  it('opens the edit workspace for the displayed record after sorting', async () => {
    const user = userEvent.setup();
    render(<ManageQueues />);

    const queuesTable = screen.getByRole('table', { name: 'Queues' });
    const queueNameHeader = within(queuesTable).getByRole('button', { name: /name/i });
    await user.click(queueNameHeader);
    await user.click(queueNameHeader);

    const firstQueueRow = within(queuesTable).getAllByRole('row')[1];
    expect(within(firstQueueRow).getByText('Zulu Queue')).toBeInTheDocument();
    await user.click(within(firstQueueRow).getByRole('button', { name: /options/i }));
    await user.click(screen.getByText('Edit'));
    expect(mockLaunchWorkspace2).toHaveBeenLastCalledWith('service-queues-service-form', {
      queue: expect.objectContaining({ uuid: 'queue-2', name: 'Zulu Queue' }),
    });

    const queueRoomsTable = screen.getByRole('table', { name: 'Queue rooms' });
    const roomNameHeader = within(queueRoomsTable).getByRole('button', { name: /name/i });
    await user.click(roomNameHeader);
    await user.click(roomNameHeader);

    const firstRoomRow = within(queueRoomsTable).getAllByRole('row')[1];
    expect(within(firstRoomRow).getByText('Room Z')).toBeInTheDocument();
    await user.click(within(firstRoomRow).getByRole('button', { name: /options/i }));
    await user.click(screen.getByText('Edit'));
    expect(mockLaunchWorkspace2).toHaveBeenLastCalledWith('service-queues-room-workspace', {
      queueRoom: expect.objectContaining({ uuid: 'room-2', name: 'Room Z' }),
    });
  });
});
