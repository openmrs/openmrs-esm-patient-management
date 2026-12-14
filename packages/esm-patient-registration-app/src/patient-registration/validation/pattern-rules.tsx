import React, { createContext, useContext, useEffect } from 'react';
import { get } from 'lodash-es';

export interface PatternRule {
  path: string;
  pattern: string;
  message: string;
  /** `pass` logs and accepts the value; `throw` rethrows the SyntaxError so the save is blocked. */
  onInvalidPattern: 'pass' | 'throw';
}

/** A rule that checks the whole value, for example that a required field has a value. */
export interface ValueRule {
  path: string;
  message: string;
  isValid(value: unknown): boolean;
}

export type FormRule = PatternRule | ValueRule;

/** Whitespace-only strings are empty. `0` is not. */
export const hasValue = (value: unknown) => value != null && (typeof value !== 'string' || value.trim() !== '');

/**
 * Whether the number input with this id holds text the browser cannot read as a number, such as `1e`. The browser
 * gives an empty value for that text, and the form has `noValidate`, so only the input itself can tell.
 */
export const hasBadInput = (id: string) =>
  !!(document.getElementById(id) as HTMLInputElement | null)?.validity.badInput;

/** The rule for a required field. Returns `null` for an optional field, so nothing is registered. */
export function requiredRule(path: string, required: boolean, message: string): ValueRule | null {
  return required ? { path, message, isValid: hasValue } : null;
}

export interface PatternRuleRegistry {
  register(rule: FormRule): () => void;
  getRules(): Array<FormRule>;
}

export function createPatternRuleRegistry(): PatternRuleRegistry {
  const rules: Array<FormRule> = [];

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
export function usePatternRule(rule: FormRule | null): void {
  const registry = useContext(PatternRulesContext);

  useEffect(() => {
    if (!rule) {
      return;
    }
    return registry.register(rule);
  });
}

export function findPatternViolations(
  values: object,
  rules: Array<FormRule>,
): Array<{ path: string; message: string }> {
  const violations: Array<{ path: string; message: string }> = [];

  for (const rule of rules) {
    const value = get(values, rule.path);
    if ('isValid' in rule) {
      if (!rule.isValid(value)) {
        violations.push({ path: rule.path, message: rule.message });
      }
      continue;
    }

    const { path, pattern, message, onInvalidPattern } = rule;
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
