import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeSeoCsvCell } from './AdminSeoGrowthIntelligence';

test('CSV export neutralizes formula-like strings and preserves ordinary cells and numeric values', () => {
  assert.equal(escapeSeoCsvCell('=1+1'), "\"'=1+1\"");
  assert.equal(escapeSeoCsvCell(' \t@SUM(1,1)'), `"' \t@SUM(1,1)"`);
  assert.equal(escapeSeoCsvCell('ordinary, "quoted" text'), `"ordinary, ""quoted"" text"`);
  assert.equal(escapeSeoCsvCell(-12), '"-12"');
});
