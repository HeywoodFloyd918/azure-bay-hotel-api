
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import {
  createBooking,
  BookingError
} from '../services/bookings.service.js';

const router = Router();

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

const bookingSchema = z
  .object({
    checkIn: z.string().refine(isValidDate),
    checkOut: z.string().refine(isValidDate),

    roomType: z.string().trim().toUpperCase().min(1),

    adults: z.number().int().min(1).max(10),
    children: z.number().int().min(0).max(10).default(0),

    guestName: z.string().trim().min(2).max(100),
    guestEmail: z.string().trim().email().max(254)
  })
  .refine(
    (data) => data.checkOut > data.checkIn,
    {
      message: 'checkOut must be later than checkIn',
      path: ['checkOut']
    }
  )
  .refine(
    (data) => data.adults + data.children <= 10,
    {
      message: 'Total number of guests cannot exceed 10',
      path: ['children']
    }
  );

router.post('/', (req: Request, res: Response) => {
  const idempotencyKey = req.header('Idempotency-Key')?.trim();

  if (!idempotencyKey || idempotencyKey.length > 255) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_IDEMPOTENCY_KEY',
      message: 'A valid Idempotency-Key header is required.'
    });
  }

  const validation = bookingSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_BOOKING_DATA',
      details: validation.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
  }

  try {
    const result = createBooking(
      validation.data,
      idempotencyKey
    );

    return res.status(result.replayed ? 200 : 201).json({
      ...result.response,
      replayed: result.replayed
    });
  } catch (error) {
    if (error instanceof BookingError) {
      return res.status(error.statusCode).json({
        success: false,
        error: error.errorCode,
        message: error.message
      });
    }

    console.error('Booking creation failed:', error);

    return res.status(500).json({
      success: false,
      error: 'BOOKING_CREATION_FAILED',
      message: 'Unable to create booking.'
    });
  }
});

export default router;
