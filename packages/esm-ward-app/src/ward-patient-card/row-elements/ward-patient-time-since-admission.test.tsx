import React from 'react';
import dayjs from 'dayjs';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Encounter } from '../../types';
import WardPatientTimeSinceAdmission from './ward-patient-time-since-admission.component';

describe('WardPatientTimeSinceAdmission', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the time since admission', () => {
    const encounter = {
      encounterDatetime: dayjs().subtract(2, 'hour').subtract(5, 'minute').toISOString(),
    } as Encounter;

    render(<WardPatientTimeSinceAdmission firstAdmissionOrTransferEncounter={encounter} />);

    expect(screen.getByText('Time since admission: 2 hours')).toBeInTheDocument();
  });

  it('keeps the time since admission current while the card stays on screen', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-23T10:05:00Z'));
    const encounter = { encounterDatetime: '2026-10-23T10:00:00Z' } as Encounter;

    render(<WardPatientTimeSinceAdmission firstAdmissionOrTransferEncounter={encounter} />);

    expect(screen.getByText('Time since admission: 5 minutes')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('Time since admission: 6 minutes')).toBeInTheDocument();
  });

  it('renders nothing without an admission or transfer encounter', () => {
    const { container } = render(<WardPatientTimeSinceAdmission firstAdmissionOrTransferEncounter={null} />);

    expect(container).toBeEmptyDOMElement();
  });
});
