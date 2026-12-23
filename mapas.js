(function(){
  console.log('MAPAS_JS_LOADED', new Date().toISOString());
  if (typeof DADOS === 'undefined') { console.error('DADOS indefinido'); return; }

  const st=document.createElement('style');
  st.textContent='.leaflet-control-legend{background:#fff;padding:16px 20px;border-radius:5px;box-shadow:0 2px 10px rgba(0,0,0,0.35);font-size:15px;line-height:1.6;min-width:280px}'
    +'.leaflet-control-legend .leg-title{font-weight:bold;margin-bottom:10px;color:#222;font-size:17px;border-bottom:2px solid #426660;padding-bottom:6px}'
    +'.leaflet-control-legend .leg-row{display:flex;align-items:center;gap:12px;margin:4px 0}'
    +'.leaflet-control-legend .leg-swatch{display:inline-block;width:28px;height:20px;border:1px solid #999;flex-shrink:0;border-radius:2px}'
    +'.leaflet-control-legend .leg-label{color:#222;font-size:15px}'
    +'.leaflet-control-legend .leg-max{margin-top:10px;padding-top:10px;border-top:2px solid #ddd;font-weight:bold}';
  document.head.appendChild(st);

  const VALS={};
  DADOS.forEach(d=>VALS[d.g]=d.v);
  const POSITIVOS=DADOS.map(d=>d.v).filter(v=>v>0).sort((a,b)=>a-b);
  const MAXVAL=POSITIVOS.length?POSITIVOS[POSITIVOS.length-1]:0;
  const POS_SEM_MAX=POSITIVOS.filter(v=>v<MAXVAL);
  
  // PALETA TURQUESA COMO PADRÃO (mantendo a opção de o DAX sobrescrever)
  const PALETA = window.PALETA || ['#ffffff','#d4f5f1','#a8ebe5','#7de1d9','#52d7cd','#33b8ad','#269a90','#1d7c73','#155e56','#426660'];

  const BREAKS=(function(){
    const n=POS_SEM_MAX.length;
    if(n>=8){
      const b=[];
      for(let i=1;i<=7;i++) b.push(POS_SEM_MAX[Math.floor(i*n/8)]);
      return b;
    }
    if(n===0) return null;
    const top=POS_SEM_MAX[n-1];
    const b=[];
    for(let i=1;i<=7;i++) b.push(Math.round(top*i/8));
    return b;
  })();

  console.log('DADOS:',DADOS.length,'| MAXVAL:',MAXVAL,'| BREAKS:',BREAKS);

  function cor(v){
    if(v==null||v===0) return PALETA[0];
    if(v===MAXVAL&&MAXVAL>0) return PALETA[9];
    if(BREAKS===null) return PALETA[8];
    for(let i=0;i<BREAKS.length;i++){
      if(v<=BREAKS[i]) return PALETA[i+1];
    }
    return PALETA[8];
  }

  function bboxOf(f){
    let mnx=1e9,mny=1e9,mxx=-1e9,mxy=-1e9;
    const walk=a=>{
      if(typeof a[0]==='number'){
        if(a[0]<mnx)mnx=a[0];
        if(a[1]<mny)mny=a[1];
        if(a[0]>mxx)mxx=a[0];
        if(a[1]>mxy)mxy=a[1];
      } else a.forEach(walk);
    };
    walk(f.geometry.coordinates);
    return L.latLngBounds([mny,mnx],[mxy,mxx]);
  }

  let bmInicial='Claro';
  try{const s=localStorage.getItem('causp_basemap');if(s)bmInicial=s;}catch(e){}
  if(typeof window.name==='string'&&window.name.indexOf('causp_bm=')===0){
    bmInicial=window.name.substring(9);
  }

  const map=L.map('map',{
      zoomControl:true,
      zoomSnap:0.25,           // Zoom em quartos (5, 5.25, 5.5, 5.75, 6...)
      zoomDelta:0.25,          // Botões +/- mudam 0.25 de cada vez
      wheelPxPerZoomLevel:180  // Scroll ainda mais suave e preciso
  }).setView([-14,-51],4);
  const basemaps={
    'Claro':L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri',maxZoom:19,maxNativeZoom:16}),
    'Escuro':L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri',maxZoom:19,maxNativeZoom:16}),
    'Satelite':L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri',maxZoom:19})
  };
  if(!basemaps[bmInicial]) bmInicial='Claro';
  basemaps[bmInicial].addTo(map);

  map.on('baselayerchange',function(e){
    try{localStorage.setItem('causp_basemap',e.name);}catch(err){}
    window.name='causp_bm='+e.name;
  });

  L.control.scale({position:'bottomright',imperial:false}).addTo(map);

  const Norte=L.Control.extend({
    options:{position:'bottomright'},
    onAdd:function(){
      const d=L.DomUtil.create('div','leaflet-control-north');
      d.innerHTML='<div class="arrow">&#9650;</div><div>N</div>';
      L.DomEvent.disableClickPropagation(d);
      return d;
    }
  });
  map.addControl(new Norte());

  const Legenda=L.Control.extend({
    options:{position:'bottomleft'},
    onAdd:function(){
      const d=L.DomUtil.create('div','leaflet-control-legend');
      const fmt=n=>Math.round(n).toLocaleString('pt-BR');
      const mNome=(typeof METRICA_NOME!=='undefined'&&METRICA_NOME)?METRICA_NOME:'Valor';
      let h='<div class="leg-title">'+mNome+'</div>';
      
      // Pega valores distintos ordenados
      const VALORES_DISTINTOS = [...new Set(POSITIVOS)].sort((a,b) => a-b);
      const numDistintos = VALORES_DISTINTOS.length;
      
      // Lógica proporcional: 9 categorias totais (cores 1-9)
      // Se numDistintos <= 9: todos únicos
      // Se numDistintos > 9: divide em únicos + faixas (cada faixa ~2 valores)
      const numCategorias = 9;
      let numUnicos, numFaixas;
      
      if(numDistintos <= numCategorias){
        numUnicos = numDistintos;
        numFaixas = 0;
      } else {
        numFaixas = numDistintos - numCategorias;
        numUnicos = numCategorias - numFaixas;
      }
      
      h+='<div class="leg-row"><span class="leg-swatch" style="background:'+PALETA[0]+'"></span><span class="leg-label">0</span></div>';
      
      // Valores únicos (primeiros N)
      for(let i=0; i<numUnicos; i++){
        h+='<div class="leg-row"><span class="leg-swatch" style="background:'+PALETA[i+1]+'"></span><span class="leg-label">'+fmt(VALORES_DISTINTOS[i])+'</span></div>';
      }
      
      // Faixas (se houver)
      if(numFaixas > 0){
        const valoresRestantes = VALORES_DISTINTOS.slice(numUnicos);
        const valoresPorFaixa = Math.ceil(valoresRestantes.length / numFaixas);
        
        for(let i=0; i<numFaixas; i++){
          const inicioIdx = i * valoresPorFaixa;
          const fimIdx = Math.min((i + 1) * valoresPorFaixa, valoresRestantes.length);
          
          if(inicioIdx >= valoresRestantes.length) break;
          
          const inicio = valoresRestantes[inicioIdx];
          const fim = valoresRestantes[fimIdx - 1];
          
          if(inicio === fim){
            h+='<div class="leg-row"><span class="leg-swatch" style="background:'+PALETA[numUnicos + i + 1]+'"></span><span class="leg-label">'+fmt(inicio)+'</span></div>';
          } else {
            h+='<div class="leg-row"><span class="leg-swatch" style="background:'+PALETA[numUnicos + i + 1]+'"></span><span class="leg-label">'+fmt(inicio)+' – '+fmt(fim)+'</span></div>';
          }
        }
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
      style:function(f){
        return{
            fillColor: cor(VALS[f.properties.geocodigo_municipio]),
            color: window.MUN_BORDER_COLOR || '#333333', // Cinza quase preto como padrão
            weight: window.MUN_BORDER_WEIGHT || 0.3,     // Borda bem fina
            fillOpacity: 0.85
        };
      }, // <--- A VÍRGULA QUE FALTAVA ESTÁ AQUI!
      onEachFeature:function(f,l){
        const p=f.properties;
        const v=VALS[p.geocodigo_municipio];
        const vFmt=(v==null)?'—':v.toLocaleString('pt-BR');
        const area=p.area_total_km2?(+p.area_total_km2).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km²':'—';
        const dens=p.densidade_2025?(+p.densidade_2025).toLocaleString('pt-BR',{maximumFractionDigits:1})+' hab/km²':'—';
        const mNome=(typeof METRICA_NOME!=='undefined'&&METRICA_NOME)?METRICA_NOME:'Valor';
        const tip='<div class="tip">'
          +'<b class="nome">'+(p.nome_municipio||'')+'</b>'
          +'<div class="row"><span class="k">Regional CAU</span><span>'+(p.regional_cau||'—')+'</span></div>'
          +'<div class="row"><span class="k">Área</span><span>'+area+'</span></div>'
          +'<div class="row"><span class="k">Densidade</span><span>'+dens+'</span></div>'
          +'<div class="metric">'+mNome+': '+vFmt+'</div>'
          +'</div>';
        l.bindTooltip(tip,{sticky:true,direction:'top',opacity:0.95});
      }
    });
    camadas['Municípios']=munLayer;
    munLayer.addTo(map);

    if(filtrados.length){
      let all=bboxOf(filtrados[0]);
      for(let i=1;i<filtrados.length;i++) all=all.extend(bboxOf(filtrados[i]));
      map.fitBounds(all,{padding:[20,20],maxZoom:10});
    }

    return Promise.all([
      fetch(URL_REG).then(r=>r.json()).then(g=>{
        const l=L.geoJSON(g,{style:{fill:false,color:'#222',weight:2,opacity:0.8}});
        camadas['Limites Regionais CAU']=l;
        l.addTo(map);
      }),
      fetch(URL_UF).then(r=>r.json()).then(g=>{
        const l=L.geoJSON(g,{style:{fill:false,color:'#000',weight:1.5,opacity:0.7,dashArray:'4,3'}});
        camadas['Limites UF']=l;
        l.addTo(map);
      })
    ]).then(()=>{
      L.control.layers(basemaps,camadas,{collapsed:true,position:'topright'}).addTo(map);
    });
  });
})();
