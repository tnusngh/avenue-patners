const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
    {
        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        event_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
            required: true,
            index: true,
        },
        member_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Member",
        },

        stripe_transaction_id: { type: String, trim: true },
        stripe_payment_date: { type: Date },

        purchase_type: {
            type: String,
            required: true,
        },

        sub_total: { type: Number, required: true, min: 0 },     
        platform_fee: { type: Number, required: true, min: 0 },  
        custom_fee: { type: Number, default: 0, min: 0 },        
        total_amount: { type: Number, required: true, min: 0 },  

        purchase_status: {
            type: String,
        },
        stripe_payment_method: { type: String, trim: true },

        qrcode_number: { type: String, unique: true },
        qr_status: {
            type: String,
        },

        purchase_method: {
            type: String,
            required: true,
        },

        acquisition_type: {
            type: String,
        },

        purchase_source: {
            type: String,
        },

        isTicketActive: { type: Boolean, default: true },
        isRefund: { type: Boolean, default: false },

        ticket_qty: { type: Number, required: true, min: 1 },

        tickets: [
            {
                ticket_id: { type: String },
                ticket_name: { type: String },
                ticket_price: { type: Number },
                quantity: { type: Number },
            },
        ],

        purchased_first_name: { type: String, trim: true },
        purchased_last_name: { type: String, trim: true },
        purchased_email: {
            type: String,
        },

        checkin_time: { type: String },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Order", orderSchema);
