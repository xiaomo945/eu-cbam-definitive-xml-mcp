/**
 * Deterministic EU CBAM Definitive Registry XML & Reg (EU) 2026/1740 Validator.
 * Zero external network calls, zero Playwright.
 */

const EORI_RX = /^[A-Z]{2}[A-Za-z0-9]{1,15}$/;
const CN_8_RX = /^\d{8}$/;
const TARIC_10_RX = /^\d{10}$/;

function firstTag(xml, name) {
  const rx = new RegExp(`<(?:[A-Za-z0-9_-]+:)?${name}\\b[^>]*>([^<]+)</(?:[A-Za-z0-9_-]+:)?${name}>`, 'i');
  const m = rx.exec(xml);
  return m ? m[1].trim() : null;
}

export function getExpectedDefaultMarkupPct(sectorRaw = '', reportingYear = 2027) {
  const sec = String(sectorRaw || '').toUpperCase();
  if (sec.includes('FERTIL')) return 1;
  const yr = Number(reportingYear) || 2027;
  if (yr <= 2026) return 10;
  if (yr === 2027) return 20;
  return 30;
}

export function validateCbamXmlPayload({ reportingYear = 2027, eoriNumber = '', cbamXml = '' } = {}) {
  const xml = String(cbamXml || '').trim();
  const findings = [];
  const yr = Number(firstTag(xml, 'ReportingYear') || reportingYear || 2027);
  const extractedEori = String(eoriNumber || firstTag(xml, 'DeclarantEORI') || '').trim();
  const eoriValid = EORI_RX.test(extractedEori);

  if (!eoriValid) {
    findings.push({
      code: 'CBAM_INVALID_DECLARANT_EORI',
      severity: 'CRITICAL',
      target: extractedEori || '(missing)',
      detail: 'Declarant EORI must start with a 2-letter EU Member State ISO code followed by 1..15 alphanumeric characters.',
    });
  }

  const hasRoot = /<(?:[A-Za-z0-9_-]+:)?(?:CBAMCommunication|CBAMReport)\b/i.test(xml);
  if (!hasRoot) {
    findings.push({
      code: 'CBAM_MISSING_ROOT_ELEMENT',
      severity: 'CRITICAL',
      target: 'cbamXml',
      detail: 'XML must contain <CBAMCommunication> or <CBAMReport> root element.',
    });
  }

  if (/<TotalIncludingMarkup\d{4}\b/i.test(xml)) {
    findings.push({
      code: 'CBAM_REG_2026_1740_DEPRECATED_PREMARKUP',
      severity: 'CRITICAL',
      target: 'TotalIncludingMarkup*',
      detail: 'Commission Implementing Regulation (EU) 2026/1740 deleted static pre-marked-up columns; emit BaseSpecificEmbeddedEmissions instead.',
    });
  }

  if (hasRoot && !firstTag(xml, 'BaseSpecificEmbeddedEmissions') && !firstTag(xml, 'DirectEmbeddedEmissions')) {
    findings.push({
      code: 'CBAM_MISSING_BASE_EMISSIONS_NODE',
      severity: 'CRITICAL',
      target: 'BaseSpecificEmbeddedEmissions',
      detail: 'Missing mandatory base embedded emissions element required for Registry mark-up computation.',
    });
  }

  const sectorHint = firstTag(xml, 'Sector') || 'IRON_AND_STEEL';
  const expectedDefaultMarkupPct = getExpectedDefaultMarkupPct(sectorHint, yr);

  return {
    reportingYear: yr,
    eoriValid,
    extractedEori: extractedEori || null,
    expectedDefaultMarkupPct,
    findings,
  };
}

export function auditCbamGoodsItems({ goodsItems = [], reportingYear = 2027 } = {}) {
  const list = Array.isArray(goodsItems) ? goodsItems : [];
  const findings = [];
  let totalNetMassTonnes = 0;

  list.forEach((item, idx) => {
    const label = `GoodItem #${idx + 1}`;
    const cn = String(item?.cnCode || '').replace(/\s+/g, '');
    const taric = String(item?.taricSubCode || '').replace(/\s+/g, '');
    const mass = Number(item?.netMassTonnes) || 0;
    const hasPrecursors = Boolean(item?.hasPrecursors);
    const precursorIncluded = Boolean(item?.precursorEmissionsIncluded);
    const sector = String(item?.sector || 'IRON_AND_STEEL').toUpperCase();

    totalNetMassTonnes += mass;

    if (!CN_8_RX.test(cn) && !TARIC_10_RX.test(cn)) {
      findings.push({
        code: 'CBAM_INVALID_CN_CODE',
        severity: 'CRITICAL',
        target: `${label} (cnCode=${cn || 'missing'})`,
        detail: 'cnCode must contain 8 (CN) or 10 (TARIC) digits.',
      });
    }
    if (taric && !TARIC_10_RX.test(taric)) {
      findings.push({
        code: 'CBAM_INVALID_TARIC_SUBCODE',
        severity: 'HIGH',
        target: `${label} (taricSubCode=${taric})`,
        detail: 'taricSubCode must be a 10-digit TARIC identifier per Reg (EU) 2026/1740.',
      });
    }
    if (hasPrecursors && !precursorIncluded) {
      findings.push({
        code: 'CBAM_MISSING_PRECURSOR_NODE',
        severity: 'CRITICAL',
        target: `${label} (${sector})`,
        detail: `Complex good "${cn}" flags precursors (DRI/ferro-alloys/clinker) without nested precursor emissions data.`,
      });
    }
  });

  if (totalNetMassTonnes >= 50) {
    findings.push({
      code: 'CBAM_EXCEEDS_50_TONNE_THRESHOLD',
      severity: 'INFO',
      target: `${Math.round(totalNetMassTonnes * 100) / 100} tonnes`,
      detail: 'Cumulative net mass >= 50 tonnes triggers mandatory Authorized CBAM Declarant reporting obligation.',
    });
  }

  return {
    itemsChecked: list.length,
    totalNetMassTonnes: Math.round(totalNetMassTonnes * 1000) / 1000,
    reportingYear: Number(reportingYear) || 2027,
    findings,
  };
}

export async function executeCbamAudit(payload = {}, { mode = 'batch_all', ppeBilling = null } = {}) {
  const findings = [];
  let xmlRes = { reportingYear: Number(payload.reportingYear || 2027), eoriValid: null, expectedDefaultMarkupPct: 20, findings: [] };
  let itemsRes = { itemsChecked: 0, totalNetMassTonnes: 0, findings: [] };

  if (mode === 'batch_all' || mode === 'cbam-xml-validate') {
    if (ppeBilling) {
      const ch = await ppeBilling.charge('cbam-xml-validate', 1);
      if (ch.eventChargeLimitReached) {
        return { mode, verdict: 'HALTED_BY_CHARGE_LIMIT', reportingYear: xmlRes.reportingYear, expectedDefaultMarkupPct: 0, eoriValid: false, findings: [] };
      }
    }
    xmlRes = validateCbamXmlPayload(payload);
    findings.push(...xmlRes.findings);
  }

  if ((mode === 'batch_all' || mode === 'cbam-taric-precursor-check') && Array.isArray(payload.goodsItems)) {
    if (ppeBilling) {
      const ch = await ppeBilling.charge('cbam-taric-precursor-check', 1);
      if (ch.eventChargeLimitReached) {
        return { mode, verdict: 'HALTED_BY_CHARGE_LIMIT', reportingYear: xmlRes.reportingYear, expectedDefaultMarkupPct: xmlRes.expectedDefaultMarkupPct, eoriValid: xmlRes.eoriValid, findings };
      }
    }
    itemsRes = auditCbamGoodsItems({ goodsItems: payload.goodsItems, reportingYear: xmlRes.reportingYear });
    findings.push(...itemsRes.findings);
  }

  const hasErrors = findings.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');
  return {
    mode,
    regulation: 'Commission Implementing Regulation (EU) 2026/1740',
    verdict: hasErrors ? 'REJECTED' : 'PASS',
    reportingYear: xmlRes.reportingYear,
    expectedDefaultMarkupPct: xmlRes.expectedDefaultMarkupPct,
    eoriValid: xmlRes.eoriValid,
    itemsChecked: itemsRes.itemsChecked,
    totalNetMassTonnes: itemsRes.totalNetMassTonnes,
    findings,
    disclaimer: 'Structural self-audit utility only; does not replace EU accredited verifier reports.',
    offlineProExportUrl: 'https://tryouraitools.com/kit/',
  };
}
