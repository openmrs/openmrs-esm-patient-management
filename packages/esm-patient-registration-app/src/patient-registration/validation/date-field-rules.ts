import dayjs from 'dayjs';
import { hasValue, requiredRule, usePatternRule } from './pattern-rules';
import type { ValueRule } from './pattern-rules';

interface DateFieldRuleOptions {
  required?: boolean;
  allowPastDates?: boolean;
  allowFutureDates?: boolean;
}

interface DateFieldRuleMessages {
  required: string;
  inThePast: string;
  inTheFuture: string;
  beforeMinimum: string;
}

// The date picker's default `minDate` (`DEFAULT_MIN_DATE_FLOOR` in esm-styleguide, which the framework does not export).
const datePickerMinimum = dayjs('1793-01-01');

/**
 * Registers the rules of a configured date field: required, and the date range that the date picker allows. The
 * form does not use native validation, so these rules replace the checks the date picker did in the browser.
 */
export function useDateFieldRules(
  path: string,
  { required, allowPastDates = true, allowFutureDates = true }: DateFieldRuleOptions,
  messages: DateFieldRuleMessages,
) {
  usePatternRule(requiredRule(path, !!required, messages.required));
  usePatternRule(
    allowPastDates ? dateRule(path, messages.beforeMinimum, (date) => date.isBefore(datePickerMinimum, 'day')) : null,
  );
  usePatternRule(allowPastDates ? null : dateRule(path, messages.inThePast, (date) => date.isBefore(dayjs(), 'day')));
  usePatternRule(
    allowFutureDates ? null : dateRule(path, messages.inTheFuture, (date) => date.isAfter(dayjs(), 'day')),
  );
}

function dateRule(path: string, message: string, isOutOfRange: (date: dayjs.Dayjs) => boolean): ValueRule {
  return {
    path,
    message,
    isValid: (value) => !hasValue(value) || !isOutOfRange(dayjs(value as string | Date)),
  };
}
