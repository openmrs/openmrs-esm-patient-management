import dayjs from 'dayjs';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { type z } from 'zod';
import { getConfig } from '@openmrs/esm-framework';
import { type RegistrationConfig } from '../../config-schema';
import { getValidationSchema } from './patient-registration-validation';

const mockGetConfig = vi.mocked(getConfig);

describe('Patient registration validation', () => {
  beforeEach(() => {
    mockGetConfig.mockResolvedValue({
      fieldConfigurations: {
        gender: [
          {
            label: 'M',
            value: 'male',
          },
          {
            label: 'F',
            value: 'female',
          },
          {
            label: 'O',
            value: 'other',
          },
          {
            label: 'U',
            value: 'unknown',
          },
        ],
      },
    });
  });

  const validFormValues = {
    additionalFamilyName: '',
    additionalGivenName: '',
    birthdate: new Date('1990-01-01'),
    birthdateEstimated: false,
    isDead: false,
    causeOfDeath: null,
    deathDate: null,
    email: 'john.doe@example.com',
    familyName: 'Doe',
    gender: 'male',
    givenName: 'John',
    identifiers: {
      nationalId: {
        required: true,
        identifierValue: '123456789',
      },
      passportId: {
        required: false,
        identifierValue: '',
      },
    },
  };

  const validateFormValues = async (formValues) => {
    const config = (await getConfig('@openmrs/esm-patient-registration-app')) as unknown as RegistrationConfig;
    const mockT = (key: string, defaultValue: string) => defaultValue;

    const validationSchema = getValidationSchema(config, mockT);
    return errorsOf(validationSchema, formValues);
  };

  /** Parses the raw values and returns the messages, or undefined when the values are valid. */
  const errorsOf = (validationSchema: z.ZodType<unknown>, formValues) => {
    const result = validationSchema.safeParse(formValues);
    return result.success ? undefined : { errors: result.error.issues.map((issue) => issue.message) };
  };

  it('should allow valid form values', async () => {
    const validationError = await validateFormValues(validFormValues);
    expect(validationError).toBeFalsy();
  });

  it('should require a value for the preferred identifier when preferred selection is enabled', async () => {
    const config = (await getConfig('@openmrs/esm-patient-registration-app')) as unknown as RegistrationConfig;
    const validationSchema = getValidationSchema(
      {
        ...config,
        fieldConfigurations: { ...config.fieldConfigurations, identifier: { allowPreferredSelection: true } },
      },
      (key: string, defaultValue: string) => defaultValue,
    );
    const formValues = {
      ...validFormValues,
      identifiers: {
        ...validFormValues.identifiers,
        passportId: { required: false, preferred: true, identifierValue: '' },
      },
    };

    expect(errorsOf(validationSchema, formValues)).toMatchObject({
      errors: ['Identifier value is required'],
    });
  });

  it('should not require a value for the preferred identifier when preferred selection is disabled', async () => {
    const validationError = await validateFormValues({
      ...validFormValues,
      identifiers: {
        ...validFormValues.identifiers,
        passportId: { required: false, preferred: true, identifierValue: '' },
      },
    });
    expect(validationError).toBeFalsy();
  });

  describe('required auto-generated identifier', () => {
    it('should not require a value for a new identifier that will be generated', async () => {
      const validationError = await validateFormValues({
        ...validFormValues,
        identifiers: {
          ...validFormValues.identifiers,
          openMrsId: { required: true, autoGeneration: true, initialValue: '', identifierValue: '' },
        },
      });
      expect(validationError).toBeFalsy();
    });

    it('should require a value when a saved identifier is cleared', async () => {
      const validationError = await validateFormValues({
        ...validFormValues,
        identifiers: {
          ...validFormValues.identifiers,
          openMrsId: { required: true, autoGeneration: true, initialValue: '1002UU9', identifierValue: '' },
        },
      });
      expect(validationError.errors).toEqual(['Identifier value is required']);
    });

    it('should require a value when the identifier is not auto-generated', async () => {
      const validationError = await validateFormValues({
        ...validFormValues,
        identifiers: {
          ...validFormValues.identifiers,
          openMrsId: { required: true, autoGeneration: false, initialValue: '', identifierValue: '' },
        },
      });
      expect(validationError.errors).toEqual(['Identifier value is required']);
    });
  });

  it('should require givenName', async () => {
    const invalidFormValues = {
      ...validFormValues,
      givenName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Given name is required');
  });

  it('should require familyName', async () => {
    const invalidFormValues = {
      ...validFormValues,
      familyName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Family name is required');
  });

  it('should require additionalGivenName when addNameInLocalLanguage is true', async () => {
    const invalidFormValues = {
      ...validFormValues,
      addNameInLocalLanguage: true,
      additionalGivenName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Given name is required');
  });

  it('should require additionalFamilyName when addNameInLocalLanguage is true', async () => {
    const invalidFormValues = {
      ...validFormValues,
      addNameInLocalLanguage: true,
      additionalFamilyName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Family name is required');
  });

  it('should require gender', async () => {
    const invalidFormValues = {
      ...validFormValues,
      gender: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Gender unspecified');
  });

  it('should allow female as a valid gender', async () => {
    const validFormValuesWithOtherGender = {
      ...validFormValues,
      gender: 'female',
    };
    const validationError = await validateFormValues(validFormValuesWithOtherGender);
    expect(validationError).toBeFalsy();
  });

  it('should allow other as a valid gender', async () => {
    const validFormValuesWithOtherGender = {
      ...validFormValues,
      gender: 'other',
    };
    const validationError = await validateFormValues(validFormValuesWithOtherGender);
    expect(validationError).toBeFalsy();
  });

  it('should allow unknown as a valid gender', async () => {
    const validFormValuesWithOtherGender = {
      ...validFormValues,
      gender: 'unknown',
    };
    const validationError = await validateFormValues(validFormValuesWithOtherGender);
    expect(validationError).toBeFalsy();
  });

  it('should throw an error when date of birth is a future date', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: new Date('2100-01-01'),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Birthday cannot be in future');
  });

  it('should throw an error when date of birth is more than 140 years ago', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: dayjs().subtract(141, 'years').toDate(),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Birthday cannot be more than 140 years ago');
  });

  it('should require yearsEstimated when birthdateEstimated is true', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdateEstimated: true,
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Estimated years required');
  });

  it('should throw an error when monthEstimated is negative', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 0,
      monthsEstimated: -1,
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Estimated months cannot be negative');
  });

  it('should throw an error when yearsEstimated is more than 140', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 141,
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Estimated years cannot be more than 140');
  });

  it('should throw an error when deathDate is in future', async () => {
    const invalidFormValues = {
      ...validFormValues,
      deathDate: new Date('2100-01-01'),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Death date cannot be in future');
  });

  it('should allow deathDate to be the same calendar day as birthdate', async () => {
    const formValues = {
      ...validFormValues,
      birthdate: new Date('1990-01-01'),
      deathDate: new Date('1990-01-01'),
    };
    const validationError = await validateFormValues(formValues);
    expect(validationError).toBeFalsy();
  });

  it('should throw an error when deathDate is the day before birthdate', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: new Date('1990-01-01'),
      deathDate: new Date('1989-12-31'),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('Death date and time cannot be before the birthday');
  });

  it('should allow deathDate to be later than birthdate', async () => {
    const formValues = {
      ...validFormValues,
      birthdate: new Date('1990-01-01'),
      deathDate: new Date('2020-06-15'),
    };
    const validationError = await validateFormValues(formValues);
    expect(validationError).toBeFalsy();
  });

  describe('whitespace-only values', () => {
    it.each(['   ', '\t', '\n'])('should reject whitespace-only givenName (%j)', async (whitespace) => {
      const validationError = await validateFormValues({
        ...validFormValues,
        givenName: whitespace,
      });
      expect(validationError.errors).toContain('Given name is required');
    });

    it.each(['   ', '\t', '\n'])('should reject whitespace-only familyName (%j)', async (whitespace) => {
      const validationError = await validateFormValues({
        ...validFormValues,
        familyName: whitespace,
      });
      expect(validationError.errors).toContain('Family name is required');
    });

    it.each(['   ', '\t', '\n'])(
      'should reject whitespace-only local-language names when addNameInLocalLanguage is true (%j)',
      async (whitespace) => {
        const validationError = await validateFormValues({
          ...validFormValues,
          addNameInLocalLanguage: true,
          additionalGivenName: whitespace,
          additionalFamilyName: whitespace,
        });
        expect(validationError.errors).toEqual(
          expect.arrayContaining(['Given name is required', 'Family name is required']),
        );
      },
    );

    it('should reject whitespace-only values for other required string fields', async () => {
      const validationError = await validateFormValues({
        ...validFormValues,
        gender: '   ',
        identifiers: {
          nationalId: { required: true, identifierValue: '   ' },
        },
        relationships: [{ relatedPersonUuid: '   ', relationshipType: '\t' }],
        isDead: true,
        deathDate: new Date('2020-06-15'),
        deathTime: '\n',
        deathTimeFormat: '   ',
        deathCause: '   ',
      });
      expect(validationError.errors).toEqual(
        expect.arrayContaining([
          'Gender is required',
          'Identifier value is required',
          'Required',
          'Time format is required',
          'Death time is required',
          'Cause of death is required',
        ]),
      );
    });

    it('should allow names with leading or trailing whitespace around valid text', async () => {
      const validationError = await validateFormValues({
        ...validFormValues,
        givenName: ' Paul ',
        familyName: ' Gaihre ',
        addNameInLocalLanguage: true,
        additionalGivenName: '  Local Given  ',
        additionalFamilyName: '  Local Family  ',
      });
      expect(validationError).toBeFalsy();
    });
  });
});
