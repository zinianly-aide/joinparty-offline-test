JoinParty offline integration test (2026-12-24)
Latest vendor frontend: original/ (xcx.joinparty.cn)
Run start_integration.bat (Python 3.10+), open http://127.0.0.1:8090/.
Configure original/js/api.js or use ?api=BACKEND_URL (persisted in browser).
In API mode, P opens prize/area picker during standby.
Latest vendor version supports POST /draw on second Enter; watch mode removed.
Do not connect to a live backend until protocol and operational checks pass.
MP3 assets from the vendor site are not included, use locally authorized audio.
start_windows.bat and /mock/ remain the legacy December 18 mock on port 8080.
Previous December 21 snapshot remains available in Git history (65fefe7).
See README.md for integration notes and outstanding acceptance requirements.
