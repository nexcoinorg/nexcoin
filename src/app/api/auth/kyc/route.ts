import { NextResponse } from 'next/server';
import {
  type KycSubmissionPayload,
  verifyAndBuildKycProof,
} from '@/lib/kyc-verifier';
import {
  getActiveUserIdFromSession,
  verifyStepUpOtpProofToken,
} from '@/lib/session';
import { submitUserKyc } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in before submitting KYC details.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as Partial<KycSubmissionPayload> & {
      kycOtpToken?: string;
    };

    if (!verifyStepUpOtpProofToken(body.kycOtpToken, userId, 'kyc')) {
      return NextResponse.json(
        {
          error:
            'Real-time Email OTP confirmation is required before submitting KYC.',
        },
        { status: 403 }
      );
    }

    const proof = await verifyAndBuildKycProof({
      fullName: body.fullName || '',
      pan: body.pan || '',
      aadhaarNumber: body.aadhaarNumber || '',
      bankAccount: body.bankAccount || '',
      ifscCode: body.ifscCode || '',
      documentType: body.documentType || 'PAN_CARD',
      documentSha256: body.documentSha256 || '',
      documentImageData: body.documentImageData || null,
      ocrExtractedPan: body.ocrExtractedPan || null,
      ocrConfidence: Number(body.ocrConfidence || 0),
      ocrRawText: body.ocrRawText || null,
      secondaryDocumentType: body.secondaryDocumentType || 'AADHAAR_CARD',
      secondaryDocumentSha256: body.secondaryDocumentSha256 || '',
      secondaryDocumentImageData: body.secondaryDocumentImageData || null,
      secondaryOcrAadhaar: body.secondaryOcrAadhaar || null,
      secondaryOcrConfidence: Number(body.secondaryOcrConfidence || 0),
      secondaryOcrRawText: body.secondaryOcrRawText || null,
      livenessPassed: Boolean(body.livenessPassed),
      livenessScore: Number(body.livenessScore || 0),
      selfieSha256: body.selfieSha256 || '',
      selfieImageData: body.selfieImageData || null,
      faceConfidenceScore: Number(body.faceConfidenceScore || 0),
    });

    const result = await submitUserKyc({ userId, proof });

    return NextResponse.json({
      success: true,
      user: result.user,
      kycVerification: result.kycVerification,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'KYC verification failed' },
      { status: 400 }
    );
  }
}
