export const HOUSE_OF_STRANGERS_PASSES = [
  { id: 'early', code: 'HOS-EARLY', name: 'Early Bird Entry', guestsPerPass: 1, pricePaise: 49_900, soldOut: true },
  { id: 'regular', code: 'HOS-REGULAR', name: 'Regular Entry', guestsPerPass: 1, pricePaise: 99_900, soldOut: false },
  { id: 'duo', code: 'HOS-DUO', name: 'Duo Pass', guestsPerPass: 2, pricePaise: 169_900, soldOut: false },
  { id: 'squad', code: 'HOS-SQUAD', name: 'Squad of 4', guestsPerPass: 4, pricePaise: 249_900, soldOut: false },
] as const;

export const HOUSE_OF_STRANGERS_EVENT_CONDITIONS = [
  'Age group: 18–35 years only.',
  'Alcohol, if available, is charged separately. It is not included in the pass price.',
] as const;

export type HouseOfStrangersPassId = typeof HOUSE_OF_STRANGERS_PASSES[number]['id'];

export function getHouseOfStrangersPass(passId: string) {
  return HOUSE_OF_STRANGERS_PASSES.find((pass) => pass.id === passId);
}

export function formatHouseOfStrangersPrice(amountPaise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amountPaise / 100);
}
