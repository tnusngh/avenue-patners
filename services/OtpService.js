const axios = require("axios");

exports.sendViaOpenPhone = async (phone_number, message) => {
    await axios.post("https://api.openphone.com/v1/messages", {
        content: message,
        from: "+18555501080",
        to: [phone_number],
        userId: "USYxFKhCLm",
        setInboxStatus: "done"
    }, {
        headers: {
            Authorization: `${process.env.OPENPHONE_API_KEY}`,
            "Content-Type": "application/json",
        },
    });
};