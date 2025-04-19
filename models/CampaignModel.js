const mongoose = require("mongoose");

const recipientSchema = new mongoose.Schema({
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: "Contact" },
    messageId: { type: String },
    firstName: { type: String },
    lastName: { type: String },
    email: { type: String },
    phoneNumber: { type: String },
    status: {
        type: String,
        enum: ['pending', 'delivered', 'failed', 'bounced'],
        default: 'pending'
    },
    opened: { type: Boolean, default: false },
    clicked: { type: Boolean, default: false },
    openedAt: { type: Date },
    clickedAt: { type: Date },
    deliveredAt: { type: Date },
    errorMessage: { type: String }
});

const campaignSchema = new mongoose.Schema({
    organizer_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organizer", required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['email', 'sms'], required: true },
    subject: { type: String },  // For email campaigns
    content: { type: String, required: true },
    contactLists: [{ type: mongoose.Schema.Types.ObjectId, ref: "ContactList" }],
    recipients: [recipientSchema],
    status: {
        type: String,
        enum: ['draft', 'scheduled', 'sending', 'sent', 'failed'],
        default: 'draft'
    },
    scheduledDate: { type: Date },
    sentDate: { type: Date },
    stats: {
        total: { type: Number, default: 0 },
        delivered: { type: Number, default: 0 },
        failed: { type: Number, default: 0 },
        bounced: { type: Number, default: 0 },
        spam_complaints: { type: Number, default: 0 },
        opened: { type: Number, default: 0 },
        clicked: { type: Number, default: 0 },
        deliveryRate: { type: Number, default: 0 },
        bounceRate: { type: Number, default: 0 },
        openRate: { type: Number, default: 0 },
        clickRate: { type: Number, default: 0 }
    },
}, {
    timestamps: true,
});

// Pre-save hook to calculate stats
campaignSchema.pre('save', function (next) {
    if (this.recipients && this.recipients.length > 0) {
        const total = this.recipients.length;
        const delivered = this.recipients.filter(r => r.status === 'delivered').length;
        const failed = this.recipients.filter(r => r.status === 'failed').length;
        const bounced = this.recipients.filter(r => r.status === 'bounced').length;

        this.stats = {
            total,
            delivered,
            failed,
            bounced,
            deliveryRate: total ? Math.round((delivered / total) * 100) : 0,
            bounceRate: total ? Math.round((bounced / total) * 100) : 0
        };
    }
    next();
});

module.exports = mongoose.model("Campaign", campaignSchema);
