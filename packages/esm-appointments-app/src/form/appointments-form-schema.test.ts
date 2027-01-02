import { describe, expect, it } from 'vitest';
import { type TFunction } from 'i18next';
import { createAppointmentsFormSchema } from './appointments-form.workspace';

const t = ((key: string) => `translated:${key}`) as unknown as TFunction;

const validValues = {
  duration: 30,
  isAllDayAppointment: false,
  location: 'location-uuid',
  provider: 'provider-uuid',
  appointmentStatus: '',
  appointmentNote: '',
  appointmentType: 'Scheduled',
  selectedService: 'General Medicine service',
  recurringPatternType: 'DAY' as const,
  recurringPatternPeriod: 1,
  recurringPatternDaysOfWeek: [],
  startTime: '09:30',
  timeFormat: 'AM' as const,
  appointmentDateTime: {
    startDate: new Date(2026, 11, 21),
    startDateText: '21/12/2026',
    recurringPatternEndDate: null,
    recurringPatternEndDateText: null,
  },
  formIsRecurringAppointment: false,
  dateAppointmentScheduled: new Date(2026, 11, 20),
};

function messagesFor(values: Record<string, unknown>) {
  const result = createAppointmentsFormSchema(t).safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('createAppointmentsFormSchema', () => {
  it('accepts a complete appointment', () => {
    expect(messagesFor(validValues)).toEqual([]);
  });

  it('translates the required field messages', () => {
    const messages = messagesFor({
      ...validValues,
      location: '',
      provider: '',
      appointmentType: '',
      selectedService: '',
      startTime: '25:00',
    });

    expect(messages).toEqual(
      expect.arrayContaining([
        'translated:locationRequired',
        'translated:providerRequired',
        'translated:appointmentTypeRequired',
        'translated:serviceRequired',
        'translated:invalidTime',
      ]),
    );
  });

  it('translates the duration messages', () => {
    expect(messagesFor({ ...validValues, duration: 0 })).toEqual(['translated:durationErrorMessage']);
    expect(messagesFor({ ...validValues, duration: 1441 })).toEqual(['translated:durationMaxErrorMessage']);
  });

  it('translates the recurring appointment messages', () => {
    expect(messagesFor({ ...validValues, formIsRecurringAppointment: true, recurringPatternPeriod: 0 })).toEqual([
      'translated:recurringAppointmentShouldHaveEndDate',
      'translated:recurringPatternPeriodErrorMessage',
    ]);
  });

  it('translates the message for an issued date after the appointment date', () => {
    expect(messagesFor({ ...validValues, dateAppointmentScheduled: new Date(2026, 11, 22) })).toEqual([
      'translated:dateAppointmentIssuedCannotBeAfterAppointmentDate',
    ]);
  });
});
