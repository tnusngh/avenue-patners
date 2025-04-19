const mongoose = require("mongoose");

const roleSchema = new mongoose.Schema(
    {
        organizer_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organizer",
            required: true,
            index: true,
        },

        role_name: {
            type: String,
            required: true,
            trim: true,
        },

        permissions: [{ type: String }],
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Role", roleSchema);
