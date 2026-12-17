const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const userRef = {
    userId: { type: String },
    userName: { type: String },
    userEmail: { type: String }
};

const fancyBottlesInventorySchema = new mongoose.Schema({
    fancyBottleId: {
        type: String,
        unique: true,
        default: () => `fbtl-${uuidv4().substring(0, 8)}`,
    },
    name: {
        type: String,
        required: [true, 'Bottle name is required'],
        trim: true,
    },
    ml: {
        type: Number,
        required: [true, 'ML is required'],
        enum: [3, 6, 12]
    },
    sellingPrice: {
        type: Number,
        required: [true, 'Selling price is required'],
        min: [0, 'Selling price cannot be negative']
    },
    quantity: { type: Number, default: 0, min: [0, 'Quantity cannot be negative'] },
    // Value of the stock currently in hand (quantity × avgPurchasePrice)
    totalCost: { type: Number, default: 0, min: 0 },
    avgPurchasePrice: { type: Number, default: 0, min: 0 },
    minStock: { type: Number, default: 5, min: 0 },
    createdBy: userRef,
    updatedBy: userRef
}, {
    timestamps: true
});

// One document per (name + ml)
fancyBottlesInventorySchema.index({ name: 1, ml: 1 }, { unique: true });

module.exports = mongoose.models.FancyBottlesInventory ||
    mongoose.model('FancyBottlesInventory', fancyBottlesInventorySchema);