import React from 'react';
import { CalendarDays } from 'lucide-react';
import './invoice.css';
import { createInstallmentSchedule, money } from './invoiceData.js';
import { CustomerBlock, ItemsTable, SummaryTable, Terms, Signature, InvoicePage, invoicePageCount } from './InvoiceShared.jsx';

/** A5 installment invoice using the advance, balance, and plan saved with the sale. */
export default function InstallmentInvoiceA5({ invoice }) {
  if (!invoice) return null;
  const balance = Math.max(0, Number(invoice.balance) || 0);
  const schedule = createInstallmentSchedule(balance, invoice.months, invoice.monthly);
  const plan = schedule.regularAmount === schedule.finalAmount
    ? `${money(schedule.regularAmount)} × ${schedule.count} Installments`
    : `${schedule.count - 1} × ${money(schedule.regularAmount)} + final ${money(schedule.finalAmount)}`;
  const rows = [
    ...(invoice.discount ? [['Discount', `- ${money(invoice.discount)}`]] : []),
    ['Total Amount', money(invoice.total), true],
    ['Advance Paid', money(invoice.paid)],
    ['Remaining Balance', money(balance), true],
    ['Payment Method', invoice.paymentMethod, true],
    ...(invoice.paymentMethod === 'Bank' && invoice.bankName ? [['Bank', invoice.bankName]] : []),
  ];
  const itemsPerPage = 5;
  const pageCount = invoicePageCount(invoice.items, itemsPerPage);
  return Array.from({ length: pageCount }, (_, pageIndex) => {
    const lastPage = pageIndex === pageCount - 1;
    const pageItems = invoice.items.slice(pageIndex * itemsPerPage, (pageIndex + 1) * itemsPerPage);
    const tableHeight = 7 + itemsPerPage * 7.5;
    return (
      <InvoicePage key={pageIndex} title="INSTALLMENT INVOICE" invoice={invoice} lastPage={lastPage} variant="installment" tableHeight={tableHeight} pageNumber={pageIndex + 1} pageCount={pageCount} showPaidStamp={lastPage && invoice.balance <= 0}>
        <CustomerBlock data={invoice} />
        <ItemsTable items={pageItems} startIndex={pageIndex * itemsPerPage} rowCount={itemsPerPage} />
        {lastPage ? <>
          <div className="ci-bottom ci-installment-bottom">
            <SummaryTable rows={rows} />
            <div className="ci-right-stack">
              <section className="ci-plan"><h3><CalendarDays />INSTALLMENT PLAN</h3><div><strong className="ci-plan-amount">{plan}</strong><small>{invoice.startDate ? `Start: ${invoice.startDate}` : ''}{invoice.nextDueDate ? ` · Next due: ${invoice.nextDueDate}` : ''}</small></div></section>
              <Terms terms={invoice.terms} />
            </div>
          </div>
          <Signature shopName={invoice.shop.name} />
        </> : <div className="ci-continuation">Continued on next page</div>}
      </InvoicePage>
    );
  });
}
