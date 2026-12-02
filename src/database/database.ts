
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Database location
const dataDirectory = resolve(process.cwd(), 'data');

mkdirSync(dataDirectory, { recursive: true });

const databasePath = resolve(dataDirectory, 'hotel.db');

// Create database connection
export const db = new Database(databasePath);

// SQLite configuration
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

// Initialize database schema and demo data
export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS room_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      max_guests INTEGER NOT NULL CHECK (max_guests > 0),
      base_price_per_night_cents INTEGER NOT NULL
        CHECK (base_price_per_night_cents >= 0),
      currency TEXT NOT NULL DEFAULT 'USD',
      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS room_units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_number TEXT NOT NULL UNIQUE,
      room_type_id INTEGER NOT NULL,
      floor INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'maintenance')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (room_type_id)
        REFERENCES room_types(id)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_reference TEXT NOT NULL UNIQUE,
      room_unit_id INTEGER NOT NULL,

      check_in TEXT NOT NULL,
      check_out TEXT NOT NULL,

      adults INTEGER NOT NULL CHECK (adults >= 1),
      children INTEGER NOT NULL DEFAULT 0 CHECK (children >= 0),

      guest_name TEXT NOT NULL,
      guest_email TEXT NOT NULL,

      total_price_cents INTEGER NOT NULL
        CHECK (total_price_cents >= 0),

      currency TEXT NOT NULL DEFAULT 'USD',

      status TEXT NOT NULL DEFAULT 'confirmed'
        CHECK (status IN ('confirmed', 'cancelled')),

      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (room_unit_id)
        REFERENCES room_units(id),

      CHECK (check_out > check_in)
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      idempotency_key TEXT PRIMARY KEY,
      request_hash TEXT NOT NULL,
      booking_id INTEGER,
      response_json TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (booking_id)
        REFERENCES bookings(id)
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_room_units_type
      ON room_units(room_type_id);

    CREATE INDEX IF NOT EXISTS idx_bookings_room_dates
      ON bookings(room_unit_id, check_in, check_out);

    CREATE INDEX IF NOT EXISTS idx_bookings_status
      ON bookings(status);

    -- Prevent overlapping confirmed bookings.
    CREATE TRIGGER IF NOT EXISTS prevent_booking_overlap_insert
    BEFORE INSERT ON bookings
    WHEN NEW.status = 'confirmed'
    BEGIN
      SELECT CASE
        WHEN EXISTS (
          SELECT 1
          FROM bookings
          WHERE room_unit_id = NEW.room_unit_id
            AND status = 'confirmed'
            AND NEW.check_in < check_out
            AND NEW.check_out > check_in
        )
        THEN RAISE(ABORT, 'ROOM_NOT_AVAILABLE')
      END;
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_booking_overlap_update
    BEFORE UPDATE OF room_unit_id, check_in, check_out, status
    ON bookings
    WHEN NEW.status = 'confirmed'
    BEGIN
      SELECT CASE
        WHEN EXISTS (
          SELECT 1
          FROM bookings
          WHERE room_unit_id = NEW.room_unit_id
            AND status = 'confirmed'
            AND id != NEW.id
            AND NEW.check_in < check_out
            AND NEW.check_out > check_in
        )
        THEN RAISE(ABORT, 'ROOM_NOT_AVAILABLE')
      END;
    END;

    -- Prevent booking more guests than the room can accommodate.
    CREATE TRIGGER IF NOT EXISTS prevent_excess_guests_insert
    BEFORE INSERT ON bookings
    BEGIN
      SELECT CASE
        WHEN NEW.adults + NEW.children > (
          SELECT rt.max_guests
          FROM room_units ru
          JOIN room_types rt ON rt.id = ru.room_type_id
          WHERE ru.id = NEW.room_unit_id
        )
        THEN RAISE(ABORT, 'ROOM_CAPACITY_EXCEEDED')
      END;
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_excess_guests_update
    BEFORE UPDATE OF room_unit_id, adults, children
    ON bookings
    BEGIN
      SELECT CASE
        WHEN NEW.adults + NEW.children > (
          SELECT rt.max_guests
          FROM room_units ru
          JOIN room_types rt ON rt.id = ru.room_type_id
          WHERE ru.id = NEW.room_unit_id
        )
        THEN RAISE(ABORT, 'ROOM_CAPACITY_EXCEEDED')
      END;
    END;
  `);

  seedDatabase();

  const roomTypesCount = db
    .prepare('SELECT COUNT(*) AS count FROM room_types')
    .get() as { count: number };

  const roomUnitsCount = db
    .prepare('SELECT COUNT(*) AS count FROM room_units')
    .get() as { count: number };

  console.log('SQLite database initialized successfully.');
  console.log(`Room types: ${roomTypesCount.count}`);
  console.log(`Physical rooms: ${roomUnitsCount.count}`);
}

// Insert demonstration data
function seedDatabase(): void {
  const seed = db.transaction(() => {
    const insertRoomType = db.prepare(`
      INSERT OR IGNORE INTO room_types (
        code,
        name,
        description,
        max_guests,
        base_price_per_night_cents,
        currency
      )
      VALUES (?, ?, ?, ?, ?, 'USD')
    `);

    insertRoomType.run(
      'STANDARD',
      'Standard Room',
      'Comfortable Mediterranean-style room.',
      2,
      12000
    );

    insertRoomType.run(
      'DELUXE',
      'Deluxe Room',
      'Spacious room with upgraded amenities.',
      2,
      16500
    );

    insertRoomType.run(
      'FAMILY',
      'Family Room',
      'Large room suitable for families.',
      4,
      22000
    );

    insertRoomType.run(
      'SUITE',
      'Junior Suite',
      'Premium suite with a separate lounge area.',
      3,
      28000
    );

    const getRoomTypeId = db.prepare(`
      SELECT id FROM room_types WHERE code = ?
    `);

    const insertRoom = db.prepare(`
      INSERT OR IGNORE INTO room_units (
        room_number,
        room_type_id,
        floor
      )
      VALUES (?, ?, ?)
    `);

    const standardId = (
      getRoomTypeId.get('STANDARD') as { id: number }
    ).id;

    const deluxeId = (
      getRoomTypeId.get('DELUXE') as { id: number }
    ).id;

    const familyId = (
      getRoomTypeId.get('FAMILY') as { id: number }
    ).id;

    const suiteId = (
      getRoomTypeId.get('SUITE') as { id: number }
    ).id;

    // Standard rooms
    insertRoom.run('101', standardId, 1);
    insertRoom.run('102', standardId, 1);

    // Deluxe rooms
    insertRoom.run('201', deluxeId, 2);
    insertRoom.run('202', deluxeId, 2);

    // Family room
    insertRoom.run('301', familyId, 3);

    // Junior suite
    insertRoom.run('401', suiteId, 4);
  });

  seed();
}
