import { beforeEach, describe, expect, it, vi } from 'vitest';
import { utils, writeFile, type WorkBook } from 'xlsx';
import { fetchCurrentPatient, getConfig, translateFrom } from '@openmrs/esm-framework';
import { type Appointment, type UnscheduledAppointment } from '../../types';
import { exportAppointmentsToSpreadsheet, exportUnscheduledAppointmentsToSpreadsheet } from '../excel';

vi.mock('@openmrs/esm-framework', async () => ({
  ...((await vi.importActual('@openmrs/esm-framework')) as object),
  getConfig: vi.fn(),
  fetchCurrentPatient: vi.fn(),
}));

vi.mock('xlsx', async () => ({
  ...((await vi.importActual('xlsx')) as object),
  writeFile: vi.fn(),
}));

const mockWriteFile = vi.mocked(writeFile);
const mockGetConfig = vi.mocked(getConfig);
const mockFetchCurrentPatient = vi.mocked(fetchCurrentPatient);
const mockTranslateFrom = vi.mocked(translateFrom);

// The gender codes OpenMRS stores, and what the spreadsheet should show for each one
const genderCases: Array<[string | undefined, string | undefined]> = [
  ['M', 'Male'],
  ['F', 'Female'],
  ['O', 'Other'],
  ['U', 'Unknown'],
  [undefined, undefined],
];

function exportedRows(): Array<Record<string, unknown>> {
  const [workbook] = mockWriteFile.mock.calls[0] as [WorkBook, string];
  return utils.sheet_to_json(workbook.Sheets['Appointment list']);
}

describe('exportAppointmentsToSpreadsheet', () => {
  beforeEach(() => {
    mockGetConfig.mockResolvedValue({ includePhoneNumberInExcelSpreadsheet: false });
    mockFetchCurrentPatient.mockResolvedValue({} as fhir.Patient);
    mockTranslateFrom.mockImplementation((_module, _key, fallback) => fallback);
  });

  it.each(genderCases)('exports gender %s as %s', async (code, label) => {
    const appointment = {
      uuid: 'appointment-1',
      patient: { uuid: 'patient-1', name: 'Test Patient', gender: code, age: 30, identifier: '1234' },
      service: { name: 'Outpatient' },
      startDateTime: new Date('2026-01-15T10:00:00Z').getTime(),
    } as unknown as Appointment;

    await exportAppointmentsToSpreadsheet([appointment], []);

    expect(exportedRows()[0].Gender).toBe(label);
  });
});

describe('exportUnscheduledAppointmentsToSpreadsheet', () => {
  beforeEach(() => {
    mockTranslateFrom.mockImplementation((_module, _key, fallback) => fallback);
  });

  it.each(genderCases)('exports gender %s as %s', (code, label) => {
    const appointment = {
      name: 'Test Patient',
      gender: code,
      age: 30,
      phoneNumber: '123',
      identifier: '1234',
    } as unknown as UnscheduledAppointment;

    exportUnscheduledAppointmentsToSpreadsheet([appointment], 'Unscheduled');

    expect(exportedRows()[0].Gender).toBe(label);
  });
});
