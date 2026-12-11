import { useCallback, useEffect, useMemo, useRef } from 'react';
import { type Control, type FieldPath, useFormContext, useWatch } from 'react-hook-form';
import { type FormValues } from './patient-registration.types';
import { keepUnchangedObjects } from './form-values-utils';

/**
 * Form helpers over React Hook Form for the registration fields.
 *
 * Some fields are not registered with React Hook Form: they read values with `useWatch` and write with
 * `useFormHelpers` or `useFieldHandlers`. `useFormHelpers` validates the whole form after each write, unless
 * `shouldValidate` is `false`. `useFieldHandlers` gives change and blur handlers: the change handler stores the value
 * from `getChangeValue`, and the blur handler touches the name from `getBlurName`. `useRevalidateOnChange` validates
 * the whole form after each direct `setValue` or field array write.
 *
 * The fields that use React Hook Form directly register with `useController` and write with the controller's
 * `onChange` and `onBlur` (the death date takes its blur handler from `useFieldHandlers`). React Hook Form validates
 * them (`mode: 'all'`), with `validationDeps` for the fields whose errors depend on each other. They use
 * `getChangeValue` to store numbers from number inputs, and `setFieldTouched(name, true, false)` from
 * `useFormHelpers` to mark a field touched without a validation.
 */

export interface FieldHandlers {
  onChange(eventOrValue: unknown): void;
  onBlur(event?: unknown): void;
}

export interface FormHelpers {
  setFieldValue(name: string, value: unknown, shouldValidate?: boolean): void;
  setFieldTouched(name: string, touched?: boolean, shouldValidate?: boolean): void;
}

/**
 * The forms whose current write must not revalidate through `useRevalidateOnChange`. The form helpers set this around
 * their `setValue` call and validate themselves; React Hook Form calls `watch` callbacks synchronously inside
 * `setValue`, so `useRevalidateOnChange` sees it.
 */
const skipRevalidation = new WeakSet<Control<FormValues>>();

/**
 * Validates the whole form after each direct `setValue` or field array write. Writes through `useFormHelpers` skip it
 * and validate themselves, so `pause` does not cover them. `pause` and `resume` let a caller make many direct
 * `setValue` writes and then validate once.
 */
export function useRevalidateOnChange(): { pause(): void; resume(): void } {
  const { watch, trigger, control } = useFormContext<FormValues>();
  const paused = useRef(false);

  useEffect(() => {
    // Only events with a name, the values and no type. `setValue` (also from `setFieldTouched`) and the field array
    // methods emit these. `trigger()` emits no name, so this does not loop. A controller's `onChange` emits a
    // `change` type, and React Hook Form validates that field itself. React Hook Form's own error and touched
    // updates emit no values.
    const sub = watch((_, info) => {
      const isSetValueWrite = info.name && info.values !== undefined && !info.type;
      if (isSetValueWrite && !paused.current && !skipRevalidation.has(control)) {
        trigger();
      }
    });
    return () => sub.unsubscribe();
  }, [watch, trigger, control]);

  return useMemo(
    () => ({
      pause: () => {
        paused.current = true;
      },
      resume: () => {
        paused.current = false;
      },
    }),
    [],
  );
}

export function useFormHelpers(): FormHelpers {
  const { setValue, getValues, trigger, control } = useFormContext<FormValues>();

  return useMemo(() => {
    // `shouldValidate === false` skips validation and keeps the current errors. Any other value validates the whole
    // form once. A write to an object also reports each field in it that is registered with
    // `useController`, so useRevalidateOnChange skips the write's own events.
    const write = (shouldValidate: boolean | undefined, update: () => void) => {
      skipRevalidation.add(control);
      try {
        update();
      } finally {
        skipRevalidation.delete(control);
      }
      if (shouldValidate !== false) {
        trigger();
      }
    };

    return {
      setFieldValue: (name, value, shouldValidate) =>
        write(shouldValidate, () => setValue(name as FieldPath<FormValues>, value as never, { shouldDirty: true })),
      setFieldTouched: (name, touched = true, shouldValidate) => {
        // React Hook Form cannot clear touched state with setValue. No field clears it.
        if (touched) {
          const path = name as FieldPath<FormValues>;
          write(shouldValidate, () => setValue(path, getValues(path), { shouldTouch: true }));
        }
      },
    };
  }, [setValue, getValues, trigger, control]);
}

/**
 * The whole form values. `useWatch` gives new copies of every object on each change, and sometimes React Hook Form's
 * own objects. This gives the same object for each part of the values that did not change.
 */
export function useStableFormValues(): FormValues {
  const { control } = useFormContext<FormValues>();
  const watchedValues = useWatch({ control }) as FormValues;
  const sharedValues = useRef<FormValues>(undefined);
  sharedValues.current = keepUnchangedObjects(sharedValues.current, watchedValues);
  return sharedValues.current;
}

/**
 * Change and blur handlers for the field `name`: `onChange` stores the value from `getChangeValue`, `onBlur` touches
 * the name from `getBlurName`.
 */
export function useFieldHandlers(name: string): FieldHandlers {
  const { setFieldValue, setFieldTouched } = useFormHelpers();
  const onChange = useCallback(
    (eventOrValue: unknown) => setFieldValue(name, getChangeValue(eventOrValue)),
    [name, setFieldValue],
  );
  const onBlur = useCallback(
    (event?: unknown) => {
      const touchedName = getBlurName(event, name);
      if (touchedName) {
        setFieldTouched(touchedName, true);
      }
    },
    [name, setFieldTouched],
  );

  return useMemo(() => ({ onChange, onBlur }), [onChange, onBlur]);
}

/**
 * The value of a change event: a number for number and range inputs (or an empty string when the input has no number),
 * the checked state for checkboxes, else the input value. A value that is not an event is returned as it is.
 */
export function getChangeValue(eventOrValue: unknown): unknown {
  const target = (eventOrValue as { target?: HTMLInputElement })?.target;
  if (!target || typeof eventOrValue !== 'object') {
    return eventOrValue;
  }

  const { type, value, checked } = target;
  if (/number|range/.test(type)) {
    const parsed = parseFloat(value);
    return isNaN(parsed) ? '' : parsed;
  }
  if (/checkbox/.test(type)) {
    return checked;
  }
  return value;
}

/** The name to touch on blur: the blurred element's name, else its id. Without an event, the field itself. */
export function getBlurName(event: unknown, fieldName: string): string | undefined {
  const target = (event as { target?: { name?: string; id?: string } } | undefined)?.target;
  return target ? target.name || target.id : fieldName;
}

/** The message of a React Hook Form error. An object node, which holds the errors of its children, has none. */
export function getMessage(error: unknown): string | undefined {
  const message = (error as { message?: unknown })?.message;
  return typeof message === 'string' ? message : undefined;
}
