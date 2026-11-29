import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateDeliveryTeamStockMetrics, type DeliveryTeamStockCards, type DeliveryTeamStockPartner } from './deliveryTeamAccounting';

const partners: DeliveryTeamStockPartner[] = [
  { id: 'partner-a', remaining_stock: 0, reserved_stock: 1, total_received_stock: 7, delivered_stock: 3 },
  { id: 'partner-b', remaining_stock: 5, reserved_stock: 0, total_received_stock: 6, delivered_stock: 2 },
];

const cards: DeliveryTeamStockCards = {
  centralAvailable: 12,
  centralStockRecorded: true,
  allocatedPendingHandover: 4,
  pendingAcknowledgements: 2,
  partners: [
    { id: 'partner-a', legacyHandoverUnknown: 2 },
    { id: 'partner-b', legacyHandoverUnknown: 0 },
  ],
  allocations: [{ partnerProfileId: 'partner-a', remaining: 4 }],
  handovers: [
    { partner_profile_id: 'partner-a', quantity: 1 },
    { partner_profile_id: 'partner-b', quantity: 2 },
  ],
};

test('current stock, lifetime issuance, and physical handover metrics remain distinct', () => {
  const result = calculateDeliveryTeamStockMetrics(partners, cards, 261);
  assert.equal(result.lifetimeIssued, 261);
  assert.equal(result.currentOnlineStock, 5);
  assert.equal(result.allocatedPendingHandover, 4);
  assert.equal(result.cardsHandedOver, 14);
  assert.equal(result.verifiedDelivered, 5);
  assert.equal(result.remaining, 6);
  assert.equal(result.partnerMetrics.get('partner-a')?.allocated, 12);
  assert.equal(result.partnerMetrics.get('partner-a')?.handedOver, 6);
  assert.equal(result.partnerMetrics.get('partner-a')?.pendingHandover, 1);
});

test('missing stock or legacy evidence is unavailable rather than treated as zero', () => {
  const result = calculateDeliveryTeamStockMetrics([
    ...partners,
    { id: 'partner-c', remaining_stock: null, reserved_stock: 0, total_received_stock: 0, delivered_stock: 0 },
  ], {
    ...cards,
    partners: [{ id: 'partner-a', legacyHandoverUnknown: 2 }],
  }, null);
  assert.equal(result.lifetimeIssued, null);
  assert.equal(result.currentOnlineStock, null);
  assert.equal(result.verifiedDelivered, 5);
  assert.equal(result.cardsHandedOver, null);
  assert.equal(result.partnerMetrics.get('partner-c')?.handedOver, null);
});

test('incomplete pending-handover pages do not produce partial quantities', () => {
  const result = calculateDeliveryTeamStockMetrics(partners, {
    ...cards,
    pendingAcknowledgements: 101,
  }, 261);
  assert.equal(result.pendingHandoversComplete, false);
  assert.equal(result.cardsHandedOver, null);
  assert.equal(result.partnerMetrics.get('partner-a')?.pendingHandover, null);
});
