import React, { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, X, Plus, Minus, CheckCircle2 } from 'lucide-react';
import { InventoryRoll, MatrixBatch } from '../types/inventory';
import { generateLabelPDF } from '../utils/labelPdfGenerator';

interface BatchBarcodeLabelProps {
  batch: MatrixBatch;
  rollCopies?: number; // How many roll copies received (e.g. 10 rolls = 10 labels)
  inventoryRolls: InventoryRoll[];
  onClose?: () => void;
}

const alignmentFields = [
  ['left', 'First sticker left', 15, 0, 30],
  ['top', 'First sticker top', 2.5, 0, 20],
  ['column', 'Column spacing', 18, 18, 25],
  ['row', 'Row spacing', 73, 73, 85],
  ['artworkX', 'Artwork left / right', 0, -0.5, 0.5],
  ['artworkY', 'Artwork up / down', 0, -0.5, 1.5],
  ['qrSize', 'QR size', 17, 14, 17]
] as const;

function readAlignment() {
  try {
    const saved = JSON.parse(localStorage.getItem('rollprint-label-alignment-v2') || '{}');
    return alignmentFields.map(([key, , fallback, min, max]) =>
      Number.isFinite(saved?.[key]) && saved[key] >= min && saved[key] <= max
        ? saved[key] as number : fallback
    );
  } catch {
    return alignmentFields.map(([, , fallback]) => fallback);
  }
}

export const BatchBarcodeLabel: React.FC<BatchBarcodeLabelProps> = ({
  batch,
  rollCopies = 1,
  inventoryRolls,
  onClose
}) => {
  const batchCode = (batch.batchNumber || batch.barcodeValue || '').trim();
  const defaultCopies = Math.max(1, rollCopies);
  const [copiesCount, setCopiesCount] = useState<number>(defaultCopies);
  const [alignment, setAlignment] = useState(readAlignment);
  const [printingGuide, setPrintingGuide] = useState(false);
  const [left, top, column, row, artworkX, artworkY, qrSize] = alignment;
  const fitsSheet = left + 9 * column + 18 <= 210 && top + 3 * row + 73 <= 297;

  useEffect(() => {
    const clearGuide = () => setPrintingGuide(false);
    window.addEventListener('afterprint', clearGuide);
    return () => window.removeEventListener('afterprint', clearGuide);
  }, []);

  const updateAlignment = (index: number, value: number) => {
    const next = alignment.map((current, i) => i === index ? value : current);
    setAlignment(next);
    try {
      localStorage.setItem('rollprint-label-alignment-v2', JSON.stringify(
        Object.fromEntries(alignmentFields.map(([key], i) => [key, next[i]]))
      ));
    } catch {
      // Printing still works when browser storage is unavailable.
    }
  };

  const stickerPosition = (index: number): React.CSSProperties => ({
    '--sticker-x': `${left + (index % 10) * column}mm`,
    '--sticker-y': `${top + Math.floor(index / 10) * row}mm`,
    '--artwork-x': `${artworkX}mm`,
    '--artwork-y': `${artworkY}mm`,
    '--roll-qr-size': `${qrSize}mm`
  } as React.CSSProperties);

  // Sync if rollCopies prop changes
  useEffect(() => {
    setCopiesCount(Math.max(1, rollCopies));
  }, [rollCopies]);

  // Retrieve actual physical rolls for this batch
  const existingRolls = inventoryRolls.filter(
    (r) => r.batchNumber.toUpperCase() === batchCode.toUpperCase()
  );

  const copiesArray = Array.from({ length: Math.min(Math.max(1, copiesCount), existingRolls.length) }, (_, idx) => {
    const existingRoll = existingRolls[idx];
    return existingRoll;
  });
  const labelPages = Array.from({ length: Math.ceil(copiesArray.length / 40) }, (_, page) =>
    copiesArray.slice(page * 40, (page + 1) * 40)
  );

  const pdfAlignment = { left, top, column, row, qrSize };

  // Print all roll copies in batch (e.g. 10 labels for 10 rolls)
  const handlePrintAll = () => {
    if (!fitsSheet || existingRolls.length < defaultCopies) return;
    setCopiesCount(defaultCopies);
    const rollsToPrint = existingRolls.slice(0, defaultCopies);
    generateLabelPDF(rollsToPrint, pdfAlignment);
  };

  // Print 1 label for testing / single roll reprinting
  const handlePrintOne = () => {
    if (!fitsSheet || !existingRolls.length) return;
    setCopiesCount(1);
    generateLabelPDF([existingRolls[0]], pdfAlignment);
  };

  // Print current selected copies
  const handlePrintCurrent = () => {
    if (!fitsSheet || copiesArray.length < copiesCount) return;
    const rollsToPrint = existingRolls.slice(0, copiesCount);
    generateLabelPDF(rollsToPrint, pdfAlignment);
  };

  return (
    <div className="space-y-4 print:space-y-0">
      {/* Control bar & print actions (strictly hidden during actual print) */}
      <div className="p-4 bg-slate-900 text-white rounded-2xl shadow-lg print:hidden space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                Individual Roll QR Stickers
              </span>
              <span className="font-mono text-xs font-black bg-amber-400/20 text-amber-300 border border-amber-400/40 px-2 py-0.5 rounded-full">
                Batch: {batchCode}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              {batch.materialName} &bull; {batch.variantSize}M &times; {batch.rollLengthMtr}M &bull; Inv: {batch.invoiceNumber}
            </p>
          </div>

          <div className="flex items-center space-x-2">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Action Buttons: Print All (e.g. 10 Labels) & Print 1 Label (Testing) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintAll}
              disabled={!fitsSheet || existingRolls.length < defaultCopies}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-black flex items-center space-x-1.5 shadow-md transition-all active:scale-98 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                Print {defaultCopies} Unique {defaultCopies === 1 ? 'Label' : 'Labels'} (All {defaultCopies} Rolls)
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintOne}
              disabled={!fitsSheet || !existingRolls.length}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/30 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all active:scale-98 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>Print Roll 1 Label (Sample)</span>
            </button>

            {copiesCount !== defaultCopies && copiesCount !== 1 && (
              <button
                type="button"
                onClick={handlePrintCurrent}
                disabled={!fitsSheet || copiesArray.length < copiesCount}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print {copiesCount} Labels</span>
              </button>
            )}
          </div>

          {/* Stepper to adjust copies if required */}
          <div className="flex items-center space-x-2 text-xs">
            <span className="text-slate-400 font-medium">Copies:</span>
            <div className="flex items-center bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setCopiesCount((c) => Math.max(1, c - 1))}
                className="px-2 py-1 text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                title="Decrease"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="px-3 py-1 font-mono font-bold text-white text-xs min-w-[2.5rem] text-center">
                {copiesCount}
              </span>
              <button
                type="button"
                onClick={() => setCopiesCount((c) => c + 1)}
                className="px-2 py-1 text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                title="Increase"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        <details className="rounded-lg border border-slate-700 p-3 text-xs">
          <summary className="cursor-pointer font-semibold">Print alignment</summary>
          <p className="mt-2 text-slate-300">Print a guide on plain A4 at Actual Size (100%), with headers and footers off. Hold it against the sticker sheet. Measure from the paper edge to the first sticker, and from the start of one sticker to the start of the next.</p>
          <div className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {alignmentFields.map(([key, label, , min, max], index) => (
              <label key={key} className="grid gap-1">
                {label} (mm)
                <input type="number" step="0.1" min={min} max={max}
                  defaultValue={alignment[index]}
                  onBlur={(event) => {
                    const input = event.currentTarget;
                    const value = Number.isFinite(input.valueAsNumber)
                      ? Math.min(max, Math.max(min, input.valueAsNumber))
                      : alignment[index];
                    input.value = String(value);
                    updateAlignment(index, value);
                  }}
                  className="w-full rounded border border-slate-600 bg-slate-800 px-2 py-1"
                />
              </label>
            ))}
          </div>
          {!fitsSheet && <p role="alert" className="mb-2 text-amber-300">These measurements put stickers outside A4. Check the starting position and spacing.</p>}
          <button type="button" disabled={!fitsSheet} className="rounded bg-slate-700 px-3 py-2 disabled:opacity-50"
            onClick={() => {
              flushSync(() => setPrintingGuide(true));
              window.print();
            }}>
            Print alignment guide
          </button>
        </details>

        {/* Informational reassurance banner regarding minimal physical label */}
        <div className="flex items-center space-x-2 text-[11px] text-slate-300 bg-slate-800/80 px-3 py-2 rounded-xl border border-slate-700/60">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>A4 40-label sheet (18 &times; 73 mm):</strong> Every physical roll receives its own QR code containing its existing roll ID.
          </span>
        </div>
        {existingRolls.length < defaultCopies && (
          <p className="text-xs text-amber-300" role="alert">
            Only {existingRolls.length} of {defaultCopies} roll records are loaded for this batch. Refresh inventory before printing labels.
          </p>
        )}
      </div>

      {/* Ten columns by four rows on each A4 sheet. */}
      {printingGuide ? (
        <div className="batch-sticker-grid">
          {Array.from({ length: 40 }, (_, index) => (
            <div key={index} style={stickerPosition(index)} className="batch-barcode-sticker batch-alignment-guide">
              {index + 1}
            </div>
          ))}
        </div>
      ) : labelPages.map((page, pageIndex) => (
      <div key={pageIndex} className="batch-sticker-grid bg-slate-100 border border-slate-200 overflow-x-auto print:bg-white print:border-none">
        {page.map((item, index) => (
          <div
            key={item.rollBarcode}
            style={stickerPosition(index)}
            className="batch-barcode-sticker bg-white border border-slate-300 flex items-center justify-center select-none"
          >
            <QRCodeSVG className="batch-roll-qr" value={item.rollBarcode} size={160} level="M" marginSize={4} title={item.rollBarcode} />
            <div className="batch-roll-details">
              <div className="batch-roll-material">{item.materialName}</div>
              <div>Width: {item.size}M</div>
              <div>Length: {item.rollLength}M</div>
              <div className="batch-roll-code">{item.rollBarcode}</div>
            </div>
          </div>
        ))}
      </div>
      ))}
    </div>
  );
};
