import { describe, expect, it, vi } from 'vitest';
import { utils, writeFile, type WorkBook } from 'xlsx';
import { type Appointment, type UnscheduledAppointment } from '../types';
import { exportAppointmentsToSpreadsheet, exportUnscheduledAppointmentsToSpreadsheet } from './excel';

vi.mock('xlsx', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  writeFile: vi.fn(),
}));

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchCurrentPatient: vi.fn(),
}));

const mockWriteFile = vi.mocked(writeFile);

function getExportedRows() {
  const workbook = mockWriteFile.mock.calls[0][0] as WorkBook;
  return utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets['Appointment list']);
}

describe('exportAppointmentsToSpreadsheet', () => {
  it('exports the gender of each patient', async () => {
    const appointments = ['M', 'F', 'O', 'U'].map(
      (gender, index) =>
        ({
          uuid: `appointment-${index}`,
          startDateTime: '2024-01-15T09:00:00.000+0000',
          patient: { uuid: `patient-${index}`, name: `Patient ${index}`, gender, age: '30', identifier: '100' },
          service: { name: 'General Medicine' },
        }) as unknown as Appointment,
    );

    await exportAppointmentsToSpreadsheet(appointments, []);

    expect(getExportedRows().map((row) => row.Gender)).toEqual(['Male', 'Female', 'Other', 'Unknown']);
  });
});

describe('exportUnscheduledAppointmentsToSpreadsheet', () => {
  it('exports the gender of each patient', () => {
    const appointments: Array<UnscheduledAppointment> = ['M', 'F', 'O', 'U'].map((gender, index) => ({
      name: `Patient ${index}`,
      age: 30,
      gender,
      identifier: '100',
    }));

    exportUnscheduledAppointmentsToSpreadsheet(appointments, 'Unscheduled appointments');

    expect(getExportedRows().map((row) => row.Gender)).toEqual(['Male', 'Female', 'Other', 'Unknown']);
  });
});
