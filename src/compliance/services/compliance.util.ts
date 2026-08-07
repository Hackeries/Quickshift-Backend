import { GstTreatment } from '../compliance.enums';
import { toPaise } from '../../settlement/services/settlement-calculator.service';

/**
 * Indian financial year for a date (Apr 1 – Mar 31), formatted "2025-26".
 */
export function financialYear(date: Date): string {
  const y = date.getFullYear();
  const m = date.getMonth(); // 0 = Jan
  const startYear = m >= 3 ? y : y - 1; // Apr (index 3) starts the FY
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export interface EwayAssessment {
  required: boolean;
  isInterstate: boolean;
  goodsValue: number;
  threshold: number;
}

/**
 * E-way bill requirement. Assessed against the DECLARED GOODS VALUE (audit H2) and whether the
 * movement crosses state lines. A bill is required when goods value ≥ threshold. Non-trading
 * goods still move under an e-way bill, but the consignor owns it (handled by the caller).
 */
export function assessEway(
  goodsValue: number,
  pickupState: string,
  dropState: string,
  threshold: number,
): EwayAssessment {
  const isInterstate = normalizeState(pickupState) !== normalizeState(dropState);
  const required = goodsValue > 0 && goodsValue >= threshold;
  return { required, isInterstate, goodsValue, threshold };
}

function normalizeState(s: string): string {
  return (s ?? '').trim().toLowerCase();
}

/** E-way bill validity end: 1 day per `kmPerDay` (rounded up), from `from`. */
export function ewayValidUntil(
  distanceKm: number,
  kmPerDay: number,
  from: Date = new Date(),
): Date {
  const days = Math.max(1, Math.ceil(distanceKm / Math.max(1, kmPerDay)));
  const until = new Date(from);
  until.setDate(until.getDate() + days);
  return until;
}

export interface GstSplit {
  treatment: GstTreatment;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}

/**
 * Split a GST amount into IGST (interstate) or CGST + SGST (intra-state). The GST figure comes
 * from the frozen fare breakdown; this only decides the head split — it does not re-rate.
 * `isInterstate` is the movement/place-of-supply determination made by the caller.
 */
export function splitGst(taxableValue: number, gstAmount: number, isInterstate: boolean): GstSplit {
  const taxableValuePaise = toPaise(taxableValue);
  const gstPaise = toPaise(gstAmount);
  if (isInterstate) {
    return {
      treatment: GstTreatment.INTER_STATE,
      taxableValuePaise,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: gstPaise,
      totalPaise: taxableValuePaise + gstPaise,
    };
  }
  // Split evenly; put any odd paise on CGST so cgst + sgst == gst exactly.
  const sgst = Math.floor(gstPaise / 2);
  const cgst = gstPaise - sgst;
  return {
    treatment: GstTreatment.INTRA_STATE,
    taxableValuePaise,
    cgstPaise: cgst,
    sgstPaise: sgst,
    igstPaise: 0,
    totalPaise: taxableValuePaise + gstPaise,
  };
}
