# Avenue Server

## 🧩 Schema

![drawSQL-image-export-2025-04-22](https://github.com/user-attachments/assets/e5587813-c241-4415-b50b-e55e1c21f8da)

## 🚀 Quick Start

### Prerequisites

- Node.js 20 or later
- PostgreSQL 15 or later
- npm or yarn

### Installation

1. Clone the repository:

```bash
git clone https://github.com/your-org/avenue-server.git
cd avenue-server
```

2. Install dependencies:

```bash
npm install
```

3. Create a `.env` file in the root directory:

```env
# Server Configuration
PORT=8000
NODE_ENV=development

# Database Configuration
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=avenue_db
REDIS_URL=redis://localhost:6379

# Optional: If you want to use a connection string instead
# DATABASE_URL=postgresql://postgres:your_password@localhost:5432/avenue_db

# JWT Configuration
JWT_SECRET=your_jwt_secret
```

4. Start the development server:

```bash
npm run dev
```

## Docker Development

- Build and run the development containers - this will start the database and redis:

```bash
docker-compose -f docker-compose.dev.yml up -d
```

- Kill all services:

```bash
docker-compose -f docker-compose.dev.yml down
```

- Start the server

```bash
npm run dev
```

- For database migrations:

```bash
npm run db:migrate
```

## 📁 Project Structure

```
avenue-server/
├── src/
│   ├── api/              # API routes and controllers
│   │   └── v1/           # API version 1 endpoints
│   ├── config/           # Configuration files (env, constants)
│   ├── db/               # Database configuration
│   │   ├── connection.ts # Database connection setup
│   │   └── schema/       # Drizzle schema definitions
│   ├── lib/              # Utility libraries and helpers
│   │   ├── logger.ts     # Winston logger setup
│   │   └── ...          # Other utilities
│   ├── middleware/       # Express/Hono middleware
│   ├── modules/          # Feature modules
│   │   └── auth/         # Authentication module
│   ├── types/            # TypeScript type definitions
│   └── index.ts          # Application entry point
├── drizzle/              # Database migrations (generated)
├── logs/                 # Application logs (generated)
│   ├── error-*.log       # Error logs
│   └── application-*.log # Application logs
├── dist/                 # Compiled JavaScript (generated)
├── .env                  # Environment variables
├── .eslintrc.json       # ESLint configuration
├── .prettierrc          # Prettier configuration
├── package.json         # Project dependencies and scripts
├── tsconfig.json        # TypeScript configuration
└── README.md            # Project documentation
```

## 🛠️ Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build the TypeScript code
- `npm start` - Run the production build
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier
- `npm run db:generate` - Generate database migrations
- `npm run db:migrate` - Apply database migrations

## 🔧 Development

The project uses:

- TypeScript for type safety
- Hono for the web framework
- PostgreSQL with Drizzle ORM for the database
- Winston for logging
- ESLint and Prettier for code quality

## 📝 API Documentation

API documentation is available at `/api/v1/docs` when running the server.

## 🔒 Environment Variables

| Variable                  | Description                  | Default     |
| ------------------------- | ---------------------------- | ----------- |
| PORT                      | Server port                  | 8000        |
| POSTGRES_USER             | PostgreSQL username          | -           |
| POSTGRES_PASSWORD         | PostgreSQL password          | -           |
| POSTGRES_HOST             | PostgreSQL host              | localhost   |
| POSTGRES_PORT             | PostgreSQL port              | 5432        |
| POSTGRES_DB               | PostgreSQL database name     | -           |
| DATABASE_URL              | PostgreSQL connection string | -           |
| JWT_SECRET                | JWT signing secret           | -           |
| REDIS_URL                 | Redis connection string      | -           |
| NODE_ENV                  | Environment (dev/prod)       | development |
| OPENPHONE_API_KEY         | OpenPhone API key            | -           |
| OPENPHONE_FROM_NUMBER     | OpenPhone sender number      | -           |
| OPENPHONE_USER_ID         | OpenPhone user ID            | -           |
| ACCESS_TOKEN_PRIVATE_KEY  | ES256 private key for JWT    | -           |
| ACCESS_TOKEN_PUBLIC_KEY   | ES256 public key for JWT     | -           |
| REFRESH_TOKEN_PRIVATE_KEY | ES256 private key for JWT    | -           |
| REFRESH_TOKEN_PUBLIC_KEY  | ES256 public key for JWT     | -           |
| AWS_BUCKET_NAME           | S3 bucket name               | -           |
| AWS_BUCKET_REGION         | S3 bucket region             | -           |
| AWS_ACCESS_KEY_ID         | AWS access key ID            | -           |
| AWS_SECRET_ACCESS_KEY     | AWS secret access key        | -           |
| AWS_REGION                | AWS region                   | -           |
| STRIPE_LIVE_SECRET_KEY    | Stripe live secret key       | -           |
| FRONTEND_BASE_URL         | Frontend base URL            | -           |

:warning: Keys should be of ES256 algorithm (https://8gwifi.org/jwsgen.jsp)

## Coding guidelines

- Use zod for request body validation
- Use `logger` lib to log all events like db create, update, delete, etc
- Use `redis` for caching
- Use proper status codes for responses
- Maintain proper folder structure
- use jsdoc to document the code
- Keep updating `.env.example` and `README.md` file for new env variables and instructions
- Use `ErrorCodes` enum to handle custom error codes
- Use `factory` to create handlers, middlewares, etc
- Use `customZValidator` to validate request body
- Use `createMiddleware` to create middlewares
- Use `HTTPException` to handle errors and send proper responses in json using `res` property
- Always send success and error responses in the same format

### Success response

```json
{
  "message": "meaningful message",
  "payload": {
    // data
  }
}
```

you can omit the `payload` if there is no data to send.

### Error response

```json
{
  "message": "meaningful error message",
  "errors": {
    "email": "Invalid email address"
  }
}

`<email>` is the field name that failed validation.
```

## Key Points

- Default OTP is `100001` for development purposes
