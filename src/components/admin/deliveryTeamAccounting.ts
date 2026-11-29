export interface DeliveryTeamStockPartner {
  id: string;
  remaining_stock: number | null;
  reserved_stock: number | null;
  total_received_stock: number | null;
  delivered_stock: number | null;
}

export interface DeliveryTeamStockCards {
  centralAvailable: number | null;
  centralStockRecorded?: boolean;
  allocatedPendingHandover: number;
  pendingAcknowledgements: number;
  partners: Array<{
    id: string;
    legacyHandoverUnknown: number | null;
  }>;
  allocations: Array<{
    partnerProfileId: string;
    remaining: number;
  }>;
  handovers: Array<{
    partner_profile_id: string;
    quantity: number;
  }>;
}

export interface PartnerStockMetrics {
  allocated: number | null;
  handedOver: number | null;
  pendingHandover: number | null;
}

function sumField(
  partners: DeliveryTeamStockPartner[] | null,
  field: 'remaining_stock' | 'reserved_stock' | 'total_received_stock' | 'delivered_stock',
): number | null {
  if (!partners) return null;
  const values = partners.map((partner) => partner[field]);
  if (values.some((value) => typeof value !== 'number' || !Number.isFinite(value))) return null;
  return values.reduce<number>((total, value) => typeof value === 'number' ? total + value : total, 0);
}

export function calculateDeliveryTeamStockMetrics(
  partners: DeliveryTeamStockPartner[] | null,
  cards: DeliveryTeamStockCards | null,
  lifetimeIssued: number | null,
) {
  const available = sumField(partners, 'remaining_stock');
  const reserved = sumField(partners, 'reserved_stock');
  const received = sumField(partners, 'total_received_stock');
  const delivered = sumField(partners, 'delivered_stock');
  const remaining = available !== null && reserved !== null ? available + reserved : null;
  const pendingComplete = Boolean(cards) &&
    Number.isFinite(cards?.pendingAcknowledgements) &&
    (cards?.pendingAcknowledgements ?? 0) <= (cards?.handovers.length ?? -1);
  const pendingByPartner = new Map<string, number>();
  const allocationByPartner = new Map<string, number>();

  if (cards) {
    for (const handover of cards.handovers) {
      pendingByPartner.set(handover.partner_profile_id,
        (pendingByPartner.get(handover.partner_profile_id) || 0) + handover.quantity);
    }
    for (const allocation of cards.allocations) {
      allocationByPartner.set(allocation.partnerProfileId,
        (allocationByPartner.get(allocation.partnerProfileId) || 0) + allocation.remaining);
    }
  }

  const legacyByPartner = new Map(cards?.partners.map((partner) => [
    partner.id,
    partner.legacyHandoverUnknown,
  ]) || []);
  const legacyTotal = cards && cards.partners.every((partner) =>
    typeof partner.legacyHandoverUnknown === 'number' && Number.isFinite(partner.legacyHandoverUnknown))
    ? cards.partners.reduce((total, partner) => typeof partner.legacyHandoverUnknown === 'number'
      ? total + partner.legacyHandoverUnknown : total, 0)
    : null;
  const legacyCoverageComplete = Boolean(partners?.every((partner) => {
    const legacy = legacyByPartner.get(partner.id);
    return typeof legacy === 'number' && Number.isFinite(legacy);
  }));
  const knownHandedOver = partners && received !== null && legacyTotal !== null && legacyCoverageComplete &&
    partners.every((partner) => typeof partner.total_received_stock === 'number' && Number.isFinite(partner.total_received_stock))
    ? partners.reduce((total, partner) => {
      const legacy = legacyByPartner.get(partner.id);
      const receivedByPartner = partner.total_received_stock;
      return typeof receivedByPartner === 'number'
        ? total + Math.max(0, receivedByPartner - (typeof legacy === 'number' ? legacy : 0))
        : total;
    }, 0)
    : null;
  const pendingQuantity = cards && pendingComplete
    ? cards.handovers.reduce((total, handover) => total + handover.quantity, 0)
    : null;
  const partnerMetrics = new Map<string, PartnerStockMetrics>();

  for (const partner of partners || []) {
    const pending = cards && pendingComplete ? pendingByPartner.get(partner.id) || 0 : null;
    const unhanded = cards ? allocationByPartner.get(partner.id) || 0 : null;
    const legacy = legacyByPartner.get(partner.id);
    partnerMetrics.set(partner.id, {
      allocated: typeof partner.total_received_stock === 'number' && pending !== null && unhanded !== null
        ? partner.total_received_stock + pending + unhanded
        : null,
      handedOver: typeof partner.total_received_stock === 'number' && typeof legacy === 'number' && pending !== null
        ? Math.max(0, partner.total_received_stock - legacy) + pending
        : null,
      pendingHandover: pending,
    });
  }

  return {
    lifetimeIssued: typeof lifetimeIssued === 'number' && Number.isFinite(lifetimeIssued) ? lifetimeIssued : null,
    currentOnlineStock: available,
    allocatedPendingHandover: cards && Number.isFinite(cards.allocatedPendingHandover)
      ? cards.allocatedPendingHandover : null,
    cardsHandedOver: knownHandedOver !== null && pendingQuantity !== null
      ? knownHandedOver + pendingQuantity
      : null,
    verifiedDelivered: delivered,
    remaining,
    centralAvailable: cards?.centralStockRecorded === true && typeof cards.centralAvailable === 'number' &&
      Number.isFinite(cards.centralAvailable) ? cards.centralAvailable : null,
    centralStockRecorded: cards?.centralStockRecorded ?? null,
    reserved,
    legacyHandoverUnknown: legacyTotal,
    pendingHandoversComplete: pendingComplete,
    partnerMetrics,
  };
}
