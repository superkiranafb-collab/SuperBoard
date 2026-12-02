"use client";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import type { SalesMapCustomer } from "@/lib/sales-map-types";
const colors={customer:"#0d9488",distributor:"#237c42",superStockist:"#ca8a04"};
export default function StreetSalesMap({rows,selectedId,onSelect,tileUrl,tileAttribution}:{rows:SalesMapCustomer[];selectedId:string|null;onSelect:(id:string)=>void;tileUrl:string;tileAttribution:string}) {
 const container=useRef<HTMLDivElement>(null);const map=useRef<L.Map|null>(null);const layers=useRef<L.LayerGroup|null>(null);const select=useRef(onSelect);select.current=onSelect;const latest=useRef(rows);latest.current=rows;const [tileError,setTileError]=useState(false);const [zoom,setZoom]=useState(4);
 useEffect(()=>{
  if(!container.current)return;
  const m=L.map(container.current,{center:[22.8,78.5],zoom:4,minZoom:2,maxZoom:19,scrollWheelZoom:false,zoomControl:true});map.current=m;
  const tile=L.tileLayer(tileUrl,{maxZoom:19,attribution:`<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${tileAttribution.replace(/[<>"']/g,"")}</a>`,referrerPolicy:"strict-origin-when-cross-origin"}).addTo(m);
  tile.on("tileerror",()=>setTileError(true));tile.on("tileload",()=>setTileError(false));
  layers.current=L.layerGroup().addTo(m);m.on("zoomend",()=>setZoom(m.getZoom()));
  const observer=new ResizeObserver(()=>m.invalidateSize());observer.observe(container.current);
  return()=>{observer.disconnect();m.remove();map.current=null;layers.current=null;};
 },[tileUrl,tileAttribution]);
 useEffect(()=>{
  const m=map.current,layer=layers.current;if(!m||!layer)return;layer.clearLayers();
  const groups=new Map<string,SalesMapCustomer[]>();
  rows.forEach(c=>{if(c.latitude===null||c.longitude===null)return;const px=m.project([c.latitude,c.longitude],zoom);const key=`${Math.floor(px.x/36)},${Math.floor(px.y/36)}`;const list=groups.get(key)||[];list.push(c);groups.set(key,list);});
  for(const group of groups.values()){
   const lat=group.reduce((s,c)=>s+c.latitude!,0)/group.length,lng=group.reduce((s,c)=>s+c.longitude!,0)/group.length;
   if(group.length>1){
    const icon=L.divIcon({className:"sales-map-cluster",html:`<span>${group.length}</span>`,iconSize:[36,36]});
    const marker=L.marker([lat,lng],{icon,keyboard:true,title:`${group.length} customers — click to expand`}).addTo(layer);
    marker.on("click",()=>{
      const bounds=L.latLngBounds(group.map(c=>[c.latitude!,c.longitude!] as [number,number]));
      if(m.getZoom()<17 && (bounds.getNorthEast().distanceTo(bounds.getSouthWest())>15)){m.fitBounds(bounds,{padding:[60,60],maxZoom:17});return;}
      const list=document.createElement("div");list.className="space-y-2";group.forEach(c=>{const button=document.createElement("button");button.textContent=c.name;button.className="block text-left text-xs underline py-1";button.onclick=()=>select.current(c.id);list.appendChild(button);});marker.bindPopup(list).openPopup();
    });
   }else{
    const c=group[0];const marker=L.circleMarker([lat,lng],{radius:c.id===selectedId?11:8,color:"white",weight:2,fillColor:colors[c.kind],fillOpacity:.92}).addTo(layer);
    const text=document.createElement("span");text.textContent=`${c.name} · ${c.locationStatus==="city_approximate"?"approximate city location":c.locationStatus}`;marker.bindTooltip(text);marker.on("click",()=>select.current(c.id));
    // Keyboard-accessible customer selection also exists in the complete list.
   }
  }
 },[rows,zoom,selectedId,tileUrl,tileAttribution]);
 useEffect(()=>{const c=latest.current.find(c=>c.id===selectedId);if(c?.latitude!=null && c.longitude!=null)map.current?.flyTo([c.latitude,c.longitude],Math.min(c.locationZoom,c.locationStatus==="ambiguous"?13:19),{duration:.7});},[selectedId]);
 function fit(){const points=latest.current.filter(c=>c.latitude!==null&&c.longitude!==null).map(c=>[c.latitude!,c.longitude!] as [number,number]);if(points.length)map.current?.fitBounds(L.latLngBounds(points),{padding:[55,55],maxZoom:12});else map.current?.setView([22.8,78.5],4);}
 return <div className="relative h-full w-full isolate"><div ref={container} className="h-full w-full z-0" aria-label="OpenStreetMap street-level sales map"/>
  <div className="absolute top-3 right-3 z-[500] flex gap-1"><button type="button" onClick={fit} className="bg-white border border-line shadow rounded-lg px-3 py-2 text-xs font-semibold">Fit customers</button><button type="button" onClick={()=>{const m=map.current;if(m)m.scrollWheelZoom.enabled()?m.scrollWheelZoom.disable():m.scrollWheelZoom.enable();}} className="bg-white border border-line shadow rounded-lg px-3 py-2 text-xs">Toggle wheel zoom</button></div>
  <span className="absolute bottom-7 left-3 z-[400] bg-white/90 px-2 py-1 rounded text-[10px] text-ink-500 pointer-events-none">Zoom {zoom} / 19 · drag, pinch or use + / −</span>
  {tileError&&<div role="status" className="absolute bottom-14 left-3 right-3 z-[500] bg-amber-50 text-amber-800 border border-amber-200 rounded-lg px-3 py-2 text-xs">Some map tiles could not load. Check the connection or tile-provider configuration. Customer data is still available below.</div>}
 </div>;
}
