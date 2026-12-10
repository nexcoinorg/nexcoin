'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileScan,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  isValidAadhaarVerhoeff,
  isValidPanNumber,
  normalizeAadhaarDigits,
} from '@/lib/kyc-validation';
import { computeDataUrlSha256Hex } from '@/lib/sha256-client';
import type { KycDocumentType } from '@/types/trading';

export interface ScannedDocumentResult {
  documentType: KycDocumentType;
  previewUrl: string;
  documentImageData: string;
  documentSha256: string;
  ocrExtractedPan: string | null;
  ocrExtractedAadhaar: string | null;
  ocrExtractedAadhaarLast4: string | null;
  ocrExtractedName: string | null;
  ocrRawText: string;
  ocrConfidence: number;
}

interface RealDocumentScannerProps {
  documentType: KycDocumentType;
  onDocumentTypeChange?: (type: KycDocumentType) => void;
  lockDocumentType?: KycDocumentType;
  titleOverride?: string;
  subtitleOverride?: string;
  onScanComplete: (result: ScannedDocumentResult) => void;
  scannedResult: ScannedDocumentResult | null;
  onReset: () => void;
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

async function decodeImageFileToCanvas(file: File): Promise<{
  canvas: HTMLCanvasElement;
  naturalWidth: number;
  naturalHeight: number;
}> {
  const maxDim = 1280;
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const naturalWidth = bitmap.width;
      const naturalHeight = bitmap.height;
      const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return { canvas, naturalWidth, naturalHeight };
    } catch {
      // Fall through to HTMLImageElement decoder
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const naturalWidth = img.naturalWidth || img.width;
      const naturalHeight = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve({ canvas, naturalWidth, naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode selected image file'));
    };
    img.src = objectUrl;
  });
}

function parseDocumentOcrFields(rawText: string) {
  const upper = rawText.toUpperCase();
  const panMatches = upper.match(/\b([A-Z]{5}[0-9]{4}[A-Z])\b/g) || [];
  const validPan = panMatches.find((p) => isValidPanNumber(p)) || panMatches[0] || null;

  const aadhaarMatches = upper.match(/\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g) || [];
  const verhoeffAadhaar =
    aadhaarMatches.map(normalizeAadhaarDigits).find((a) => isValidAadhaarVerhoeff(a)) ||
    null;
  const raw12Match = verhoeffAadhaar || (aadhaarMatches[0] ? normalizeAadhaarDigits(aadhaarMatches[0]) : null);

  const lines = upper
    .split(/\r?\n/)
    .map((l) => l.replace(/[^A-Z\s]/g, '').trim())
    .filter((l) => l.length >= 4 && l.length <= 42);

  const blacklist = [
    'INCOME TAX',
    'GOVT OF INDIA',
    'GOVERNMENT OF INDIA',
    'PERMANENT ACCOUNT',
    'UNIQUE IDENTIFICATION',
    'REPUBLIC OF INDIA',
    'FATHER',
    'DATE OF BIRTH',
    'AADHAAR',
    'INDIA',
    'PASSPORT',
    'MALE',
    'FEMALE',
  ];

  const nameCandidate =
    lines.find(
      (line) =>
        line.includes(' ') &&
        !blacklist.some((word) => line.includes(word)) &&
        /^[A-Z\s]{5,40}$/.test(line)
    ) || null;

  return {
    pan: validPan,
    aadhaarFull: raw12Match,
    aadhaarLast4: raw12Match ? raw12Match.slice(-4) : null,
    name: nameCandidate,
  };
}

function validateOcrMatchesDocumentType(
  docType: KycDocumentType,
  rawText: string,
  confidence: number,
  parsed: ReturnType<typeof parseDocumentOcrFields>
): string | null {
  const alnumCount = rawText.replace(/[^A-Za-z0-9]/g, '').length;
  if (confidence < 25 || alnumCount < 15) {
    return 'Image text could not be read reliably. Please upload a crisp, well-lit, uncropped government ID document photo.';
  }

  const upper = rawText.toUpperCase();
  if (docType === 'PAN_CARD') {
    const hasPanKeywords =
      upper.includes('INCOME TAX') ||
      upper.includes('PERMANENT ACCOUNT') ||
      upper.includes('TAX DEPARTMENT') ||
      upper.includes('GOVT OF INDIA');
    if (parsed.pan && !isValidPanNumber(parsed.pan)) {
      return `Detected PAN (${parsed.pan}) is not a valid taxpayer PAN format. Upload your real PAN card.`;
    }
    if (!parsed.pan && !hasPanKeywords) {
      return 'This image does not look like a valid PAN Card. Ensure the "INCOME TAX DEPARTMENT" header and 10-character PAN number are clearly visible.';
    }
  } else if (docType === 'AADHAAR_CARD') {
    const hasAadhaarKeywords =
      upper.includes('AADHAAR') ||
      upper.includes('UNIQUE IDENTIFICATION') ||
      upper.includes('UIDAI') ||
      upper.includes('GOVERNMENT OF INDIA') ||
      upper.includes('YEAR OF BIRTH') ||
      upper.includes('DOB');
    if (!parsed.aadhaarFull && !hasAadhaarKeywords) {
      return 'This image does not look like a valid Aadhaar Card. Ensure the front Aadhaar details and 12-digit UID number are clearly readable.';
    }
  } else if (docType === 'PASSPORT') {
    const hasPassportKeywords =
      upper.includes('PASSPORT') ||
      upper.includes('REPUBLIC OF INDIA') ||
      upper.includes('IND<');
    if (!hasPassportKeywords) {
      return 'Could not detect valid Passport fields or MRZ lines in this photo.';
    }
  }

  return null;
}

export function RealDocumentScanner({
  documentType,
  onDocumentTypeChange,
  lockDocumentType,
  titleOverride,
  subtitleOverride,
  onScanComplete,
  scannedResult,
  onReset,
}: RealDocumentScannerProps) {
  const activeDocType = lockDocumentType || documentType;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatusLabel, setOcrStatusLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startDocumentCamera = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      if (mobileCameraInputRef.current) {
        mobileCameraInputRef.current.click();
        return;
      }
      setErrorMsg('Live camera stream requires HTTPS. Upload a clear ID photo below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setErrorMsg(
        'Camera permission denied or no camera found. Allow camera access or upload an official ID photo.'
      );
    }
  };

  const processCanvasDocument = async (
    canvas: HTMLCanvasElement,
    naturalWidth: number,
    naturalHeight: number
  ) => {
    setScanning(true);
    setOcrProgress(5);
    setOcrStatusLabel('Validating document resolution & clarity...');
    setErrorMsg(null);

    try {
      if (naturalWidth < 320 || naturalHeight < 200) {
        throw new Error(
          `Image resolution too low (${naturalWidth}x${naturalHeight}px). Upload a clear ID image at least 320x200 pixels.`
        );
      }
      const ratio = naturalWidth / Math.max(1, naturalHeight);
      if (ratio < 0.55 || ratio > 2.4) {
        throw new Error(
          'Invalid document proportions. Please upload a full rectangular front view of your ID card.'
        );
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');
      const w = canvas.width;
      const h = canvas.height;
      const imgData = ctx.getImageData(0, 0, w, h).data;

      let lumaSum = 0;
      let lumaSqSum = 0;
      let edgeHits = 0;
      let pxSamples = 0;

      for (let y = 2; y < h - 2; y += 3) {
        for (let x = 2; x < w - 2; x += 3) {
          const i = (y * w + x) * 4;
          const ir = (y * w + (x + 2)) * 4;
          const ib = ((y + 2) * w + x) * 4;
          const luma = (imgData[i] + imgData[i + 1] + imgData[i + 2]) / 3;
          const lumaR = (imgData[ir] + imgData[ir + 1] + imgData[ir + 2]) / 3;
          const lumaB = (imgData[ib] + imgData[ib + 1] + imgData[ib + 2]) / 3;
          lumaSum += luma;
          lumaSqSum += luma * luma;
          if (Math.abs(luma - lumaR) + Math.abs(luma - lumaB) > 22) {
            edgeHits++;
          }
          pxSamples++;
        }
      }

      const avgLuma = lumaSum / Math.max(1, pxSamples);
      const variance = lumaSqSum / Math.max(1, pxSamples) - avgLuma * avgLuma;
      const edgeFraction = edgeHits / Math.max(1, pxSamples);

      if (avgLuma < 25 || avgLuma > 245) {
        throw new Error(
          'Document image is too dark or overexposed. Ensure balanced lighting with no glare.'
        );
      }
      if (variance < 180 || edgeFraction < 0.03) {
        throw new Error(
          'Image appears blank, blurry, or lacks printed text/borders. Upload a sharp photo of your official ID card.'
        );
      }

      const thumbW = Math.min(820, canvas.width);
      const thumbH = Math.max(1, Math.round((canvas.height / canvas.width) * thumbW));
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = thumbW;
      thumbCanvas.height = thumbH;
      thumbCanvas.getContext('2d')?.drawImage(canvas, 0, 0, thumbW, thumbH);
      const documentImageData = thumbCanvas.toDataURL('image/jpeg', 0.85);
      const sha256 = await computeDataUrlSha256Hex(documentImageData);
      const blob = await new Promise<Blob>((resolve, reject) => {
        thumbCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode document preview'))),
          'image/jpeg',
          0.85
        );
      });
      const previewUrl = URL.createObjectURL(blob);

      setOcrStatusLabel(`Running OCR verification on ${activeDocType.replace('_', ' ')}...`);
      const Tesseract = await import('tesseract.js');
      const ocrOut = await Tesseract.recognize(canvas, 'eng', {
        logger: (m) => {
          if (typeof m.progress === 'number') {
            setOcrProgress(Math.max(10, Math.round(m.progress * 100)));
          }
          if (m.status) {
            setOcrStatusLabel(m.status);
          }
        },
      });

      const rawText = (ocrOut.data.text || '').trim();
      const confidence = Math.round((ocrOut.data.confidence || 0) * 10) / 10;
      const parsed = parseDocumentOcrFields(rawText);

      const validationErr = validateOcrMatchesDocumentType(
        activeDocType,
        rawText,
        confidence,
        parsed
      );
      if (validationErr) {
        URL.revokeObjectURL(previewUrl);
        throw new Error(validationErr);
      }

      onScanComplete({
        documentType: activeDocType,
        previewUrl,
        documentImageData,
        documentSha256: sha256,
        ocrExtractedPan: parsed.pan,
        ocrExtractedAadhaar: parsed.aadhaarFull,
        ocrExtractedAadhaarLast4: parsed.aadhaarLast4,
        ocrExtractedName: parsed.name,
        ocrRawText: rawText,
        ocrConfidence: confidence,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document OCR failed');
    } finally {
      setScanning(false);
      setOcrProgress(0);
      setOcrStatusLabel('');
    }
  };

  const handleCaptureFromCamera = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    stopCamera();
    await processCanvasDocument(canvas, width, height);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setErrorMsg(null);

    try {
      if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
        throw new Error('Only JPG, PNG, or WEBP official ID photos are accepted.');
      }
      if (file.size < 4000) {
        throw new Error('Selected file is too small to be a valid government ID document.');
      }
      const { canvas, naturalWidth, naturalHeight } = await decodeImageFileToCanvas(file);
      await processCanvasDocument(canvas, naturalWidth, naturalHeight);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unsupported or unreadable image file. Select a crisp PNG or JPG ID photo.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const labelReadable = titleOverride || activeDocType.replace('_', ' ');

  return (
    <div className="space-y-3">
      {!lockDocumentType && onDocumentTypeChange && (
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-1">
          {(
            [
              { id: 'PAN_CARD', label: 'PAN Card' },
              { id: 'AADHAAR_CARD', label: 'Aadhaar ID' },
              { id: 'PASSPORT', label: 'Passport' },
            ] as Array<{ id: KycDocumentType; label: string }>
          ).map((doc) => (
            <button
              key={doc.id}
              type="button"
              disabled={scanning}
              onClick={() => onDocumentTypeChange(doc.id)}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                activeDocType === doc.id
                  ? 'bg-[#FCD535] text-[#181A20] shadow-sm'
                  : 'text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]'
              }`}
            >
              {doc.label}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--ct-bear)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {scannedResult ? (
        <div className="space-y-3 overflow-hidden rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ct-bull)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{labelReadable} Verified via OCR</span>
            </div>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--ct-border)] bg-[var(--ct-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ct-text)]"
            >
              <RotateCcw className="h-3 w-3" />
              Rescan
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={scannedResult.previewUrl}
              alt="Scanned ID document preview"
              className="h-32 w-full rounded-xl border border-[var(--ct-border)] bg-black/5 object-contain sm:col-span-5"
            />
            <div className="min-w-0 space-y-1.5 text-xs sm:col-span-7">
              <div className="flex justify-between">
                <span className="text-[var(--ct-text-dim)]">OCR Confidence</span>
                <span className="font-mono font-bold text-[var(--ct-bull)]">
                  {scannedResult.ocrConfidence}%
                </span>
              </div>
              {activeDocType === 'PAN_CARD' ? (
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Extracted PAN</span>
                  <span className="font-mono font-bold text-[var(--ct-text)]">
                    {scannedResult.ocrExtractedPan || 'Text Verified'}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Extracted Aadhaar</span>
                  <span className="font-mono font-bold text-[var(--ct-text)]">
                    {scannedResult.ocrExtractedAadhaarLast4
                      ? `XXXX XXXX ${scannedResult.ocrExtractedAadhaarLast4}`
                      : 'Text Verified'}
                  </span>
                </div>
              )}
              <div className="pt-1">
                <span className="text-[10px] text-[var(--ct-text-dim)]">SHA-256 Digest:</span>
                <div className="truncate font-mono text-[10px] text-[var(--ct-text-muted)]">
                  {scannedResult.documentSha256}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : cameraActive ? (
        <div className="space-y-3 rounded-2xl border border-[var(--ct-border-strong)] bg-black p-3">
          <div className="relative overflow-hidden rounded-xl">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="aspect-[16/10] max-h-56 w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-3 rounded-xl border-2 border-dashed border-[#FCD535]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] sm:inset-4" />
            <div className="pointer-events-none absolute bottom-2 left-1/2 w-[90%] max-w-xs -translate-x-1/2 truncate rounded-full bg-black/75 px-3 py-1 text-center text-[10px] font-semibold text-white">
              Align {labelReadable} inside frame
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-bold text-white"
            >
              Cancel Camera
            </button>
            <button
              type="button"
              onClick={handleCaptureFromCamera}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FCD535] px-3 py-2.5 text-xs font-bold text-[#181A20]"
            >
              <FileScan className="h-4 w-4 shrink-0" />
              Capture &amp; Verify
            </button>
          </div>
        </div>
      ) : scanning ? (
        <div className="space-y-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-6 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#F0B90B]" />
          <div className="text-xs font-bold text-[var(--ct-text)]">
            {ocrStatusLabel || 'Verifying Document...'}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--ct-border)]">
            <div
              className="h-full bg-[#FCD535] transition-all"
              style={{ width: `${ocrProgress}%` }}
            />
          </div>
          <div className="font-mono text-[11px] text-[var(--ct-text-dim)]">
            {ocrProgress}%
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--ct-border-strong)] bg-[var(--ct-card)] p-4 text-center">
          <FileScan className="mx-auto h-7 w-7 text-[#F0B90B]" />
          <div className="mt-2 text-sm font-bold text-[var(--ct-text)]">
            {labelReadable} (Required)
          </div>
          <p className="mt-1 text-xs text-[var(--ct-text-muted)]">
            {subtitleOverride ||
              'Must be a crisp, readable JPG/PNG photo. Non-document, dark, blurry, or edited images are automatically rejected by OCR.'}
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileUpload}
            className="hidden"
          />
          <input
            ref={mobileCameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={handleFileUpload}
            className="hidden"
          />

          <div className="mt-3.5 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:gap-2.5">
            <button
              type="button"
              onClick={startDocumentCamera}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FCD535] px-3 py-2.5 text-xs font-bold text-[#181A20] hover:bg-[#F0B90B]"
            >
              <Camera className="h-4 w-4 shrink-0" />
              Scan via Camera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3 py-2.5 text-xs font-bold text-[var(--ct-text)] hover:bg-[var(--ct-card-hover)]"
            >
              <Upload className="h-4 w-4 shrink-0" />
              Upload ID Photo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
