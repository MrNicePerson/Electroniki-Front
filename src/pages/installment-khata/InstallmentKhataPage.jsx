import React, { useRef, useState } from 'react';
import { Eye, Search, UserRound, UsersRound, Wallet, X } from 'lucide-react';
import { apiRequest, money, num } from '../../api.js';

// This month's expected installment = base monthly amount plus any earlier
// shortfall carried forward, never more than the remaining balance.
function planDueNow(plan) {
  const due = num(plan.monthlyAmount) + num(plan.carryForward);
  return Math.min(num(plan.balance), due > 0 ? due : num(plan.balance));
}

function normalizedPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0092') && digits.length === 14) return `0${digits.slice(4)}`;
  if (digits.startsWith('92') && digits.length === 12) return `0${digits.slice(2)}`;
  if (digits.startsWith('3') && digits.length === 10) return `0${digits}`;
  return digits;
}

// A customer may buy different items at different times, so each customer is one
// account that bundles all of their installment plans. Group by phone, then
// CNIC, then customer id, then name so the same person is never split.
function groupPlansByCustomer(plans = []) {
  const groups = new Map();
  plans.forEach((plan) => {
    const phone = normalizedPhone(plan.whatsapp || plan.phone);
    const cnic = String(plan.cnic || '').replace(/\D/g, '');
    const name = String(plan.customerName || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const key = phone
      ? `phone:${phone}`
      : cnic
        ? `cnic:${cnic}`
        : plan.customerId && plan.customerId !== 'walkin'
          ? `customer:${plan.customerId}`
          : `name:${name}`;
    const group = groups.get(key) || {
      key,
      customerName: plan.customerName || 'Customer',
      phone: plan.whatsapp || plan.phone || '',
      plans: [],
    };
    group.plans.push(plan);
    if (!group.phone) group.phone = plan.whatsapp || plan.phone || '';
    groups.set(key, group);
  });

  return Array.from(groups.values()).map((group) => ({
    ...group,
    plans: group.plans.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
  }));
}

// Flatten the various places customer / guarantor facts are stored on a plan.
function personFromPlan(plan) {
  const details = plan.installmentDetails || {};
  const customer = details.customer || {};
  const guarantor = details.guarantor || {};
  return {
    customer: {
      name: customer.name || plan.customerName || '',
      phone: customer.phone || plan.phone || '',
      whatsapp: customer.whatsapp || plan.whatsapp || '',
      cnic: customer.cnic || plan.cnic || '',
      address: customer.address || plan.address || '',
      photo: customer.photoDataUrl || plan.customerPhoto || '',
    },
    guarantor: {
      name: guarantor.name || plan.guarantor || '',
      phone: guarantor.phone || plan.guarantorPhone || '',
      cnic: guarantor.cnic || plan.guarantorCnic || '',
      address: guarantor.address || plan.guarantorAddress || '',
      photo: guarantor.photoDataUrl || plan.guarantorPhoto || '',
    },
  };
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', year: 'numeric' });
}

export default function InstallmentKhataPage({ app }) {
  const [editingPlan, setEditingPlan] = useState(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [viewCustomer, setViewCustomer] = useState(null);
  const [showReceiveAll, setShowReceiveAll] = useState(false);
  const [receiveMethod, setReceiveMethod] = useState('cash');
  const [receiveBank, setReceiveBank] = useState('');
  const [receiveAmounts, setReceiveAmounts] = useState({});
  const [receivingAll, setReceivingAll] = useState(false);
  const receivingInFlight = useRef(false);
  // Stable idempotency key for one bulk collection; reused on retry, cleared on success.
  const receiveAllKey = useRef('');
  const {
    data,
    khataSearch,
    setKhataSearch,
    setShowAddInstallmentModal,
    setActiveKhataPlan,
    setKhataPayAmount,
    dateText,
    refreshWorkspace,
    showAlert,
    notify,
  } = app;

  const accounts = groupPlansByCustomer(data.installmentPlans);
  const query = khataSearch.trim().toLowerCase();
  const queryDigits = query.replace(/\D/g, '');
  const filteredAccounts = accounts.filter((account) =>
    !query ||
    account.customerName.toLowerCase().includes(query) ||
    account.plans.some((item) => {
      const details = item.installmentDetails || {};
      const customer = details.customer || {};
      const values = [item.phone, item.whatsapp, item.cnic, item.customerId, item.planNo, item.invoiceNo,
        customer.phone, customer.whatsapp, customer.cnic, customer.id];
      return values.some((value) => {
        const text = String(value || '').toLowerCase();
        return text.includes(query) || (queryDigits.length >= 3 && text.replace(/\D/g, '').includes(queryDigits));
      });
    })
  );

  const activePlans = (data.installmentPlans || []).filter((item) => num(item.balance) > 0);
  const activeBanks = (data.bankAccounts || []).filter((bank) => bank.active !== false);
  const receiveTotal = activePlans.reduce(
    (sum, item) => sum + Math.min(num(item.balance), num(receiveAmounts[item.id])),
    0,
  );

  // Refresh the open detail against the latest data so balances stay live.
  const openAccount = viewCustomer
    ? accounts.find((account) => account.key === viewCustomer.key) || null
    : null;

  function beginEdit(plan) {
    const { customer, guarantor } = personFromPlan(plan);
    const schedule = (plan.installmentDetails || {}).plan || {};
    setEditingPlan({
      id: plan.id,
      planNo: plan.planNo || plan.invoiceNo,
      customerName: customer.name,
      phone: customer.phone,
      whatsapp: customer.whatsapp,
      cnic: customer.cnic,
      address: customer.address,
      guarantor: guarantor.name,
      guarantorPhone: guarantor.phone,
      guarantorCnic: guarantor.cnic,
      guarantorAddress: guarantor.address,
      months: schedule.months || plan.months || 12,
      monthlyAmount: schedule.monthlyAmount ?? plan.monthlyAmount ?? 0,
      startDate: schedule.startDate || plan.startDate || '',
      nextDueDate: schedule.nextDueDate || plan.nextDueDate || '',
    });
  }

  async function savePlanEdit(event) {
    event.preventDefault();
    if (!editingPlan) return;
    setSavingPlan(true);
    try {
      await apiRequest(`/installments/${encodeURIComponent(editingPlan.id)}`, {
        method: 'PUT',
        body: editingPlan,
      });
      await refreshWorkspace();
      setEditingPlan(null);
      notify('Installment plan updated.');
    } catch (error) {
      showAlert('Could not update installment plan', error.message, 'warning');
    } finally {
      setSavingPlan(false);
    }
  }

  function deletePlan(plan) {
    showAlert(
      'Delete installment plan?',
      `${plan.planNo || plan.invoiceNo} can be deleted only if no payment, advance, or product sale is linked to it.`,
      'danger',
      'Delete plan',
      async () => {
        try {
          await apiRequest(`/installments/${encodeURIComponent(plan.id)}`, { method: 'DELETE' });
          await refreshWorkspace();
          notify('Installment plan deleted.');
        } catch (error) {
          showAlert('Could not delete installment plan', error.message, 'warning');
        }
      },
    );
  }

  function openPlanPayment(plan) {
    setViewCustomer(null);
    setActiveKhataPlan(plan);
    setKhataPayAmount(String(Math.min(num(plan.balance), num(plan.monthlyAmount) || num(plan.balance))));
  }

  function openReceiveAll() {
    const amounts = {};
    activePlans.forEach((item) => { amounts[item.id] = String(planDueNow(item)); });
    setReceiveAmounts(amounts);
    setReceiveMethod('cash');
    setReceiveBank(activeBanks[0]?.bankName || '');
    setShowReceiveAll(true);
  }

  async function submitReceiveAll() {
    if (receivingInFlight.current) return;
    if (receiveMethod === 'bank' && !activeBanks.some((bank) => bank.bankName === receiveBank)) {
      showAlert('Choose a bank account', 'Select an active bank account for this collection.', 'warning');
      return;
    }
    const items = activePlans
      .map((item) => ({ planId: item.id, amount: Math.min(num(item.balance), num(receiveAmounts[item.id])) }))
      .filter((entry) => entry.amount > 0);
    if (items.length === 0) {
      showAlert('Nothing to receive', 'Enter at least one amount greater than zero.', 'warning');
      return;
    }
    receivingInFlight.current = true;
    setReceivingAll(true);
    if (!receiveAllKey.current) {
      receiveAllKey.current = `rcvall-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
    }
    try {
      const res = await apiRequest('/installments/receive-all', {
        method: 'POST',
        body: {
          idempotencyKey: receiveAllKey.current,
          method: receiveMethod,
          bankName: receiveMethod === 'bank' ? receiveBank : '',
          items,
        },
      });
      receiveAllKey.current = '';
      await refreshWorkspace();
      setShowReceiveAll(false);
      const failed = res.failedCount || 0;
      notify(`Received ${money(res.totalReceived)} from ${res.receivedCount} plan${res.receivedCount === 1 ? '' : 's'}${failed ? ` · ${failed} skipped` : ''}.`);
    } catch (err) {
      showAlert('Could not receive installments', err.message, 'warning');
    } finally {
      receivingInFlight.current = false;
      setReceivingAll(false);
    }
  }

  // ---- Derived rows for the compact list -----------------------------------
  const rows = filteredAccounts.map((account) => {
    const latest = account.plans[0] || {};
    const { customer, guarantor } = personFromPlan(latest);
    const outstanding = account.plans.reduce((sum, item) => sum + num(item.balance), 0);
    const monthly = account.plans.filter((item) => num(item.balance) > 0).reduce((sum, item) => sum + num(item.monthlyAmount), 0);
    return { account, customer, guarantor, outstanding, monthly };
  });

  return (
    <>
      <div className="page-head">
        <div><h1>Installment Khata</h1></div>
      </div>

      <div className="grid khata-kpis">
        <section className="card khata-kpi">
          <div className="khata-kpi-label">Active installment plans</div>
          <div className="khata-kpi-value">{activePlans.length}</div>
          <div className="khata-kpi-foot">Customers currently paying in installments</div>
        </section>
        <section className="card khata-kpi">
          <div className="khata-kpi-label">Total outstanding</div>
          <div className="khata-kpi-value">{money(data.installmentPlans.reduce((sum, item) => sum + num(item.balance), 0))}</div>
          <div className="khata-kpi-foot">Remaining balance across active plans</div>
        </section>
        <section className="card khata-kpi">
          <div className="khata-kpi-label">Payments collected</div>
          <div className="khata-kpi-value">{money(data.installmentPlans.reduce((sum, item) => sum + num(item.paid), 0))}</div>
          <div className="khata-kpi-foot">Total advance and installment payments</div>
        </section>
      </div>

      <section className="card">
        <div className="khata-toolbar">
          <div>
            <h2 style={{ margin: 0, color: '#12303f', fontSize: 16 }}>Customer installment accounts</h2>
            <div className="muted tiny" style={{ marginTop: 4 }}>
              {accounts.length} customer account{accounts.length === 1 ? '' : 's'} · Updated {dateText}
            </div>
          </div>
          <label className="khata-search">
            <span><Search size={14} /></span>
            <input
              placeholder="Search by customer, phone or plan"
              value={khataSearch}
              onChange={(event) => setKhataSearch(event.target.value)}
            />
          </label>
          {activePlans.length > 0 && (
            <button type="button" className="btn secondary" onClick={openReceiveAll}>
              <Wallet size={15} /> Receive All
            </button>
          )}
          <button type="button" className="btn" onClick={() => setShowAddInstallmentModal(true)}>
            + Add installment customer
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="empty">No installment accounts match your search.</div>
        ) : (
          <div className="table-wrap">
            <table className="table khata-table" style={{ minWidth: 820 }}>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Address</th>
                  <th>Guarantor</th>
                  <th style={{ textAlign: 'right' }}>Outstanding</th>
                  <th style={{ textAlign: 'right' }}>Per month</th>
                  <th>Plans</th>
                  <th style={{ textAlign: 'right' }}>View</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ account, customer, guarantor, outstanding, monthly }) => (
                  <tr key={account.key}>
                    <td>
                      <strong>{account.customerName}</strong>
                      <div className="muted tiny">{customer.phone || account.phone || 'No phone'}</div>
                    </td>
                    <td className="muted" style={{ maxWidth: 220 }}>{customer.address || '—'}</td>
                    <td>{guarantor.name || '—'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: outstanding > 0 ? '#b4442f' : '#168365' }}>{money(outstanding)}</td>
                    <td style={{ textAlign: 'right' }}>{money(monthly)}</td>
                    <td>{account.plans.length}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className="btn ghost small" onClick={() => setViewCustomer(account)}>
                        <Eye size={14} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ---- Customer detail: statement, photos, all plans, combined monthly ---- */}
      {openAccount && (() => {
        const planIds = new Set(openAccount.plans.map((item) => item.id));
        const latest = openAccount.plans[0] || {};
        const { customer, guarantor } = personFromPlan(latest);
        const totalAmount = openAccount.plans.reduce((sum, item) => sum + num(item.totalAmount), 0);
        const totalPaid = openAccount.plans.reduce((sum, item) => sum + num(item.paid), 0);
        const outstanding = openAccount.plans.reduce((sum, item) => sum + num(item.balance), 0);
        const monthly = openAccount.plans.filter((item) => num(item.balance) > 0).reduce((sum, item) => sum + num(item.monthlyAmount), 0);
        const statement = (data.installmentPayments || [])
          .filter((payment) => planIds.has(payment.planId))
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

        return (
          <div className="modal-backdrop" onClick={(event) => event.target === event.currentTarget && setViewCustomer(null)}>
            <div className="modal" role="dialog" aria-modal="true" style={{ maxWidth: 820, width: '96%' }}>
              <div className="modal-head">
                <div>
                  <h2>{openAccount.customerName}</h2>
                  <p>{customer.phone || openAccount.phone || 'No phone'} · {openAccount.plans.length} purchase plan{openAccount.plans.length === 1 ? '' : 's'}</p>
                </div>
                <button type="button" className="btn ghost small" onClick={() => setViewCustomer(null)}><X size={15} /> Close</button>
              </div>
              <div className="modal-body">
                {/* People with photos */}
                <div className="khata-people-details">
                  <section className="khata-person-card">
                    <div className="khata-person-heading"><UserRound size={15} /><b>Customer</b></div>
                    <div className="khata-person-content">
                      {customer.photo ? <img src={customer.photo} alt="Customer" /> : <div className="khata-person-placeholder"><UserRound size={20} /></div>}
                      <div>
                        <strong>{customer.name || openAccount.customerName}</strong>
                        <small>Phone: {customer.phone || '—'}</small>
                        <small>WhatsApp: {customer.whatsapp || '—'}</small>
                        <small>CNIC: {customer.cnic || '—'}</small>
                        <small>Address: {customer.address || '—'}</small>
                      </div>
                    </div>
                  </section>
                  <section className="khata-person-card">
                    <div className="khata-person-heading"><UsersRound size={15} /><b>Guarantor</b></div>
                    <div className="khata-person-content">
                      {guarantor.photo ? <img src={guarantor.photo} alt="Guarantor" /> : <div className="khata-person-placeholder"><UserRound size={20} /></div>}
                      <div>
                        <strong>{guarantor.name || 'Not provided'}</strong>
                        <small>Phone: {guarantor.phone || '—'}</small>
                        <small>CNIC: {guarantor.cnic || '—'}</small>
                        <small>Address: {guarantor.address || '—'}</small>
                      </div>
                    </div>
                  </section>
                </div>

                {/* Combined totals */}
                <div className="khata-metrics" style={{ marginTop: 14 }}>
                  <div className="khata-metric"><small>Combined plan amount</small><b>{money(totalAmount)}</b></div>
                  <div className="khata-metric"><small>Paid so far</small><b>{money(totalPaid)}</b></div>
                  <div className="khata-metric"><small>Outstanding</small><b>{money(outstanding)}</b></div>
                  <div className="khata-metric"><small>Per month total</small><b>{money(monthly)}</b></div>
                </div>

                {/* All plans (different purchases at different times) */}
                <div className="modal-section" style={{ marginTop: 16 }}>PURCHASE PLANS ({openAccount.plans.length})</div>
                <div className="table-wrap">
                  <table className="table" style={{ minWidth: 640 }}>
                    <thead>
                      <tr><th>Plan #</th><th>Date</th><th>Item(s)</th><th style={{ textAlign: 'right' }}>Monthly</th><th style={{ textAlign: 'right' }}>Balance</th><th style={{ textAlign: 'right' }}>Action</th></tr>
                    </thead>
                    <tbody>
                      {openAccount.plans.map((item) => (
                        <tr key={item.id}>
                          <td><strong>{item.planNo || item.invoiceNo}</strong></td>
                          <td>{formatDate(item.createdAt)}</td>
                          <td className="muted" style={{ maxWidth: 220 }}>{item.productSummary || `${item.months || 0} month plan`}</td>
                          <td style={{ textAlign: 'right' }}>{money(item.monthlyAmount)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{money(item.balance)}</td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {num(item.balance) > 0
                              ? <button type="button" className="btn ghost small" onClick={() => openPlanPayment(item)}>View &amp; Pay</button>
                              : <span className="khata-status paid">Paid</span>}
                            <button type="button" className="btn ghost small" onClick={() => { setViewCustomer(null); beginEdit(item); }}>Edit</button>
                            <button type="button" className="btn danger small" onClick={() => deletePlan(item)}>Delete</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Combined statement across all the customer's plans */}
                <div className="modal-section" style={{ marginTop: 16 }}>STATEMENT · PAYMENT HISTORY</div>
                {statement.length === 0 ? (
                  <div className="empty">No installment payments recorded yet. Advance paid at plan start: {money(totalPaid)}.</div>
                ) : (
                  <div className="table-wrap">
                    <table className="table" style={{ minWidth: 560 }}>
                      <thead>
                        <tr><th>Receipt #</th><th>Date</th><th>Method</th><th style={{ textAlign: 'right' }}>Amount</th><th>Note</th></tr>
                      </thead>
                      <tbody>
                        {statement.map((payment) => (
                          <tr key={payment.id}>
                            <td><strong>{payment.receiptNo}</strong></td>
                            <td>{formatDate(payment.createdAt)}</td>
                            <td style={{ textTransform: 'capitalize' }}>{payment.method || 'cash'}{payment.bankName ? ` · ${payment.bankName}` : ''}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>{money(payment.amount)}</td>
                            <td className="muted">{payment.note || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="modal-actions">
                <button type="button" className="btn ghost" onClick={() => setViewCustomer(null)}>Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {editingPlan && <div className="modal-backdrop" onClick={(event) => event.target === event.currentTarget && setEditingPlan(null)}>
        <form className="modal" role="dialog" aria-modal="true" onSubmit={savePlanEdit}>
          <div className="modal-head"><div><h2>Edit installment plan</h2><p>{editingPlan.planNo}</p></div><button type="button" className="btn ghost small" onClick={() => setEditingPlan(null)}>Close</button></div>
          <div className="modal-body">
            <div className="modal-section">CUSTOMER DETAILS</div>
            <div className="form-grid">
              {[
                ['Customer name', 'customerName'], ['Phone', 'phone'], ['WhatsApp', 'whatsapp'], ['CNIC', 'cnic'], ['Address', 'address'],
                ['Guarantor name', 'guarantor'], ['Guarantor phone', 'guarantorPhone'], ['Guarantor CNIC', 'guarantorCnic'], ['Guarantor address', 'guarantorAddress'],
              ].map(([label, field]) => <label className="field" key={field}><span>{label}</span><input value={editingPlan[field]} onChange={(event) => setEditingPlan((current) => ({ ...current, [field]: event.target.value }))} /></label>)}
            </div>
            <div className="modal-section" style={{ marginTop: 18 }}>PAYMENT SCHEDULE</div>
            <div className="form-grid">
              <label className="field"><span>Months</span><input type="number" min="1" max="60" required value={editingPlan.months} onChange={(event) => setEditingPlan((current) => ({ ...current, months: event.target.value }))} /></label>
              <label className="field"><span>Monthly amount</span><input type="number" min="0" step="1" required value={editingPlan.monthlyAmount} onChange={(event) => setEditingPlan((current) => ({ ...current, monthlyAmount: event.target.value }))} /></label>
              <label className="field"><span>Start date</span><input type="date" value={editingPlan.startDate} onChange={(event) => setEditingPlan((current) => ({ ...current, startDate: event.target.value }))} /></label>
              <label className="field"><span>Next due date</span><input type="date" value={editingPlan.nextDueDate} onChange={(event) => setEditingPlan((current) => ({ ...current, nextDueDate: event.target.value }))} /></label>
            </div>
          </div>
          <div className="modal-actions"><button type="button" className="btn ghost" onClick={() => setEditingPlan(null)}>Cancel</button><button type="submit" className="btn" disabled={savingPlan}>{savingPlan ? 'Saving…' : 'Save changes'}</button></div>
        </form>
      </div>}

      {showReceiveAll && <div className="modal-backdrop" onClick={(event) => event.target === event.currentTarget && !receivingAll && setShowReceiveAll(false)}>
        <div className="modal" role="dialog" aria-modal="true">
          <div className="modal-head">
            <div>
              <h2>Receive all installments</h2>
              <p>Collect this month’s due from every active plan. Edit any amount; a shortfall rolls onto next month.</p>
            </div>
            <button type="button" className="btn ghost small" onClick={() => setShowReceiveAll(false)} disabled={receivingAll}>Close</button>
          </div>
          <div className="modal-body">
            <div className="form-grid">
              <label className="field">
                <span>Payment method</span>
                <select value={receiveMethod} onChange={(event) => setReceiveMethod(event.target.value)}>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                </select>
              </label>
              {receiveMethod === 'bank' && (
                <label className="field">
                  <span>Bank account</span>
                  <select value={receiveBank} onChange={(event) => setReceiveBank(event.target.value)}>
                    <option value="">Select a bank</option>
                    {activeBanks.map((bank) => <option key={bank.id} value={bank.bankName}>{bank.bankName}</option>)}
                  </select>
                </label>
              )}
            </div>

            <div className="modal-section" style={{ marginTop: 14 }}>ACTIVE PLANS ({activePlans.length})</div>
            <div className="khata-receive-list">
              {activePlans.map((item) => (
                <div className="khata-receive-row" key={item.id} style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 1fr', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #eef1f4' }}>
                  <div>
                    <b style={{ display: 'block' }}>{item.customerName}</b>
                    <small className="muted">{item.planNo || item.invoiceNo} · Balance {money(item.balance)}</small>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <small className="muted" style={{ display: 'block' }}>Due now</small>
                    <b>{money(planDueNow(item))}</b>
                  </div>
                  <label className="field" style={{ margin: 0 }}>
                    <input
                      type="number"
                      min="0"
                      max={num(item.balance)}
                      step="1"
                      value={receiveAmounts[item.id] ?? ''}
                      onChange={(event) => setReceiveAmounts((current) => ({ ...current, [item.id]: event.target.value }))}
                      aria-label={`Amount to receive for ${item.customerName}`}
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
            <div><small className="muted">Total to receive</small><div style={{ fontWeight: 700, fontSize: 16 }}>{money(receiveTotal)}</div></div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn ghost" onClick={() => setShowReceiveAll(false)} disabled={receivingAll}>Cancel</button>
              <button type="button" className="btn" onClick={submitReceiveAll} disabled={receivingAll || receiveTotal <= 0}>{receivingAll ? 'Receiving…' : `Receive ${money(receiveTotal)}`}</button>
            </div>
          </div>
        </div>
      </div>}
    </>
  );
}
