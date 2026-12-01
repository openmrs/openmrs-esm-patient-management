import React from 'react';
import { vi, describe, expect, it, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema<ConfigObject>(configSchema));
    mockUseQueuesMutable.mockReturnValue({
      queues: [
        {
          uuid: 'queue-1',
          name: 'Triage Queue',
          display: 'Triage Queue',
          description: 'Triage service queue',
          service: { uuid: 'service-1', display: 'Triage' },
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
          queue: { uuid: 'queue-1', display: 'Triage Queue' },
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
    expect(screen.getByRole('table', { name: 'Queues' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Queue rooms' })).toBeInTheDocument();
    expect(screen.getByText('Triage service queue')).toBeInTheDocument();
    expect(screen.getByText('Room A')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add queue$/i }));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-service-form');

    await user.click(screen.getByRole('button', { name: /add queue room/i }));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-room-workspace');

    const actionMenus = screen.getAllByRole('button', { name: /options/i });
    await user.click(actionMenus[0]);
    await user.click(screen.getByText('Edit'));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-service-form', {
      queue: expect.objectContaining({ uuid: 'queue-1', name: 'Triage Queue' }),
    });

    await user.click(actionMenus[1]);
    await user.click(screen.getByText('Edit'));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('service-queues-room-workspace', {
      queueRoom: expect.objectContaining({ uuid: 'room-1', name: 'Room A' }),
    });
  });
});
