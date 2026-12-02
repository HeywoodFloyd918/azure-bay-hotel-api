
import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import { createHash, timingSafeEqual } from 'node:crypto';

import { initializeDatabase } from './database/database.js';

import roomsRouter from './routes/rooms.routes.js';
import availabilityRouter from './routes/availability.routes.js';
import quoteRouter from './routes/quote.routes.js';
import bookingsRouter from './routes/bookings.routes.js';

dotenv.config();

// Validate API configuration
const API_KEY = process.env.API_KEY;

if (!API_KEY || API_KEY.trim().length === 0) {
  throw new Error(
    'API_KEY environment variable is required. Server startup aborted.'
  );
}

const app = express();

app.disable('x-powered-by');

app.use(express.json());

// Health check (public, no API Key required)
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'Azure Bay Hotel API',
    timestamp: new Date().toISOString()
  });
});

// API Key authentication middleware
const apiKeyMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const providedApiKey = req.header('X-API-Key');

  if (!providedApiKey) {
    return res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED',
      message: 'A valid API key is required.'
    });
  }

  const expectedHash = createHash('sha256')
    .update(API_KEY)
    .digest();

  const providedHash = createHash('sha256')
    .update(providedApiKey)
    .digest();

  if (!timingSafeEqual(expectedHash, providedHash)) {
    return res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED',
      message: 'A valid API key is required.'
    });
  }

  next();
};

// Protect all API routes
app.use('/api', apiKeyMiddleware);

// Routes
app.use('/api/rooms', roomsRouter);
app.use('/api/rooms', availabilityRouter);
app.use('/api/rooms', quoteRouter);
app.use('/api/bookings', bookingsRouter);

// Centralized error handler
app.use((
  error: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (res.headersSent) {
    return next(error);
  }

  // Malformed JSON
  if (
    error instanceof SyntaxError &&
    'body' in error &&
    'status' in error &&
    (error as any).status === 400
  ) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_JSON',
      message: 'Request body contains invalid JSON.'
    });
  }

  console.error('Unhandled application error:', error);

  return res.status(500).json({
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred.'
  });
});

// Initialize SQLite
initializeDatabase();

// Start server
const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Azure Bay Hotel API running on port ${PORT}`);
});
