const mongoose = require("mongoose");

const refundSchema = new mongoose.Schema(
    {
        refund_id: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        payment_intent_id: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        charge_id: {
            type: String,
            trim: true,
        },
        refund_amount: {
            type: Number,
            required: true, // Store in cents
            min: 0,
        },
        currency: {
            type: String,
            default: "usd",
            uppercase: true,
        },
        refund_type: {
            type: String,
            enum: ["full", "partial"],
            required: true,
        },
        status: {
            type: String,
            required: true,
        },
        reason: {
            type: String,
            trim: true,
        },
        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
        order_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
        },
        event_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
        },
        initiated_by: {
            type: String,
        },
        created_date: {
            type: Date,
            required: true, // Stripe sends this in Unix timestamp
        },
    },
    {
        timestamps: true,
    }
);

refundSchema.index({ payment_intent_id: 1, created: -1 });

module.exports = mongoose.model("Refund", refundSchema);
