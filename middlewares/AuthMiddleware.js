const jwt = require("jsonwebtoken");

exports.authMiddleware = (req, res, next) => {
    const token = req.cookies.access_token || req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Access denied. No token provided." });

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(403).json({ error: "Invalid or expired token." });
    }
};

exports.organizerMiddleware = (req, res, next) => {
    if (req.user?.role !== "organizer") {
        return res.status(403).json({ error: "Access denied. Organizer only." });
    }
    next();
};