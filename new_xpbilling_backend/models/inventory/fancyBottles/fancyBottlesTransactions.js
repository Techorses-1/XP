const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const transactionItemSchema = new mongoose.Schema({
    transactionId: { type: String, default: () => `txn-${uuidv4().substring(0, 8)}` },
    transactionType: { type: String, required: true, enum: ['IN', 'OUT'] },
    quantity: { type: Number, required: true, min: [1, 'Quantity must be at least 1'] },
    purchasePrice: { type: Number, default: 0, min: 0 },
    previousStock: { type: Number, default: 0 },
    newStock: { type: Number, default: 0 },
    previousAvgPrice: { type: Number, default: 0 },
    newAvgPrice: { type: Number, default: 0 },
    reason: {
        type: String,
        enum: ['Purchase', 'Invoice', 'Invoice Edit - Return', 'Invoice Edit - Reduction', 'Invoice Deletion - Return'],
        default: 'Purchase'
    },
    notes: { type: String, default: '', trim: true },
    performedBy: {
        userId: { type: String },
        userName: { type: String },
        userEmail: { type: String }
    },
    createdAt: { type: Date, default: Date.now }
});

// One document per fancy bottle
const fancyBottlesTransactionsSchema = new mongoose.Schema({
    fancyBottleId: { type: String, required: true, unique: true },
    transactions: [transactionItemSchema]
}, {
    timestamps: true
});

fancyBottlesTransactionsSchema.statics.addTransaction = async function (fancyBottleId, data) {
    return await this.findOneAndUpdate(
        { fancyBottleId },
        { $push: { transactions: data } },
        { new: true, upsert: true, runValidators: true }
    );
};

module.exports = mongoose.models.FancyBottlesTransactions ||
    mongoose.model('FancyBottlesTransactions', fancyBottlesTransactionsSchema);