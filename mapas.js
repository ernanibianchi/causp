(function(){
  const st=document.createElement('style');
  st.textContent='.leaflet-control-legend{background:#fff;padding:8px 10px;border-radius:3px;box-shadow:0 1px 5px rgba(0,0,0,0.4);font-size:11px;line-height:1.4;min-width:150px}.leaflet-control-legend .leg-title{font-weight:bold;margin-bottom:5px;color:#222;font-size:12px}.leaflet-control-legend .leg-row{display:flex;align-items:center;gap:6px;margin:1px 0}.leaflet-control-legend .leg-swatch{display:inline-block;width:14px;height:10px;border:1px solid #999;flex-shrink:0}.leaflet-control-legend .leg-label{color:#222}';
  document.head.appendChild(st);
  
  const VALS={};
  DADOS.forEach(d=>VALS[d.g]=d.v);
  const POSITIVOS=DADOS.map(d=>d.v).filter(v=>v>0).sort((a,b)=>a-b);
  const PALETA=['#ffffff','#fff5eb','#fee6ce','#fdd0a2','#fdae6b','#fd8d3c','#e6550d','#a63603','#67000d'];
  const BREAKS=POSITIVOS.length>=9?(function(){const b=[];for(let i=1;i<9;i++)b.push(POSITIVOS[Math.floor(i*POSITIVOS.length/9)]);return b;})():[0,0,0,0,0,0,0,0];
  function cor(v){if(v==null||v===0)return PALETA[0];for(let i=0;i<BREAKS.length;i++){if(v<=BREAKS[i])return PALETA[i+1];}return PALETA[PALETA.length-1];}
  function bboxOf(f){let mnx=1e9,mny=1e9,mxx=-1e9,mxy=-1e9;const walk=a=>{if(typeof a[0]==='number'){if(a[0]<mnx)mnx=a[0];if(a[1]<mny)mny=a[1];if(a[0]>mxx)mxx=a[0];if(a[1]>mxy)mxy=a[1];}else a.forEach(walk);};walk(f.geometry.coordinates);return L.latLngBounds([mny,mnx],[mxy,mxx]);}
  
  const map=L.map('map',{zoomControl:true}).setView([-14,-51],4);
  const basemaps={
    'Claro':L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri',maxZoom:19,maxNativeZoom:16}),
    'Escuro':L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri',maxZoom:19,maxNativeZoom:16}),
    'Satelite':L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri',maxZoom:19})
  };
  basemaps['Claro'].addTo(map);
  L.control.scale({position:'bottomright',imperial:false}).addTo(map);
  
  const Norte=L.Control.extend({options:{position:'bottomright'},onAdd:function(){const d=L.DomUtil.create('div','leaflet-control-north');d.innerHTML='<div class="arrow">&#9650;</div><div>N</div>';L.DomEvent.disableClickPropagation(d);return d;}});
  map.addControl(new Norte());
  
  const Legenda=L.Control.extend({
    options:{position:'bottomleft'},
    onAdd:function(){
      const d=L.DomUtil.create('div','leaflet-control-legend');
      const fmt=n=>Math.round(n).toLocaleString('pt-BR');
      const mNome=(typeof METRICA_NOME!=='undefined'&&METRICA_NOME)?METRICA_NOME:'Valor';
      let h='<div class="leg-title">'+mNome+'</div>';
      h+='<div class="leg-row"><span class="leg-swatch" style="background:'+PALETA[0]+'"></span><span class="leg-label">0</span></div>';
      for(let i=0;i<8;i++){
        let label;
        if(i===0) label='1 – '+fmt(BREAKS[0]);
        else if(i===7) label='&gt; '+fmt(BREAKS[6]);
        else label=fmt(BREAKS[i-1])+' – '+fmt(BREAKS[i]);
        h+='<div class="leg-row"><span class="leg-swatch" style="background:'+PALETA[i+1]+'"></span><span class="leg-label">'+label+'</span></div>';
      }
      d.innerHTML=h;
      L.DomEvent.disableClickPropagation(d);
      return d;
    }
  });
  map.addControl(new Legenda());
  
  const camadas={};
  fetch(URL_MUN).then(r=>r.json()).then(geo=>{
    const filtrados=geo.features.filter(f=>VALS[f.properties.geocodigo_municipio]!==undefined);
    const munLayer=L.geoJSON({type:'FeatureCollection',features:filtrados},{
      style:function(f){return{fillColor:cor(VALS[f.properties.geocodigo_municipio]),color:'#ffffff',weight:0.4,fillOpacity:0.85};},
      onEachFeature:function(f,l){
        const p=f.properties;
        const v=VALS[p.geocodigo_municipio];
        const vFmt=(v==null)?'—':v.toLocaleString('pt-BR');
        const area=p.area_total_km2?(+p.area_total_km2).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km²':'—';
        const dens=p.densidade_2025?(+p.densidade_2025).toLocaleString('pt-BR',{maximumFractionDigits:1})+' hab/km²':'—';
        const mNome=(typeof METRICA_NOME!=='undefined'&&METRICA_NOME)?METRICA_NOME:'Valor';
        const tip='<div class="tip"><b class="nome">'+(p.nome_municipio||'')+'</b>'
          +'<div class="row"><span class="k">Regional CAU</span><span>'+(p.regional_cau||'—')+'</span></div>'
          +'<div class="row"><span class="k">Área</span><span>'+area+'</span></div>'
          +'<div class="row"><span class="k">Densidade</span><span>'+dens+'</span></div>'
          +'<div class="metric">'+mNome+': '+vFmt+'</div></div>';
        l.bindTooltip(tip,{sticky:true,direction:'top',opacity:0.95});
      }
    });
    camadas['Municipios']=munLayer;
    munLayer.addTo(map);
    if(filtrados.length){let all=bboxOf(filtrados[0]);for(let i=1;i<filtrados.length;i++)all=all.extend(bboxOf(filtrados[i]));map.fitBounds(all,{padding:[20,20]});}
    return Promise.all([
      fetch(URL_REG).then(r=>r.json()).then(g=>{const l=L.geoJSON(g,{style:{fill:false,color:'#222',weight:2,opacity:0.8}});camadas['Limites Regional CAU']=l;l.addTo(map);}),
      fetch(URL_UF).then(r=>r.json()).then(g=>{const l=L.geoJSON(g,{style:{fill:false,color:'#000',weight:1.5,opacity:0.7,dashArray:'4,3'}});camadas['Limites UF']=l;l.addTo(map);})
    ]).then(()=>{
      L.control.layers(basemaps,camadas,{collapsed:true,position:'topright'}).addTo(map);
    });
  });
})();
