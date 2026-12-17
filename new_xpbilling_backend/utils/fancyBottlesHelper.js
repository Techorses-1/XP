const Inventory = require("../models/inventory/fancyBottles/fancyBottlesInventory");
const Transactions = require("../models/inventory/fancyBottles/fancyBottlesTransactions");

/**
 * Validate the fancy bottles sent for one dispenser line.
 * input: [{ fancyBottleId, quantity, sellingPrice }]
 * Returns { lines, fancyQty, fancyTotal, normalQty }. Throws on invalid data.
 */
const buildFancyLines = async (input, ml, lineQty) => {
    const lines = [];

    for (const entry of input || []) {
        const quantity = Number(entry.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Fancy bottle quantity must be at least 1");
        }

        const bottle = await Inventory.findOne({ fancyBottleId: entry.fancyBottleId }).lean();
        if (!bottle) throw new Error("Fancy bottle not found");
        if (bottle.ml !== Number(ml)) {
            throw new Error(`${bottle.name} is ${bottle.ml}ml and cannot be used for ${ml}ml`);
        }
        if (lines.some(l => l.fancyBottleId === bottle.fancyBottleId)) {
            throw new Error(`${bottle.name} is selected twice in the same line`);
        }

        const hasPrice = entry.sellingPrice !== undefined && entry.sellingPrice !== null && entry.sellingPrice !== '';
        const sellingPrice = hasPrice ? Number(entry.sellingPrice) : bottle.sellingPrice;
        if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
            throw new Error(`Invalid selling price for ${bottle.name}`);
        }

        lines.push({
            fancyBottleId: bottle.fancyBottleId,
            name: bottle.name,
            ml: bottle.ml,
            quantity,
            sellingPrice,
            totalPrice: sellingPrice * quantity
        });
    }

    const fancyQty = lines.reduce((sum, l) => sum + l.quantity, 0);
    if (fancyQty > Number(lineQty)) {
        throw new Error(`Fancy bottles (${fancyQty}) cannot be more than the item quantity (${lineQty})`);
    }

    return {
        lines,
        fancyQty,
        fancyTotal: lines.reduce((sum, l) => sum + l.totalPrice, 0),
        normalQty: Number(lineQty) - fancyQty
    };
};

/**
 * Check stock for all fancy lines of an invoice together.
 * returning: lines of the old invoice that will be given back (used on edit).
 */
const checkFancyStock = async (lines, returning = []) => {
    const totals = (list) => list.reduce((map, l) => {
        map.set(l.fancyBottleId, (map.get(l.fancyBottleId) || 0) + l.quantity);
        return map;
    }, new Map());

    const credit = totals(returning);

    for (const [fancyBottleId, required] of totals(lines)) {
        const bottle = await Inventory.findOne({ fancyBottleId }).lean();
        const available = (bottle?.quantity || 0) + (credit.get(fancyBottleId) || 0);
        if (available < required) {
            throw new Error(
                `Insufficient stock for ${bottle?.name || 'fancy bottle'} ${bottle?.ml || ''}ml. Available: ${available}, Required: ${required}`
            );
        }
    }
};

// direction: -1 = reduce (OUT), +1 = return (IN)
const moveStock = async (lines, direction, user, reason, invoiceNumber) => {
    const performedBy = { userId: user.userId, userName: user.name, userEmail: user.email };

    for (const line of lines || []) {
        const filter = { fancyBottleId: line.fancyBottleId };
        if (direction < 0) filter.quantity = { $gte: line.quantity };

        const bottle = await Inventory.findOneAndUpdate(
            filter,
            { $inc: { quantity: direction * line.quantity }, $set: { updatedBy: performedBy } },
            { new: true }
        );
        if (!bottle) throw new Error(`Insufficient stock or bottle not found: ${line.name}`);

        await Inventory.updateOne(
            { fancyBottleId: line.fancyBottleId },
            { $set: { totalCost: bottle.quantity * bottle.avgPurchasePrice } }
        );

        await Transactions.addTransaction(line.fancyBottleId, {
            transactionType: direction < 0 ? 'OUT' : 'IN',
            quantity: line.quantity,
            purchasePrice: bottle.avgPurchasePrice,
            previousStock: bottle.quantity - direction * line.quantity,
            newStock: bottle.quantity,
            previousAvgPrice: bottle.avgPurchasePrice,
            newAvgPrice: bottle.avgPurchasePrice,
            reason,
            notes: `Invoice ${invoiceNumber}`,
            performedBy
        });
    }
};

const reduceFancyBottles = (lines, user, invoiceNumber, reason = 'Invoice') =>
    moveStock(lines, -1, user, reason, invoiceNumber);

const returnFancyBottles = (lines, user, invoiceNumber, reason = 'Invoice Deletion - Return') =>
    moveStock(lines, 1, user, reason, invoiceNumber);

module.exports = {
    buildFancyLines,
    checkFancyStock,
    reduceFancyBottles,
    returnFancyBottles
};