FROM node:22-bullseye-slim

WORKDIR /app

# Copy all project files
COPY . .

# Install dependencies
RUN npm ci

# Build the project
RUN npm run build

# Expose port
EXPOSE 8000

# Run the server
CMD ["npm", "start"]
