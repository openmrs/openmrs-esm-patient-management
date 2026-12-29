import { type FieldPath } from 'react-hook-form';
import { type FormValues } from '../patient-registration.types';

/**
 * For each field that the registration form validates through React Hook Form, the other fields whose errors depend
 * on its value in the validation schema. They are the `deps` of the field's `useController`: React Hook Form
 * validates them again after the controller's `onChange` or `onBlur`, so a change shows or clears the error of a
 * related field at once. `setValue` does not use them.
 */
export const validationDeps: Partial<Record<FieldPath<FormValues>, Array<FieldPath<FormValues>>>> = {
  birthdate: ['deathDate'],
  yearsEstimated: ['monthsEstimated'],
  isDead: ['deathDate', 'deathTime', 'deathTimeFormat', 'deathCause', 'nonCodedCauseOfDeath'],
  deathTime: ['deathDate'],
  deathTimeFormat: ['deathDate'],
  deathCause: ['nonCodedCauseOfDeath'],
};
