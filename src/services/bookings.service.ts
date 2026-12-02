
import { createHash, randomUUID } from 'node:crypto';
import { db } from '../database/database.js';

export interface CreateBookingInput {
  checkIn: string;
  checkOut: string;
  roomType: string;
  adults: number;
  children: number;
  guestName: string;
  guestEmail: string;
}

export class BookingError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errorCode: string
  ) {
    super(message);
    this.name = 'BookingError';
  }
}

interface RoomTypeRow {
  id: number;
  code: string;
  name: string;
  max_guests: number;
  base_price_per_night_cents: number;
  currency: string;
}

interface RoomUnitRow {
  id: number;
  room_number: string;
}

interface IdempotencyRow {
  request_hash: string;
  response_json: string | null;
}

export function createBooking(
  input: CreateBookingInput,
  idempotencyKey: string
) {
  const requestHash = createHash('sha256')
    .update(JSON.stringify(input))
    .digest('hex');

  const transaction = db.transaction(() => {
    // Check idempotency key
    const existing = db.prepare(`
      SELECT request_hash, response_json
      FROM idempotency_keys
      WHERE idempotency_key = ?
    `).get(idempotencyKey) as IdempotencyRow | undefined;

    if (existing) {
      if (existing.request_hash !== requestHash) {
        throw new BookingError(
          'Idempotency key was already used with different request data.',
          409,
          'IDEMPOTENCY_KEY_CONFLICT'
        );
      }

      if (!existing.response_json) {
        throw new BookingError(
          'Previous booking request has an incomplete result.',
          409,
          'IDEMPOTENCY_RESULT_UNAVAILABLE'
        );
      }

      return {
        response: JSON.parse(existing.response_json),
        replayed: true
      };
    }

    // Find room type
    const roomType = db.prepare(`
      SELECT
        id,
        code,
        name,
        max_guests,
        base_price_per_night_cents,
        currency
      FROM room_types
      WHERE code = ?
        AND is_active = 1
    `).get(input.roomType) as RoomTypeRow | undefined;

    if (!roomType) {
      throw new BookingError(
        'Room type not found or inactive.',
        404,
        'ROOM_TYPE_NOT_FOUND'
      );
    }

    const totalGuests = input.adults + input.children;

    if (totalGuests > roomType.max_guests) {
      throw new BookingError(
        'Number of guests exceeds room capacity.',
        400,
        'ROOM_CAPACITY_EXCEEDED'
      );
    }

    // Find an available physical room
    const room = db.prepare(`
      SELECT
        ru.id,
        ru.room_number
      FROM room_units ru
      WHERE ru.room_type_id = ?
        AND ru.status = 'active'
        AND NOT EXISTS (
          SELECT 1
          FROM bookings b
          WHERE b.room_unit_id = ru.id
            AND b.status = 'confirmed'
            AND ? < b.check_out
            AND ? > b.check_in
        )
      ORDER BY ru.id
      LIMIT 1
    `).get(
      roomType.id,
      input.checkIn,
      input.checkOut
    ) as RoomUnitRow | undefined;

    if (!room) {
      throw new BookingError(
        'No rooms of this type are available for the selected dates.',
        409,
        'ROOM_NOT_AVAILABLE'
      );
    }

    // Calculate price
    const nights = Math.round(
      (
        Date.parse(`${input.checkOut}T00:00:00Z`) -
        Date.parse(`${input.checkIn}T00:00:00Z`)
      ) / 86400000
    );

    const totalPriceCents =
      roomType.base_price_per_night_cents * nights;

    // Generate booking reference
    const bookingReference = `ABH-${randomUUID()}`;

    // Create booking
    const insertBooking = db.prepare(`
      INSERT INTO bookings (
        booking_reference,
        room_unit_id,
        check_in,
        check_out,
        adults,
        children,
        guest_name,
        guest_email,
        total_price_cents,
        currency,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')
    `);

    const result = insertBooking.run(
      bookingReference,
      room.id,
      input.checkIn,
      input.checkOut,
      input.adults,
      input.children,
      input.guestName,
      input.guestEmail,
      totalPriceCents,
      roomType.currency
    );

    const bookingId = Number(result.lastInsertRowid);

    // Prepare API response
    const response = {
      success: true,
      booking: {
        id: bookingId,
        bookingReference,
        status: 'confirmed',
        guestName: input.guestName,
        room: {
          code: roomType.code,
          name: roomType.name,
          roomNumber: room.room_number
        },
        stay: {
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          nights,
          adults: input.adults,
          children: input.children
        },
        pricing: {
          pricePerNightCents:
            roomType.base_price_per_night_cents,
          totalPriceCents,
          currency: roomType.currency
        }
      },
      disclaimer:
        'Demonstration booking only. This is not a real hotel reservation.'
    };

    // Save idempotency result in the same transaction
    db.prepare(`
      INSERT INTO idempotency_keys (
        idempotency_key,
        request_hash,
        booking_id,
        response_json
      )
      VALUES (?, ?, ?, ?)
    `).run(
      idempotencyKey,
      requestHash,
      bookingId,
      JSON.stringify(response)
    );

    return {
      response,
      replayed: false
    };
  });

  try {
    // BEGIN IMMEDIATE prevents concurrent booking conflicts
    return transaction.immediate();
  } catch (error) {
    if (error instanceof BookingError) {
      throw error;
    }

    if (
      error instanceof Error &&
      error.message.includes('ROOM_NOT_AVAILABLE')
    ) {
      throw new BookingError(
        'Room is no longer available.',
        409,
        'ROOM_NOT_AVAILABLE'
      );
    }

    throw error;
  }
}
