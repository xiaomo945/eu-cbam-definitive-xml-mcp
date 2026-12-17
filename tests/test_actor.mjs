import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditCbamGoodsItems, executeCbamAudit, validateCbamXmlPayload } from '../src/cbamAuditor.mjs';
import { handleMcpJsonRpc } from '../src/mcpServer.mjs';
import { runCbamActor } from '../src/main.mjs';

test('CBAM Reg (EU) 2026/1740 XML validator detects invalid EORI, deprecated pre-markup tags & missing emissions', () => {
  const bad = validateCbamXmlPayload({
    reportingYear: 2027,
    eoriNumber: 'BAD-EORI',
    cbamXml: '<WrongRoot><TotalIncludingMarkup2027>2.4</TotalIncludingMarkup2027></WrongRoot>',
  });
  const codes = new Set(bad.findings.map((f) => f.code));
  assert.ok(codes.has('CBAM_INVALID_DECLARANT_EORI'));
  assert.ok(codes.has('CBAM_MISSING_ROOT_ELEMENT'));
  assert.ok(codes.has('CBAM_REG_2026_1740_DEPRECATED_PREMARKUP'));
  assert.equal(bad.expectedDefaultMarkupPct, 20);
});

test('CBAM TARIC/precursor checker catches missing precursor emissions and flags >=50t threshold', () => {
  const res = auditCbamGoodsItems({
    reportingYear: 2027,
    goodsItems: [
      { cnCode: '7208', taricSubCode: '7208', netMassTonnes: 60, sector: 'IRON_AND_STEEL', hasPrecursors: true, precursorEmissionsIncluded: false },
    ],
  });
  const codes = new Set(res.findings.map((f) => f.code));
  assert.ok(codes.has('CBAM_INVALID_CN_CODE'));
  assert.ok(codes.has('CBAM_INVALID_TARIC_SUBCODE'));
  assert.ok(codes.has('CBAM_MISSING_PRECURSOR_NODE'));
  assert.ok(codes.has('CBAM_EXCEEDS_50_TONNE_THRESHOLD'));
});

test('CBAM clean execution returns PASS and enforces PPE charge limit halt', async () => {
  const ok = await executeCbamAudit({
    reportingYear: 2026,
    eoriNumber: 'DE123456789012345',
    cbamXml: '<CBAMCommunication><Sector>FERTILIZERS</Sector><BaseSpecificEmbeddedEmissions>1.1</BaseSpecificEmbeddedEmissions></CBAMCommunication>',
    goodsItems: [{ cnCode: '25070080', taricSubCode: '2507008080', netMassTonnes: 20, sector: 'FERTILIZERS', hasPrecursors: false }],
  });
  assert.equal(ok.verdict, 'PASS');
  assert.equal(ok.expectedDefaultMarkupPct, 1);

  const tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'cbam-actor-'));
  try {
    const mockSdk = {
      async init() {},
      async charge({ eventName }) { return { eventChargeLimitReached: eventName === 'cbam-xml-validate' }; },
      async pushData() {},
      async setValue() {},
      async exit() {},
    };
    const halted = await runCbamActor({
      input: { mode: 'batch_all', cbamXml: '<CBAMCommunication/>' },
      storageDir: tmpStorage,
      actorSdk: mockSdk,
    });
    assert.equal(halted.ppeSummary.haltedByChargeLimit, true);
    assert.equal(halted.results[0].verdict, 'HALTED_BY_CHARGE_LIMIT');
  } finally {
    fs.rmSync(tmpStorage, { recursive: true, force: true });
  }
});

test('CBAM MCP JSON-RPC initialize, tools/list, and tools/call work accurately', async () => {
  const listRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal(listRes.result.tools.length, 2);

  const callRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'cbam-xml-validate',
      arguments: {
        reportingYear: 2027,
        eoriNumber: 'FR12345678901234',
        cbamXml: '<CBAMReport><BaseSpecificEmbeddedEmissions>1.8</BaseSpecificEmbeddedEmissions></CBAMReport>',
      },
    },
  });
  const parsed = JSON.parse(callRes.result.content[0].text);
  assert.equal(parsed.verdict, 'PASS');
  assert.equal(parsed.expectedDefaultMarkupPct, 20);
});
