const base='http://127.0.0.1:4178/';
document.getElementById('studio').onclick=()=>chrome.tabs.create({url:base});
document.getElementById('save').onclick=async()=>{
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const u=new URL(tab.url);
    if(!['http:','https:'].includes(u.protocol))throw Error('Open a web source page first.');
    const hash=new URLSearchParams({source:u.href,title:tab.title||u.hostname});
    await chrome.tabs.create({url:base+'#'+hash});
  }catch(e){document.getElementById('status').textContent=e.message;}
};
