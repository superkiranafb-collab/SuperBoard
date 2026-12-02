"use client";
import { useState, useRef } from "react";
import { Upload, X, ImagePlus, Loader2 } from "lucide-react";
import type { ImageScope } from "@/lib/media";
export default function ImageField({scope, name="imageUrl", initialValue, label="Photo / logo", initialPreviewUrl}:{scope:ImageScope;name?:string;initialValue?:string|null;label?:string;initialPreviewUrl?:string|null}) {
  const [value,setValue]=useState(initialValue || "");
  const [preview,setPreview]=useState(initialPreviewUrl || (initialValue?.startsWith("/") || initialValue?.startsWith("https:") ? initialValue : ""));
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");const input=useRef<HTMLInputElement>(null);
  async function upload(file:File) {
    setError("");
    if(!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size>10*1024*1024){setError("Choose a PNG, JPEG or WebP image under 10 MB.");return;}
    setBusy(true);
    try {
      const bitmap=await createImageBitmap(file);const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement("canvas");canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext("2d")!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,"image/webp",.85));if(!blob)throw Error("Unable to process image");
      const fd=new FormData();fd.set("scope",scope);fd.set("file",blob,"image.webp");const response=await fetch("/api/images",{method:"POST",body:fd});const result=await response.json();if(!response.ok)throw Error(result.error||"Upload failed");setValue(result.url);setPreview(result.url);
    }catch(e){setError(e instanceof Error?e.message:"Upload failed");}finally{setBusy(false);if(input.current)input.current.value="";}
  }
  return <div className="space-y-2" onClick={e=>e.stopPropagation()}>
    <p className="text-xs font-bold text-ink-600">{label}</p><input type="hidden" name={name} value={value}/>
    <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl border border-dashed border-line bg-canvas/40">
      {preview ? <img src={preview} alt={`${label} preview`} className="w-20 h-20 rounded-xl object-contain bg-white border border-line"/> : <span className="w-20 h-20 rounded-xl bg-white border border-line flex items-center justify-center text-ink-300"><ImagePlus size={25}/></span>}
      <div className="space-y-2"><div className="flex gap-2"><button type="button" disabled={busy} onClick={()=>input.current?.click()} className="inline-flex gap-2 items-center rounded-lg px-3 py-2 bg-white border border-line text-xs font-semibold disabled:opacity-50">{busy?<Loader2 size={14} className="animate-spin"/>:<Upload size={14}/>} {busy?"Uploading…":value?"Change image":"Upload image"}</button>{value && <button type="button" disabled={busy} aria-label={`Remove ${label}`} onClick={()=>{setValue("");setPreview("");setError("");}} className="rounded-lg p-2 border border-line text-red-600"><X size={14}/></button>}</div><p className="text-[10px] text-ink-400">PNG, JPG or WebP · optimized automatically · save the form to apply</p></div>
      <input ref={input} type="file" aria-label={`Upload ${label}`} accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={e=>{if(e.target.files?.[0])void upload(e.target.files[0]);}}/>
    </div>{busy && <input aria-hidden="true" tabIndex={-1} required value="" onChange={()=>{}} className="sr-only" title="Wait for the image upload to finish"/>}{error&&<p role="alert" className="text-xs text-red-600">{error}</p>}
  </div>;
}
