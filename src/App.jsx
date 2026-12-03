import NumericInput from './components/NumericInput.jsx';
import NewSalePage from './pages/new-sale/NewSalePage.jsx';
import DashboardPage from './pages/dashboard/DashboardPage.jsx';
import InstallmentKhataPage from './pages/installment-khata/InstallmentKhataPage.jsx';
import StockProductsPage from './pages/stock-products/StockProductsPage.jsx';
import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Plus,
  FileText,
  Users,
  CalendarClock,
  Package,
  Landmark,
  TrendingDown,
  BarChart3,
  Settings,
  Search,
  Download,
} from 'lucide-react';
import { apiRequest, setSessionToken, money, num } from './api.js';
import { blobToDataUrl, buildWhatsAppInvoiceShare, createInvoiceElementPdf, downloadInvoicePdfBlob, normalizeWhatsAppPhone } from './utils/pdfGenerator.js';
import SalesInvoiceA5 from './invoices/SalesInvoiceA5.jsx';
import InstallmentInvoiceA5 from './invoices/InstallmentInvoiceA5.jsx';
import { toInvoiceModel } from './invoices/invoiceData.js';
import AuthView from './pages/auth/AuthPage.jsx';
import StockReceivePage from './pages/receive-stock/ReceiveStockPage.jsx';
import BillsView from './pages/bills/BillsPage.jsx';
import CustomersView from './pages/customers/CustomersPage.jsx';
import ReturnsView from './pages/customer-returns/CustomerReturnsPage.jsx';
import OrdersView from './pages/held-orders/HeldOrdersPage.jsx';
import SuppliersView from './pages/suppliers/SuppliersPage.jsx';
import FinanceView from './pages/finance/FinancePage.jsx';
import ExpensesView from './pages/expenses/ExpensesPage.jsx';
import CashRegisterPage from './pages/cash-register/CashRegisterPage.jsx';
import ReportsView from './pages/reports/ReportsPage.jsx';
import SettingsView from './pages/settings/SettingsPage.jsx';
import OverviewPage from './pages/overview/OverviewPage.jsx';
import SuperAdminPage from './pages/super-admin/SuperAdminPage.jsx';

const LEGACY_WARRANTY_DEFAULTS = new Set(['12 months', '12 months official']);
const optionalWarrantyValue = (value) => {
  const warranty = String(value || '').trim();
  return LEGACY_WARRANTY_DEFAULTS.has(warranty.toLowerCase()) ? '' : warranty;
};

function compressInstallmentPhoto(file) {
  if (!file) return Promise.resolve('');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return Promise.reject(new Error('Choose a JPG, PNG, or WebP photo.'));
  }
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('Could not process this photo.'));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this photo. Choose another image.'));
    };
    image.src = objectUrl;
  });
}

function InstallmentPhotoField({ name, label, value = '' }) {
  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cameraRequestRef = useRef(0);
  const [preview, setPreview] = useState(value);
  const [cleared, setCleared] = useState(false);
  const [captured, setCaptured] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const stopCamera = () => {
    cameraRequestRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };
  useEffect(() => () => { cameraRequestRef.current += 1; streamRef.current?.getTracks().forEach((track) => track.stop()); }, []);
  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
  }, [cameraOpen]);
  const openCamera = async () => {
    setCameraError('');
    const request = ++cameraRequestRef.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera is unavailable in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (request !== cameraRequestRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      setCameraOpen(true);
    } catch (error) {
      if (request === cameraRequestRef.current) setCameraError('Could not open the camera. Check camera permissions or upload a photo.');
    }
  };
  const takePhoto = () => {
    const video = videoRef.current;
    if (!video?.videoWidth || !video?.videoHeight) { setCameraError('Camera is not ready yet. Please try again.'); return; }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1200 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL('image/jpeg', 0.78);
    if (inputRef.current) inputRef.current.value = '';
    setCaptured(photo);
    setPreview(photo);
    setCleared(false);
    stopCamera();
    setChooserOpen(false);
  };
  return (
    <div className="installment-photo-field">
      <div className="field">
        <span>{label} (optional)</span>
        <button type="button" className="btn ghost small" onClick={() => { setCameraError(''); setChooserOpen(true); }}>Add image</button>
        <input
          ref={inputRef}
          type="file"
          name={name}
          hidden
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              setPreview(URL.createObjectURL(file));
              setCaptured('');
              setCleared(false);
              setChooserOpen(false);
            }
          }}
        />
      </div>
      <input type="hidden" name={`${name}Captured`} value={captured} />
      {chooserOpen && (
        <div role="presentation" className="installment-photo-dialog-backdrop">
          <div role="dialog" aria-modal="true" aria-label={`Add ${label}`} className="installment-photo-dialog">
            <h3>Add {label}</h3>
            {!cameraOpen ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
              <button type="button" className="btn ghost small" onClick={openCamera}>Capture with camera</button>
              <button type="button" className="btn ghost small" onClick={() => inputRef.current?.click()}>Upload image</button>
            </div> : <div>
              <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', maxWidth: 320, borderRadius: 8 }} />
              <div><button type="button" className="btn ghost small" onClick={takePhoto}>Capture photo</button>{' '}<button type="button" className="btn ghost small" onClick={stopCamera}>Back</button></div>
            </div>}
            {cameraError && <p role="alert">{cameraError}</p>}
            <button type="button" className="btn ghost small" style={{ marginTop: 16 }} onClick={() => { stopCamera(); setChooserOpen(false); }}>Close</button>
          </div>
        </div>
      )}
      <input type="hidden" name={`${name}Clear`} value={cleared ? 'true' : 'false'} />
      {preview && (
        <div className="installment-photo-preview">
          <img src={preview} alt={`${label} preview`} />
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              if (inputRef.current) inputRef.current.value = '';
              setPreview('');
              setCaptured('');
              setCleared(true);
            }}
          >
            Remove photo
          </button>
        </div>
      )}
    </div>
  );
}

function InstallmentCustomerDetails({ plan }) {
  const details = plan.installmentDetails || {};
  const customer = details.customer || {};
  const guarantor = details.guarantor || {};
  const terms = details.plan || {};
  const customerPhoto = customer.photoDataUrl || plan.customerPhoto || '';
  const guarantorPhoto = guarantor.photoDataUrl || plan.guarantorPhoto || '';
  const Field = ({ label, value }) => (
    <div className="installment-detail-field">
      <small>{label}</small>
      <b>{value || 'Not provided'}</b>
    </div>
  );

  return (
    <section className="installment-account-details">
      <div className="modal-section">CUSTOMER & GUARANTOR DETAILS</div>
      <div className="installment-detail-panels">
        <article className="installment-detail-panel">
          <h3>Customer information</h3>
          {customerPhoto && <img className="installment-detail-photo" src={customerPhoto} alt="Customer" />}
          <Field label="Customer name" value={customer.name || plan.customerName} />
          <Field label="ID / CNIC" value={customer.cnic || plan.cnic} />
          <Field label="Phone number" value={customer.phone || plan.phone} />
          <Field label="WhatsApp number" value={customer.whatsapp || plan.whatsapp} />
          <Field label="Address" value={customer.address || plan.address} />
        </article>
        <article className="installment-detail-panel">
          <h3>Guarantor information</h3>
          {guarantorPhoto && <img className="installment-detail-photo" src={guarantorPhoto} alt="Guarantor" />}
          <Field label="Guarantor name" value={guarantor.name || plan.guarantor} />
          <Field label="Phone number" value={guarantor.phone || plan.guarantorPhone} />
          <Field label="Address" value={guarantor.address || plan.guarantorAddress} />
        </article>
      </div>
      <article className="installment-detail-panel installment-terms-panel">
        <h3>Installment details</h3>
        <div className="installment-detail-grid">
          <Field label="Invoice / plan" value={plan.invoiceNo || plan.planNo} />
          <Field label="Plan amount" value={money(terms.totalAmount ?? plan.totalAmount)} />
          <Field label="Advance paid" value={money(terms.advancePaid ?? plan.advancePaid)} />
          <Field label="Remaining balance" value={money(plan.balance)} />
          <Field label="Duration" value={`${terms.months ?? plan.months ?? 0} months`} />
          <Field label="Monthly installment" value={money(terms.monthlyAmount ?? plan.monthlyAmount)} />
          <Field label="Payment method" value={terms.paymentMethod || plan.paymentMethod || 'Cash'} />
          <Field label="Start date" value={terms.startDate || plan.startDate} />
          <Field label="Next due date" value={terms.nextDueDate || plan.nextDueDate} />
        </div>
      </article>
    </section>
  );
}

const PAGE_GROUPS = [
  { label: 'Customers & Khata', pages: [['customers', 'Customers'], ['khata', 'Installment Khata']] },
  { label: 'Stock & Suppliers', pages: [['stock', 'Stock & Products'], ['suppliers', 'Supplier Accounts']] },
  { label: 'Finance & Expenses', pages: [['finance', 'Finance & Banks'], ['expenses', 'Shop Expenses'], ['cash-register', 'Daily Opening & Closing']] },
];

const emptyWorkspace = () => ({
  shop: { name: '', whatsapp: '', currency: 'PKR' }, user: {}, users: [], products: [], customers: [],
  suppliers: [], sales: [], installmentPlans: [], installmentPayments: [], stockReceipts: [], stockMovements: [],
  expenses: [], bankAccounts: [], financialTransactions: [], customerReturns: [], heldOrders: [], auditEvents: [], summary: {},
});

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  // Tenant Workspace Data
  const [data, setData] = useState(emptyWorkspace);

  // Navigation & UI Shell State
  const [page, setPage] = useState('sale');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  useEffect(() => {
    if (!sidebarOpen) return;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [sidebarOpen]);
  const [sweetAlert, setSweetAlert] = useState(null); // { title, message, type, confirmLabel, onConfirm }

  // New Sale State (matching attached UI Redesign)
  const [cart, setCart] = useState([]);
  const [customerId, setCustomerId] = useState('walkin');
  const [saleCustomerName, setSaleCustomerName] = useState('Walk-in customer');
  const [salePhone, setSalePhone] = useState('');
  const [saleCnic, setSaleCnic] = useState('');
  const [saleAddress, setSaleAddress] = useState('');
  const [salePadNo, setSalePadNo] = useState('');
  const [customerInfo, setCustomerInfo] = useState(null);
  const [billDiscount, setBillDiscount] = useState(0);
  const [saleType, setSaleType] = useState('cash');
  const [plan, setPlan] = useState({ months: 12, advance: 15000, percent: 10 });
  const [salePayment, setSalePayment] = useState({
    method: 'cash',
    cash: '0',
    bank: '0',
    bankName: '',
    bankAccount: '',
  });

  // Add-item form on New Sale
  const [productSearch, setProductSearch] = useState('');
  const [selectedSearchProductId, setSelectedSearchProductId] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newPrice, setNewPrice] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [savingSale, setSavingSale] = useState(false);
  const saleSaveInFlight = useRef(false);
  const saleRequestKey = useRef('');
  const [resumedHeldOrderId, setResumedHeldOrderId] = useState('');
  const workspaceRefreshSequence = useRef(0);

  // Dashboard date filter
  const [dashPeriod, setDashPeriod] = useState('all');
  const [dashDate, setDashDate] = useState(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()));

  // Installment Khata state
  const [khataSearch, setKhataSearch] = useState('');
  const [showAddInstallmentModal, setShowAddInstallmentModal] = useState(false);
  const [activeKhataPlan, setActiveKhataPlan] = useState(null);
  const [selectedInstallmentPayment, setSelectedInstallmentPayment] = useState(null);
  const [khataPayAmount, setKhataPayAmount] = useState('');
  const [khataPayMethod, setKhataPayMethod] = useState('cash');
  const [khataPayBank, setKhataPayBank] = useState('');
  const [khataPayNote, setKhataPayNote] = useState('');
  const [savingKhataPayment, setSavingKhataPayment] = useState(false);
  const khataPaymentInFlight = useRef(false);
  // Stable idempotency key per installment payment, tied to its plan. Reused on
  // a retry so a lost response can never record the same payment twice, and
  // cleared on success so the next distinct payment gets a fresh key.
  const khataPayRequestKey = useRef(null);
  const [savingReminderSetting, setSavingReminderSetting] = useState(false);

  // Stock & Products state
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryChip, setInventoryChip] = useState('all');
  const [stockTab, setStockTab] = useState('products'); // 'products' | 'movements' | 'invoices'
  const [editingProduct, setEditingProduct] = useState(null);
  const [showProductModal, setShowProductModal] = useState(false);

  // Modals on New Sale / Customers
  const [showInstallmentCustomerModal, setShowInstallmentCustomerModal] = useState(false);
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [editingCustomerRecord, setEditingCustomerRecord] = useState(null);
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [whatsAppShareInfo, setWhatsAppShareInfo] = useState(null);
  const [whatsAppRecipientInput, setWhatsAppRecipientInput] = useState('');
  const [sendingWhatsAppInvoice, setSendingWhatsAppInvoice] = useState(false);
  const sendingWhatsAppInvoiceRef = useRef(false);

  function notify(msg) {
    setToastMsg(msg);
  }

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(''), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  function showAlert(title, message, type = 'success', confirmLabel = null, onConfirm = null) {
    setSweetAlert({ title, message, type, confirmLabel, onConfirm });
  }

  async function refreshWorkspace(role = data.user?.role, period = dashPeriod, date = dashDate) {
    const requestSequence = ++workspaceRefreshSequence.current;
    const query = new URLSearchParams({ period, ...(period === 'date' ? { date } : {}) });
    const boot = await apiRequest(role === 'overview_viewer' ? '/overview' : `/bootstrap?${query}`);
    if (requestSequence === workspaceRefreshSequence.current) {
      setData(boot);
      setActiveKhataPlan((current) => current ? (boot.installmentPlans || []).find((item) => item.id === current.id) || null : null);
    }
  }

  useEffect(() => {
    if (authenticated && data.user?.role !== 'super_admin' && data.user?.role !== 'overview_viewer') {
      refreshWorkspace(data.user?.role, dashPeriod, dashDate).catch((error) => console.error('Dashboard period refresh failed:', error));
    }
  }, [dashPeriod, dashDate]);

  async function updateInstallmentReminder(plan, enabled) {
    setSavingReminderSetting(true);
    try {
      const res = await apiRequest(`/installments/${plan.id}/reminders`, {
        method: 'PATCH',
        body: { enabled, customerConsent: enabled },
      });
      setActiveKhataPlan(res.plan);
      await refreshWorkspace();
      notify(enabled
        ? 'Daily WhatsApp reminders enabled. The customer has been recorded as opted in.'
        : 'WhatsApp reminders stopped for this plan.');
    } catch (err) {
      showAlert('Reminder setting not saved', err.message, 'warning');
    } finally {
      setSavingReminderSetting(false);
    }
  }

  useEffect(() => {
    async function initAuth() {
      try {
        const me = await apiRequest('/auth/me');
        if (me.authenticated) {
          setData({ ...emptyWorkspace(), shop: me.shop, user: me.user });
          if (me.user?.role !== 'super_admin') await refreshWorkspace(me.user?.role);
          setAuthenticated(true);
        }
      } catch (err) {
        console.error('Auth check error:', err);
      } finally {
        setAuthLoading(false);
      }
    }
    initAuth();
  }, []);

  async function handleAuthenticated(session) {
    if (session?.user) setData({ ...emptyWorkspace(), user: session.user, shop: session.shop || emptyWorkspace().shop });
    if (session?.user?.role !== 'super_admin') await refreshWorkspace(session?.user?.role);
    setAuthenticated(true);
  }

  async function handleLogout() {
    const logoutRequest = apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    workspaceRefreshSequence.current += 1;
    setSessionToken(null);
    setAuthenticated(false);
    setData(emptyWorkspace());
    setCart([]);
    saleRequestKey.current = '';
    setCustomerId('walkin');
    setSaleCustomerName('Walk-in customer');
    setCustomerInfo(null);
    setSalePhone(''); setSaleCnic(''); setSaleAddress(''); setSalePadNo('');
    setResumedHeldOrderId('');
    setBillDiscount(0);
    setSaleType('cash');
    setPlan({ months: 12, advance: 15000, percent: 10 });
    setSalePayment({ method: 'cash', cash: '0', bank: '0', bankName: '', bankAccount: '' });
    setProductSearch(''); setSelectedSearchProductId(''); setNewQty('1'); setNewPrice('');
    setShowSuggestions(false);
    setPage('sale');
    setActiveKhataPlan(null);
    setShowProductModal(false); setEditingProduct(null);
    setShowNewCustomerModal(false); setEditingCustomerRecord(null);
    setShowInstallmentCustomerModal(false); setShowAddInstallmentModal(false);
    setPreviewInvoice(null);
    setEditingInvoice(null);
    setWhatsAppShareInfo(null);
    setSidebarOpen(false);
    try {
      await logoutRequest;
    } catch {
      // ignore
    }
  }

  // Current selected customer helper
  const selectedCustomerObj =
    customerId === 'walkin' || customerId === 'new'
      ? { name: saleCustomerName.trim() || 'Walk-in customer', phone: salePhone, whatsapp: '', cnic: saleCnic, address: saleAddress }
      : data.customers.find((c) => c.id === customerId) || {
          name: 'Walk-in customer',
          phone: salePhone,
          whatsapp: '',
          cnic: saleCnic,
          address: saleAddress,
        };

  // Calculate live sale totals
  const gross = cart.reduce((s, i) => s + num(i.price) * Math.max(1, num(i.qty)), 0);
  const appliedDiscount = Math.min(gross, num(billDiscount));
  const discounted = Math.max(0, gross - appliedDiscount);

  function availableStockForProduct(product) {
    const reserved = (data.heldOrders || [])
      .filter((order) => order.status === 'Held' && String(order.id) !== String(resumedHeldOrderId || ''))
      .reduce((sum, order) => sum + (order.cartItems || [])
        .filter((item) => String(item.productId || item.id || '') === String(product.id))
        .reduce((qty, item) => qty + Math.max(0, Math.floor(num(item.qty))), 0), 0);
    const editingQty = editingInvoice?.items?.reduce((sum, item) =>
      String(item.productId || item.id || '') === String(product.id)
        ? sum + Math.max(0, Math.floor(num(item.qty)))
        : sum, 0) || 0;
    return Math.max(0, num(product.stock) + editingQty - reserved);
  }
  const add = saleType === 'installment' ? Math.round((discounted * num(plan.percent)) / 100) : 0;
  const finalTotal = discounted + add;

  function getCashReceived() {
    return num(salePayment[salePayment.method] || 0);
  }

  function resetSaleAmounts() {
    setBillDiscount(0);
    saleRequestKey.current = '';
    setSalePayment((current) => ({ ...current, method: 'cash', cash: '0', bank: '0' }));
  }

  const cashRec = Math.min(finalTotal, getCashReceived());
  const advanceOrPaid =
    saleType === 'installment'
      ? Math.min(finalTotal, num(plan.advance))
      : cashRec;
  const remainingBalance = Math.max(0, finalTotal - advanceOrPaid);
  const excessPayment = saleType === 'cash' ? Math.max(0, getCashReceived() - finalTotal) : 0;
  const monthlyInstallment =
    saleType === 'installment' && num(plan.months) > 0
      ? Math.round(remainingBalance / num(plan.months))
      : 0;

  // Handle adding item to cart on New Sale
  function handleAddItemToCart(e) {
    e.preventDefault();
    const q = productSearch.trim().toLowerCase();
    const prod =
      data.products.find((p) => p.id === selectedSearchProductId) ||
      data.products.find(
        (p) =>
          p.name.toLowerCase() === q ||
          p.code.toLowerCase() === q ||
          (p.barcode && p.barcode.toLowerCase() === q)
      );

    if (!prod) {
      notify('Select an electronics product from the suggestions first.');
      return;
    }

    const reqQty = Math.max(1, Math.floor(num(newQty)));
    const productKey = String(prod.id);
    const matchingCartLines = cart.filter(
      (c) => String(c.productId || c.id) === productKey
    );
    const existingInCart = matchingCartLines.reduce((s, c) => s + num(c.qty), 0);

    const availableQty = availableStockForProduct(prod);
    if (existingInCart + reqQty > availableQty) {
      showAlert(
        'Insufficient stock',
        `"${prod.name}" has only ${availableQty} unit${availableQty === 1 ? '' : 's'} available after held bills are reserved.`,
        'warning'
      );
      return;
    }

    const unitPrice = num(newPrice) || num(prod.price);
    let mergedExistingProduct = false;
    const nextCart = cart.reduce((items, item) => {
      if (String(item.productId || item.id) !== productKey) {
        items.push(item);
      } else if (!mergedExistingProduct) {
        // Keep the existing cart row and its rate; only combine quantities.
        items.push({ ...item, qty: existingInCart + reqQty });
        mergedExistingProduct = true;
      }
      return items;
    }, []);

    if (!mergedExistingProduct) {
      nextCart.push({
        id: prod.id,
        productId: prod.id,
        name: prod.name,
        code: prod.code,
        category: prod.category || 'Electronics',
        price: unitPrice,
        cost: num(prod.cost),
        stock: num(prod.stock),
        qty: reqQty,
      });
    }
    setCart(nextCart);
    setProductSearch('');
    setSelectedSearchProductId('');
    setNewQty('1');
    setNewPrice('');
    setShowSuggestions(false);
    if (!mergedExistingProduct) notify('Product added to cart.');
  }

  function updateCartItemField(idx, field, val) {
    const item = cart[idx];
    if (!item) return;
    const prod = data.products.find((p) => p.id === (item.productId || item.id));
    const maxStock = prod ? availableStockForProduct(prod) : 999;

    if (field === 'qty') {
      const nextQty = Math.max(1, Math.floor(num(val)));
      if (nextQty > maxStock) {
        showAlert(
          'Stock limit reached',
            `Only ${maxStock} unit${maxStock === 1 ? '' : 's'} of "${item.name}" are available after held bills are reserved.`,
          'warning'
        );
        return;
      }
      const next = [...cart];
      next[idx] = { ...item, qty: nextQty };
      setCart(next);
    } else if (field === 'price') {
      const next = [...cart];
      next[idx] = { ...item, price: num(val) };
      setCart(next);
    }
  }

  async function handleHoldBill() {
    if (editingInvoice) {
      showAlert('Invoice is being edited', 'Finish or cancel this invoice edit before holding a bill.', 'warning');
      return;
    }
    if (cart.length === 0) {
      showAlert('Cart is empty', 'Add an item before holding a bill.', 'warning');
      return;
    }
    try {
      const res = await apiRequest('/orders', {
        method: 'POST',
        body: {
          heldOrderId: resumedHeldOrderId || undefined,
          customerId,
          customerName: customerInfo?.name || selectedCustomerObj.name || 'Walk-in customer',
          phone: salePhone || selectedCustomerObj.phone || '',
          customerInfo: customerInfo || selectedCustomerObj,
          salePhone,
          saleCnic,
          saleAddress,
          saleType,
          cartItems: cart,
          billDiscount,
          plan,
          salePayment,
          total: finalTotal,
          status: 'Held',
        },
      });
      setCart([]);
      setResumedHeldOrderId('');
      resetSaleAmounts();
      await refreshWorkspace();
      notify(`Bill held as ${res.order.orderNo}. Resume anytime from Orders & Held Bills.`);
    } catch (err) {
      showAlert('Error holding bill', err.message, 'warning');
    }
  }

  async function handleSaveSale() {
    if (saleSaveInFlight.current) return;
    if (cart.length === 0) {
      showAlert('Cart is empty', 'Add an item to the cart before saving this sale.', 'warning');
      return;
    }
    if (saleType === 'cash' && (customerId === 'walkin' && (!saleCustomerName.trim() || saleCustomerName.trim().toLowerCase() === 'walk-in customer')) && remainingBalance > 0) {
      showAlert(
        'Walk-in sale must be paid in full',
        `Collect the remaining Rs. ${remainingBalance.toLocaleString()} before saving. Walk-in sales cannot be left on credit.`,
        'warning'
      );
      return;
    }
    if (saleType === 'installment' && !customerInfo) {
      setShowInstallmentCustomerModal(true);
      return;
    }

    saleSaveInFlight.current = true;
    setSavingSale(true);
    if (!saleRequestKey.current) {
      saleRequestKey.current = resumedHeldOrderId ? `sale-held-${resumedHeldOrderId}` :
        `sale-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
    }
    try {
      const salePayload = {
        customerId,
        customerInfo: customerInfo || {
          name: saleCustomerName.trim() || selectedCustomerObj.name || 'Walk-in customer',
          phone: salePhone || selectedCustomerObj.phone || '',
          whatsapp: selectedCustomerObj.whatsapp || salePhone || selectedCustomerObj.phone || '',
          cnic: saleCnic || selectedCustomerObj.cnic || '',
          address: saleAddress || selectedCustomerObj.address || '',
        },
        padNo: salePadNo.trim(),
        saleType,
        items: cart,
        billDiscount,
        plan,
        salePayment,
      };
      const res = editingInvoice
        ? await apiRequest(`/sales/${encodeURIComponent(editingInvoice.invoiceNo)}`, { method: 'PUT', body: salePayload })
        : await apiRequest('/sales', {
            method: 'POST',
            body: { idempotencyKey: saleRequestKey.current, heldOrderId: resumedHeldOrderId || undefined, ...salePayload },
          });
      setPreviewInvoice({ ...res.sale, padNo: res.sale.padNo || salePadNo.trim() });
      const wasEditing = Boolean(editingInvoice);
      setEditingInvoice(null);
      setCart([]);
      setResumedHeldOrderId('');
      setSalePadNo('');
      resetSaleAmounts();
      notify(wasEditing ? `Invoice ${res.sale.invoiceNo} updated.` : `Sale ${res.sale.invoiceNo} saved!`);
      try {
        await refreshWorkspace();
      } catch {
        showAlert(wasEditing ? 'Invoice updated' : 'Sale saved', `Invoice ${res.sale.invoiceNo} was ${wasEditing ? 'updated' : 'saved'}, but the workspace could not refresh. Reload the page to see updated balances.`, 'warning');
      }
    } catch (err) {
      showAlert(editingInvoice ? 'Invoice could not be updated' : 'Cannot complete sale', err.message, 'warning');
    } finally {
      saleSaveInFlight.current = false;
      setSavingSale(false);
    }
  }

  async function handleWhatsAppInvoice(bill) {
    if (sendingWhatsAppInvoiceRef.current) return;
    sendingWhatsAppInvoiceRef.current = true;
    setSendingWhatsAppInvoice(true);
    const fileName = `${bill.invoiceNo || bill.id || 'invoice'}.pdf`;
    let generatedShare = null;
    try {
      const invoiceElement = document.querySelector('.invoice-preview-backdrop .ci-preview-host');
      const pdf = await createInvoiceElementPdf(invoiceElement, fileName);
      const customerRecord = (data.customers || []).find((customer) => String(customer.id) === String(bill.customerId)) || {};
      const share = buildWhatsAppInvoiceShare({ ...bill, customerRecord }, data.shop);
      generatedShare = { bill, fileName, blob: pdf.blob, ...share };
      setWhatsAppRecipientInput(share.customerPhoneInput);
      setWhatsAppShareInfo(generatedShare);
    } catch (error) {
      if (generatedShare) {
        setWhatsAppRecipientInput(generatedShare.customerPhoneInput || generatedShare.targetPhone || '');
        setWhatsAppShareInfo(generatedShare);
      }
      showAlert('Could not send invoice on WhatsApp', error?.message || 'Check the WhatsApp connection and try again. You can still download the PDF.', 'warning');
    } finally {
      sendingWhatsAppInvoiceRef.current = false;
      setSendingWhatsAppInvoice(false);
    }
  }

  function handlePrintInvoice() {
    const backdrop = document.querySelector('.invoice-preview-backdrop');
    [
      document.scrollingElement,
      backdrop,
      backdrop?.querySelector('.modal'),
      backdrop?.querySelector('.modal-body'),
      backdrop?.querySelector('.ci-preview-host'),
    ].forEach((element) => {
      if (element) {
        element.scrollTop = 0;
        element.scrollLeft = 0;
      }
    });
    window.scrollTo(0, 0);
    window.print();
  }

  function beginInvoiceEdit() {
    if (!previewInvoice) return;
    const invoice = previewInvoice;
    if (!(invoice.items || []).length || invoice.items.some((item) => !item.productId && !item.id)) {
      showAlert('Invoice cannot be opened in New Sale', 'This invoice has custom items without linked products, so its inventory cannot be safely updated.', 'warning');
      return;
    }
    const invoiceNo = invoice.invoiceNo || invoice.id;
    const planRecord = (data.installmentPlans || []).find((item) => item.invoiceNo === invoiceNo);
    const details = planRecord?.installmentDetails || {};
    const invoiceCustomer = (data.customers || []).find((item) => String(item.id) === String(invoice.customerId));
    const phone = invoice.whatsapp || invoice.phone || invoiceCustomer?.whatsapp || invoiceCustomer?.phone || '';
    const customer = {
      ...(invoiceCustomer || {}),
      ...(details.customer || {}),
      name: invoice.customer || invoice.customerName || '', phone,
      whatsapp: phone, cnic: invoice.cnic || details.customer?.cnic || '',
      address: invoice.address || details.customer?.address || '',
      guarantor: invoice.guarantor || details.guarantor?.name || '',
      guarantorPhone: invoice.guarantorPhone || details.guarantor?.phone || '',
      guarantorAddress: invoice.guarantorAddress || details.guarantor?.address || '',
      guarantorCnic: invoice.guarantorCnic || details.guarantor?.cnic || '',
      customerPhoto: details.customer?.photoDataUrl || '',
      guarantorPhoto: details.guarantor?.photoDataUrl || '',
    };
    setEditingInvoice({ ...invoice, invoiceNo, items: invoice.items || [] });
    setCustomerId(invoice.customerId && invoice.customerId !== 'walkin' ? invoice.customerId : 'walkin');
    setSaleCustomerName(invoice.customer || invoice.customerName || 'Walk-in customer');
    setCustomerInfo(customer);
    setSalePhone(phone);
    setSaleCnic(customer.cnic);
    setSaleAddress(customer.address);
    setSalePadNo(invoice.padNo || '');
    setCart((invoice.items || []).map((item) => {
      const product = (data.products || []).find((entry) => String(entry.id) === String(item.productId || item.id));
      return { ...item, id: item.productId || item.id, productId: item.productId || item.id, stock: product?.stock || 0 };
    }));
    setBillDiscount(num(invoice.billDiscount));
    setSaleType(invoice.type || 'cash');
    setPlan({
      months: num(planRecord?.months || details.plan?.months || invoice.months || 12),
      advance: num(planRecord?.advancePaid ?? invoice.initialPaid ?? invoice.paid),
      percent: num(planRecord?.installmentPercent ?? details.plan?.installmentPercent ?? invoice.installmentPercent ?? 10),
    });
    setSalePayment({
      method: invoice.paymentDetails?.method || 'cash',
      cash: String(invoice.paymentDetails?.cash ?? invoice.cashCollected ?? invoice.initialPaid ?? 0),
      bank: String(invoice.paymentDetails?.bank ?? invoice.bankCollected ?? 0),
      bankName: invoice.paymentDetails?.bankName || '',
      bankAccount: invoice.paymentDetails?.bankAccount || '',
    });
    setResumedHeldOrderId('');
    saleRequestKey.current = '';
    setProductSearch('');
    setPreviewInvoice(null);
    setWhatsAppShareInfo(null);
    setPage('sale');
    window.scrollTo(0, 0);
  }

  function cancelInvoiceEdit() {
    setEditingInvoice(null);
    setCart([]); setCustomerId('walkin'); setSaleCustomerName('Walk-in customer'); setCustomerInfo(null);
    setSalePhone(''); setSaleCnic(''); setSaleAddress(''); setSalePadNo('');
    setSaleType('cash'); setPlan({ months: 12, advance: 15000, percent: 10 });
    setSalePayment({ method: 'cash', cash: '0', bank: '0', bankName: '', bankAccount: '' });
    setBillDiscount(0); setResumedHeldOrderId(''); saleRequestKey.current = '';
    setPage('bills');
  }

  async function sendInvoicePdfDirectly() {
    if (!whatsAppShareInfo?.blob || sendingWhatsAppInvoiceRef.current) return;
    const recipient = normalizeWhatsAppPhone(whatsAppRecipientInput);
    if (!/^\d{7,15}$/.test(recipient)) {
      showAlert('Enter a valid WhatsApp number', 'Include the country code for international numbers, or use a Pakistani mobile such as 03XXXXXXXXX.', 'warning');
      return;
    }
    sendingWhatsAppInvoiceRef.current = true;
    setSendingWhatsAppInvoice(true);
    try {
      await apiRequest('/whatsapp/invoice-document', {
        method: 'POST',
        body: {
          invoiceNo: whatsAppShareInfo.bill?.invoiceNo,
          to: recipient,
          fileName: whatsAppShareInfo.fileName,
          pdfDataUrl: await blobToDataUrl(whatsAppShareInfo.blob),
          caption: whatsAppShareInfo.text,
        },
      });
      const invoiceNo = whatsAppShareInfo.bill?.invoiceNo || '';
      setWhatsAppShareInfo(null);
      showAlert('Invoice sent', `Invoice ${invoiceNo} PDF was sent to the customer's WhatsApp number.`, 'success');
    } catch (error) {
      showAlert('Could not send invoice on WhatsApp', error?.message || 'Check that the shop WhatsApp account is connected and try again.', 'warning');
    } finally {
      sendingWhatsAppInvoiceRef.current = false;
      setSendingWhatsAppInvoice(false);
    }
  }

  async function openWhatsAppForInvoice() {
    if (!whatsAppShareInfo?.blob) return;
    const { blob, fileName, text } = whatsAppShareInfo;
    try {
      const pdfFile = typeof File === 'function' ? new File([blob], fileName || 'invoice.pdf', { type: 'application/pdf' }) : null;
      if (pdfFile && typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] }) && typeof navigator.share === 'function') {
        await navigator.share({ files: [pdfFile], text });
        setWhatsAppShareInfo(null);
        return;
      }
      const whatsappTab = window.open('https://web.whatsapp.com/', '_blank');
      if (whatsappTab) whatsappTab.opener = null;
      downloadInvoicePdfBlob(blob, fileName || 'invoice.pdf');
      if (!whatsappTab) showAlert('WhatsApp opened', 'Your browser blocked the new tab. Open web.whatsapp.com and attach the downloaded PDF.', 'warning');
    } catch (error) {
      if (error?.name !== 'AbortError') {
        showAlert('Could not open WhatsApp sharing', error?.message || 'Download the PDF and attach it in WhatsApp.', 'warning');
      }
    }
  }

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#12303f' }}>
        <div style={{ textAlign: 'center' }}>
          <strong style={{ fontSize: 16 }}>Loading ElectroHub Workspace...</strong>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AuthView
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (data.user?.role === 'overview_viewer') {
    return <OverviewPage data={data} onLogout={handleLogout} />;
  }
  if (data.user?.role === 'super_admin') {
    return <SuperAdminPage user={data.user} onLogout={handleLogout} />;
  }

  const dateText = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const shopName = data.shop?.name || 'ElectroHub Electronics';
  const invoiceModel = previewInvoice ? toInvoiceModel(previewInvoice, data.shop) : null;
  const userInitials = (data.user?.name || 'FA')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const matchingSearchProducts = productSearch.trim()
    ? data.products
        .filter((p) => {
          const q = productSearch.trim().toLowerCase();
          return (
            p.active !== false && availableStockForProduct(p) > 0 &&
            (p.name.toLowerCase().includes(q) ||
              p.code.toLowerCase().includes(q) ||
              (p.barcode && p.barcode.toLowerCase().includes(q)))
          );
        })
        .slice(0, 6).map((product) => ({ ...product, stock: availableStockForProduct(product) }))
    : [];
  const currentPageGroup = PAGE_GROUPS.find((group) =>
    group.pages.some(([pageKey]) => pageKey === page)
  );

  const newSalePageContext = { data, page, cart, setCart, customerId, setCustomerId, saleCustomerName, setSaleCustomerName, salePhone, setSalePhone, saleCnic, setSaleCnic, saleAddress, setSaleAddress, salePadNo, setSalePadNo, customerInfo, setCustomerInfo, billDiscount, setBillDiscount, saleType, setSaleType, plan, setPlan, salePayment, setSalePayment, resumedHeldOrderId, setResumedHeldOrderId, editingInvoice, cancelInvoiceEdit, productSearch, setProductSearch, setSelectedSearchProductId, newQty, setNewQty, newPrice, setNewPrice, showSuggestions, setShowSuggestions, savingSale, setShowInstallmentCustomerModal, setShowNewCustomerModal, setEditingCustomerRecord, showAlert, gross, appliedDiscount, discounted, add, finalTotal, resetSaleAmounts, cashRec, advanceOrPaid, remainingBalance, excessPayment, monthlyInstallment, handleAddItemToCart, updateCartItemField, handleHoldBill, handleSaveSale, dateText, matchingSearchProducts };
  const dashboardPageContext = { data, page, setPage, dashPeriod, setDashPeriod, dashDate, setDashDate, showAlert };
  const installmentKhataPageContext = { data, page, plan, khataSearch, setKhataSearch, setShowAddInstallmentModal, setActiveKhataPlan, setKhataPayAmount, dateText, refreshWorkspace, showAlert, notify };
  const stockProductsPageContext = { optionalWarrantyValue, data, page, setPage, inventorySearch, setInventorySearch, inventoryChip, setInventoryChip, stockTab, setStockTab, setEditingProduct, setShowProductModal, showAlert, refreshWorkspace, notify };
  return (
    <>
      <div className="shell" id="shell">
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} id="sidebar">
          <div className="brand">
            <div className="brand-mark"><img src="/electroniki-assets/electroniki-logo.png" alt="" /></div>
            <div style={{ minWidth: 0 }}>
              <div className="brand-name">Electroniki</div>
              <div className="brand-sub">SHOP MANAGEMENT</div>
            </div>
          </div>

          <nav className="nav-list" aria-label="Main navigation">
            <div className="nav-label">OVERVIEW</div>
            <button
              type="button"
              className={`nav-link ${page === 'dashboard' ? 'active' : ''}`}
              onClick={() => {
                setPage('dashboard');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><LayoutDashboard size={15} /></span>
              Dashboard
            </button>

            <div className="nav-label">SALES & RETURNS</div>
            <button
              type="button"
              className={`nav-link ${page === 'sale' ? 'active' : ''}`}
              onClick={() => {
                setPage('sale');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><Plus size={15} /></span>
              New Sale
            </button>
            <button
              type="button"
              className={`nav-link ${page === 'bills' ? 'active' : ''}`}
              onClick={() => {
                setPage('bills');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><FileText size={15} /></span>
              Bills & Receipts
            </button>
            <button
              type="button"
              className={`nav-link ${page === 'orders' ? 'active' : ''}`}
              onClick={() => {
                setPage('orders');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><CalendarClock size={15} /></span>
              Orders & Held Bills
            </button>
            <button
              type="button"
              className={`nav-link ${page === 'returns' ? 'active' : ''}`}
              onClick={() => {
                setPage('returns');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><TrendingDown size={15} /></span>
              Customer Returns
            </button>
            <button
              type="button"
              className={`nav-link ${currentPageGroup?.label === 'Customers & Khata' ? 'active' : ''}`}
              onClick={() => {
                setPage('customers');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><Users size={15} /></span>
              Customers & Khata
            </button>

            <div className="nav-label">INVENTORY & SUPPLIERS</div>
            <button
              type="button"
              className={`nav-link ${currentPageGroup?.label === 'Stock & Suppliers' ? 'active' : ''}`}
              onClick={() => {
                setPage('stock');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><Package size={15} /></span>
              Stock & Suppliers
            </button>

            <div className="nav-label">FINANCE & CONTROL</div>
            <button
              type="button"
              className={`nav-link ${currentPageGroup?.label === 'Finance & Expenses' ? 'active' : ''}`}
              onClick={() => {
                setPage('finance');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><Landmark size={15} /></span>
              Finance & Expenses
            </button>
            <button
              type="button"
              className={`nav-link ${page === 'reports' ? 'active' : ''}`}
              onClick={() => {
                setPage('reports');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><BarChart3 size={15} /></span>
              Reports
            </button>
            <button
              type="button"
              className={`nav-link ${page === 'settings' ? 'active' : ''}`}
              onClick={() => {
                setPage('settings');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon"><Settings size={15} /></span>
              Settings
            </button>
          </nav>

          <div className="sidebar-foot">
            <div className="sidebar-user-info">
              <div className="avatar">{userInitials}</div>
              <div style={{ minWidth: 0 }}>
                <div className="user-name">{data.user?.name}</div>
                <div className="user-role">
                  {data.user?.role === 'owner' ? 'Owner Account' : 'Shop Account'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              style={{
                background: '#ffffff14',
                border: '1px solid #ffffff28',
                color: '#fff',
                borderRadius: 8,
                padding: '6px 9px',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              Exit
            </button>
          </div>
        </aside>

        <div
          className={`mobile-overlay ${sidebarOpen ? 'show' : ''}`}
          onClick={() => setSidebarOpen(false)}
        />

        <main className="main">
          <header className="topbar">
            <div className="top-left">
              <button
                type="button"
                className="menu-btn"
                aria-label="Toggle navigation"
                aria-expanded={sidebarOpen}
                aria-controls="sidebar"
                onClick={() => setSidebarOpen((open) => !open)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
              <div style={{ minWidth: 0 }}>
                <div className="store-title">{shopName}</div>
                <div className="store-caption">
                  Sales, Khata & Inventory · WhatsApp: {data.shop?.whatsapp || 'Not set'}
                </div>
              </div>
            </div>

            <div className="top-right">
              <span className="date-chip">{dateText}</span>
              <div className="top-profile">
                <div className="avatar">{userInitials[0] || 'F'}</div>
                <div className="profile-meta">
                  {data.user?.name}
                  <small>{data.user?.role === 'owner' ? 'Shop Owner' : 'Shop Account'}</small>
                </div>
              </div>
              <button
                type="button"
                className="btn ghost small"
                onClick={handleLogout}
              >
                Sign out
              </button>
            </div>
          </header>

          <div className="content" id="content" data-pg={page}>
            {currentPageGroup && (
              <nav className="page-section-tabs" aria-label={`${currentPageGroup.label} pages`}>
                {currentPageGroup.pages.map(([pageKey, label]) => (
                  <button
                    key={pageKey}
                    type="button"
                    className={page === pageKey ? 'active' : ''}
                    aria-current={page === pageKey ? 'page' : undefined}
                    onClick={() => setPage(pageKey)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}
            {/* PAGE 1: NEW SALE */}
            {page === 'sale' && <NewSalePage app={newSalePageContext} />}

            {/* PAGE 2: DASHBOARD / OVERVIEW */}
            {page === 'dashboard' && <DashboardPage app={dashboardPageContext} />}

            {/* PAGE 3: INSTALLMENT KHATA */}
            {page === 'khata' && <InstallmentKhataPage app={installmentKhataPageContext} />}

            {/* PAGE 4: STOCK & PRODUCTS */}
            {page === 'stock' && <StockProductsPage app={stockProductsPageContext} />}

            {/* OTHER CORE PAGES (Rendered via ModuleViews) */}
            {page === 'bills' && (
              <BillsView
                sales={data.sales}
                installmentPlans={data.installmentPlans}
                bankAccounts={data.bankAccounts}
                shop={data.shop}
                onOpenInvoice={(b, onReceiveDue) => setPreviewInvoice({ ...b, onReceiveDue })}
                onNewSale={() => setPage('sale')}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}

            {page === 'customers' && (
              <CustomersView
                customers={data.customers}
                sales={data.sales}
                installmentPlans={data.installmentPlans}
                onOpenNewCustomer={() => {
                  setEditingCustomerRecord(null);
                  setShowNewCustomerModal(true);
                }}
                onEditCustomer={(c) => {
                  setEditingCustomerRecord(c);
                  setShowNewCustomerModal(true);
                }}
                onDeleteCustomer={(customer) => showAlert('Delete customer?', `${customer.name} can be deleted only if there are no linked sales, installment plans, or credit balance.`, 'danger', 'Delete customer', async () => {
                  try {
                    await apiRequest(`/customers/${encodeURIComponent(customer.id)}`, { method: 'DELETE' });
                    await refreshWorkspace();
                    notify('Customer deleted.');
                  } catch (error) { showAlert('Could not delete customer', error.message, 'warning'); }
                })}
              />
            )}

            {page === 'returns' && (
              <ReturnsView
                sales={data.sales}
                customerReturns={data.customerReturns}
                bankAccounts={data.bankAccounts}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}

            {page === 'orders' && (
              <OrdersView
                heldOrders={data.heldOrders}
                onResumeHeldOrder={(order) => {
                  const restore = () => {
                    setCart(order.cartItems || []);
                    setCustomerId(order.customerId || 'walkin');
                    setSaleCustomerName(order.customerInfo?.name || order.customerName || 'Walk-in customer');
                    setSalePhone(order.salePhone || order.phone || '');
                    setSaleCnic(order.saleCnic || order.customerInfo?.cnic || '');
                    setSaleAddress(order.saleAddress || order.customerInfo?.address || '');
                    setCustomerInfo(order.customerInfo || null);
                    setBillDiscount(num(order.billDiscount));
                    setSaleType(order.saleType || 'cash');
                    if (order.plan) setPlan(order.plan);
                    setSalePayment(order.salePayment || { method: 'cash', cash: '0', bank: '0', bankName: '', bankAccount: '' });
                    setResumedHeldOrderId(order.id);
                    setPage('sale');
                    notify(`Resumed ${order.orderNo} into Current Cart. The held bill will be removed after the sale saves.`);
                  };
                  if (cart.length) showAlert('Replace the current cart?', 'Resuming this bill will replace the unsaved items currently in POS.', 'warning', 'Replace cart', restore);
                  else restore();
                }}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}

            {page === 'suppliers' && (
              <SuppliersView
                suppliers={data.suppliers}
                stockReceipts={data.stockReceipts}
                financialTransactions={data.financialTransactions}
                bankAccounts={data.bankAccounts}
                onOpenAddStock={() => setPage('receive-stock')}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}

            {page === 'finance' && (
              <FinanceView
                summary={data.summary}
                bankAccounts={data.bankAccounts}
                financialTransactions={data.financialTransactions}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}

            {page === 'expenses' && (
              <ExpensesView
                expenses={data.expenses}
                bankAccounts={data.bankAccounts}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}

            {page === 'cash-register' && (
              <CashRegisterPage
                data={data}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}

            {page === 'reports' && (
              <ReportsView
                summary={data.summary}
                sales={data.sales}
                products={data.products}
                customers={data.customers}
                suppliers={data.suppliers}
                installmentPlans={data.installmentPlans}
                expenses={data.expenses}
                customerReturns={data.customerReturns}
                notify={notify}
              />
            )}

            {page === 'settings' && (
              <SettingsView
                shop={data.shop}
                user={data.user}
                users={data.users}
                onRefresh={refreshWorkspace}
                notify={notify}
                showAlert={showAlert}
              />
            )}
      {page === 'receive-stock' && (
        <StockReceivePage
          products={data.products}
          stockReceipts={data.stockReceipts}
          suppliers={data.suppliers}
          bankAccounts={data.bankAccounts}
          onClose={() => setPage('stock')}
          onSuccess={async (supplierName) => {
            await refreshWorkspace();
            setPage('stock');
            showAlert(
              'Stock added successfully',
              `Inventory and ${supplierName} payable balance are now updated.`,
              'success'
            );
          }}
          showAlert={showAlert}
        />
      )}


          </div>
        </main>
      </div>

      {/* ====================================================================
          MODAL 2: INSTALLMENT CUSTOMER & GUARANTOR DETAILS (New Sale)
         ==================================================================== */}
      {showInstallmentCustomerModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              if (!customerInfo) setSaleType('cash');
              setShowInstallmentCustomerModal(false);
            }
          }}
        >
          <div className="modal installment-customer-modal" role="dialog" aria-modal="true" aria-labelledby="installment-details-title">
            <div className="modal-head">
              <div>
                <span className="installment-details-eyebrow">INSTALLMENT SALE</span>
                <h2 id="installment-details-title">Customer & guarantor</h2>
                <p>Confirm customer and guarantor information before saving the plan.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close customer details"
                onClick={() => {
                  if (!customerInfo) setSaleType('cash');
                  setShowInstallmentCustomerModal(false);
                }}
              >
                ×
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                try {
                  const customerPhotoFile = fd.get('customerPhoto');
                  const guarantorPhotoFile = fd.get('guarantorPhoto');
                  const [customerPhoto, guarantorPhoto] = await Promise.all([
                    fd.get('customerPhotoCaptured') || (customerPhotoFile?.size
                      ? compressInstallmentPhoto(customerPhotoFile)
                      : fd.get('customerPhotoClear') === 'true' ? '' : customerInfo?.customerPhoto || ''),
                    fd.get('guarantorPhotoCaptured') || (guarantorPhotoFile?.size
                      ? compressInstallmentPhoto(guarantorPhotoFile)
                      : fd.get('guarantorPhotoClear') === 'true' ? '' : customerInfo?.guarantorPhoto || ''),
                  ]);
                  const info = {
                    id: customerId,
                    name: String(fd.get('name') || '').trim(),
                    cnic: String(fd.get('cnic') || '').trim(),
                    address: String(fd.get('address') || '').trim(),
                    phone: String(fd.get('phone') || '').trim(),
                    whatsapp: String(fd.get('whatsapp') || '').trim(),
                    customerPhoto,
                    guarantor: String(fd.get('guarantor') || '').trim(),
                    guarantorPhone: String(fd.get('guarantorPhone') || '').trim(),
                    guarantorAddress: String(fd.get('guarantorAddress') || '').trim(),
                    guarantorCnic: String(fd.get('guarantorCnic') || '').trim(),
                    guarantorPhoto,
                  };
                  setSaleCustomerName(info.name || 'Walk-in customer');
                  setCustomerInfo(info);
                  setSalePhone(info.phone);
                  setSaleCnic(info.cnic);
                  setSaleAddress(info.address);
                  setSaleType('installment');
                  setShowInstallmentCustomerModal(false);
                  notify('Installment details saved.');
                } catch (err) {
                  showAlert('Photo could not be added', err.message, 'warning');
                }
              }}
            >
              <div className="modal-body">
                <div className="installment-section-heading"><span>01</span><div><h3>Customer information</h3><p>Enter the customer’s contact and identification details.</p></div></div>
                <div className="fields">
                  <label className="field">
                    Customer name
                    <input
                      name="name"
                      required
                      defaultValue={customerInfo?.name || selectedCustomerObj.name || ''}
                    />
                  </label>
                  <label className="field">
                    Customer ID / CNIC
                    <input
                      name="cnic"
                      required
                      defaultValue={customerInfo?.cnic || saleCnic || selectedCustomerObj.cnic || ''}
                    />
                  </label>
                  <label className="field full">
                    Customer address
                    <input
                      name="address"
                      required
                      defaultValue={
                        customerInfo?.address || saleAddress || selectedCustomerObj.address || ''
                      }
                    />
                  </label>
                  <label className="field">
                    Customer phone number
                    <input
                      name="phone"
                      defaultValue={
                        customerInfo?.phone || salePhone || selectedCustomerObj.phone || ''
                      }
                      placeholder="03XX XXXXXXX"
                    />
                  </label>
                  <label className="field">
                    Customer WhatsApp number
                    <input
                      name="whatsapp"
                      required
                      defaultValue={
                        customerInfo?.whatsapp ||
                        selectedCustomerObj.whatsapp ||
                        salePhone ||
                        selectedCustomerObj.phone ||
                        ''
                      }
                      placeholder="03XX XXXXXXX"
                    />
                  </label>
                  <InstallmentPhotoField
                    name="customerPhoto"
                    label="Customer photo"
                    value={customerInfo?.customerPhoto || ''}
                  />
                </div>

                <div className="installment-section-heading"><span>02</span><div><h3>Guarantor information</h3><p>Add the guarantor’s contact details and photo.</p></div></div>
                <div className="fields">
                  <label className="field">
                    Guarantor name (optional)
                    <input
                      name="guarantor"
                      defaultValue={
                        customerInfo?.guarantor || selectedCustomerObj.guarantor || ''
                      }
                    />
                  </label>
                  <label className="field">
                    Guarantor phone number
                    <input
                      name="guarantorPhone"
                      required
                      defaultValue={
                        customerInfo?.guarantorPhone || selectedCustomerObj.guarantorPhone || ''
                      }
                      placeholder="03XX XXXXXXX"
                    />
                  </label>
                  <label className="field">
                    Guarantor CNIC (optional)
                    <input name="guarantorCnic" defaultValue={customerInfo?.guarantorCnic || selectedCustomerObj.guarantorCnic || ''} placeholder="XXXXX-XXXXXXX-X" />
                  </label>
                  <label className="field full">
                    Guarantor address (optional)
                    <input
                      name="guarantorAddress"
                      defaultValue={
                        customerInfo?.guarantorAddress || selectedCustomerObj.guarantorAddress || ''
                      }
                    />
                  </label>
                  <InstallmentPhotoField
                    name="guarantorPhoto"
                    label="Guarantor photo"
                    value={customerInfo?.guarantorPhoto || ''}
                  />
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    if (!customerInfo) setSaleType('cash');
                    setShowInstallmentCustomerModal(false);
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Save details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 3: ADD / EDIT CUSTOMER
         ==================================================================== */}
      {showNewCustomerModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setShowNewCustomerModal(false)}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <h2>{editingCustomerRecord ? 'Edit Customer' : 'Add a Customer'}</h2>
                <p>Save customer contact and CNIC details in your shop workspace.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowNewCustomerModal(false)}
              >
                ×
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const payload = {
                  name: fd.get('name'),
                  phone: fd.get('phone'),
                  whatsapp: fd.get('whatsapp') || fd.get('phone'),
                  cnic: fd.get('cnic'),
                  address: fd.get('address'),
                };
                try {
                  if (editingCustomerRecord) {
                    await apiRequest(`/customers/${editingCustomerRecord.id}`, {
                      method: 'PUT',
                      body: payload,
                    });
                    notify('Customer updated.');
                  } else {
                    const res = await apiRequest('/customers', {
                      method: 'POST',
                      body: payload,
                    });
                    setCustomerId(res.customer.id);
                    setSaleCustomerName(res.customer.name || 'Walk-in customer');
                    setSalePhone(res.customer.phone || '');
                    setSaleCnic(res.customer.cnic || '');
                    setSaleAddress(res.customer.address || '');
                    notify('New customer added.');
                  }
                  setShowNewCustomerModal(false);
                  await refreshWorkspace();
                } catch (err) {
                  showAlert('Error', err.message, 'warning');
                }
              }}
            >
              <div className="modal-body">
                <div className="fields">
                  <label className="field">
                    Customer name
                    <input
                      name="name"
                      required
                      defaultValue={editingCustomerRecord?.name || ''}
                      placeholder="Full name"
                    />
                  </label>
                  <label className="field">
                    Customer phone
                    <input
                      name="phone"
                      defaultValue={editingCustomerRecord?.phone || ''}
                      placeholder="03XX XXXXXXX"
                    />
                  </label>
                  <label className="field">
                    Customer ID / CNIC
                    <input
                      name="cnic"
                      defaultValue={editingCustomerRecord?.cnic || ''}
                      placeholder="XXXXX-XXXXXXX-X"
                    />
                  </label>
                  <label className="field">
                    WhatsApp number
                    <input
                      name="whatsapp"
                      defaultValue={editingCustomerRecord?.whatsapp || ''}
                      placeholder="03XX XXXXXXX"
                    />
                  </label>
                  <label className="field full">
                    Address
                    <input
                      name="address"
                      defaultValue={editingCustomerRecord?.address || ''}
                      placeholder="Customer address"
                    />
                  </label>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowNewCustomerModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Save customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 4: ADD STANDALONE INSTALLMENT CUSTOMER (Khata Page)
         ==================================================================== */}
      {showAddInstallmentModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setShowAddInstallmentModal(false)}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <h2>Add installment customer</h2>
                <p>Add customer details, guarantor info, and monthly installment plan.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowAddInstallmentModal(false)}
              >
                ×
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                try {
                  await apiRequest('/installments/plans', {
                    method: 'POST',
                    body: Object.fromEntries(fd.entries()),
                  });
                  setShowAddInstallmentModal(false);
                  await refreshWorkspace();
                  showAlert(
                    'Installment customer added',
                    'The customer and monthly plan are now saved in Installment Khata.',
                    'success'
                  );
                } catch (err) {
                  showAlert('Check installment details', err.message, 'warning');
                }
              }}
            >
              <div className="modal-body">
                <div className="modal-section">CUSTOMER DETAILS</div>
                <div className="fields">
                  <label className="field">
                    Customer name
                    <input name="name" required placeholder="Full name" />
                  </label>
                  <label className="field">
                    Phone number
                    <input name="phone" required placeholder="03XX XXXXXXX" />
                  </label>
                  <label className="field">
                    WhatsApp number
                    <input name="whatsapp" placeholder="Defaults to phone" />
                  </label>
                  <label className="field">
                    CNIC / ID
                    <input name="cnic" placeholder="XXXXX-XXXXXXX-X" />
                  </label>
                  <label className="field full">
                    Address
                    <input name="address" placeholder="Customer address" />
                  </label>
                </div>

                <div className="modal-section" style={{ marginTop: 18 }}>
                  GUARANTOR (OPTIONAL)
                </div>
                <div className="fields">
                  <label className="field">
                    Guarantor name
                    <input name="guarantor" placeholder="Optional" />
                  </label>
                  <label className="field">
                    Guarantor phone
                    <input name="guarantorPhone" placeholder="Optional" />
                  </label>
                  <label className="field full">
                    Guarantor address
                    <input name="guarantorAddress" placeholder="Optional" />
                  </label>
                </div>

                <div className="modal-section" style={{ marginTop: 18 }}>
                  INSTALLMENT PLAN
                </div>
                <div className="fields">
                  <label className="field">
                    Item / plan description
                    <input name="product" placeholder="e.g. Samsung 55-inch TV" />
                  </label>
                  <label className="field">
                    Total plan amount (Rs.)
                    <NumericInput name="total" type="text" min="1" required placeholder="0" />
                  </label>
                  <label className="field">
                    Advance payment (Rs.)
                    <NumericInput name="advance" type="text" min="0" defaultValue="0" />
                  </label>
                  <label className="field">
                    Duration (months)
                    <NumericInput name="months" type="text" min="1" step="1" defaultValue="12" required />
                  </label>
                </div>

                <div className="modal-section" style={{ marginTop: 18 }}>
                  PURANA KHATA (OPTIONAL)
                </div>
                <p className="muted" style={{ margin: '0 0 10px', fontSize: 13 }}>
                  Agar is customer ka installment pehle se chal raha hai, to yahan ab tak wasool hui raqam aur guzar chuke months likhein. Baqaya khud nikal aayega.
                </p>
                <div className="fields">
                  <label className="field">
                    Pehle se wasool / already paid (Rs.)
                    <NumericInput name="alreadyPaid" type="text" min="0" defaultValue="0" />
                  </label>
                  <label className="field">
                    Months already paid
                    <NumericInput name="monthsPaid" type="text" min="0" step="1" defaultValue="0" />
                  </label>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowAddInstallmentModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Save installment customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 5: VIEW KHATA ACCOUNT & RECORD INSTALLMENT PAYMENT
         ==================================================================== */}
      {activeKhataPlan && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setActiveKhataPlan(null)}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <h2>
                  Installment Details · {activeKhataPlan.customerName} ({activeKhataPlan.planNo})
                </h2>
                <p>
                  Product: {activeKhataPlan.productSummary || 'Installment Plan'} · Guarantor:{' '}
                  {activeKhataPlan.guarantor || 'None'}
                </p>
                {num(activeKhataPlan.balance) <= 0 && (
                  <span className="khata-status paid" style={{ display: 'inline-flex', marginTop: 8 }}>
                    Paid in full · Completed plan details
                  </span>
                )}
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setActiveKhataPlan(null)}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              <InstallmentCustomerDetails plan={activeKhataPlan} />
              {data.user?.role === 'owner' && num(activeKhataPlan.balance) > 0 && (
                <div className="modal-note" style={{ margin: '0 0 16px' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: 0 }}>
                    <input
                      type="checkbox"
                      style={{ width: 16, height: 16, marginTop: 2 }}
                      checked={Boolean(activeKhataPlan.whatsappReminderEnabled)}
                      disabled={savingReminderSetting || !activeKhataPlan.whatsapp && !activeKhataPlan.phone}
                      onChange={(event) => updateInstallmentReminder(activeKhataPlan, event.target.checked)}
                    />
                    <span>
                      <b>Customer agreed to monthly WhatsApp reminders</b>
                      <small style={{ display: 'block', marginTop: 4 }}>
                        {data.shop?.automation?.installmentRemindersEnabled
                          ? 'With customer consent and a connected shop WhatsApp account, a reminder is sent daily at 8:00 AM after the due date until a payment is recorded, the plan is paid, or reminders are turned off.'
                          : 'Enable daily installment reminders in Settings and keep the shop WhatsApp account connected.'}
                      </small>
                    </span>
                  </label>
                </div>
              )}
              <div className="payment-summary">
                <div>
                  <small>Total Plan Amount</small>
                  <b>{money(activeKhataPlan.totalAmount)}</b>
                </div>
                <div>
                  <small>Total Paid So Far</small>
                  <b>{money(activeKhataPlan.paid)}</b>
                </div>
                <div>
                  <small>Remaining Balance</small>
                  <b>{money(activeKhataPlan.balance)}</b>
                </div>
              </div>

              {num(activeKhataPlan.balance) > 0 && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (khataPaymentInFlight.current) return;
                    if (khataPayMethod === 'bank' && !data.bankAccounts.some((bank) => bank.active !== false && bank.bankName === khataPayBank)) {
                      showAlert('Choose a bank account', 'Select an active bank account for this payment.', 'warning');
                      return;
                    }
                    khataPaymentInFlight.current = true;
                    setSavingKhataPayment(true);
                    if (khataPayRequestKey.current?.planId !== activeKhataPlan.id) {
                      khataPayRequestKey.current = {
                        planId: activeKhataPlan.id,
                        key: `khpay-${activeKhataPlan.id}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`,
                      };
                    }
                    try {
                      const res = await apiRequest(`/installments/${activeKhataPlan.id}/pay`, {
                        method: 'POST',
                        body: {
                          idempotencyKey: khataPayRequestKey.current.key,
                          amount: num(khataPayAmount),
                          method: khataPayMethod,
                          bankName: khataPayMethod === 'bank' ? khataPayBank : '',
                          note: khataPayNote,
                        },
                      });
                      khataPayRequestKey.current = null;
                      setActiveKhataPlan(res.plan);
                      setKhataPayNote('');
                      setKhataPayAmount('');
                      await refreshWorkspace();
                      notify(
                        `Recorded ${money(res.payment.amount)} installment receipt (${res.payment.receiptNo}).`
                      );
                    } catch (err) {
                      showAlert('Payment error', err.message, 'warning');
                    } finally {
                      khataPaymentInFlight.current = false;
                      setSavingKhataPayment(false);
                    }
                  }}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    border: '1px solid #d9eaf0',
                    background: '#f4f9fb',
                    marginBottom: 16,
                  }}
                >
                  <div className="modal-section">LOAN / INSTALLMENT PAYMENT</div>
                  <p className="muted tiny">Make payments over time or settle the full balance. The loan closes automatically when it reaches Rs. 0.</p>
                  <div className="fields">
                    <label className="field">
                      Payment Amount (Rs.)
                      <NumericInput
                        type="text"
                        min="1"
                        max={activeKhataPlan.balance}
                        required
                        value={khataPayAmount}
                        onChange={(e) => setKhataPayAmount(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      Payment Method
                      <select
                        value={khataPayMethod}
                        onChange={(e) => setKhataPayMethod(e.target.value)}
                      >
                        <option value="cash">Cash</option>
                        <option value="bank">Bank Transfer</option>
                      </select>
                    </label>
                    {khataPayMethod === 'bank' && (
                      <label className="field">
                        Bank Account
                        <select
                          required
                          value={khataPayBank}
                          onChange={(e) => setKhataPayBank(e.target.value)}
                        >
                          <option value="">Select an account</option>
                          {data.bankAccounts.filter((b) => b.active !== false).map((b) => (
                            <option key={b.id} value={b.bankName}>
                              {b.bankName}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="field">
                      Note / Reference
                      <input
                        value={khataPayNote}
                        onChange={(e) => setKhataPayNote(e.target.value)}
                        placeholder="e.g. Monthly installment"
                      />
                    </label>
                  </div>
                  <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <button type="button" className="btn ghost" disabled={savingKhataPayment} onClick={() => setKhataPayAmount(String(num(activeKhataPlan.balance)))}>Pay full balance</button>
                    <button type="submit" className="btn" disabled={savingKhataPayment}>
                      Record Payment & Update Khata
                    </button>
                  </div>
                </form>
              )}

              <div className="modal-section">PAYMENT HISTORY</div>
              {(() => {
                const payments = data.installmentPayments.filter(
                  (p) => p.planId === activeKhataPlan.id
                );
                if (payments.length === 0) {
                  return (
                    <div className="empty">
                      Initial advance ({money(activeKhataPlan.advancePaid)}) recorded at plan start. No subsequent installment payments yet.
                    </div>
                  );
                }
                return (
                  <div className="table-wrap">
                    <table className="table" style={{ minWidth: 460 }}>
                      <thead>
                        <tr>
                          <th>Receipt #</th>
                          <th>Date</th>
                          <th>Method</th>
                          <th>Amount</th>
                          <th>Note</th>
                          <th>Record</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <strong>{p.receiptNo}</strong>
                            </td>
                            <td>
                              {p.createdAt
                                ? new Date(p.createdAt).toLocaleDateString('en-GB')
                                : 'Today'}
                            </td>
                            <td style={{ textTransform: 'capitalize' }}>{p.method}</td>
                            <td>
                              <strong>{money(p.amount)}</strong>
                            </td>
                            <td>{p.note || p.reference || '—'}</td>
                            <td><button type="button" className="btn ghost small" onClick={() => setSelectedInstallmentPayment({ ...p, customerName: activeKhataPlan.customerName, planNo: activeKhataPlan.planNo, invoiceNo: activeKhataPlan.invoiceNo })}>View</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() => setActiveKhataPlan(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedInstallmentPayment && (
        <div className="modal-backdrop" onClick={(event) => event.target === event.currentTarget && setSelectedInstallmentPayment(null)}>
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head"><div><h2>Installment Receipt · {selectedInstallmentPayment.receiptNo}</h2><p>{selectedInstallmentPayment.customerName} · {selectedInstallmentPayment.planNo || selectedInstallmentPayment.invoiceNo}</p></div><button type="button" className="icon-btn" onClick={() => setSelectedInstallmentPayment(null)}>×</button></div>
            <div className="modal-body"><div className="installment-detail-grid">
              <div className="installment-detail-field"><small>Received date</small><b>{selectedInstallmentPayment.createdAt ? new Date(selectedInstallmentPayment.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' }) : 'Date not recorded'}</b></div>
              <div className="installment-detail-field"><small>Amount</small><b>{money(selectedInstallmentPayment.amount)}</b></div>
              <div className="installment-detail-field"><small>Payment method</small><b>{String(selectedInstallmentPayment.method || 'cash').toUpperCase()}{selectedInstallmentPayment.bankName ? ` · ${selectedInstallmentPayment.bankName}` : ''}</b></div>
              <div className="installment-detail-field"><small>Reference</small><b>{selectedInstallmentPayment.reference || '-'}</b></div>
              <div className="installment-detail-field"><small>Received by</small><b>{selectedInstallmentPayment.receivedBy || '-'}</b></div>
              <div className="installment-detail-field"><small>Note</small><b>{selectedInstallmentPayment.note || '-'}</b></div>
            </div></div>
            <div className="modal-actions"><button type="button" className="btn" onClick={() => setSelectedInstallmentPayment(null)}>Close</button></div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 6: ADD / EDIT PRODUCT MODEL
         ==================================================================== */}
      {showProductModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setShowProductModal(false)}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <h2>
                  {editingProduct ? `Edit Product · ${editingProduct.name}` : 'Add Electronics Product'}
                </h2>
                <p>Manage SKU, barcode, serial number, warranty, cost, sale price, and stock.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowProductModal(false)}
              >
                ×
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const payload = Object.fromEntries(fd.entries());
                try {
                  if (editingProduct) {
                    await apiRequest(`/products/${editingProduct.id}`, {
                      method: 'PUT',
                      body: payload,
                    });
                    notify('Product updated.');
                  } else {
                    await apiRequest('/products', {
                      method: 'POST',
                      body: payload,
                    });
                    notify('New product created.');
                  }
                  setShowProductModal(false);
                  await refreshWorkspace();
                } catch (err) {
                  showAlert('Error', err.message, 'warning');
                }
              }}
            >
              <div className="modal-body">
                <div className="fields">
                  <label className="field">
                    Product / Model Name
                    <input
                      name="name"
                      required
                      defaultValue={editingProduct?.name || ''}
                      placeholder="e.g. Samsung Galaxy S24"
                    />
                  </label>
                  <label className="field">
                    Category
                    <input
                      name="category"
                      defaultValue={editingProduct?.category || 'Mobile'}
                      placeholder="Mobile / Television / Laptop"
                    />
                  </label>
                  <label className="field">
                    SKU / Model Code
                    <input
                      name="code"
                      required
                      defaultValue={editingProduct?.code || ''}
                      placeholder="SAM-S24-256"
                    />
                  </label>
                  <label className="field">
                    Barcode (for USB/Bluetooth Scanner)
                    <input
                      name="barcode"
                      defaultValue={editingProduct?.barcode || ''}
                      placeholder="880609..."
                    />
                  </label>
                  <label className="field">
                    Serial Number (optional)
                    <input
                      name="serialNumber"
                      defaultValue={editingProduct?.serialNumber || ''}
                      placeholder="IMEI or Serial"
                    />
                  </label>
                  <label className="field">
                    Warranty
                    <input
                      name="warranty"
                      defaultValue={optionalWarrantyValue(editingProduct?.warranty)}
                    />
                  </label>
                  <label className="field">
                    Purchase Cost Price (Rs.)
                    <NumericInput
                      name="cost"
                      type="text"
                      min="0"
                      required
                      defaultValue={editingProduct?.cost ?? 0}
                    />
                  </label>
                  <label className="field">
                    Sale Price (Rs.)
                    <NumericInput
                      name="price"
                      type="text"
                      min="1"
                      required
                      defaultValue={editingProduct?.price ?? ''}
                    />
                  </label>
                  <label className="field">
                    Quantity in Stock
                    <NumericInput
                      name="stock"
                      type="text"
                      min="0"
                      step="1"
                      required
                      defaultValue={editingProduct?.stock ?? 0}
                    />
                  </label>
                  <label className="field">
                    Low-Stock Reorder Threshold
                    <NumericInput
                      name="reorderThreshold"
                      type="text"
                      min="0"
                      step="1"
                      defaultValue={editingProduct?.reorderThreshold ?? 5}
                    />
                  </label>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowProductModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn">
                  {editingProduct ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 7: INVOICE PREVIEW, PDF DOWNLOAD & WHATSAPP SHARING
         ==================================================================== */}
      {previewInvoice && (
        <div
          className="modal-backdrop invoice-preview-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPreviewInvoice(null);
            }
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <h2>{previewInvoice.type === 'installment' ? 'Installment Invoice' : 'Sales Invoice'} · {previewInvoice.invoiceNo || previewInvoice.id}</h2>
                <p>{`${previewInvoice.customer} · ${shopName}`}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPreviewInvoice(null)}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="ci-preview-host">
                {previewInvoice.type === 'installment'
                  ? <InstallmentInvoiceA5 invoice={invoiceModel} />
                  : <SalesInvoiceA5 invoice={invoiceModel} />}
              </div>
            </div>
            <div className="modal-actions">
              <>
                <button type="button" className="btn ghost" onClick={() => setPreviewInvoice(null)}>Close</button>
                <button type="button" className="btn secondary" onClick={beginInvoiceEdit}>Edit Invoice</button>
                {previewInvoice.onReceiveDue && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    const openReceiveDue = previewInvoice.onReceiveDue;
                    setPreviewInvoice(null);
                    openReceiveDue();
                  }}
                >
                  Receive Due
                </button>
                )}
              <button
                type="button"
                className="btn secondary"
                onClick={handlePrintInvoice}
              >
                Print / Save A5 PDF
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => handleWhatsAppInvoice(previewInvoice)}
                disabled={sendingWhatsAppInvoice}
              >
                {sendingWhatsAppInvoice ? 'Sending…' : 'WhatsApp PDF Invoice'}
              </button>
              </>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 8: WHATSAPP PDF INVOICE SHARE INSTRUCTIONS & WA.ME LAUNCHER
         ==================================================================== */}
      {whatsAppShareInfo && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setWhatsAppShareInfo(null)}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <h2>Send Invoice PDF on WhatsApp</h2>
                <p>
                  Shop WhatsApp: {whatsAppShareInfo.shopWhatsApp || 'Configured in Settings'}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setWhatsAppShareInfo(null)}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="modal-note" style={{ marginTop: 0 }}>
                A5 invoice PDF <b>{whatsAppShareInfo.fileName}</b> is ready. Send it through the linked shop account, or open WhatsApp to choose any chat.
              </div>

              <label className="field" style={{ marginTop: 14 }}>
                WhatsApp Number (optional for Open WhatsApp)
                <input type="tel" value={whatsAppRecipientInput} onChange={(event) => setWhatsAppRecipientInput(event.target.value)} placeholder="03XXXXXXXXX or +923XXXXXXXXX" />
              </label>

              <label className="field" style={{ marginTop: 14 }}>
                Prefilled WhatsApp Message
                <textarea readOnly value={whatsAppShareInfo.text} style={{ minHeight: 110 }} />
              </label>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() => setWhatsAppShareInfo(null)}
              >
                Close
              </button>
              <button type="button" className="btn secondary" onClick={openWhatsAppForInvoice} disabled={sendingWhatsAppInvoice}>
                Open WhatsApp
              </button>
              <button type="button" className="btn" onClick={sendInvoicePdfDirectly} disabled={!/^\d{7,15}$/.test(normalizeWhatsAppPhone(whatsAppRecipientInput)) || sendingWhatsAppInvoice}>
                {sendingWhatsAppInvoice ? 'Sending…' : 'Send PDF Directly'}
              </button>

            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TOAST & SWEET DIALOG
         ==================================================================== */}
      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
      )}

      {sweetAlert && (
        <div
          className="sweet-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSweetAlert(null)}
        >
          <section className="sweet-dialog" role="alertdialog" aria-modal="true">
            <div
              className={`sweet-icon ${
                sweetAlert.type === 'success' ? '' : sweetAlert.type
              }`}
            >
              {sweetAlert.type === 'warning' || sweetAlert.type === 'danger' ? '!' : '✓'}
            </div>
            <h2>{sweetAlert.title}</h2>
            <p>{sweetAlert.message}</p>
            <div className="sweet-actions">
              {sweetAlert.confirmLabel ? (
                <>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => setSweetAlert(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn danger-solid"
                    onClick={() => {
                      const cb = sweetAlert.onConfirm;
                      setSweetAlert(null);
                      if (cb) cb();
                    }}
                  >
                    {sweetAlert.confirmLabel}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setSweetAlert(null)}
                >
                  Okay
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
