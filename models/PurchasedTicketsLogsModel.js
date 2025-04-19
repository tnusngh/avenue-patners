const mongoose = require('mongoose');

const ACTIVITY_TITLES = [
    'Ticket created',
    'Notification sent',
    'Check-in update',
    'Check-out update',
    'Refund issued',
    'Ticket update',
];

const activityLogSchema = new mongoose.Schema(
    {
        activity_title: {
            type: String,
            enum: ACTIVITY_TITLES,
            required: true,
            trim: true,
        },
        activity_message: {
            type: String,
            trim: true,
        },
        reference_id: {
            type: mongoose.Schema.Types.ObjectId,
        },
        member_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Member',
        },
        activity_method: {
            type: String,
            trim: true,
        },
        activity_track_date: {
            type: Date,
            default: Date.now,
        },
    },
    { _id: true }
);

const purchasedTicketsLogsSchema = new mongoose.Schema(
    {
        order_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            required: true,
            unique: true,
            index: true,
        },
        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        activities: {
            type: [activityLogSchema],
            default: [],
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('PurchasedTicketsLog', purchasedTicketsLogsSchema);
