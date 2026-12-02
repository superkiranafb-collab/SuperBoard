"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Search, Download, RefreshCw, MapPin, X, ArrowUpRight } from "lucide-react";
import { formatCurrency, formatCompactINR } from "@/lib/utils";
import type { SalesMapSnapshot } from "@/lib/sales-map-types";
const StreetMap = dynamic(() => import("./StreetSalesMap"), { ssr: false, loading: () => <div className="h-full flex items-center justify-center text-sm text-ink-400">Loading detailed map…</div> });
const palette = { customer: "#20aaa3", distributor: "#35804d", superStockist: "#d7a234" };
export default function LiveSalesWorldMap() {
  const [groupLevel, setGroupLevel] = useState("area");
  const [stateFilter, setStateFilter] = useState("all");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [villageFilter, setVillageFilter] = useState("all");
  const [data, setData] = useState<SalesMapSnapshot | null>(null);
  const [days, setDays] = useState(365);
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("all");
  const [kind, setKind] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let stopped = false, busy = false;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const r = await fetch(`/api/dashboard/sales-map?days=${days}`, { cache: "no-store", signal: controller.signal });
        if (!r.ok) throw Error();
        const next: SalesMapSnapshot = await r.json();
        if (!stopped) { setData(next); setError(false); }
        if (!stopped && next.geocoderConfigured && next.canGeocode && next.geocodingPending > 0) {
          // Only uncached saved addresses are looked up; never send typed search text.
          await fetch("/api/dashboard/geocode", { method: "POST", signal: controller.signal }).catch(() => {});
        }
      } catch { if (!stopped) setError(true); }
      finally { busy = false; }
    };
    void refresh(); const timer = setInterval(refresh, 15000);
    const focus = () => { void refresh(); };
    window.addEventListener("focus", focus); document.addEventListener("visibilitychange", focus);
    return () => { stopped = true; controller.abort(); clearInterval(timer); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", focus); };
  }, [days, revision]);
  const rows = useMemo(() => (data?.customers ?? []).filter(c => (area === "all" || c.area === area) && (kind === "all" || c.kind === kind) && (stateFilter === "all" || c.state === stateFilter) && (districtFilter === "all" || c.district === districtFilter) && (villageFilter === "all" || c.village === villageFilter) && `${c.name} ${c.city} ${c.area} ${c.address} ${c.village} ${c.district} ${c.state} ${c.postalCode}`.toLowerCase().includes(search.toLowerCase())), [data, area, kind, search, stateFilter, districtFilter, villageFilter]);
  const states = [...new Set(data?.customers.map(c => c.state).filter(Boolean))].sort();
  const districts = [...new Set(data?.customers.filter(c => stateFilter === "all" || c.state === stateFilter).map(c => c.district).filter(Boolean))].sort();
  const villages = [...new Set(data?.customers.filter(c => (stateFilter === "all" || c.state === stateFilter) && (districtFilter === "all" || c.district === districtFilter)).map(c => c.village).filter(Boolean))].sort();
  const areas = [...new Set(data?.customers.map(c => c.area))].sort();
  const selected = rows.find(c => c.id === selectedId);
  const revenue = rows.reduce((s,c) => s+c.revenue,0);
  const orders = rows.reduce((s,c) => s+c.orders,0);
  const monthly = (data?.months ?? []).map((_,i) => rows.reduce((s,c) => s+(c.trend[i] || 0),0));
  const maximum = Math.max(1, ...monthly);
  const regionName = (c: NonNullable<typeof data>["customers"][number]) => (groupLevel === "state" ? c.state : groupLevel === "district" ? c.district : groupLevel === "village" ? c.village : c.area) || "Unspecified";
  const ranked = [...new Set(rows.map(regionName))].map(name => { const r=rows.filter(c=>regionName(c)===name); return { name, revenue:r.reduce((s,c)=>s+c.revenue,0), customers:r.length, orders:r.reduce((s,c)=>s+c.orders,0) }; }).sort((a,b)=>b.revenue-a.revenue || b.customers-a.customers);
  function filterRegion(name: string) { if (name === "Unspecified") return; if(groupLevel === "state"){setStateFilter(name);setDistrictFilter("all");setVillageFilter("all");}else if(groupLevel === "district"){setDistrictFilter(name);setVillageFilter("all");}else if(groupLevel === "village")setVillageFilter(name);else setArea(name); }
  const exportCsv = () => {
    const csv = [["Customer","Address","Village","City","District","State","PIN","Area","Type","Revenue","Orders","Latitude","Longitude","Location status"], ...rows.map(c=>[c.name,c.address,c.village,c.city,c.district,c.state,c.postalCode,c.area,c.kind,c.revenue,c.orders,c.latitude ?? "",c.longitude ?? "",c.locationStatus])].map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"})); const a=document.createElement("a");a.href=url;a.download=`sales-map-${data?.days ?? days}days.csv`;a.click();URL.revokeObjectURL(url);
  };
  const choose = (id: string) => { setSelectedId(id); };
  const loading = !data || data.days !== days;
  return <section aria-label="Live world sales map" className="mb-5 overflow-hidden rounded-[24px] border border-white bg-[#f7f8f5] shadow-card text-[#233529]">
    <div className="flex flex-wrap gap-2 p-4 sm:px-6 border-b border-[#e7eae2]">
      <label className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 flex-1 min-w-[180px]"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search address, village, district, state…" aria-label="Search map customers" className="outline-none bg-transparent text-xs w-full"/></label>
      <select aria-label="Filter map area" value={area} onChange={e=>setArea(e.target.value)} className="bg-white rounded-xl p-2 text-xs"><option value="all">All Areas</option>{areas.map(a=><option key={a}>{a}</option>)}</select>
      <select aria-label="Filter map state" value={stateFilter} onChange={e=>{setStateFilter(e.target.value);setDistrictFilter("all");setVillageFilter("all");}} className="bg-white rounded-xl p-2 text-xs"><option value="all">All States</option>{states.map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Filter map district" value={districtFilter} onChange={e=>{setDistrictFilter(e.target.value);setVillageFilter("all");}} className="bg-white rounded-xl p-2 text-xs"><option value="all">All Districts</option>{districts.map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Filter map village" value={villageFilter} onChange={e=>setVillageFilter(e.target.value)} className="bg-white rounded-xl p-2 text-xs"><option value="all">All Villages / Localities</option>{villages.map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Filter customer type" value={kind} onChange={e=>setKind(e.target.value)} className="bg-white rounded-xl p-2 text-xs"><option value="all">All Customer Types</option><option value="customer">Customers</option><option value="distributor">Distributors</option><option value="superStockist">Super Stockists</option></select>
      <select aria-label="Map sales period" value={days} onChange={e=>setDays(Number(e.target.value))} className="bg-white rounded-xl p-2 text-xs"><option value={30}>Last 30 Days</option><option value={90}>Last 90 Days</option><option value={365}>Last 365 Days</option></select>
    </div>
    <div className="flex flex-wrap items-start gap-3 px-5 sm:px-6 pt-5">
      <div className="mr-auto"><p className="text-[9px] tracking-[0.22em] uppercase text-[#7b8d7c] mb-1">Sales intelligence / Global overview</p><h2 className="font-serif text-3xl sm:text-4xl tracking-tight">Street-Level Sales Map</h2><p className="text-xs text-[#7e877d] mt-1">Explore streets, villages, districts and states. Zoom to level 19 for local road detail.</p></div>
      <button type="button" onClick={()=>setRevision(v=>v+1)} aria-label="Refresh sales map" className="p-3 bg-white rounded-xl"><RefreshCw size={15}/></button>
      <button type="button" disabled={!data || loading} onClick={exportCsv} className="flex items-center gap-2 bg-[#25362b] text-white px-4 py-3 rounded-xl text-xs disabled:opacity-40">Export <Download size={14}/></button>
    </div>
    <div className="flex flex-wrap gap-3 px-6 pt-3 text-[10px] text-[#718171]" role="status"><span className={error?"text-amber-700":"text-emerald-700"}><span className={`inline-block w-1.5 h-1.5 mr-1 rounded-full ${error?"bg-amber-500":"bg-emerald-500 animate-pulse"}`}/>{error ? "Refresh failed · showing last available data" : loading ? "Loading live data…" : "Auto-refresh · every 15s"}</span>{data && <span>Updated {new Date(data.updatedAt).toLocaleTimeString("en-IN")}</span>}{loading && data && <span>Updating period; previous period remains visible.</span>}</div>
    {data && !data.geocoderConfigured && <p role="status" className="mx-5 mt-3 rounded-lg bg-amber-50 border border-amber-100 px-3 py-2 text-xs text-amber-800">Street map is ready. Automatic address matching requires a provider key in Settings → Map & automatic address lookup (or a private Nominatim server). Existing city pins are approximate, not shop addresses.</p>}
    {data?.geocoderConfigured && data.geocodingPending > 0 && <p className="px-6 pt-2 text-xs text-ink-500">{data.geocodingPending} saved addresses awaiting automatic lookup. Results appear on the next refresh.</p>}
    {data && data.customers.some(c=>["ambiguous","not_found","error"].includes(c.locationStatus)) && <p className="px-6 pt-2 text-xs text-amber-800">{data.customers.filter(c=>["ambiguous","not_found","error"].includes(c.locationStatus)).length} address matches need review or could not be located. Open a customer to check the saved address.</p>}
    <div className="relative mt-3 h-[420px] sm:h-[540px] overflow-hidden">
      {data ? <StreetMap rows={rows} selectedId={selectedId} onSelect={choose} tileUrl={data.tileUrl} tileAttribution={data.tileAttribution}/> : <div className="h-full flex items-center justify-center text-sm text-ink-400">{error ? "Map data could not load. Retrying…" : "Loading map…"}</div>}
      <div className="absolute bottom-7 right-3 z-[450] bg-white/90 rounded-lg px-2 py-1 text-[10px] text-ink-500">Teal: customer · Green: distributor · Gold: super stockist</div>
      {selected && <aside aria-label="Selected customer details" className="absolute z-[600] top-16 right-4 w-[240px] sm:w-[270px] bg-white/95 backdrop-blur rounded-2xl shadow-lg border border-white p-4"><button type="button" aria-label="Close customer details" onClick={()=>setSelectedId(null)} className="float-right ml-2 p-1 rounded-full bg-[#f3f6ef]"><X size={14}/></button><p className="text-[9px] uppercase tracking-widest text-[#87937d]">Customer insights</p><h3 className="font-semibold text-sm mt-2">{selected.name}</h3><p className="text-[11px] text-[#8b9586] mt-1 flex items-center gap-1"><MapPin size={11}/>{selected.city} · {selected.area}</p><div className="grid grid-cols-2 gap-3 py-4 mt-2 border-y border-[#edf0e8]"><div><p className="text-[10px] text-[#8b9586]">Period sales</p><p className="font-semibold text-xl mt-1">{formatCompactINR(selected.revenue)}</p></div><div><p className="text-[10px] text-[#8b9586]">Orders</p><p className="font-semibold text-xl mt-1">{selected.orders}</p></div></div><p className="mt-3 text-[11px]">{selected.kind==="superStockist"?"Super stockist":selected.kind==="distributor"?"Distributor":"Customer"} · {selected.orders?"Sales recorded":"No sales this period"}</p><p className="mt-2 text-[10px] text-[#919a8a]">{selected.address} {[selected.village, selected.district, selected.state, selected.postalCode].filter(Boolean).join(", ")}</p><p className="mt-2 text-[9px] text-[#919a8a]">{selected.locationLabel}</p><a href={`/customers/${selected.id}/edit`} className="block mt-2 text-xs underline text-emerald-700">Correct saved address</a></aside>}
      {!rows.length && data && <div className="absolute z-[500] inset-0 flex justify-center items-center pointer-events-none"><span className="bg-white/90 p-4 rounded-xl text-xs">No customers match these filters.</span></div>}
    </div>
    <div className="grid lg:grid-cols-[1.2fr_1fr_1.15fr] gap-3 p-4 pt-1">
      <div className="rounded-2xl bg-white p-4"><h3 className="text-sm font-semibold">Customer Distribution <ArrowUpRight size={14} className="float-right text-[#84947c]"/></h3><p className="text-[10px] text-[#8a9584] mt-5">Total customers monitored</p><p className="font-serif text-4xl mt-1">{data?rows.length:"—"}</p><div className="space-y-3 mt-5">{Object.entries(palette).map(([k,color])=>{const n=rows.filter(c=>c.kind===k).length;return <div key={k}><div className="flex justify-between text-[10px] mb-1"><span>{k==="superStockist"?"Super stockists":k==="distributor"?"Distributors":"Customers"}</span><span>{n} · {rows.length?Math.round(n/rows.length*100):0}%</span></div><div className="h-1.5 rounded-full bg-[#f0f3ed]"><div className="h-full rounded-full transition-all" style={{width:`${rows.length?n/rows.length*100:0}%`,background:color}}/></div></div>})}</div><p className="mt-4 text-[10px] text-[#899580]">{rows.filter(c=>c.latitude!==null).length} mapped · {rows.filter(c=>c.latitude===null).length} unknown/missing city. All sales remain included.</p></div>
      <div className="rounded-2xl bg-white p-4"><h3 className="text-sm font-semibold">Regional Sales <span className="float-right text-[10px] text-[#718c65]">{ranked.length} areas</span></h3><select aria-label="Group regional sales" value={groupLevel} onChange={e=>setGroupLevel(e.target.value)} className="mt-3 rounded-lg border border-line p-1.5 text-xs"><option value="area">By sales area</option><option value="state">By state</option><option value="district">By district</option><option value="village">By village / locality</option></select><div className="mt-3 text-[9px] uppercase text-[#97a18d] flex justify-between pb-2 border-b border-[#eff1ec]"><span>{groupLevel} / Customers</span><span>Sales</span></div><div className="max-h-[200px] overflow-auto">{ranked.map(r=><button key={r.name} type="button" onClick={()=>filterRegion(r.name)} className="w-full flex items-center justify-between gap-2 text-left py-3 border-b border-[#f0f3ed] hover:bg-[#f7f9f4]"><span className="text-xs">{r.name}<span className="block text-[9px] text-[#95a08d] mt-1">{r.customers} customers · {r.orders} orders</span></span><span className="font-semibold text-xs">{formatCompactINR(r.revenue)}</span></button>)}</div>{!ranked.length && <p className="text-xs text-[#899580] mt-5">No matching areas.</p>}</div>
      <div className="rounded-2xl bg-white p-4"><h3 className="text-sm font-semibold">Sales Trend <span className="float-right text-[10px] text-[#8d9985]">{data?.days ?? days} days</span></h3><div className="flex items-baseline gap-2 mt-4"><p className="font-serif text-3xl">{data?formatCompactINR(revenue):"—"}</p><p className="text-[10px] text-[#899580]">{orders} orders</p></div><svg viewBox="0 0 300 110" role="img" aria-label="Monthly sales trend" className="w-full mt-3"><path d="M8 15H292M8 50H292M8 85H292" stroke="#edf1e7" strokeDasharray="2 3" fill="none"/><path d={monthly.map((v,i)=>`${i===0?"M":"L"}${8+i*284/Math.max(1,monthly.length-1)},${85-v/maximum*65}`).join(" ")} fill="none" stroke="#4f8f66" strokeWidth="2"/>{monthly.map((v,i)=><circle key={i} cx={8+i*284/Math.max(1,monthly.length-1)} cy={85-v/maximum*65} r="2.5" fill="#4f8f66"><title>{data?.months[i]}: {formatCurrency(v)}</title></circle>)}<text x="8" y="105" fontSize="8" fill="#899580">{data?.months[0]}</text><text x="292" y="105" textAnchor="end" fontSize="8" fill="#899580">{data?.months.at(-1)}</text></svg><p className="text-[10px] text-[#899580] mt-2">{orders ? "Non-cancelled order revenue · monthly totals" : "No sales recorded for the selected period."}</p></div>
    </div>
    <details className="px-5 pb-4"><summary className="cursor-pointer text-xs font-semibold py-2">All filtered customers ({rows.length})</summary><div className="overflow-x-auto"><table className="w-full text-xs text-left min-w-[560px]"><thead className="text-[10px] text-[#899580]"><tr><th className="py-2">Customer</th><th>Area</th><th>Location</th><th className="text-right">Orders</th><th className="text-right">Sales</th></tr></thead><tbody>{rows.map(c=><tr key={c.id} className="border-t border-[#e8ede2]"><td className="py-3"><button type="button" onClick={()=>choose(c.id)} className="hover:underline text-left">{c.name}</button></td><td>{c.area}</td><td><span className="block">{c.latitude===null?"Not mapped":c.city}</span><span className="block text-[9px] text-ink-400">{[c.village,c.district,c.state].filter(Boolean).join(" · ") || "Region not recorded"} · {c.locationStatus}</span></td><td className="text-right">{c.orders}</td><td className="text-right">{formatCurrency(c.revenue)}</td></tr>)}</tbody></table></div></details>
    <p className="px-5 pb-4 text-[9px] text-[#9aa492]">OpenStreetMap road map · map labels depend on available mapping data. Automatic matches can be approximate; ambiguous results need address review. No GPS tracking is implied.</p>
  </section>;
}
