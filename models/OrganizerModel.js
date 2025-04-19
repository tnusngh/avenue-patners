const mongoose = require("mongoose");

const socialSchema = new mongoose.Schema(
    {
        social: { type: String },
        link: { type: String },
    },
    { _id: false }
);

const organizerSchema = new mongoose.Schema(
    {
        organizer_name: { type: String, required: true },
        stripe_account_id: { type: String },
        user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        organizer_profile_image: { type: String },
        organizer_cover_image: { type: String },
        organizer_bio: { type: String },
        organizer_email: {
            type: String,
            unique: true,
        },
        organizer_phone: { type: String },
        organizer_slug: { type: String, required: true, unique: true },
        organizer_website: { type: String },
        organizer_socials: [socialSchema],
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Organizer", organizerSchema);
