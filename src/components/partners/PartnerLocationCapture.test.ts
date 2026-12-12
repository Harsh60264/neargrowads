import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('./PartnerLocationCapture.tsx', import.meta.url), 'utf8');

test('partner profile location reports GPS and address lookup as separate steps', () => {
  assert.match(source, /setStatus\('Requesting device location…'\)/);
  assert.match(source, /setStatus\('GPS acquired\. Looking up the address…'\)/);
  assert.match(source, /setStatus\('GPS coordinates were captured, but the address could not be resolved\./);
  assert.ok(source.includes('locationForDisplay.latitude.toFixed(5)}, {locationForDisplay.longitude.toFixed(5)}'));
});

test('profile GPS supports approximate location and gives distinct retry guidance', () => {
  assert.match(source, /enableHighAccuracy: false/);
  assert.match(source, /timeout: 25_000/);
  assert.match(source, /reason\.code === reason\.PERMISSION_DENIED/);
  assert.match(source, /reason\.code === reason\.TIMEOUT/);
  assert.match(source, /Device location services may be off or your position is unavailable/);
  assert.match(source, /locationServicesOff && hasNativeLocationSettings\(\)/);
  assert.match(source, /Open Location settings/);
});

test('manual address correction retains valid captured coordinates', () => {
  assert.match(source, /latitude: capturedGps\?\.latitude \?\? null,[\s\S]*longitude: capturedGps\?\.longitude \?\? null/);
  assert.match(source, /source: capturedGps \? 'gps_manual' : 'manual_no_gps'/);
  assert.match(source, /value=\{address\}/);
});
