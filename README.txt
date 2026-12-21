JoinParty offline integration test (2026-12-21)
Latest vendor frontend: original/
Run start_integration.bat (Python 3.10+), open http://127.0.0.1:8090/.
Edit local original/api-config.js: baseUrl = actual backend URL, including /api
if required; drawMode = 'watch' when the original backend chooses winners.
Default vendor drawMode is 'draw', which calls POST /draw on second Enter.
Use ?api=BACKEND_URL to override the configured URL; it persists in browser.
Refer to README.md for CORS, offline tests and remaining contract checks.
start_windows.bat and /mock/ are legacy December 18 mock, using port 8080.
Do not run legacy mock when the actual backend is using that port.
No real Windows backend or full offline event validation has been performed.
No real employee records, photos or credentials may be committed.
