import React, { createContext, useContext, useEffect } from 'react';
import { get } from 'lodash-es';

export interface PatternRule {
  path: string;
  pattern: string;
  message: string;
  /** `pass` logs and accepts the value; `throw` rethrows the SyntaxError so the save is blocked. */
  onInvalidPattern: 'pass' | 'throw';
}

/** A field that must have a value while it is rendered. `label` is the label the field shows, for the errors toast. */
export interface RequiredRule {
  path: string;
  required: true;
  label: string;
  message: string;
}

export type FieldRule = PatternRule | RequiredRule;

export const isRequiredRule = (rule: FieldRule): rule is RequiredRule => 'required' in rule;

export interface PatternRuleRegistry {
  register(rule: FieldRule): () => void;
  getRules(): Array<FieldRule>;
}

export function createPatternRuleRegistry(): PatternRuleRegistry {
  const rules: Array<FieldRule> = [];

  return {
    register(rule) {
      rules.push(rule);
      return () => {
        const index = rules.indexOf(rule);
        if (index !== -1) {
          rules.splice(index, 1);
        }
      };
    },
    getRules: () => [...rules],
  };
}

const noopRegistry: PatternRuleRegistry = {
  register: () => () => {},
  getRules: () => [],
};

const PatternRulesContext = createContext<PatternRuleRegistry>(noopRegistry);

export const PatternRulesProvider: React.FC<{ registry: PatternRuleRegistry; children: React.ReactNode }> = ({
  registry,
  children,
}) => <PatternRulesContext.Provider value={registry}>{children}</PatternRulesContext.Provider>;

/**
 * Registers a rule while the calling component is mounted. The effect has no dependency array on purpose:
 * the rule is unregistered and registered again on every commit, so the rules follow the form order.
 */
function useFieldRule(rule: FieldRule | null): void {
  const registry = useContext(PatternRulesContext);

  useEffect(() => {
    if (!rule) {
      return;
    }
    return registry.register(rule);
  });
}

export function usePatternRule(rule: PatternRule | null): void {
  useFieldRule(rule);
}

/**
 * Registers a required rule while the calling component is mounted, so a field that renders no input (its type fails
 * to load, a hidden section) never blocks the save. The input's native `required` attribute blocks the submit without
 * a message; this rule gives the field one, in the errors toast and under the field.
 */
export function useRequiredRule(rule: RequiredRule | null): void {
  useFieldRule(rule);
}

/** Whether a field value is empty. A saved location attribute is a `{ uuid, display }` reference. */
const isEmpty = (value: unknown) =>
  value == null || value === '' || (typeof value === 'object' && !(value as { uuid?: string }).uuid);

export function findMissingRequired(values: object, rules: Array<FieldRule>): Array<{ path: string; message: string }> {
  return rules
    .filter(isRequiredRule)
    .filter(({ path }) => isEmpty(get(values, path)))
    .map(({ path, message }) => ({ path, message }));
}

export function findPatternViolations(
  values: object,
  rules: Array<FieldRule>,
): Array<{ path: string; message: string }> {
  const violations: Array<{ path: string; message: string }> = [];

  for (const rule of rules) {
    if (isRequiredRule(rule)) {
      continue;
    }
    const { path, pattern, message, onInvalidPattern } = rule;
    const value = get(values, path);
    if (typeof value !== 'string' || value === '') {
      continue;
    }

    try {
      if (!new RegExp(pattern).test(value)) {
        violations.push({ path, message });
      }
    } catch (error) {
      if (onInvalidPattern === 'throw') {
        throw error;
      }
      console.error('Invalid regex pattern:', pattern);
    }
  }

  return violations;
}
