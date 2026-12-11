import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import {
  createPatternRuleRegistry,
  findMissingRequired,
  findPatternViolations,
  PatternRulesProvider,
  usePatternRule,
  useRequiredRule,
  type PatternRule,
  type RequiredRule,
} from './pattern-rules';

const rule = (pattern: string, onInvalidPattern: PatternRule['onInvalidPattern'] = 'pass'): PatternRule => ({
  path: 'obs.x',
  pattern,
  message: 'Invalid Input',
  onInvalidPattern,
});

const requiredRule: RequiredRule = { path: 'attributes.x', required: true, label: 'X', message: 'Required' };

function Field({ rule }: { rule: PatternRule | null }) {
  usePatternRule(rule);
  return null;
}

function RequiredField({ rule }: { rule: RequiredRule | null }) {
  useRequiredRule(rule);
  return null;
}

describe('usePatternRule', () => {
  it('registers while mounted and unregisters on unmount', () => {
    const registry = createPatternRuleRegistry();
    const { unmount } = render(
      <PatternRulesProvider registry={registry}>
        <Field rule={rule('^\\d+$')} />
      </PatternRulesProvider>,
    );

    expect(registry.getRules()).toEqual([rule('^\\d+$')]);
    unmount();
    expect(registry.getRules()).toEqual([]);
  });

  it('registers nothing for null', () => {
    const registry = createPatternRuleRegistry();
    render(
      <PatternRulesProvider registry={registry}>
        <Field rule={null} />
      </PatternRulesProvider>,
    );

    expect(registry.getRules()).toEqual([]);
  });

  it('does not throw without a provider', () => {
    expect(() => render(<Field rule={rule('^\\d+$')} />)).not.toThrow();
  });
});

describe('useRequiredRule', () => {
  it('registers while mounted and unregisters on unmount', () => {
    const registry = createPatternRuleRegistry();
    const { unmount } = render(
      <PatternRulesProvider registry={registry}>
        <RequiredField rule={requiredRule} />
      </PatternRulesProvider>,
    );

    expect(registry.getRules()).toEqual([requiredRule]);
    unmount();
    expect(registry.getRules()).toEqual([]);
  });

  it('registers nothing for null', () => {
    const registry = createPatternRuleRegistry();
    render(
      <PatternRulesProvider registry={registry}>
        <RequiredField rule={null} />
      </PatternRulesProvider>,
    );

    expect(registry.getRules()).toEqual([]);
  });
});

describe('findMissingRequired', () => {
  it('reports a missing, null or empty value', () => {
    expect(findMissingRequired({ attributes: {} }, [requiredRule])).toEqual([
      { path: 'attributes.x', message: 'Required' },
    ]);
    expect(findMissingRequired({ attributes: { x: null } }, [requiredRule])).toEqual([
      { path: 'attributes.x', message: 'Required' },
    ]);
    expect(findMissingRequired({ attributes: { x: '' } }, [requiredRule])).toEqual([
      { path: 'attributes.x', message: 'Required' },
    ]);
  });

  it('reports a location reference without a uuid and accepts one with a uuid', () => {
    expect(findMissingRequired({ attributes: { x: { uuid: '', display: '' } } }, [requiredRule])).toEqual([
      { path: 'attributes.x', message: 'Required' },
    ]);
    expect(
      findMissingRequired({ attributes: { x: { uuid: 'kisumu-uuid', display: 'Kisumu' } } }, [requiredRule]),
    ).toEqual([]);
  });

  it('accepts a present value and ignores pattern rules', () => {
    expect(findMissingRequired({ attributes: { x: 'ab' } }, [requiredRule])).toEqual([]);
    expect(findMissingRequired({ obs: {} }, [rule('^\\d+$')])).toEqual([]);
  });
});

describe('findPatternViolations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ignores required rules', () => {
    expect(findPatternViolations({ attributes: { x: 'ab' } }, [requiredRule])).toEqual([]);
  });

  it('reports a value that does not match', () => {
    expect(findPatternViolations({ obs: { x: 'ab' } }, [rule('^\\d+$')])).toEqual([
      { path: 'obs.x', message: 'Invalid Input' },
    ]);
  });

  it('ignores empty and missing values', () => {
    expect(findPatternViolations({ obs: { x: '' } }, [rule('^\\d+$')])).toEqual([]);
    expect(findPatternViolations({ obs: {} }, [rule('^\\d+$')])).toEqual([]);
  });

  it('passes an invalid pattern when told to pass', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(findPatternViolations({ obs: { x: 'ab' } }, [rule('(', 'pass')])).toEqual([]);
    expect(errorSpy).toHaveBeenCalledWith('Invalid regex pattern:', '(');
  });

  it('throws on an invalid pattern when told to throw', () => {
    expect(() => findPatternViolations({ obs: { x: 'ab' } }, [rule('(', 'throw')])).toThrow(SyntaxError);
  });
});
