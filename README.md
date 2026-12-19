# DianaPhotography

Static photography website with a Google Sheets / Apps Script backend.

The client gallery supports bulk photo sharing on compatible phones and original-quality ZIP downloads. The [Apps Script source](apps-script/Code.gs) includes separate privacy improvements. Compare it with the current editor before merging.

Read [DEPLOYMENT.md](DEPLOYMENT.md) before publishing both website and backend. See [AUDIT.md](AUDIT.md) for findings and remaining limitations.

Run regression checks with Node.js: `node tests/regression.cjs`.

Browser integration checks: `node tests/browser.cjs` (requires Playwright and Chromium; set `BROWSER_EXECUTABLE` to an installed Chrome executable if needed). All service calls are intercepted; no production data is modified.

Set `TEST_ENGINE=webkit` to run the same checks with Playwright WebKit. The tests substitute a share target and check the files it receives. Validate the native Photos destination on real devices before client delivery.
