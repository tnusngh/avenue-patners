const mongoose = require("mongoose");

const promoSchema = new mongoose.Schema(
    {
        event_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
            required: true,
            index: true,
        },

        promo_code: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            unique: true,
        },

        limit: {
            type: Number,
            default: null, // null = unlimited
            min: 1,
        },

        limit_count: {
            type: Number,
            default: 1, // max usage per user, or per cart
            min: 1,
        },

        promo_start_date: {
            type: Date,
        },

        promo_end_date: {
            type: Date,
        },

        promo_type: {
            type: String,
            required: true,
        },

        promo_amount: {
            type: Number,
            required: true,
            min: 0,
        },

        uses: {
            type: Number,
            default: 0,
            min: 0,
        },

        promo_revenue: {
            type: Number,
            default: 0,
            min: 0,
        },

        promo_revenuePercentage: {
            type: Number,
            default: 0,
            min: 0,
            max: 100,
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Promo", promoSchema);
