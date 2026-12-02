# Azure Bay Hotel API

A RESTful backend API for a hotel booking assistant, built with Node.js, TypeScript, Express, and SQLite.

The project provides hotel room search, availability checking, price quotations, and booking creation. It is designed as a backend service that can be integrated with an AI-powered hotel booking assistant.

> **Note:** Azure Bay Hotel is a fictional demonstration hotel. Room inventory, availability, and prices are sample data. No real reservations are made.

## Features

- Search room types by guest capacity.
- Check room availability for specific dates.
- Generate price quotations based on stay duration and guest count.
- Create confirmed bookings.
- Prevent overlapping bookings through database-level constraints and transactional operations.
- Support idempotent booking requests to prevent duplicate bookings.
- Protect API endpoints using API key authentication.
- Validate request data and return structured error responses.
- Store hotel data in SQLite.

## Tech Stack

- **Runtime:** Node.js
- **Language:** TypeScript
- **Backend:** Express.js
- **Database:** SQLite
- **Database driver:** better-sqlite3
- **Validation:** Zod
- **Configuration:** dotenv

## Architecture

The application follows a layered architecture:

- **Routes:** Define HTTP endpoints and handle incoming requests.
- **Services:** Contain business logic, validation, availability checks, pricing, and booking workflows.
- **Database:** Manages SQLite initialization, schema, constraints, and database access.

The booking workflow uses database transactions to ensure that room assignment and booking creation are performed safely.

## API Endpoints

All `/api` endpoints require an API key supplied through the `X-API-Key` HTTP header.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Health check |
| GET | `/api/rooms/search` | Search room types |
| GET | `/api/rooms/availability` | Check room availability |
| GET | `/api/rooms/quote` | Calculate a booking quotation |
| POST | `/api/bookings` | Create a booking |

### Authentication

Include the following header in API requests:

`X-API-Key: YOUR_API_KEY`

The API key is configured through the `API_KEY` environment variable.

### Example Requests

Search for rooms:

`GET /api/rooms/search?guests=2`

Check availability:

`GET /api/rooms/availability?checkIn=2027-01-10&checkOut=2027-01-12&guests=2`

Get a quotation:

`GET /api/rooms/quote?checkIn=2027-01-10&checkOut=2027-01-12&guests=2`

Create a booking:

`POST /api/bookings`

Required headers:

- `Content-Type: application/json`
- `X-API-Key: YOUR_API_KEY`
- `Idempotency-Key: UNIQUE_REQUEST_KEY`

Example request body:

```json
{
  "roomTypeCode": "STANDARD",
  "checkIn": "2027-01-10",
  "checkOut": "2027-01-12",
  "guests": 2,
  "guest": {
    "name": "John Smith",
    "email": "john@example.com"
  }
}
```

## Getting Started

### Prerequisites

- Node.js
- npm

### Installation

Clone the repository:

```bash
git clone https://github.com/HeywoodFloyd918/azure-bay-hotel-api.git
cd azure-bay-hotel-api
```

Install dependencies:

```bash
npm install
```

### Environment Configuration

Create a `.env` file in the project root using `.env.example` as a template.

Configure the following variables:

```env
PORT=3000
API_KEY=your-secret-key
```

Use a strong, private API key. Never commit your `.env` file to Git.

### Run in Development Mode

```bash
npm run dev
```

### Build the Project

```bash
npm run build
```

### Run the Production Build

```bash
npm start
```

The API will be available at:

`http://localhost:3000`

## Database

The application uses SQLite with a local database file.

The database is initialized automatically when the server starts.

The initial demonstration inventory contains four room types:

| Room Type | Maximum Guests | Price per Night |
|---|---:|---:|
| Standard | 2 | $120 |
| Deluxe | 2 | $165 |
| Family | 4 | $220 |
| Suite | 3 | $280 |

Prices are stored internally as integer cents to avoid floating-point currency calculations.

## Security and Reliability

- API key authentication for protected endpoints.
- Timing-safe API key comparison.
- Server-side price calculation.
- Transactional booking creation.
- Idempotency key support for booking requests.
- Database constraints to prevent overlapping confirmed reservations.
- Environment variables for configuration and secrets.

## Project Structure

```text
src/
├── database/
│   └── database.ts
├── routes/
│   ├── availability.routes.ts
│   ├── bookings.routes.ts
│   ├── quote.routes.ts
│   └── rooms.routes.ts
├── services/
│   ├── availability.service.ts
│   ├── bookings.service.ts
│   ├── quote.service.ts
│   └── rooms.service.ts
└── server.ts

data/           # Local SQLite database (not committed)
.env            # Local environment variables (not committed)
.env.example    # Environment variable template
```

## License

This project was created as a software engineering demonstration.