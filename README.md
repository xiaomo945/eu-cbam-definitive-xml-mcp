# EU CBAM Definitive Registry XML & Reg (EU) 2026/1740 Validator (MCP Server)

[![Glama MCP Server](https://glama.ai/mcp/servers/xiaomo945/eu-cbam-definitive-xml-mcp/badges/score.svg)](https://glama.ai/mcp/servers/xiaomo945/eu-cbam-definitive-xml-mcp)

> 🔍 **Glama MCP Listing & Inspector**: Browse tool schemas, inspect quality checks, or test live via [Glama MCP Inspector](https://glama.ai/mcp/inspector) on [https://glama.ai/mcp/servers/xiaomo945/eu-cbam-definitive-xml-mcp](https://glama.ai/mcp/servers/xiaomo945/eu-cbam-definitive-xml-mcp).

> - **Free browser precheck**: [Load a synthetic sample in the EU CBAM XML Validator](https://tryouraitools.com/tools/eu-cbam-xml-validator/).
> - **CB2 · $89 one-time**: [Buy the standalone EU CBAM XML Kit](https://www.creem.io/product/prod_79UogJOSU74pupGQTQ3ou5) · [Gumroad edition](https://9062378722276.gumroad.com/l/2027-eu-cbam-definitive-xml-reg-2026-1740-kit) · [Watch the 30-second demo](https://github.com/xiaomo945/eu-cbam-definitive-xml-mcp/releases/download/v1.0.0/B2B_Short_03_EU_CBAM_XML_1080x1920_60fps.mp4).
> - **Already bought CB2?** Open [the CB2 claim view](https://tryouraitools.com/kit/?product=cb2#claim-vault) and use the checkout reference from your Creem order. Keep that reference out of public issues. This precheck helps find structural issues before filing.
> - ⚡ **Audit CBAM XML in 60s (Zero-Upload Browser Sandbox & Stdio MCP)**: [EU CBAM XML Validator (`tryouraitools.com`)](https://tryouraitools.com/tools/eu-cbam-xml-validator/) · `git clone https://github.com/xiaomo945/eu-cbam-definitive-xml-mcp && cd eu-cbam-definitive-xml-mcp && node src/main.mjs --mcp-stdio` (`cbam-xml-validate`, `cbam-taric-precursor-check`)

Zero-Playwright Apify Pay-Per-Event & Model Context Protocol (MCP) server for European Union Carbon Border Adjustment Mechanism (**CBAM Definitive Registry**) XML & CN/TARIC pre-flight auditing under **Commission Implementing Regulation (EU) 2026/1740**.

## Validation Capabilities

1. **Declarant EORI Syntax Verification**: Enforces 2-letter Member State ISO prefix + 1–15 alphanumeric identifier (`^[A-Z]{2}[A-Za-z0-9]{1,15}$`).
2. **Definitive XML Root & Reg 2026/1740 Hygiene**: Validates `<CBAMCommunication>` / `<CBAMReport>` structure, intercepts deprecated static pre-marked-up XML columns (`<TotalIncludingMarkup*>`), and enforces `BaseSpecificEmbeddedEmissions`.
3. **8–10 Digit CN / TARIC Sub-Code Check**: Validates sector codes including cement/clinker distinctions and calcined kaolinic clay (`2507008080`).
4. **Complex Goods Precursor Emissions Verification**: Audits iron/steel, aluminium, cement, and fertilizer entries for missing nested precursor emissions nodes.
5. **Dynamic Mark-Up & De Minimis Mass Threshold**: Calculates annual default mark-ups (`2026: 10%`, `2027: 20%`, `2028+: 30%`; Fertilizers `1%`) and alerts when annual imported mass crosses the `50`-tonne authorized CBAM declarant threshold.

Disclaimer: Structural self-audit helper only; does not replace EU accredited verifier emission reports. Offline vault suite: <https://tryouraitools.com/kit/>.

## Quick Install (`Claude Desktop / Cursor mcp.json`)

```json
{
  "mcpServers": {
    "eu-cbam-definitive-xml-mcp": {
      "command": "node",
      "args": ["src/main.mjs", "--mcp-stdio"],
      "cwd": "/path/to/eu-cbam-definitive-xml-mcp"
    }
  }
}
```

## Verify Locally

```bash
npm test
```
