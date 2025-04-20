const mongoose = require("mongoose");

const eventLineupSchema = new mongoose.Schema({
    artist_name: { type: String, required: true },
    artist_profile_photo: { type: String },
    artist_social_link: { type: String },
},
    { _id: false }
);

const eventSchema = new mongoose.Schema(
    {
        organizer_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organizer", required: true },
        event_name: { type: String, required: true },
        event_slug: { type: String, required: true, unique: true },
        event_type: {
            type: String,
            enum: ['ticketed', 'rsvp'],
            required: true
        }, 
        timezone: { type: String, required: true },
        start_date: { type: Date, required: true },
        end_date: { type: Date, required: true },
        open_time: { type: String },
        category: { type: String },
        venue_name: { type: String },
        venue_address: { type: String },
        event_description: { type: String },
        event_flyer: { type: String },
        refund_policy: { type: String },
        team_members: [{ type: mongoose.Schema.Types.ObjectId, ref: "Member" }],
        event_lineup: [eventLineupSchema],
        currency: { type: String },
        country: { type: String },
        isLive: { type: Boolean, default: false },
        isDeactivated: { type: Boolean, default: false },
        isShowAttendee: { type: Boolean, default: true },
        isPublic: { type: Boolean, default: true },
        isActive: { type: Boolean, default: true },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Event", eventSchema);
