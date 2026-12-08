const jwt = require('jsonwebtoken');
const User = require('../models/userModel');

const isListedAdmin = (id) => (process.env.ORDER_ADMIN_IDS || '')
    .split(',').some((entry) => entry.trim().toLowerCase() === String(id).toLowerCase() && entry.trim());

const signToken = (id, audience, payload, expiresIn) =>
    jwt.sign(payload, process.env.ORDER_ADMIN_SECRET, {
        algorithm: 'HS256', subject: String(id), audience, expiresIn
    });

const verifyToken = (token, audience) => jwt.verify(token, process.env.ORDER_ADMIN_SECRET, {
    algorithms: ['HS256'], audience
});

const requireOrderAdmin = async (req, res, next) => {
    if (!process.env.ORDER_ADMIN_SECRET) {
        return res.status(403).json({ success: false, message: 'Order administration is disabled' });
    }

    let claims;
    try {
        claims = verifyToken(req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1], 'order-admin');
    } catch {
        return res.status(401).json({ success: false, message: 'Admin sign-in required' });
    }

    try {
        if (!isListedAdmin(claims.sub) || !await User.exists({ _id: claims.sub, isverified: true })) {
            return res.status(403).json({ success: false, message: 'Order admin access required' });
        }
        req.orderAdminId = claims.sub;
        next();
    } catch (error) {
        next(error);
    }
};

const protectOrderAdminAccount = (req, res, next) => {
    if (isListedAdmin(req.query.id)) return requireOrderAdmin(req, res, next);
    next();
};

module.exports = { isListedAdmin, signToken, verifyToken, requireOrderAdmin, protectOrderAdminAccount };
