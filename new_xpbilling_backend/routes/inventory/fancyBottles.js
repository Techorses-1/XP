const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const XLSX = require("xlsx");
const Inventory = require("../../models/inventory/fancyBottles/fancyBottlesInventory");
const Transactions = require("../../models/inventory/fancyBottles/fancyBottlesTransactions");
const User = require("../../models/user");
const { logSuccess, logFailed } = require("../../utils/logHelper");

const MODULE = 'Fancy Bottles Inventory';
const ML_SIZES = [3, 6, 12];

const auth = async (req, res, next) => {
    try {
        const token = req.cookies.token;
        if (!token) return res.status(401).json({ message: 'No token provided' });
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findOne({ userId: decoded.userId });
        if (!user) return res.status(401).json({ message: 'User not found' });
        req.user = user;
        next();
    } catch (error) {
        console.error("Auth middleware error:", error);
        res.status(401).json({ message: 'Invalid token' });
    }
};

const checkInventoryPermission = (req, res, next) => {
    const permissions = req.user.permissions || [];
    if (permissions.includes('admin') || permissions.includes('inventory')) return next();
    return res.status(403).json({ message: 'Access denied. Inventory permission required.' });
};

const userInfo = (user) => ({ userId: user.userId, userName: user.name, userEmail: user.email });

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const logData = (req, action, heading, description) => ({
    module: MODULE, ...userInfo(req.user), action, heading, description
});

const fail = async (req, res, status, action, message) => {
    await logFailed(logData(req, action, `${action} Failed`, message));
    return res.status(status).json({ message });
};

const buildQuery = ({ search = '', ml = '' }) => {
    const query = {};
    if (search.trim()) query.name = { $regex: escapeRegex(search.trim()), $options: 'i' };
    if (ml) query.ml = Number(ml);
    return query;
};

const isDuplicate = (name, ml, excludeId) => Inventory.findOne({
    name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' },
    ml,
    ...(excludeId && { fancyBottleId: { $ne: excludeId } })
});

// Validates name, ml and selling price. Returns an error message or null.
const validateProduct = (name, ml, sellingPrice) => {
    if (!name) return "Bottle name is required";
    if (!ML_SIZES.includes(ml)) return "ML must be 3, 6 or 12";
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0) return "Selling price must be 0 or more";
    return null;
};

// ========== GET ALL (paginated) ==========
router.get("/get-all", auth, async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const query = buildQuery(req.query);

        const [inventory, total] = await Promise.all([
            Inventory.find(query).sort({ ml: 1, name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
            Inventory.countDocuments(query)
        ]);
        const totalPages = Math.ceil(total / limit);

        res.status(200).json({
            inventory,
            pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 }
        });
    } catch (error) {
        console.error("Error fetching fancy bottles:", error);
        res.status(500).json({ message: "Failed to fetch fancy bottles", error: error.message });
    }
});

// ========== GET IN-STOCK (for invoice dropdown) ==========
router.get("/get-available", auth, async (req, res) => {
    try {
        const query = { quantity: { $gt: 0 }, ...buildQuery({ ml: req.query.ml }) };
        const bottles = await Inventory.find(query).sort({ ml: 1, name: 1 }).lean();
        res.status(200).json(bottles);
    } catch (error) {
        console.error("Error fetching available fancy bottles:", error);
        res.status(500).json({ message: "Failed to fetch fancy bottles", error: error.message });
    }
});

// ========== ADD PRODUCT ==========
router.post("/add-product", auth, checkInventoryPermission, async (req, res) => {
    try {
        const name = String(req.body.name || '').trim();
        const ml = Number(req.body.ml);
        const sellingPrice = req.body.sellingPrice === '' ? NaN : Number(req.body.sellingPrice);

        const errorMessage = validateProduct(name, ml, sellingPrice);
        if (errorMessage) return fail(req, res, 400, 'Create Product', errorMessage);
        if (await isDuplicate(name, ml)) {
            return fail(req, res, 400, 'Create Product', `"${name}" ${ml}ml already exists`);
        }

        const bottle = await Inventory.create({
            name, ml, sellingPrice,
            createdBy: userInfo(req.user),
            updatedBy: userInfo(req.user)
        });

        await logSuccess(logData(req, 'Create Product', 'Fancy Bottle Added', `${name} ${ml}ml at ₹${sellingPrice}`));
        res.status(201).json({ message: "Fancy bottle added successfully", data: bottle });
    } catch (error) {
        console.error("Error adding fancy bottle:", error);
        return fail(req, res, 500, 'Create Product', error.message);
    }
});

// ========== UPDATE PRODUCT (name / ml / selling price) ==========
router.put("/update/:fancyBottleId", auth, checkInventoryPermission, async (req, res) => {
    try {
        const { fancyBottleId } = req.params;
        const bottle = await Inventory.findOne({ fancyBottleId });
        if (!bottle) return fail(req, res, 404, 'Update Product', "Fancy bottle not found");

        const name = String(req.body.name ?? bottle.name).trim();
        const ml = Number(req.body.ml ?? bottle.ml);
        const sellingPrice = req.body.sellingPrice === '' ? NaN : Number(req.body.sellingPrice ?? bottle.sellingPrice);

        const errorMessage = validateProduct(name, ml, sellingPrice);
        if (errorMessage) return fail(req, res, 400, 'Update Product', errorMessage);
        if (await isDuplicate(name, ml, fancyBottleId)) {
            return fail(req, res, 400, 'Update Product', `"${name}" ${ml}ml already exists`);
        }

        Object.assign(bottle, { name, ml, sellingPrice, updatedBy: userInfo(req.user) });
        await bottle.save();

        await logSuccess(logData(req, 'Update Product', 'Fancy Bottle Updated', `${name} ${ml}ml at ₹${sellingPrice}`));
        res.status(200).json({ message: "Fancy bottle updated successfully", data: bottle });
    } catch (error) {
        console.error("Error updating fancy bottle:", error);
        return fail(req, res, 500, 'Update Product', error.message);
    }
});

// ========== ADD QUANTITY (with purchase price) ==========
router.post("/add-stock", auth, checkInventoryPermission, async (req, res) => {
    try {
        const { fancyBottleId, notes } = req.body;
        const qty = Number(req.body.quantity);
        const price = req.body.purchasePrice === '' ? NaN : Number(req.body.purchasePrice);

        if (!fancyBottleId) return fail(req, res, 400, 'Add Quantity', "Fancy bottle is required");
        if (!Number.isInteger(qty) || qty <= 0) {
            return fail(req, res, 400, 'Add Quantity', "Quantity must be a whole number greater than 0");
        }
        if (!Number.isFinite(price) || price < 0) {
            return fail(req, res, 400, 'Add Quantity', "Purchase price is required and must be 0 or more");
        }

        const bottle = await Inventory.findOne({ fancyBottleId });
        if (!bottle) return fail(req, res, 404, 'Add Quantity', "Fancy bottle not found");

        const previousStock = bottle.quantity;
        const previousAvgPrice = bottle.avgPurchasePrice || 0;
        const newStock = previousStock + qty;
        // Weighted average of stock in hand + new purchase
        const newAvgPrice = (previousStock * previousAvgPrice + qty * price) / newStock;

        bottle.quantity = newStock;
        bottle.avgPurchasePrice = newAvgPrice;
        bottle.totalCost = newStock * newAvgPrice;
        bottle.updatedBy = userInfo(req.user);
        await bottle.save();

        await Transactions.addTransaction(fancyBottleId, {
            transactionType: 'IN',
            quantity: qty,
            purchasePrice: price,
            previousStock,
            newStock,
            previousAvgPrice,
            newAvgPrice,
            reason: 'Purchase',
            notes: notes || '',
            performedBy: userInfo(req.user)
        });

        await logSuccess(logData(req, 'Add Quantity', 'Stock Added',
            `Added ${qty} × ${bottle.name} ${bottle.ml}ml at ₹${price}. New stock: ${newStock}`));
        res.status(200).json({ message: "Stock added successfully", data: bottle });
    } catch (error) {
        console.error("Error adding fancy bottle stock:", error);
        return fail(req, res, 500, 'Add Quantity', error.message);
    }
});

// ========== TRANSACTIONS OF ONE BOTTLE ==========
router.get("/get-transactions/:fancyBottleId", auth, async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 50;
        const doc = await Transactions.findOne({ fancyBottleId: req.params.fancyBottleId }).lean();

        let transactions = doc?.transactions || [];
        if (req.query.hideInvoice === 'true') {
            transactions = transactions.filter(t => t.reason === 'Purchase');
        }
        transactions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        const total = transactions.length;

        res.status(200).json({
            transactions: transactions.slice((page - 1) * limit, page * limit),
            total, page, limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error("Error fetching transactions:", error);
        res.status(500).json({ message: "Failed to fetch transactions", error: error.message });
    }
});

// ========== EXPORT ==========
router.get("/export", auth, async (req, res) => {
    try {
        const bottles = await Inventory.find(buildQuery(req.query)).sort({ ml: 1, name: 1 }).lean();
        if (bottles.length === 0) return res.status(404).json({ message: "No fancy bottles found to export" });

        const docs = await Transactions.find({ fancyBottleId: { $in: bottles.map(b => b.fancyBottleId) } }).lean();
        const txnMap = new Map(docs.map(d => [d.fancyBottleId, d.transactions]));

        const stockRows = bottles.map(b => ({
            'Bottle Name': b.name,
            'ML': b.ml,
            'Quantity': b.quantity,
            'Selling Price': b.sellingPrice,
            'Avg Purchase Price': Number(b.avgPurchasePrice.toFixed(2)),
            'Total Cost': Number(b.totalCost.toFixed(2)),
            'Status': b.quantity === 0 ? 'Out of Stock' : b.quantity <= b.minStock ? 'Low Stock' : 'Healthy'
        }));

        const historyRows = bottles.flatMap(b =>
            [...(txnMap.get(b.fancyBottleId) || [])]
                .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))
                .map(t => ({
                    'Bottle Name': b.name,
                    'ML': b.ml,
                    'Date': new Date(t.createdAt).toLocaleDateString('en-IN', {
                        day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata'
                    }),
                    'Type': t.transactionType,
                    'Quantity': t.quantity,
                    'Purchase Price': t.purchasePrice,
                    'Reason': t.reason,
                    'Notes': t.notes,
                    'Added By': t.performedBy?.userName || 'Unknown'
                }))
        );

        const wb = XLSX.utils.book_new();
        const ws1 = XLSX.utils.json_to_sheet(stockRows);
        ws1['!cols'] = [25, 8, 10, 15, 20, 15, 15].map(wch => ({ wch }));
        XLSX.utils.book_append_sheet(wb, ws1, 'Current Stock');

        const ws2 = XLSX.utils.json_to_sheet(historyRows);
        ws2['!cols'] = [25, 8, 14, 8, 10, 15, 25, 40, 20].map(wch => ({ wch }));
        XLSX.utils.book_append_sheet(wb, ws2, 'Transaction History');

        const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
        const filename = `fancy_bottles_export_${new Date().toISOString().split('T')[0]}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
        res.send(buffer);
    } catch (error) {
        console.error("Error exporting fancy bottles:", error);
        res.status(500).json({ message: "Failed to export fancy bottles", error: error.message });
    }
});

module.exports = router;