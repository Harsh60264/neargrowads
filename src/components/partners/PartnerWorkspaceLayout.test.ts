import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const workspace = await readFile(new URL('./PartnerWorkspace.tsx', import.meta.url), 'utf8');
const stylesheet = await readFile(new URL('./partnerPortalPreview.css', import.meta.url), 'utf8');
const proofSection = workspace.slice(
  workspace.indexOf('function ProofSection'),
  workspace.indexOf('function EarningsSection'),
);

test('delivery proof keeps the required location label and camera controls in separate rows', () => {
  assert.match(proofSection, /nwg-location-label">Current Delivery Location <span className="nwg-required">\*/);
  const instructions = proofSection.indexOf('nwg-camera-instructions');
  const frame = proofSection.indexOf('nwg-camera-frame');
  const controls = proofSection.indexOf('nwg-camera-actions');
  assert.ok(instructions >= 0 && instructions < frame && frame < controls);
  assert.doesNotMatch(proofSection.slice(frame, controls), /nwg-camera-actions/);
});

test('proof history includes legacy addresses, rejection filtering, and a wrapping address/date/reward layout', () => {
  assert.match(proofSection, /<option value="rejected">Rejected<\/option>/);
  assert.match(proofSection, /proof\.delivery_address \|\| 'Address not provided in legacy record'/);
  assert.match(proofSection, /className="nwg-proof-history-address"/);
  assert.match(proofSection, /className="nwg-proof-history-date"/);
  assert.match(proofSection, /className="nwg-proof-history-reward"/);
  assert.match(stylesheet, /"address address address address"[\s\S]*"date date date date"[\s\S]*"status status status status"/);
  assert.match(stylesheet, /\.nwg-proof-history-address\s*\{[^}]*overflow-wrap:\s*anywhere/);
});

test('native Android proof submission requires captured coordinates', () => {
  assert.match(proofSection, /navigator\.userAgent\.includes\('NearGrowAndroid\/'\) && !location/);
});
