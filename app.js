require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const morgan = require("morgan");
const fs = require("fs");
const path = require("path");
const connectDB = require('./config/db');

const AuthRoute = require("./routes/AuthRoute");

const app = express();
connectDB();

const logStream = fs.createWriteStream(path.join(__dirname, "logs/access.log"), { flags: "a" });
app.use(morgan("combined", { stream: logStream }));

const errorLogFile = path.join(__dirname, "logs/errors.log");
const logError = (err) => {
    const log = `[${new Date().toISOString()}] ERROR: ${err.stack || err}\n`;
    fs.appendFileSync(errorLogFile, log);
};

app.use(express.json());
app.use(cors());
app.use(cookieParser());

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
});
app.use(limiter);

app.use("/api/auth", AuthRoute);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));