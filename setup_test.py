from pathlib import Path
import urllib.request, re, shutil, concurrent.futures
ROOT=Path(__file__).resolve().parent
BASE='https://m.joinparty.cn/'
original=ROOT/'original'
mock=ROOT/'mock'
def download():
    original.mkdir(exist_ok=True)
    html=urllib.request.urlopen(BASE,timeout=20).read()
    (original/'index.html').write_bytes(html)
    files=['css/style.css']+re.findall(r"\['([^']+\.js)',\s*(?:true|false)\]",html.decode())
    def get(f):
        dest=original/f
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(urllib.request.urlopen(BASE+f,timeout=30).read())
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(get,files))
    print('Downloaded',len(files)+1,'files')
def patch():
    if (original/'api-config.js').is_file() and (original/'js/backend.js').is_file():
        print('Native API version detected; preserving the legacy mock snapshot.')
        return
    shutil.copytree(original,mock,dirs_exist_ok=True)
    def replace(path,old,new):
        p=mock/path
        s=p.read_text(encoding='utf-8')
        if old not in s: raise RuntimeError('Vendor source changed: '+str(path))
        p.write_text(s.replace(old,new,1),encoding='utf-8')
    replace('index.html',"['js/show.js', true],","['js/mock-adapter.js', true],\n          ['js/show.js', true],")
    (mock/'js/mock-adapter.js').write_text("""
(function(){
  let pending=null;
  const normalize=p=>({...p,key:'emp-'+p.empNo,seed:Number(p.empNo)*7919,
    avatar:SL.DEMO_AVATARS?.[Number(p.empNo)%Math.max(1,SL.DEMO_AVATARS.length)]});
  async function request(path,options){
    const r=await fetch('/api/'+path,options);
    if(!r.ok) throw Error('HTTP '+r.status);
    const j=await r.json();
    if(j.code!==200) throw Error(j.message||'API error');
    return j.data;
  }
  SL.mockSync=async()=>{SL.people.value=(await request('pool')).map(normalize);};
  SL.mockDraw=async(count)=>{
    pending ||= crypto.randomUUID ? crypto.randomUUID() : String(Date.now())+'-'+Math.random();
    const list=await request('draw',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({count,roundId:pending})});
    pending=null;
    return list.map(normalize);
  };
})();
""",encoding='utf-8')
    replace('js/app.js','    people.value = createDemoPeople(settings.demoPeople);\n    render();','    usingDemo.value = false;\n    try { await SL.mockSync(); } catch(e) { alert("Mock API unavailable: "+e.message); return; }\n    render();')
    replace('js/show.js','    const stop = () => {\n      cancelRollWait();\n      const list = pickWinners(\n        Math.min(10, Math.max(1, settings.winnerCount)),\n        settings.allowRepeat,\n      );','''    const stop = async () => {
      cancelRollWait();
      state.value = 'stopping';
      let list;
      try {
        list = await SL.mockDraw(Math.min(10, Math.max(1, settings.winnerCount)));
      } catch(e) {
        state.value = 'rolling';
        alert('Mock API failed; retry the same round: '+e.message);
        return;
      }''')
    replace('js/show.js',"      state.value = 'done';\n      engine()?.setEnergy(1);","      state.value = 'done';\n      engine()?.setEnergy(1);\n      SL.mockSync().catch(e=>alert('Pool sync failed: '+e.message));")
    replace('js/show.js','    const abort = () => {\n      clearTimeout(timer);','    const abort = () => {\n      if (state.value === "stopping" || state.value === "reveal") return;\n      clearTimeout(timer);')
    print('Mock adapter prepared')
if __name__=='__main__':
    if not (original/'index.html').exists(): download()
    patch()
