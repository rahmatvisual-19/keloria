import PDFDocument from "pdfkit";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/client/format";

export interface MonthlyFinancialReportData {
  period: string;
  summary: {
    kas_masuk: string;
    total_expenses: string;
    total_payrolls: string;
    kas_keluar: string;
    piutang: string;
    laba_rugi_bersih: string;
  };
  payments: {
    date: string;
    created_at?: string;
    invoice_number: string;
    term_type: string;
    amount_paid: string;
  }[];
  expenses: {
    date: string;
    created_at?: string;
    category: string;
    description: string;
    amount: string;
  }[];
  payrolls: {
    date: string;
    created_at?: string;
    employee_name: string;
    payment_type: string;
    net_amount: string;
  }[];
}

interface PdfTableColumn {
  header: string;
  width: number;
  align?: "left" | "right" | "center";
}

const PAGE_LEFT = 48;
const PAGE_WIDTH = 499; // A4 (595.28) - 2 * 48
const PAGE_RIGHT = PAGE_LEFT + PAGE_WIDTH;
const BOTTOM_LIMIT = 768;

function formatLabel(value: string): string {
  return value.replaceAll("_", " ");
}

/**
 * Menghasilkan PDF Laporan Keuangan Bulanan UMKM Keloria (Owner & Manager/SDM).
 */
export async function generateMonthlyFinancialPdf(
  report: MonthlyFinancialReportData,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const ensureSpace = (neededHeight: number) => {
      if (doc.y + neededHeight > BOTTOM_LIMIT) {
        doc.addPage();
      }
    };

    const drawSectionTitle = (title: string) => {
      ensureSpace(44);
      doc
        .fontSize(11)
        .font("Helvetica-Bold")
        .fillColor("#0f172a")
        .text(title, PAGE_LEFT, doc.y, { width: PAGE_WIDTH });
      doc.moveDown(0.35);
    };

    const drawTable = (
      title: string,
      columns: PdfTableColumn[],
      rows: string[][],
      emptyMessage: string,
    ) => {
      drawSectionTitle(title);

      if (rows.length === 0) {
        doc
          .roundedRect(PAGE_LEFT, doc.y, PAGE_WIDTH, 28, 4)
          .fillAndStroke("#f8fafc", "#e2e8f0");
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor("#64748b")
          .text(emptyMessage, PAGE_LEFT + 10, doc.y + 9, { width: PAGE_WIDTH - 20 });
        doc.y += 38;
        return;
      }

      const drawHeaderRow = () => {
        const headerY = doc.y;
        const headerHeight = 22;
        doc.rect(PAGE_LEFT, headerY, PAGE_WIDTH, headerHeight).fill("#14532d");

        let x = PAGE_LEFT;
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff");
        for (const col of columns) {
          doc.text(col.header, x + 6, headerY + 7, {
            width: col.width - 12,
            align: col.align ?? "left",
            lineBreak: false,
          });
          x += col.width;
        }
        doc.y = headerY + headerHeight;
      };

      drawHeaderRow();

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx]!;
        doc.font("Helvetica").fontSize(8.5);

        let maxTextHeight = 11;
        for (let cIdx = 0; cIdx < columns.length; cIdx++) {
          const col = columns[cIdx]!;
          const cellText = row[cIdx] ?? "-";
          const h = doc.heightOfString(cellText, { width: col.width - 12 });
          if (h > maxTextHeight) maxTextHeight = h;
        }

        const rowHeight = Math.max(20, Math.ceil(maxTextHeight) + 10);

        if (doc.y + rowHeight > BOTTOM_LIMIT) {
          doc.addPage();
          drawHeaderRow();
        }

        const rowY = doc.y;
        const bgColor = rIdx % 2 === 1 ? "#f8fafc" : "#ffffff";
        doc.rect(PAGE_LEFT, rowY, PAGE_WIDTH, rowHeight).fill(bgColor);

        let x = PAGE_LEFT;
        doc.font("Helvetica").fontSize(8.5).fillColor("#1e293b");
        for (let cIdx = 0; cIdx < columns.length; cIdx++) {
          const col = columns[cIdx]!;
          const cellText = row[cIdx] ?? "-";
          doc.text(cellText, x + 6, rowY + 5, {
            width: col.width - 12,
            align: col.align ?? "left",
          });
          x += col.width;
        }

        doc
          .moveTo(PAGE_LEFT, rowY + rowHeight)
          .lineTo(PAGE_RIGHT, rowY + rowHeight)
          .lineWidth(0.5)
          .strokeColor("#e2e8f0")
          .stroke();

        doc.y = rowY + rowHeight;
      }

      doc.moveDown(0.9);
    };

    // Kop Surat & Header Laporan
    const headerTop = doc.y;
    doc.fontSize(18).font("Helvetica-Bold").fillColor("#14532d").text("UMKM KELORIA", PAGE_LEFT, headerTop);
    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor("#475569")
      .text("Kelo-ERP • Laporan Keuangan Bulanan", PAGE_LEFT, headerTop + 21);

    doc
      .fontSize(10)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text(`Periode: ${report.period}`, PAGE_LEFT, headerTop + 2, {
        width: PAGE_WIDTH,
        align: "right",
      });
    doc
      .fontSize(8.5)
      .font("Helvetica")
      .fillColor("#64748b")
      .text(`Dicetak: ${formatDateTime(new Date())}`, PAGE_LEFT, headerTop + 17, {
        width: PAGE_WIDTH,
        align: "right",
      });

    doc.y = headerTop + 38;
    doc
      .moveTo(PAGE_LEFT, doc.y)
      .lineTo(PAGE_RIGHT, doc.y)
      .lineWidth(1.5)
      .strokeColor("#14532d")
      .stroke();
    doc.moveDown(0.9);

    // Ringkasan Keuangan
    drawSectionTitle("Ringkasan Keuangan");
    const summaryRows: { label: string; value: string; highlight?: boolean; negative?: boolean }[] = [
      { label: "Kas Masuk (Pembayaran Terverifikasi)", value: formatRupiah(report.summary.kas_masuk) },
      { label: "Pengeluaran Operasional & Supplier", value: formatRupiah(report.summary.total_expenses) },
      { label: "Pengeluaran Payroll (Net)", value: formatRupiah(report.summary.total_payrolls) },
      { label: "Total Kas Keluar", value: formatRupiah(report.summary.kas_keluar) },
      { label: "Piutang Belum Lunas (Saldo Berjalan)", value: formatRupiah(report.summary.piutang) },
      {
        label: "Laba / Rugi Bersih",
        value: formatRupiah(report.summary.laba_rugi_bersih),
        highlight: true,
        negative: Number(report.summary.laba_rugi_bersih) < 0,
      },
    ];

    const summaryStartY = doc.y;
    const labelColW = 340;
    const valColW = PAGE_WIDTH - labelColW;

    for (let i = 0; i < summaryRows.length; i++) {
      const item = summaryRows[i]!;
      const rowY = doc.y;
      const rowH = item.highlight ? 24 : 21;

      doc
        .rect(PAGE_LEFT, rowY, PAGE_WIDTH, rowH)
        .fill(item.highlight ? "#ecfdf5" : i % 2 === 1 ? "#f8fafc" : "#ffffff");

      doc
        .font(item.highlight ? "Helvetica-Bold" : "Helvetica")
        .fontSize(item.highlight ? 9.5 : 9)
        .fillColor(item.highlight ? "#14532d" : "#1e293b")
        .text(item.label, PAGE_LEFT + 8, rowY + 6, { width: labelColW - 12 });

      doc
        .font("Helvetica-Bold")
        .fontSize(item.highlight ? 9.5 : 9)
        .fillColor(
          item.highlight ? (item.negative ? "#b91c1c" : "#14532d") : "#0f172a",
        )
        .text(item.value, PAGE_LEFT + labelColW, rowY + 6, {
          width: valColW - 8,
          align: "right",
        });

      doc
        .moveTo(PAGE_LEFT, rowY + rowH)
        .lineTo(PAGE_RIGHT, rowY + rowH)
        .lineWidth(0.5)
        .strokeColor(item.highlight ? "#a7f3d0" : "#e2e8f0")
        .stroke();

      doc.y = rowY + rowH;
    }

    doc
      .rect(PAGE_LEFT, summaryStartY, PAGE_WIDTH, doc.y - summaryStartY)
      .lineWidth(0.75)
      .strokeColor("#cbd5e1")
      .stroke();

    doc.moveDown(1.1);

    // 1. Tabel Rincian Kas Masuk
    drawTable(
      `Rincian Kas Masuk (${report.payments.length})`,
      [
        { header: "Tanggal", width: 92 },
        { header: "No. Invoice", width: 145 },
        { header: "Jenis Pembayaran", width: 132 },
        { header: "Nominal", width: 130, align: "right" },
      ],
      report.payments.map((p) => [
        formatDate(p.date),
        p.invoice_number,
        formatLabel(p.term_type),
        formatRupiah(p.amount_paid),
      ]),
      "Tidak ada transaksi kas masuk pada periode ini.",
    );

    // 2. Tabel Rincian Biaya (Expenses)
    drawTable(
      `Rincian Biaya / Expenses (${report.expenses.length})`,
      [
        { header: "Tanggal", width: 85 },
        { header: "Kategori", width: 112 },
        { header: "Keterangan", width: 187 },
        { header: "Nominal", width: 115, align: "right" },
      ],
      report.expenses.map((e) => [
        formatDate(e.date),
        formatLabel(e.category),
        e.description,
        formatRupiah(e.amount),
      ]),
      "Tidak ada pencatatan biaya pada periode ini.",
    );

    // 3. Tabel Rincian Penggajian (Payroll)
    drawTable(
      `Rincian Penggajian / Payroll (${report.payrolls.length})`,
      [
        { header: "Tanggal", width: 92 },
        { header: "Nama Pegawai", width: 175 },
        { header: "Jenis", width: 112 },
        { header: "Net Dibayarkan", width: 120, align: "right" },
      ],
      report.payrolls.map((pr) => [
        formatDate(pr.date),
        pr.employee_name,
        formatLabel(pr.payment_type),
        formatRupiah(pr.net_amount),
      ]),
      "Tidak ada pembayaran payroll pada periode ini.",
    );

    // Footer nomor halaman di setiap halaman
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#94a3b8")
        .text(
          `Kelo-ERP • UMKM Keloria — Halaman ${i + 1} dari ${range.count}`,
          PAGE_LEFT,
          786,
          { width: PAGE_WIDTH, align: "center", lineBreak: false },
        );
    }

    doc.end();
  });
}
