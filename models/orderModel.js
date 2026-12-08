const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'category', required: true },
    productCode: { type: String, required: true },
    variantName: { type: String, required: true },
    quantity: { type: Number, default: 0 }
});

const OrderSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true },
    note: { type: String },
    items: [orderItemSchema],
    totalQuantity: { type: Number, default: 0 },
    status: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now }
});

OrderSchema.index({ createdAt: -1, _id: -1 });
OrderSchema.index({ date: 1 });

module.exports = mongoose.model('Order', OrderSchema);
