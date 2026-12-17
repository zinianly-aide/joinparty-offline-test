from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json, threading, os, argparse
ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
DB=ROOT/'mock-state.json'
PEOPLE=[{'empNo':str(100001+i),'name':'Test Employee %04d'%(i+1),'dept':'TEST'} for i in range(2000)]
LOCK=threading.Lock()
def load():
    return json.loads(DB.read_text()) if DB.exists() else {'rounds':{}}
def save(data):
    t=DB.with_suffix('.tmp');t.write_text(json.dumps(data));t.replace(DB)
def pool(s):
    won={p['empNo'] for batch in s['rounds'].values() for p in batch}
    return [p for p in PEOPLE if p['empNo'] not in won]
class Handler(SimpleHTTPRequestHandler):
    def reply(self,data,code=200):
        b=json.dumps({'code':code,'data':data},ensure_ascii=False).encode()
        self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
    def do_GET(self):
        if self.path in ('/api/pool','/api/winners'):
            with LOCK:
                s=load();self.reply(pool(s) if self.path.endswith('pool') else s['rounds'])
        elif self.path=='/':
            self.send_response(302);self.send_header('Location','/mock/');self.end_headers()
        else: super().do_GET()
    def do_POST(self):
        if self.path!='/api/draw':return self.reply(None,404)
        try:
            n=int(self.headers.get('Content-Length','0'))
            if n>8192:raise ValueError()
            d=json.loads(self.rfile.read(n));rid=d['roundId'];count=int(d['count'])
            if not isinstance(rid,str) or not rid or len(rid)>128 or not 1<=count<=10:raise ValueError()
        except Exception:return self.reply(None,400)
        with LOCK:
            s=load()
            if rid not in s['rounds']:
                s['rounds'][rid]=pool(s)[:count];save(s)
            self.reply(s['rounds'][rid])
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--port',type=int,default=8080);a.add_argument('--reset',action='store_true');args=a.parse_args()
    if args.reset:
        DB.unlink(missing_ok=True);print('Mock state reset');raise SystemExit
    print(f'Original: http://127.0.0.1:{args.port}/original/\nMock: http://127.0.0.1:{args.port}/mock/',flush=True)
    ThreadingHTTPServer(('127.0.0.1',args.port),Handler).serve_forever()
