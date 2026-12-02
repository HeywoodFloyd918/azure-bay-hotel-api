import { checkAvailability } from './availability.service.js';

export interface QuoteResult {
  room: {
    id: number;
    code: string;
    name: string;
  };
  stay: {
    checkIn: string;
    checkOut: string;
    nights: number;
    guests: number;
  };
  pricing: {
    pricePerNightCents: number;
    totalPriceCents: number;
    currency: string;
  };
  availability: {
    availableUnits: number;
  };
  disclaimer: string;
}

export function createQuote(
  checkIn: string,
  checkOut: string,
  guests: number,
  roomType?: string
): QuoteResult[] {
  const availableRooms = checkAvailability(
    checkIn,
    checkOut,
    guests,
    roomType
  );

  const millisecondsPerDay = 24 * 60 * 60 * 1000;

  const nights = Math.round(
    (Date.parse(`${checkOut}T00:00:00Z`) -
      Date.parse(`${checkIn}T00:00:00Z`)) /
      millisecondsPerDay
  );

  return availableRooms.map((room) => ({
    room: {
      id: room.id,
      code: room.code,
      name: room.name
    },

    stay: {
      checkIn,
      checkOut,
      nights,
      guests
    },

    pricing: {
      pricePerNightCents: room.basePricePerNight.amountCents,
      totalPriceCents:
        room.basePricePerNight.amountCents * nights,
      currency: room.basePricePerNight.currency
    },

    availability: room.availability,

    disclaimer:
      'Demonstration quote only. Prices and availability are not guaranteed and no reservation has been made.'
  }));
}