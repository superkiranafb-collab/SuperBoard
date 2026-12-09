'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
export default function GoldenGrainRefresh(){const router=useRouter();const [time,setTime]=useState('');useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible'){router.refresh();setTime(new Date().toLocaleTimeString('en-IN'));}};const id=setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{clearInterval(id);window.removeEventListener('focus',refresh);};},[router]);return <button type="button" onClick={()=>{router.refresh();setTime(new Date().toLocaleTimeString('en-IN'));}} className="rounded-xl border bg-white px-4 py-2 text-sm">Refresh records{time?' · '+time:''}</button>}
