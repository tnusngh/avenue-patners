const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        first_name: {
            type: String,
            trim: true,
        },
        last_name: {
            type: String,
            trim: true,
        },
        email: {
            type: String,
            unique: true,
        },
        phone_number: {
            type: String,
            trim: true,
        },
        role: {
            type: String,
            enum: ["user", "member", "organizer"],
            default: "user",
        },
        isShowInAttendees: {
            type: Boolean,
            default: true,
        },
        user_profile_image: {
            type: String,
            trim: true,
        },
        stripe_customer_id: {
            type: String,
            trim: true,
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('User', userSchema);
