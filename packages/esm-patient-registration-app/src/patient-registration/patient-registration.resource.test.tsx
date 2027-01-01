import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { vi, describe, it, expect } from 'vitest';
import { deletePatientPhoto, savePatient } from './patient-registration.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

describe('savePatient', () => {
  it('appends patient uuid in url if provided', () => {
    mockOpenmrsFetch.mockImplementationOnce(() => Promise.resolve({} as any));
    savePatient(null, '1234');
    expect(mockOpenmrsFetch.mock.calls[0][0]).toEqual(`${restBaseUrl}/patient/1234`);
  });

  it('does not append patient uuid in url', () => {
    mockOpenmrsFetch.mockImplementationOnce(() => Promise.resolve({} as any));
    savePatient(null);
    expect(mockOpenmrsFetch.mock.calls[0][0]).toEqual(`${restBaseUrl}/patient/`);
  });
});

describe('deletePatientPhoto', () => {
  it('deletes every existing photo observation for the patient and concept', async () => {
    mockOpenmrsFetch
      .mockResolvedValueOnce({ data: { results: [{ uuid: 'obs-1' }, { uuid: 'obs-2' }] } } as any)
      .mockResolvedValue({ ok: true } as any);

    await deletePatientPhoto('patient-1', 'photo-concept-1');

    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      1,
      `${restBaseUrl}/obs?patient=patient-1&concept=photo-concept-1&v=custom:(uuid)`,
      expect.any(Object),
    );
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      2,
      `${restBaseUrl}/obs/obs-1`,
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      3,
      `${restBaseUrl}/obs/obs-2`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('does not issue delete requests when no photo observations exist', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ data: { results: [] } } as any);

    await deletePatientPhoto('patient-1', 'photo-concept-1');

    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });

  it('rejects when deleting any photo observation fails', async () => {
    const error = new Error('Delete failed');
    mockOpenmrsFetch
      .mockResolvedValueOnce({ data: { results: [{ uuid: 'obs-1' }, { uuid: 'obs-2' }] } } as any)
      .mockResolvedValueOnce({ ok: true } as any)
      .mockRejectedValueOnce(error);

    await expect(deletePatientPhoto('patient-1', 'photo-concept-1')).rejects.toBe(error);
  });
});
