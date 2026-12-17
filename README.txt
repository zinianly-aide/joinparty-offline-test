JoinParty offline test bundle (2026-12-16)
original/ = vendor delivered public front-end snapshot, not modified.
mock/ = local test adapter, not vendor-supported official integration.
Requires Python 3.10+ already installed. Double click start_windows.bat
or run python3 server.py. Browse http://127.0.0.1:8080/original/ or /mock/.
Disconnect Internet but keep localhost available.
Mock uses 2000 synthetic employees; first Enter rolls, second calls POST /api/draw.
Default 10 winners per round, deterministic ascending IDs; no real lottery.
GET /api/pool; GET /api/winners; POST /api/draw {"roundId":"test1","count":3}.
Same round ID returns same winners. Results persist in mock-state.json.
Stop server then python server.py --reset to clear mock state.
Do not use with production data; actual vendor API contract is not yet known.
Original snapshot only includes resources explicitly referenced by index.html.
Mock error retry is same round within current page; refresh mid-request recovery not verified.
