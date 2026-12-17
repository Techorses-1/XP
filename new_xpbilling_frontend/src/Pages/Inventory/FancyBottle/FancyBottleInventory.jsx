import React, { useState, useEffect } from "react";
import { toast, ToastContainer } from "react-toastify";
import {
    FaBox, FaPlus, FaSearch, FaDownload, FaTimes, FaEdit, FaSave,
    FaEye, FaChevronDown, FaChevronRight, FaChevronLeft, FaMoneyBillWave
} from "react-icons/fa";
import Navbar from "../../../Components/Navbar/Navbar";
import "react-toastify/dist/ReactToastify.css";
import "./FancyBottleInventory.scss";

const API = `${import.meta.env.VITE_API_URL}/fancy-bottles`;
const ML_SIZES = [3, 6, 12];
const PAGE_SIZE = 20;

const request = async (path, options = {}) => {
    const response = await fetch(`${API}${path}`, {
        credentials: 'include',
        headers: { "Content-Type": "application/json" },
        ...options
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Request failed");
    return data;
};

const formatDateTime = (value) => new Date(value).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
});

const getStockStatus = (quantity, minStock) => {
    if (quantity === 0) return { label: 'Out of Stock', className: 'fb-status-out' };
    if (quantity <= minStock) return { label: 'Low Stock', className: 'fb-status-low' };
    return { label: 'Healthy', className: 'fb-status-healthy' };
};

// ============================================
// MODAL SHELL
// ============================================
const Modal = ({ title, icon, onClose, onSubmit, isSubmitting, submitLabel, children }) => (
    <div className="fb-modal-overlay" onClick={onClose}>
        <div className="fb-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="fb-modal-header">
                <div className="fb-modal-title">{icon} {title}</div>
                <button className="fb-modal-close" onClick={onClose} type="button">
                    <FaTimes />
                </button>
            </div>
            <div className="fb-modal-body">{children}</div>
            <div className="fb-modal-footer">
                <button className="fb-btn-cancel" onClick={onClose} type="button">Cancel</button>
                <button className="fb-btn-submit" onClick={onSubmit} disabled={isSubmitting} type="button">
                    {isSubmitting ? "Saving..." : submitLabel}
                </button>
            </div>
        </div>
    </div>
);

// ============================================
// ADD / EDIT PRODUCT MODAL
// ============================================
const ProductModal = ({ product, onClose, onSaved }) => {
    const isEdit = Boolean(product.fancyBottleId);
    const [form, setForm] = useState({
        name: product.name || "",
        ml: product.ml || "",
        sellingPrice: product.sellingPrice ?? ""
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async () => {
        if (!form.name.trim()) return toast.error("Please enter bottle name");
        if (!form.ml) return toast.error("Please select ML");
        if (form.sellingPrice === "" || Number(form.sellingPrice) < 0) {
            return toast.error("Please enter a valid selling price");
        }
        try {
            setIsSubmitting(true);
            const data = await request(isEdit ? `/update/${product.fancyBottleId}` : "/add-product", {
                method: isEdit ? "PUT" : "POST",
                body: JSON.stringify(form)
            });
            toast.success(data.message);
            onSaved();
        } catch (error) {
            toast.error(error.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal
            title={isEdit ? "Edit Product" : "Add Product"}
            icon={isEdit ? <FaEdit /> : <FaPlus />}
            onClose={onClose}
            onSubmit={handleSubmit}
            isSubmitting={isSubmitting}
            submitLabel={isEdit ? "Update Product" : "Add Product"}
        >
            <div className="fb-form-row">
                <div className="fb-form-field">
                    <label>Bottle Name *</label>
                    <input
                        type="text"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Enter bottle name"
                        autoComplete="off"
                    />
                </div>
            </div>
            <div className="fb-form-row">
                <div className="fb-form-field">
                    <label>ML *</label>
                    <select value={form.ml} onChange={(e) => setForm({ ...form, ml: e.target.value })}>
                        <option value="">Select ML</option>
                        {ML_SIZES.map(ml => <option key={ml} value={ml}>{ml} ml</option>)}
                    </select>
                </div>
                <div className="fb-form-field">
                    <label><FaMoneyBillWave /> Selling Price *</label>
                    <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.sellingPrice}
                        onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                        placeholder="Enter selling price"
                        autoComplete="off"
                    />
                </div>
            </div>
        </Modal>
    );
};

// ============================================
// ADD QUANTITY MODAL
// ============================================
const AddStockModal = ({ product, onClose, onSaved }) => {
    const [form, setForm] = useState({ quantity: "", purchasePrice: "", notes: "" });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async () => {
        const quantity = Number(form.quantity);
        if (!Number.isInteger(quantity) || quantity <= 0) return toast.error("Please enter a valid quantity");
        if (form.purchasePrice === "" || Number(form.purchasePrice) < 0) {
            return toast.error("Please enter a valid purchase price");
        }
        try {
            setIsSubmitting(true);
            const data = await request("/add-stock", {
                method: "POST",
                body: JSON.stringify({ fancyBottleId: product.fancyBottleId, ...form })
            });
            toast.success(data.message);
            onSaved();
        } catch (error) {
            toast.error(error.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal
            title={`Add Quantity - ${product.name} (${product.ml}ml)`}
            icon={<FaPlus />}
            onClose={onClose}
            onSubmit={handleSubmit}
            isSubmitting={isSubmitting}
            submitLabel="Add Quantity"
        >
            <div className="fb-form-row">
                <div className="fb-form-field">
                    <label>Quantity *</label>
                    <input
                        type="number"
                        min="1"
                        value={form.quantity}
                        onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                        placeholder="Enter quantity"
                        autoComplete="off"
                    />
                </div>
                <div className="fb-form-field">
                    <label><FaMoneyBillWave /> Purchase Price (per item) *</label>
                    <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.purchasePrice}
                        onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                        placeholder="Enter purchase price"
                        autoComplete="off"
                    />
                </div>
            </div>
            <div className="fb-form-row">
                <div className="fb-form-field">
                    <label>Notes</label>
                    <input
                        type="text"
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        placeholder="Add notes..."
                        autoComplete="off"
                    />
                </div>
            </div>
        </Modal>
    );
};

// ============================================
// TRANSACTION TABLE (shared)
// ============================================
const TransactionTable = ({ transactions }) => (
    <div className="fb-transaction-table-wrap">
        <table className="fb-transaction-table">
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Qty</th>
                    <th>Purchase Price</th>
                    <th>Stock</th>
                    <th>Reason</th>
                    <th>Notes</th>
                    <th>By</th>
                </tr>
            </thead>
            <tbody>
                {transactions.map(t => (
                    <tr key={t.transactionId}>
                        <td>{formatDateTime(t.createdAt)}</td>
                        <td className={t.transactionType === 'IN' ? 'fb-txn-in' : 'fb-txn-out'}>
                            {t.transactionType === 'IN' ? '+' : '-'}{t.quantity}
                        </td>
                        <td>₹{Number(t.purchasePrice || 0).toFixed(2)}</td>
                        <td>{t.previousStock} → {t.newStock}</td>
                        <td>{t.reason}</td>
                        <td>{t.notes || '-'}</td>
                        <td>{t.performedBy?.userName || 'Unknown'}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
);

const TransactionLoader = () => (
    <div className="fb-loading-container">
        <div className="fb-loading-spinner small"></div>
        <p>Loading transactions...</p>
    </div>
);

// ============================================
// ALL TRANSACTIONS MODAL (IN / OUT tabs)
// ============================================
const AllTransactionsModal = ({ product, transactions, onClose }) => {
    const [activeTab, setActiveTab] = useState('IN');
    const list = transactions.filter(t => t.transactionType === activeTab);
    const count = (type) => transactions.filter(t => t.transactionType === type).length;

    return (
        <div className="fb-modal-overlay" onClick={onClose}>
            <div className="fb-modal-content fb-modal-lg" onClick={(e) => e.stopPropagation()}>
                <div className="fb-modal-header">
                    <div className="fb-modal-title">
                        <FaEye /> {product.name} ({product.ml}ml) - All Transactions
                    </div>
                    <button className="fb-modal-close" onClick={onClose} type="button">
                        <FaTimes />
                    </button>
                </div>
                <div className="fb-modal-body">
                    <div className="fb-transaction-tabs">
                        {['IN', 'OUT'].map(type => (
                            <button
                                key={type}
                                className={`fb-tab-btn ${activeTab === type ? 'fb-tab-active' : ''}`}
                                onClick={() => setActiveTab(type)}
                                type="button"
                            >
                                {type} ({count(type)})
                            </button>
                        ))}
                    </div>
                    {list.length === 0
                        ? <p className="fb-empty-text">No {activeTab} transactions found</p>
                        : <TransactionTable transactions={list} />}
                </div>
                <div className="fb-modal-footer">
                    <button className="fb-btn-cancel" onClick={onClose} type="button">Close</button>
                </div>
            </div>
        </div>
    );
};

// ============================================
// TRANSACTION HISTORY (expanded row: purchases only)
// ============================================
const TransactionHistory = ({ product }) => {
    const [transactions, setTransactions] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        let active = true;
        setIsLoading(true);
        request(`/get-transactions/${product.fancyBottleId}?limit=10000`)
            .then(data => active && setTransactions(data.transactions))
            .catch(error => toast.error(error.message))
            .finally(() => active && setIsLoading(false));
        return () => { active = false; };
    }, [product.fancyBottleId]);

    const purchases = transactions.filter(t => t.reason === 'Purchase');

    if (isLoading) {
        return <div className="fb-transaction-panel"><TransactionLoader /></div>;
    }

    return (
        <div className="fb-transaction-panel">
            <div className="fb-transaction-header">
                <h4>Purchase History</h4>
                <button className="fb-view-all-btn" onClick={() => setShowAll(true)} type="button">
                    <FaEye /> View All Transactions
                </button>
            </div>
            {purchases.length === 0
                ? <p className="fb-empty-text">No purchases found</p>
                : <TransactionTable transactions={purchases} />}
            {showAll && (
                <AllTransactionsModal
                    product={product}
                    transactions={transactions}
                    onClose={() => setShowAll(false)}
                />
            )}
        </div>
    );
};

// ============================================
// MAIN COMPONENT
// ============================================
const FancyBottleInventory = () => {
    const [inventory, setInventory] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isExporting, setIsExporting] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedML, setSelectedML] = useState("");
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [refreshKey, setRefreshKey] = useState(0);
    const [expandedId, setExpandedId] = useState(null);
    const [productModal, setProductModal] = useState(null);
    const [stockModal, setStockModal] = useState(null);

    useEffect(() => {
        let active = true;
        const params = new URLSearchParams({ page, limit: PAGE_SIZE, search: searchTerm, ml: selectedML });
        setIsLoading(true);
        request(`/get-all?${params}`)
            .then(data => {
                if (!active) return;
                setInventory(data.inventory);
                setTotalPages(data.pagination.totalPages || 1);
            })
            .catch(error => toast.error(error.message))
            .finally(() => active && setIsLoading(false));
        return () => { active = false; };
    }, [page, searchTerm, selectedML, refreshKey]);

    const handleSaved = () => {
        setProductModal(null);
        setStockModal(null);
        setExpandedId(null);
        setRefreshKey(key => key + 1);
    };

    const handleExport = async () => {
        try {
            setIsExporting(true);
            const params = new URLSearchParams({ search: searchTerm, ml: selectedML });
            const response = await fetch(`${API}/export?${params}`, { credentials: 'include' });
            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.message || "Failed to export");
            }
            const url = window.URL.createObjectURL(await response.blob());
            const link = document.createElement('a');
            link.href = url;
            link.download = `fancy_bottles_export_${new Date().toISOString().split('T')[0]}.xlsx`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success("Exported successfully!");
        } catch (error) {
            toast.error(error.message);
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <Navbar>
            <ToastContainer position="top-center" autoClose={3000} />
            <div className="fb-main">
                <div className="fb-page-header">
                    <h2></h2>
                    <div className="fb-right-section">
                        <div className="fb-search-container">
                            <FaSearch className="fb-search-icon" />
                            <input
                                type="text"
                                placeholder="Search by bottle name..."
                                value={searchTerm}
                                onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                                autoComplete="off"
                            />
                        </div>
                        <div className="fb-action-buttons-group">
                            <button className="fb-export-btn" onClick={handleExport} disabled={isExporting}>
                                <FaDownload /> {isExporting ? "Exporting..." : "Export"}
                            </button>
                            <button className="fb-add-product-btn" onClick={() => setProductModal({})}>
                                <FaPlus /> Add Product
                            </button>
                        </div>
                    </div>
                </div>

                <div className="fb-filters">
                    <div className="fb-filter-group">
                        <label>Filter by ML:</label>
                        <select value={selectedML} onChange={(e) => { setSelectedML(e.target.value); setPage(1); }}>
                            <option value="">All ML Sizes</option>
                            {ML_SIZES.map(ml => <option key={ml} value={ml}>{ml} ml</option>)}
                        </select>
                    </div>
                </div>

                <div className="fb-data-table">
                    {isLoading ? (
                        <div className="fb-loading-container">
                            <div className="fb-loading-spinner large"></div>
                            <p>Loading inventory...</p>
                        </div>
                    ) : (
                        <table>
                            <thead>
                                <tr>
                                    <th style={{ width: '34px' }}></th>
                                    <th>Bottle Name</th>
                                    <th>ML</th>
                                    <th>Quantity</th>
                                    <th>Selling Price</th>
                                    <th>Avg Purchase Price</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {inventory.length === 0 ? (
                                    <tr>
                                        <td colSpan="8">
                                            <div className="fb-empty-state">
                                                <FaBox className="fb-empty-icon" />
                                                <p>No fancy bottles found</p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : inventory.map(item => {
                                    const status = getStockStatus(item.quantity, item.minStock);
                                    const isExpanded = expandedId === item.fancyBottleId;
                                    return (
                                        <React.Fragment key={item.fancyBottleId}>
                                            <tr
                                                className={`fb-product-row ${isExpanded ? 'fb-row-expanded' : ''}`}
                                                onClick={() => setExpandedId(isExpanded ? null : item.fancyBottleId)}
                                            >
                                                <td className="fb-expand-toggle-cell">
                                                    {isExpanded ? <FaChevronDown /> : <FaChevronRight />}
                                                </td>
                                                <td className="fb-name-cell">{item.name}</td>
                                                <td>{item.ml} ml</td>
                                                <td className="fb-qty-cell">{item.quantity}</td>
                                                <td>₹{Number(item.sellingPrice).toFixed(2)}</td>
                                                <td>₹{Number(item.avgPurchasePrice || 0).toFixed(2)}</td>
                                                <td>
                                                    <span className={`fb-status-badge ${status.className}`}>{status.label}</span>
                                                </td>
                                                <td>
                                                    <div className="fb-row-actions" onClick={(e) => e.stopPropagation()}>
                                                        <button className="fb-add-stock-btn" onClick={() => setStockModal(item)}>
                                                            <FaPlus /> Add Qty
                                                        </button>
                                                        <button className="fb-edit-btn" onClick={() => setProductModal(item)} title="Edit">
                                                            <FaEdit />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                            {isExpanded && (
                                                <tr className="fb-transaction-row">
                                                    <td colSpan="8">
                                                        <TransactionHistory product={item} />
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}

                    {totalPages > 1 && (
                        <div className="fb-pagination">
                            <div className="fb-pagination-info">Page {page} of {totalPages}</div>
                            <div className="fb-pagination-controls">
                                <button className="fb-pagination-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                                    <FaChevronLeft />
                                </button>
                                <button className="fb-pagination-btn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                                    <FaChevronRight />
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {productModal && (
                    <ProductModal product={productModal} onClose={() => setProductModal(null)} onSaved={handleSaved} />
                )}
                {stockModal && (
                    <AddStockModal product={stockModal} onClose={() => setStockModal(null)} onSaved={handleSaved} />
                )}
            </div>
        </Navbar>
    );
};

export default FancyBottleInventory;