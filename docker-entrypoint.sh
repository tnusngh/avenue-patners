#!/bin/sh

echo "🚀 Starting Avenue Server..."

# Wait for database to be ready (optional but recommended)
echo "⏳ Waiting for database connection..."
sleep 5

# Run database migrations
echo "🔄 Running database migrations..."
npx drizzle-kit migrate

if [ $? -eq 0 ]; then
    echo "✅ Migrations completed successfully!"
else
    echo "❌ Migration failed!"
    exit 1
fi

# Start the application
echo "🚀 Starting application..."
exec node /app/dist/src/index.js
