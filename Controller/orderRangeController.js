const { createHash } = require('node:crypto');
const Order = require('../models/orderModel');
const { signToken, verifyToken } = require('../middleware/orderAdmin');
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_INDEXED_RANGE_DAYS = 366;

const isDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

const orderRangeFilter = (from, to) => {
    if (!isDate(from) || !isDate(to) || from > to) return null;
    const start = new Date(from);
    const end = new Date(to);
    const dayCount = (end - start) / DAY_MS + 1;

    if (dayCount <= MAX_INDEXED_RANGE_DAYS) {
        const dates = Array.from({ length: dayCount }, (_, offset) => {
            const [year, month, day] = new Date(start.getTime() + offset * DAY_MS)
                .toISOString().slice(0, 10).split('-');
            return `${day}-${month}-${year}`;
        });
        return { date: { $in: dates } };
    }

    return {
        $expr: {
            $let: {
                vars: { date: { $dateFromString: {
                    dateString: '$date', format: '%d-%m-%Y', onError: null, onNull: null
                } } },
                in: { $and: [
                    { $gte: ['$$date', start] },
                    { $lte: ['$$date', end] }
                ] }
            }
        }
    };
};

const matchingIds = async (filter) => {
    const orders = await Order.find(filter).select('_id').sort({ _id: 1 }).lean();
    return orders.map(({ _id }) => _id);
};

const fingerprint = (ids) => createHash('sha256').update(ids.join(',')).digest('hex');

exports.orderRangeFilter = orderRangeFilter;

exports.previewBulkDelete = async (req, res, next) => {
    const { from, to } = req.body || {};
    const filter = orderRangeFilter(from, to);
    if (!filter) return res.status(400).json({ success: false, message: 'Invalid order date range' });

    try {
        const ids = await matchingIds(filter);
        const confirmationToken = ids.length
            ? signToken(req.orderAdminId, 'order-delete-preview', { from, to, digest: fingerprint(ids) }, '5m')
            : null;
        res.json({ count: ids.length, confirmationToken });
    } catch (error) {
        next(error);
    }
};

exports.bulkDelete = async (req, res, next) => {
    let preview;
    try {
        preview = verifyToken(req.body?.confirmationToken, 'order-delete-preview');
    } catch {
        return res.status(409).json({ success: false, message: 'Request a fresh deletion preview' });
    }
    const filter = orderRangeFilter(preview.from, preview.to);
    if (!filter || preview.sub !== req.orderAdminId) {
        return res.status(409).json({ success: false, message: 'Request a fresh deletion preview' });
    }

    try {
        const ids = await matchingIds(filter);
        if (fingerprint(ids) !== preview.digest) {
            return res.status(409).json({ success: false, message: 'Matching orders changed. Request a fresh preview.' });
        }
        const { deletedCount } = await Order.deleteMany({ ...filter, _id: { $in: ids } });
        res.json({ deletedCount });
    } catch (error) {
        next(error);
    }
};
