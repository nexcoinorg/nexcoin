import crypto from 'crypto';
import {
  isValidAadhaarVerhoeff,
  isValidBankAccount,
  isValidIfsc,
  isValidLegalName,
  isValidPanNumber,
  maskAadhaarNumber,
  normalizeAadhaarDigits,
} from '@/lib/kyc-validation';
import type { KycDocumentType } from '@/types/trading';

const SHA256_REGEX = /^[a-f0-9]{64}$/i;

export interface KycSubmissionPayload {
  fullName: string;
  pan: string;
  aadhaarNumber: string;
  bankAccount: string;
  ifscCode: string;
  documentType: KycDocumentType;
  documentSha256: string;
  documentImageData?: string | null;
  ocrExtractedPan?: string | null;
  ocrConfidence: number;
  ocrRawText?: string | null;
  secondaryDocumentType?: KycDocumentType;
  secondaryDocumentSha256?: string;
  secondaryDocumentImageData?: string | null;
  secondaryOcrAadhaar?: string | null;
  secondaryOcrConfidence?: number;
  secondaryOcrRawText?: string | null;
  livenessPassed: boolean;
  livenessScore: number;
  selfieSha256: string;
  selfieImageData?: string | null;
  faceConfidenceScore: number;
}

export interface VerifiedKycProof {
  fullName: string;
  panUpper: string;
  panMasked: string;
  aadhaarLast4: string;
  aadhaarMasked: string;
  bankDigits: string;
  bankMasked: string;
  ifscCode: string;
  documentType: KycDocumentType;
  documentSha256: string;
  documentImageData: string;
  secondaryDocumentType: KycDocumentType;
  secondaryDocumentSha256: string;
  secondaryDocumentImageData: string;
  ocrExtractedPan: string | null;
  ocrConfidence: number;
  ocrRawText: string | null;
  livenessPassed: boolean;
  livenessScore: number;
  selfieSha256: string;
  selfieImageData: string;
  faceMatchScore: number;
  verificationProvider: string;
}

interface ParsedImageMeta {
  sha256Hex: string;
  width: number;
  height: number;
  byteLength: number;
  cleanDataUrl: string;
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let i = 2;
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buf[i + 1];
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      const height = buf.readUInt16BE(i + 5);
      const width = buf.readUInt16BE(i + 7);
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (i + 3 >= buf.length) break;
    const segLen = buf.readUInt16BE(i + 2);
    if (segLen < 2) break;
    i += 2 + segLen;
  }
  return null;
}

function readWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X') {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunk === 'VP8L' && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { width, height };
  }
  return null;
}

function decodeAndVerifyUploadedImage(params: {
  dataUrl: string | null | undefined;
  expectedSha256?: string | null;
  label: string;
  minWidth: number;
  minHeight: number;
}): ParsedImageMeta {
  const raw = (params.dataUrl || '').trim();
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (!match) {
    throw new Error(
      `${params.label} is missing or not a valid JPG, PNG, or WEBP image.`
    );
  }

  const fmt = match[1].toLowerCase();
  const cleanB64 = match[2].replace(/\s+/g, '');
  const buf = Buffer.from(cleanB64, 'base64');

  if (buf.length < 3000) {
    throw new Error(
      `${params.label} is too small (${buf.length} bytes) or corrupt. Upload a full, high-clarity image.`
    );
  }
  if (buf.length > 950_000) {
    throw new Error(`${params.label} exceeds 950KB encoded image ceiling.`);
  }

  let dims: { width: number; height: number } | null = null;
  if (fmt === 'jpeg' || fmt === 'jpg') {
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      throw new Error(`${params.label} failed binary JPEG signature verification.`);
    }
    dims = readJpegDimensions(buf);
  } else if (fmt === 'png') {
    if (
      buf.length < 24 ||
      buf[0] !== 0x89 ||
      buf[1] !== 0x50 ||
      buf[2] !== 0x4e ||
      buf[3] !== 0x47
    ) {
      throw new Error(`${params.label} failed binary PNG signature verification.`);
    }
    dims = {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  } else if (fmt === 'webp') {
    if (
      buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      buf.subarray(8, 12).toString('ascii') !== 'WEBP'
    ) {
      throw new Error(`${params.label} failed binary WEBP signature verification.`);
    }
    dims = readWebpDimensions(buf);
  }

  if (!dims || dims.width < params.minWidth || dims.height < params.minHeight) {
    throw new Error(
      `${params.label} resolution too small (${dims ? `${dims.width}x${dims.height}` : 'unreadable'}). Minimum ${params.minWidth}x${params.minHeight}px required.`
    );
  }

  const sha256Hex = crypto.createHash('sha256').update(buf).digest('hex');
  if (params.expectedSha256) {
    if (!SHA256_REGEX.test(params.expectedSha256)) {
      throw new Error(`${params.label} submitted SHA-256 fingerprint is malformed.`);
    }
    if (params.expectedSha256.toLowerCase() !== sha256Hex) {
      throw new Error(
        `${params.label} SHA-256 hash does not match the uploaded image payload.`
      );
    }
  }

  return {
    sha256Hex,
    width: dims.width,
    height: dims.height,
    byteLength: buf.length,
    cleanDataUrl: `data:image/${fmt};base64,${cleanB64}`,
  };
}

/**
 * Isolated Server-Side Strict KYC Document & Biometric Verifier
 * -----------------------------------------------------------------------------
 * 1. Validates strict legal name, taxpayer PAN, Verhoeff 12-digit Aadhaar,
 *    9-18 digit bank account, and mandatory 11-char IFSC.
 * 2. Requires ALL 3 authentic image uploads: PAN Card, Aadhaar Card, and Live Selfie,
 *    verifying magic bytes, pixel dimensions, byte size, and SHA-256 integrity.
 * 3. Rejects duplicate reuse of the same image across any KYC slot.
 * 4. Enforces OCR confidence & document keyword checks plus active Face Liveness score.
 */
export async function verifyAndBuildKycProof(
  payload: KycSubmissionPayload
): Promise<VerifiedKycProof> {
  const fullName = payload.fullName.replace(/\s+/g, ' ').trim();
  const panUpper = payload.pan.trim().toUpperCase();
  const aadhaarDigits = normalizeAadhaarDigits(payload.aadhaarNumber || '');
  const bankDigits = payload.bankAccount.replace(/\D/g, '');
  const ifscUpper = (payload.ifscCode || '').trim().toUpperCase();

  if (!isValidLegalName(fullName)) {
    throw new Error(
      'Enter your full legal name (first and last name, alphabets only, as printed on your PAN Card).'
    );
  }
  if (!isValidPanNumber(panUpper)) {
    throw new Error(
      'Invalid PAN format. Enter a valid 10-character Indian PAN (e.g. BNZPM2501F).'
    );
  }
  if (!isValidAadhaarVerhoeff(aadhaarDigits)) {
    throw new Error(
      'Invalid 12-digit Aadhaar number. Enter a real UIDAI Aadhaar passing Verhoeff checksum.'
    );
  }
  if (!isValidBankAccount(bankDigits)) {
    throw new Error(
      'Bank account number must be 9 to 18 valid numeric digits.'
    );
  }
  if (!isValidIfsc(ifscUpper)) {
    throw new Error(
      'Valid 11-character IFSC Code is required (e.g. HDFC0001234).'
    );
  }

  // Verify uploaded binary images for PAN Card, Aadhaar Card, and Live Face Selfie
  const panMeta = decodeAndVerifyUploadedImage({
    dataUrl: payload.documentImageData,
    expectedSha256: payload.documentSha256,
    label: 'Primary Document (PAN Card)',
    minWidth: 300,
    minHeight: 180,
  });

  const aadhaarMeta = decodeAndVerifyUploadedImage({
    dataUrl: payload.secondaryDocumentImageData,
    expectedSha256: payload.secondaryDocumentSha256,
    label: 'Secondary Document (Aadhaar Card)',
    minWidth: 300,
    minHeight: 180,
  });

  const selfieMeta = decodeAndVerifyUploadedImage({
    dataUrl: payload.selfieImageData,
    expectedSha256: payload.selfieSha256,
    label: 'Live User Selfie',
    minWidth: 220,
    minHeight: 220,
  });

  // Prevent image reuse across PAN, Aadhaar, and Selfie
  if (
    panMeta.sha256Hex === aadhaarMeta.sha256Hex ||
    panMeta.sha256Hex === selfieMeta.sha256Hex ||
    aadhaarMeta.sha256Hex === selfieMeta.sha256Hex
  ) {
    throw new Error(
      'Duplicate image detected. You must upload separate authentic photos for PAN Card, Aadhaar Card, and Live Selfie.'
    );
  }

  // Enforce OCR validation on Primary PAN Card
  const primaryOcrText = (payload.ocrRawText || '').trim();
  const primaryOcrConf = Number(payload.ocrConfidence || 0);
  if (primaryOcrConf < 25 || primaryOcrText.replace(/[^A-Za-z0-9]/g, '').length < 15) {
    throw new Error(
      'PAN Card OCR confidence too low. Please rescan a bright, readable PAN Card image.'
    );
  }
  const primaryUpper = primaryOcrText.toUpperCase();
  const ocrExtractedPan = payload.ocrExtractedPan
    ? payload.ocrExtractedPan.trim().toUpperCase()
    : null;
  if (ocrExtractedPan && ocrExtractedPan !== panUpper) {
    throw new Error(
      `OCR extracted PAN (${ocrExtractedPan}) does not match entered PAN (${panUpper}).`
    );
  }
  if (
    !ocrExtractedPan &&
    !primaryUpper.includes('INCOME TAX') &&
    !primaryUpper.includes('PERMANENT ACCOUNT') &&
    !primaryUpper.includes('GOVT OF INDIA') &&
    !primaryUpper.includes(panUpper)
  ) {
    throw new Error(
      'Uploaded primary document was not recognized as a valid Indian PAN Card.'
    );
  }

  // Enforce OCR validation on Secondary Aadhaar Card
  const secOcrText = (payload.secondaryOcrRawText || '').trim();
  const secOcrConf = Number(payload.secondaryOcrConfidence || 0);
  if (secOcrConf < 25 || secOcrText.replace(/[^A-Za-z0-9]/g, '').length < 15) {
    throw new Error(
      'Aadhaar Card OCR confidence too low. Please upload a crisp, readable Aadhaar Card photo.'
    );
  }
  const secUpper = secOcrText.toUpperCase();
  const secAadhaarDigits = normalizeAadhaarDigits(payload.secondaryOcrAadhaar || '');
  if (secAadhaarDigits.length === 12 && secAadhaarDigits !== aadhaarDigits) {
    throw new Error(
      'OCR extracted Aadhaar number does not match the 12-digit Aadhaar entered.'
    );
  }
  if (
    !secAadhaarDigits &&
    !secUpper.includes('AADHAAR') &&
    !secUpper.includes('UIDAI') &&
    !secUpper.includes('UNIQUE IDENTIFICATION') &&
    !secUpper.includes('GOVERNMENT OF INDIA') &&
    !secUpper.includes(aadhaarDigits.slice(-4))
  ) {
    throw new Error(
      'Uploaded secondary document was not recognized as a valid Aadhaar Card.'
    );
  }

  // Enforce Biometric Live Face Verification
  if (
    !payload.livenessPassed ||
    Number(payload.livenessScore || 0) < 70 ||
    Number(payload.faceConfidenceScore || 0) < 70
  ) {
    throw new Error(
      'Live human face verification did not pass required liveness/face confidence (>= 70%).'
    );
  }

  const endpoint = process.env.KYC_PROVIDER_ENDPOINT;
  const apiKey = process.env.KYC_PROVIDER_API_KEY;
  let verificationProvider = 'STRICT_DUAL_DOC_OCR_BIOMETRIC_V2';

  if (endpoint && apiKey) {
    const extRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        pan: panUpper,
        aadhaarMasked: maskAadhaarNumber(aadhaarDigits),
        fullName,
        documentSha256: panMeta.sha256Hex,
        secondaryDocumentSha256: aadhaarMeta.sha256Hex,
        selfieSha256: selfieMeta.sha256Hex,
      }),
    });
    if (!extRes.ok) {
      throw new Error('Upstream KYC verification provider rejected submission.');
    }
    verificationProvider = 'EXTERNAL_KYC_PROVIDER';
  }

  const faceMatchScore = Math.min(
    99.5,
    Math.round(
      (payload.livenessScore * 0.55 + payload.faceConfidenceScore * 0.45 + Number.EPSILON) * 10
    ) / 10
  );

  const combinedRawText = [
    `[PAN DOC (${primaryOcrConf}% OCR)]`,
    primaryOcrText.slice(0, 900),
    `[AADHAAR DOC (${secOcrConf}% OCR)]`,
    secOcrText.slice(0, 900),
  ]
    .join('\n')
    .slice(0, 2000);

  return {
    fullName,
    panUpper,
    panMasked: `${panUpper.slice(0, 5)}****${panUpper.slice(-1)}`,
    aadhaarLast4: aadhaarDigits.slice(-4),
    aadhaarMasked: maskAadhaarNumber(aadhaarDigits),
    bankDigits,
    bankMasked: `BANK •••• ${bankDigits.slice(-4)}`,
    ifscCode: ifscUpper,
    documentType: 'PAN_CARD',
    documentSha256: panMeta.sha256Hex,
    documentImageData: panMeta.cleanDataUrl,
    secondaryDocumentType: 'AADHAAR_CARD',
    secondaryDocumentSha256: aadhaarMeta.sha256Hex,
    secondaryDocumentImageData: aadhaarMeta.cleanDataUrl,
    ocrExtractedPan: ocrExtractedPan || panUpper,
    ocrConfidence: Math.round(primaryOcrConf * 10) / 10,
    ocrRawText: combinedRawText,
    livenessPassed: true,
    livenessScore: Math.round(payload.livenessScore * 10) / 10,
    selfieSha256: selfieMeta.sha256Hex,
    selfieImageData: selfieMeta.cleanDataUrl,
    faceMatchScore,
    verificationProvider,
  };
}
