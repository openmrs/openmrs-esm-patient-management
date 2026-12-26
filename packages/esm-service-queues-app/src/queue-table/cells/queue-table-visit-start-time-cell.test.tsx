import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { mockQueueEntryAlice } from '__mocks__';
import { type Visit } from '@openmrs/esm-framework';
import { type QueueEntry } from '../../types';
import { getVisitStartTime, QueueTableVisitStartTimeCell } from './queue-table-visit-start-time-cell.component';

function renderVisitStartTimeCell(visit: Visit | undefined) {
  const queueEntry = { ...mockQueueEntryAlice, visit } as QueueEntry;

  return render(<QueueTableVisitStartTimeCell queueEntry={queueEntry} />);
}

describe('QueueTableVisitStartTimeCell', () => {
  it('shows the visit start time when the queue entry has a visit', () => {
    const { container } = renderVisitStartTimeCell(mockQueueEntryAlice.visit);

    expect(container.textContent).not.toBe('--');
    expect(container.textContent).toMatch(/2022/);
  });

  it('shows "--" instead of throwing when the queue entry has no visit', () => {
    const { container } = renderVisitStartTimeCell(undefined);

    expect(container.textContent).toBe('--');
  });

  it('shows "--" when the visit has no start datetime', () => {
    const visitWithoutStart = { ...mockQueueEntryAlice.visit, startDatetime: null } as Visit;
    const { container } = renderVisitStartTimeCell(visitWithoutStart);

    expect(container.textContent).toBe('--');
  });

  it('returns "--" as the filterable value for a queue entry without a visit', () => {
    expect(getVisitStartTime({ ...mockQueueEntryAlice, visit: undefined } as QueueEntry)).toBe('--');
  });
});
