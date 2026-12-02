
import { db } from '../database/database.js';

interface RoomTypeRow {
  id: number;
  code: string;
  name: string;
  description: string;
  max_guests: number;
  base_price_per_night_cents: number;
  currency: string;
  total_units: number;
}

export interface RoomSearchResult {
  id: number;
  code: string;
  name: string;
  description: string;
  maxGuests: number;
  basePricePerNight: {
    amountCents: number;
    currency: string;
  };
  inventory: {
    totalUnits: number;
    note: string;
  };
}

export function searchRooms(
  guests: number,
  roomType?: string
): RoomSearchResult[] {
  const query = db.prepare(`
    SELECT
      rt.id,
      rt.code,
      rt.name,
      rt.description,
      rt.max_guests,
      rt.base_price_per_night_cents,
      rt.currency,

      (
        SELECT COUNT(*)
        FROM room_units ru
        WHERE ru.room_type_id = rt.id
          AND ru.status = 'active'
      ) AS total_units

    FROM room_types rt

    WHERE rt.is_active = 1
      AND rt.max_guests >= ?
      AND (? IS NULL OR rt.code = ?)

    ORDER BY rt.base_price_per_night_cents ASC
  `);

  const rows = query.all(
    guests,
    roomType ?? null,
    roomType ?? null
  ) as RoomTypeRow[];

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

    inventory: {
      totalUnits: room.total_units,
      note: 'Total active room units. Date-specific availability has not been checked.'
    }
  }));
}
