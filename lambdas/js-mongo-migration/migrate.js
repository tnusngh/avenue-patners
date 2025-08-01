require('dotenv').config();
const { Client } = require('pg');
const { MongoClient } = require('mongodb');
const http = require('http');
const { convertToTimestamp, convertTimeTo24Hour, convertMongoDateToPostgres } = require('./utils/time');

// MongoDB client
const mongoClient = new MongoClient(process.env.MONGO_URI);

// PostgreSQL client
const pgClient = new Client({
    connectionString: process.env.PG_URI,
    ssl: { rejectUnauthorized: false }
});