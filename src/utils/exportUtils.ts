import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  BookingWithDetails,
  PaymentRecord,
  ReceiptRecord,
  VenueSettings,
} from '@/types/domain';
import { formatDate, formatINR, formatTime12, PAYMENT_METHOD_LABELS } from './formatters';

export function exportToExcel(
  filename: string,
  sheets: Array<{ name: string; rows: Record<string, unknown>[] }>
) {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.json_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportTableToPDF(params: {
  title: string;
  subtitle?: string;
  venueName: string;
  columns: string[];
  rows: (string | number)[][];
  filename: string;
}) {
  const doc = new jsPDF({ orientation: params.columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(16);
  doc.setTextColor(122, 28, 36);
  doc.text(params.venueName, 14, 16);

  doc.setFontSize(12);
  doc.setTextColor(30, 30, 30);
  doc.text(params.title, 14, 24);

  if (params.subtitle) {
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text(params.subtitle, 14, 30);
  }

  autoTable(doc, {
    startY: params.subtitle ? 35 : 30,
    head: [params.columns],
    body: params.rows,
    headStyles: { fillColor: [122, 28, 36], textColor: [255, 255, 255] },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
  });

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function downloadPaymentReceiptPDF(receipt: ReceiptRecord, settings: VenueSettings) {
  const s = receipt.snapshot_json;
  const doc = new jsPDF();

  // Header band
  doc.setFillColor(122, 28, 36);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 248, 235);
  doc.setFontSize(18);
  doc.text(s.venue_name || settings.venue_name, 14, 15);
  doc.setFontSize(9.5);
  doc.text(
    `${settings.address}, ${settings.city}, ${settings.state} - ${settings.pin_code}`,
    14,
    22
  );
  doc.text(`Phone: ${settings.phone} | Email: ${settings.email}`, 14, 28);

  doc.setTextColor(30, 30, 30);
  doc.setFontSize(14);
  doc.text('PAYMENT RECEIPT', 14, 44);

  doc.setFontSize(10);
  doc.text(`Receipt No: ${s.receipt_number}`, 14, 53);
  doc.text(`Receipt Date: ${formatDate(s.receipt_date)}`, 140, 53);
  doc.text(`Booking ID: ${s.booking_number}`, 14, 60);
  doc.text(`Event Date: ${formatDate(s.event_date)}`, 140, 60);

  doc.line(14, 65, 196, 65);
  doc.text(`Customer Name: ${s.customer_name}`, 14, 73);
  doc.text(`Mobile: ${s.customer_mobile}`, 140, 73);
  doc.text(`Event: ${s.event_name}`, 14, 80);

  autoTable(doc, {
    startY: 88,
    head: [['Description', 'Details / Amount']],
    body: [
      ['Payment Method', PAYMENT_METHOD_LABELS[s.payment_method] || s.payment_method],
      ['Transaction Reference', s.transaction_reference || '—'],
      ['Total Booking Payable', formatINR(s.total_payable)],
      ['Previously Received Amount', formatINR(s.previous_received)],
      ['Current Payment Received', formatINR(s.current_payment)],
      ['Remaining Balance', formatINR(s.remaining_balance)],
    ],
    headStyles: { fillColor: [122, 28, 36] },
    styles: { fontSize: 10, cellPadding: 3.5 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170;
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text('This is a computer-generated receipt from Chaudhary Ki Haveli Business System.', 14, finalY + 14);
  doc.setTextColor(30, 30, 30);
  doc.text('Customer Signature', 14, finalY + 34);
  doc.text('Authorized Signatory', 150, finalY + 34);

  doc.save(`Receipt-${s.receipt_number}.pdf`);
}

export function downloadBookingSummaryPDF(
  booking: BookingWithDetails,
  payments: PaymentRecord[],
  settings: VenueSettings
) {
  const doc = new jsPDF();
  doc.setFillColor(122, 28, 36);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 248, 235);
  doc.setFontSize(18);
  doc.text(settings.venue_name, 14, 15);
  doc.setFontSize(9.5);
  doc.text(`${settings.address}, ${settings.city}, ${settings.state} - ${settings.pin_code}`, 14, 22);
  doc.text(`Phone: ${settings.phone} | ${settings.email}`, 14, 28);

  doc.setTextColor(30, 30, 30);
  doc.setFontSize(14);
  doc.text(`BOOKING SUMMARY — ${booking.booking_number}`, 14, 44);

  autoTable(doc, {
    startY: 50,
    head: [['Customer & Event Information', 'Details']],
    body: [
      ['Customer Name', booking.customer?.full_name || '—'],
      ['Mobile', booking.customer?.mobile || '—'],
      ['Address', booking.customer?.address || '—'],
      ['Event', `${booking.event_name} (${booking.event_type?.name || ''})`],
      ['Event Date & Time', `${formatDate(booking.event_date)} | ${formatTime12(booking.start_time)} – ${formatTime12(booking.end_time)}`],
      ['Venue Areas', booking.venue_areas.map((a) => a.name).join(', ')],
      ['Expected Guests', String(booking.expected_guests)],
      ['Booking Status', booking.status.toUpperCase()],
    ],
    headStyles: { fillColor: [122, 28, 36] },
    styles: { fontSize: 9.5, cellPadding: 2.8 },
  });

  const afterInfoY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 125;

  autoTable(doc, {
    startY: afterInfoY + 6,
    head: [['Financial Summary', 'Amount (INR)']],
    body: [
      ['Base Booking Amount', formatINR(booking.booking_amount)],
      ['Discount', formatINR(booking.discount_amount)],
      ['Additional Charges', formatINR(booking.additional_charges)],
      ['Total Payable Amount', formatINR(booking.financials.total_payable)],
      ['Total Received', formatINR(booking.financials.total_received)],
      ['Total Refunded', formatINR(booking.financials.total_refunded)],
      ['Remaining Balance', formatINR(booking.financials.remaining_balance)],
    ],
    headStyles: { fillColor: [198, 146, 44], textColor: [20, 20, 20] },
    styles: { fontSize: 9.5, cellPadding: 2.8 },
  });

  const afterFinY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 190;

  if (payments.length > 0) {
    autoTable(doc, {
      startY: afterFinY + 6,
      head: [['Receipt #', 'Date', 'Method', 'Reference', 'Amount']],
      body: payments.map((p) => [
        p.receipt_number,
        formatDate(p.payment_date),
        PAYMENT_METHOD_LABELS[p.payment_method],
        p.transaction_reference || '—',
        formatINR(p.amount),
      ]),
      headStyles: { fillColor: [80, 80, 80] },
      styles: { fontSize: 8.5, cellPadding: 2.2 },
    });
  }

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 230;
  if (finalY < 250) {
    doc.setFontSize(9);
    doc.text('Terms & Conditions:', 14, finalY + 10);
    doc.setFontSize(8);
    const lines = doc.splitTextToSize(settings.terms_and_conditions, 180);
    doc.text(lines, 14, finalY + 16);
    doc.setFontSize(9);
    doc.text('Customer Signature', 14, Math.min(282, finalY + 42));
    doc.text('Authorized Signatory', 150, Math.min(282, finalY + 42));
  }

  doc.save(`Booking-Summary-${booking.booking_number}.pdf`);
}

export function downloadJSONBackup(data: Record<string, unknown>, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
