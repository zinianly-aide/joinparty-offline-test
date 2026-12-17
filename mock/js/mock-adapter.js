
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
