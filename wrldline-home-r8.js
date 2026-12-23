/* WRLDLINE home: the desk controls panel. Three labelled columns for the feed
   filters and one actions strip, so the three selects read as a panel instead
   of a row of unlabelled dropdowns. Touches nothing else on the page. */
/* desk controls panel: three labelled columns + an actions strip */
(function(){
  var box=document.querySelector('.wl-feed-controls'); if(!box||box.dataset.built) return;
  var labels=[['countryFilter','الدولة'],['formatFilter','الصيغة'],['sortFilter','الترتيب']];
  var cols=document.createElement('div'); cols.className='wl-cols';
  labels.forEach(function(p){
    var sel=document.getElementById(p[0]); if(!sel) return;
    var cell=document.createElement('label'); cell.className='wl-ctl';
    var k=document.createElement('span'); k.className='wl-ctl-k'; k.textContent=p[1];
    cell.appendChild(k); cell.appendChild(sel); cols.appendChild(cell);
  });
  var acts=document.createElement('div'); acts.className='wl-acts';
  var f=document.getElementById('followFeedButton'), r=document.getElementById('feedRefreshButton');
  if(f) acts.appendChild(f); if(r) acts.appendChild(r);
  box.innerHTML=''; box.appendChild(cols); box.appendChild(acts); box.dataset.built='1';
})();
