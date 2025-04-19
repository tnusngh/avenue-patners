const mongoose = require("mongoose");

const ticketItemSchema = new mongoose.Schema({
    ticket_id: { type: String, required: true },
    ticket_name: { type: String, required: true },
    ticket_quantity: { type: Number, required: true, min: 0 },
    ticket_price: { type: Number, required: true, min: 0 },
    ticket_start_date: { type: Date },
    ticket_end_date: { type: Date },
    min_count: { type: Number, default: 1 },
    max_count: { type: Number },
    ticket_description: { type: String },
    isActive: { type: Boolean, default: true },
},
    { _id: false }
);

const TicketSchema = new mongoose.Schema(
    {
        event_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
            required: true,
            index: true,
        },
        tickets: [ticketItemSchema],
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Ticket", TicketSchema);
