"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "pdfjs-dist/web/pdf_viewer.css";
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";

type Props = { url:string; page:number; width:number; onPages:(n:number)=>void; onSize:(s:[number,number]|null)=>void };
// Native browser import of a local static asset, not a Webpack module.
const loadPdfJs = () => import(/* webpackIgnore: true */ "/pdfjs/pdf.min.mjs" as string) as Promise<typeof import("pdfjs-dist")>;
export default function PdfCanvas({url,page,width,onPages,onSize}:Props) {
  const host=useRef<HTMLDivElement>(null);
  const [doc,setDoc]=useState<PDFDocumentProxy|null>(null);
  const [error,setError]=useState("");
  const [renderWidth,setRenderWidth]=useState(width);
  const [ratio,setRatio]=useState<number|null>(null);
  const liveWidth=useRef(width);
  const displayedWidth=useRef(0);
  useLayoutEffect(()=>{
    liveWidth.current=width;
    const wrapper=host.current?.firstElementChild as HTMLElement|undefined;
    if(wrapper&&displayedWidth.current)wrapper.style.transform=`scale(${width/displayedWidth.current})`;
  },[width]);
  useEffect(()=>{const timer=setTimeout(()=>setRenderWidth(width),150);return()=>clearTimeout(timer);},[width]);
  useLayoutEffect(()=>{host.current?.replaceChildren();displayedWidth.current=0;setRatio(null);onSize(null);},[url,page,onSize]);
  useEffect(()=>{
    let disposed=false; let task:PDFDocumentLoadingTask|undefined;
    setDoc(null); setError(""); onSize(null);
    (async()=>{
      const lib=await loadPdfJs(); if(disposed)return;
      lib.GlobalWorkerOptions.workerSrc="/pdfjs/pdf.worker.min.mjs";
      task=lib.getDocument({url, cMapUrl:"/pdfjs/cmaps/",cMapPacked:true,standardFontDataUrl:"/pdfjs/standard_fonts/",wasmUrl:"/pdfjs/wasm/"});
      const pdf=await task.promise; if(disposed)return;
      setDoc(pdf); onPages(pdf.numPages);
    })().catch(e=>{if(!disposed)setError(String(e));});
    return ()=>{disposed=true; if(task)void task.destroy().catch(()=>{});};
  },[url,onPages,onSize]);
  useEffect(()=>{
    if(!doc)return;
    let disposed=false; let render:RenderTask|undefined;
    let textLayer: InstanceType<typeof import("pdfjs-dist").TextLayer> | undefined;
    setError("");
    (async()=>{
      const p=await doc.getPage(page); if(disposed)return;
      const base=p.getViewport({scale:1}); const viewport=p.getViewport({scale:renderWidth/base.width});
      const canvas=document.createElement("canvas");
      const dpr=Math.min(window.devicePixelRatio||1,Math.sqrt(16000000/(viewport.width*viewport.height)),8192/Math.max(viewport.width,viewport.height));
      setRatio(base.width/base.height);
      canvas.width=Math.ceil(viewport.width*dpr); canvas.height=Math.ceil(viewport.height*dpr);
      canvas.style.width=`${viewport.width}px`; canvas.style.height=`${viewport.height}px`; canvas.style.display="block";
      render=p.render({canvas,viewport,transform:dpr===1?undefined:[dpr,0,0,dpr,0,0]});
      await render.promise; if(disposed)return;
      const wrapper=document.createElement("div");
      Object.assign(wrapper.style,{position:"relative",width:`${viewport.width}px`,height:`${viewport.height}px`,lineHeight:"1",userSelect:"text"});
      wrapper.append(canvas);
      displayedWidth.current=viewport.width;
      wrapper.style.transformOrigin="top left";
      wrapper.style.transform=`scale(${liveWidth.current/viewport.width})`;
      host.current?.replaceChildren(wrapper);
      onSize([p.view[2]-p.view[0],p.view[3]-p.view[1]]);
      // Text selection is independent of the canvas and OCR highlights.
      try {
        const lib=await loadPdfJs(); if(disposed)return;
        const layer=document.createElement("div");
        layer.className="textLayer";
        layer.style.setProperty("--scale-factor",String(viewport.scale));
        layer.style.setProperty("--total-scale-factor",String(viewport.scale));
        layer.style.zIndex="2";
        layer.style.userSelect="text";
        wrapper.append(layer);
        textLayer=new lib.TextLayer({textContentSource:p.streamTextContent(),container:layer,viewport});
        await textLayer.render();
      } catch(e) {
        if(!disposed)console.warn("PDF text layer unavailable:",e);
      }
    })().catch(e=>{if(!disposed)setError(String(e));});
    return ()=>{disposed=true; render?.cancel(); textLayer?.cancel();};
  },[doc,page,renderWidth,onSize]);
  return <><div ref={host} style={{width,aspectRatio:ratio??undefined,position:"relative",overflow:"hidden"}}/>{error?<div style={{padding:24,lineHeight:1.5}}>Cannot display PDF: {error}. Check public/datasheets and run npm install.</div>:!doc?<div style={{padding:24,lineHeight:1.5}}>Loading PDF…</div>:null}</>;
}
