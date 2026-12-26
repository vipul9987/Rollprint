import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { InventoryRoll } from '../types/inventory';

/**
 * Generate a PDF with QR code labels positioned for 40P sticker sheets
 * (10 columns × 4 rows, 18 × 73mm labels on A4)
 *
 * Uses direct PDF generation instead of browser print for pixel-perfect positioning.
 */
export async function generateLabelPDF(
  rolls: InventoryRoll[],
  alignment: {
    left: number;
    top: number;
    column: number;
    row: number;
    qrSize: number;
  }
): Promise<void> {
  const { left, top, column, row, qrSize } = alignment;
  const STICKER_WIDTH = 18; // mm
  const LABELS_PER_PAGE = 40;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const totalPages = Math.ceil(rolls.length / LABELS_PER_PAGE);

  for (let page = 0; page < totalPages; page++) {
    if (page > 0) doc.addPage();

    const pageRolls = rolls.slice(
      page * LABELS_PER_PAGE,
      (page + 1) * LABELS_PER_PAGE
    );

    for (let i = 0; i < pageRolls.length; i++) {
      const roll = pageRolls[i];
      const colIdx = i % 10;
      const rowIdx = Math.floor(i / 10);

      // Top-left corner of this sticker on the page
      const stickerX = left + colIdx * column;
      const stickerY = top + rowIdx * row;

      // --- QR Code ---
      const qrDataUrl = await QRCode.toDataURL(roll.rollBarcode, {
        width: 400,
        margin: 1,
        errorCorrectionLevel: 'M',
      });

      const qrX = stickerX + (STICKER_WIDTH - qrSize) / 2;
      const qrY = stickerY + 0.5;
      doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

      // --- Text (rotated 90° to read along the sticker height) ---
      // Text area starts below QR, occupies remaining sticker height
      // We rotate text 90° CCW: anchor at near-right edge, text goes upward

      const textBaseX = stickerX + 16; // near right edge of 18mm sticker
      const textBottomY = stickerY + 70; // near bottom of 73mm sticker
      const lineSpacing = 3.8;

      // Material name (bold)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(roll.materialName, textBaseX, textBottomY, { angle: 90 });

      // Width
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text(
        `Width: ${roll.size}M`,
        textBaseX - lineSpacing,
        textBottomY,
        { angle: 90 }
      );

      // Length
      doc.text(
        `Length: ${roll.rollLength}M`,
        textBaseX - lineSpacing * 2,
        textBottomY,
        { angle: 90 }
      );

      // Roll barcode (bold monospace)
      doc.setFont('courier', 'bold');
      doc.setFontSize(6);
      doc.text(
        roll.rollBarcode,
        textBaseX - lineSpacing * 3,
        textBottomY,
        { angle: 90 }
      );
    }
  }

  // Open in new tab for immediate printing
  const pdfBlob = doc.output('blob');
  const url = URL.createObjectURL(pdfBlob);
  window.open(url, '_blank');
}
