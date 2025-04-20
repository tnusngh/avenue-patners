const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/UserModel");
const OtpRequest = require("../models/OtpRequestModel");
const { sendViaOpenPhone } = require("../services/OtpService");
const fs = require("fs");
const path = require("path");

const logFilePath = path.join(__dirname, "../logs/process.log");
const errorLogPath = path.join(__dirname, "../logs/errors.log");

const logToFile = (message) => {
    fs.appendFileSync(logFilePath, `[${new Date().toISOString()}] ${message}\n`);
};

const logError = (message) => {
    fs.appendFileSync(errorLogPath, `[${new Date().toISOString()}] ERROR: ${message}\n`);
};

const generateToken = (user) => {
    return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "15m" });
};

exports.sendOtp = async (req, res) => {
    try {
        const { phone_number } = req.body;
        if (!phone_number) return res.status(400).json({ error: "Phone number is required" });

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const otpHash = await bcrypt.hash(otp, 12);
        const expiresAt = new Date(Date.now() + 1 * 60 * 1000);

        await OtpRequest.findOneAndUpdate(
            { phone_number },
            { otpHash, expiresAt },
            { upsert: true, new: true }
        );

        await sendViaOpenPhone(phone_number, `Your OTP is: ${otp}. This OTP will expire in 1 minutes.`);
        logToFile(`OTP sent to ${phone_number}`);
        res.status(200).json({ message: "OTP sent successfully", otp });
    } catch (error) {
        logError(`sendOtp error: ${err.stack || err}`);
        res.status(500).json({ error: "Failed to send OTP" });
    }
};

exports.verifyOtp = async (req, res) => {
    try {
        const { phone_number, otp } = req.body;
        const record = await OtpRequest.findOne({ phone_number });

        if (!record || record.expiresAt < new Date()) {
            return res.status(400).json({ error: "OTP expired or invalid" });
        }

        const isValid = await bcrypt.compare(otp, record.otpHash);
        if (!isValid) return res.status(400).json({ error: "Invalid OTP" });

        let user = await User.findOne({ phone_number });
        if (!user) {
            user = await User.create({ phone_number });
        } else {
            await user.save();
        }

        const token = generateToken(user);
        res.cookie("access_token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            maxAge: 15 * 60 * 1000,
            sameSite: "Strict",
        });

        await OtpRequest.deleteOne({ phone_number });
        logToFile(`User verified and logged in: ${phone_number}`);
        res.status(200).json({ user });
    } catch (error) {
        logError(`verifyOtp error: ${err.stack || err}`);
        res.status(500).json({ error: "OTP verification failed" });
    }
};

exports.logout = async (req, res) => {
    try {
        res.clearCookie("access_token", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "Strict",
        });

        logToFile(`User logged out.`);
        res.status(200).json({ message: "Logged out successfully" });
    } catch (error) {
        logError(`logout error: ${err.stack || err}`);
        res.status(500).json({ error: "Logout failed" });
    }
};