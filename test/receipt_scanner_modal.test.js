import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('1. ReceiptScannerModal implements rear getUserMedia camera, violet viewfinder, torch, preview, fallback, and track cleanup', () => {
  const scanner = read('src/components/ReceiptScannerModal.jsx');

  // Rear camera default & crisp 1080p ideal constraints without audio
  assert.ok(scanner.includes("facingMode: { ideal: 'environment' }"), 'Must request rear camera by default');
  assert.ok(scanner.includes('width: { ideal: 1920 }') && scanner.includes('height: { ideal: 1080 }'), 'Must request crisp HD resolution');
  assert.ok(scanner.includes('audio: false'), 'Must disable audio');

  // Viewfinder UI: live video, violet corner brackets, alignment hint, torch support check
  assert.ok(scanner.includes('<video') && scanner.includes('playsInline') && scanner.includes('autoPlay') && scanner.includes('muted'));
  assert.ok(scanner.includes('#7C3AED'), 'Must use KampusKash violet corner brackets');
  assert.ok(scanner.includes('Align receipt within frame'), 'Must display alignment hint');
  assert.ok(scanner.includes('getCapabilities') && scanner.includes('caps.torch'), 'Must gate flash toggle on torch capability');

  // Capture JPEG 0.85 -> File object + Preview controls (Retake / Use Receipt)
  assert.ok(scanner.includes("canvas.toBlob(resolve, 'image/jpeg', 0.85)"), 'Must capture compressed JPEG at 0.85 quality');
  assert.ok(scanner.includes('new File([blob], `receipt-${Date.now()}.jpg`'), 'Must construct standard File object');
  assert.ok(scanner.includes('Retake') && scanner.includes('Use Receipt'), 'Must provide Retake and Use Receipt preview buttons');
  assert.ok(scanner.includes('Upload from Device'), 'Must provide Upload from Device fallback when camera is unavailable');

  // Strict stream cleanup on close, visibilitychange, and unmount
  assert.ok(scanner.includes('stream.getTracks().forEach'), 'Must stop all MediaStream tracks');
  assert.ok(scanner.includes('visibilitychange'), 'Must stop camera when tab is hidden');
});

test('2. Bottom nav Scan Receipt FAB and TransactionModal Take Photo / Upload File are wired to ReceiptScannerModal', () => {
  const sidebar = read('src/components/Sidebar.jsx');
  const app = read('src/App.jsx');
  const txModal = read('src/components/TransactionModal.jsx');
  const labels = read('src/utils/authLabels.js');

  assert.ok(labels.includes("scanReceiptBtnLabel: 'Scan Receipt'"), 'English label must be Scan Receipt');
  assert.ok(sidebar.includes('onOpenReceiptScanner') && sidebar.includes('Scan Receipt'), 'Bottom nav center FAB must open Scan Receipt');
  assert.ok(app.includes('<ReceiptScannerModal') && app.includes('receiptFile: file'), 'App must wire ReceiptScannerModal capture into Add Transaction');
  assert.ok(txModal.includes('Take Photo') && txModal.includes('Upload File'), 'TransactionModal must offer Take Photo and Upload File side by side');
  assert.ok(txModal.includes('<ReceiptScannerModal'), 'TransactionModal Take Photo must open ReceiptScannerModal');
});
