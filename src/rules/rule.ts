// STRATA — rule registry.
//
// Engine code looks rules up by name here. To add a rule, implement RuleSpec
// and register it. The MVP ships only Conway.

import type { RuleSpec } from '../types';
import { conwayRule } from './conway';
import { smoothlifeRule } from './smoothlife';

export const RULES: Record<string, RuleSpec> = {
  conway: conwayRule,
  smoothlife: smoothlifeRule,
};

export { conwayRule, smoothlifeRule };
