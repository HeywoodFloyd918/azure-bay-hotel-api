
import { db } from '../database/database.js';

interface AvailableRoomTypeRow {
  id: number;
  code: string;
  name: string;
  description: string;
  max_guests: number;
  base_price_per_night_cents: number;
  currency: string;
  available_units: number;
}

export interface AvailabilityResult {
  id: number;
  code: string;
  name: string;
  description: string;
  maxGuests: number;
  basePricePerNight: {
    amountCents: number;
    currency: string;
  };
  availability: {
    availableUnits: number;
  };
}

export function checkAvailability(
  checkIn: string,
  checkOut: string,
  guests: number,
  roomType?: string
): AvailabilityResult[] {
  const query = db.prepare(`
    SELECT
      rt.id,
      rt.code,
      rt.name,
      rt.description,
      rt.max_guests,
      rt.base_price_per_night_cents,
      rt.currency,

      COUNT(ru.id) AS available_units

    FROM room_types rt

    JOIN room_units ru
      ON ru.room_type_id = rt.id
      AND ru.status = 'active'

    WHERE rt.is_active = 1
      AND rt.max_guests >= ?

      AND (
        ? IS NULL
        OR rt.code = ?
      )

      AND NOT EXISTS (
        SELECT 1
        FROM bookings b
        WHERE b.room_unit_id = ru.id
          AND b.status = 'confirmed'
          AND ? < b.check_out
          AND ? > b.check_in
      )

    GROUP BY rt.id

    ORDER BY rt.base_price_per_night_cents ASC
  `);

  const rows = query.all(
    guests,
    roomType ?? null,
    roomType ?? null,
    checkIn,
    checkOut
  ) as AvailableRoomTypeRow[];

  return rows.map((room) => ({
    id: room.id,
    code: room.code,
    name: room.name,
    description: room.description,
    maxGuests: room.max_guests,

    basePricePerNight: {
      amountCents: room.base_price_per_night_cents,
      currency: room.currency
    },

    availability: {
      availableUnits: room.available_units
    }
  }));
}
