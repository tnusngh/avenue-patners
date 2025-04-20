const mongoose = require("mongoose");

const otpRequestSchema = new mongoose.Schema({
    phone_number: { type: String, required: true },
    otpHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
}, { timestamps: true });

otpRequestSchema.index({ "expiresAt": 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("OtpRequest", otpRequestSchema);