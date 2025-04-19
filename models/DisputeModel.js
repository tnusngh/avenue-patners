const mongoose = require('mongoose');

const DisputeSchema = new mongoose.Schema(
    {
        stripe_account_id: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        stripe_dispute_id: {
            type: String,
            required: true,
            trim: true,
            unique: true,
        },
        stripe_charge_id: {
            type: String,
            required: true,
            trim: true,
        },
        dispute_amount: {
            type: Number,
            required: true,
            min: 0,
        },
        dispute_reason: {
            type: String,
            trim: true,
            enum: [
                'duplicate',
                'fraudulent',
                'subscription_canceled',
                'product_unacceptable',
                'product_not_received',
                'credit_not_processed',
                'general',
                'incorrect_account_details',
                'insufficient_funds',
                'bank_cannot_process',
                'customer_initiated',
                'other',
            ],
        },
        dispute_status: {
            type: String,
            required: true,
            enum: ['warning_needs_response', 'needs_response', 'under_review', 'won', 'lost'],
            default: 'needs_response',
        },
        dispute_created: {
            type: Date,
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('Dispute', DisputeSchema);
