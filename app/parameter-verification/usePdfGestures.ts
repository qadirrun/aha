"use client";
import { useEffect, useLayoutEffect, useRef, type RefObject, type Dispatch, type SetStateAction } from "react";

type Point = { x: number; y: number };
const clamp = (n: number) => Math.max(.5, Math.min(5, n));
const distance = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
const midpoint = (a: Point,b: Point) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function usePdfGestures(paneRef: RefObject<HTMLDivElement|null>, zoom: number, setZoom: Dispatch<SetStateAction<number>>, pan: boolean) {
  const current = useRef(zoom);
  const anchor = useRef<{x:number;y:number;client:Point}|null>(null);
  useLayoutEffect(()=>{
    current.current=zoom;
    const pane=paneRef.current, a=anchor.current;
    const page=pane?.querySelector<HTMLElement>(".pv-pdf");
    if(!pane||!page||!a)return;
    const rect=page.getBoundingClientRect();
    pane.scrollLeft+=rect.left+a.x*rect.width-a.client.x;
    pane.scrollTop+=rect.top+a.y*rect.height-a.client.y;
    anchor.current=null;
  },[zoom,paneRef]);
  useEffect(()=>{
    const pane=paneRef.current;if(!pane)return;
    const points=new Map<number,Point>();
    let pinch:{distance:number;zoom:number;x:number;y:number}|null=null;
    let tap:{time:number;p:Point}|null=null, start:Point|null=null, moved=false;
    const pageRect=()=>pane.querySelector<HTMLElement>(".pv-pdf")?.getBoundingClientRect();
    const zoomAt=(next:number,p:Point, fixed?:{x:number;y:number})=>{
      const rect=pageRect(); if(!rect?.width||!rect.height)return;
      const a=fixed||{x:(p.x-rect.left)/rect.width,y:(p.y-rect.top)/rect.height};
      const z=clamp(next);
      if(z===current.current){pane.scrollLeft+=rect.left+a.x*rect.width-p.x;pane.scrollTop+=rect.top+a.y*rect.height-p.y;return;}
      anchor.current={...a,client:p};current.current=z;setZoom(z);
    };
    const down=(e:PointerEvent)=>{
      if(!pan||e.pointerType==="mouse"&&e.button!==0||points.size>=2)return;
      if(e.target===pane && e.pointerType==="mouse")return;
      e.preventDefault(); pane.setPointerCapture(e.pointerId);
      const p={x:e.clientX,y:e.clientY};points.set(e.pointerId,p);
      if(points.size===1){start=p;moved=false;}
      if(points.size===2){const [a,b]=[...points.values()];const m=midpoint(a,b),r=pageRect();if(r?.width&&r.height)pinch={distance:Math.max(1,distance(a,b)),zoom:current.current,x:(m.x-r.left)/r.width,y:(m.y-r.top)/r.height};moved=true;tap=null;}
    };
    const move=(e:PointerEvent)=>{
      const old=points.get(e.pointerId);if(!old)return;e.preventDefault();
      const p={x:e.clientX,y:e.clientY};points.set(e.pointerId,p);
      if(start&&distance(start,p)>8)moved=true;
      if(points.size===2&&pinch){const [a,b]=[...points.values()];zoomAt(pinch.zoom*distance(a,b)/pinch.distance,midpoint(a,b),pinch);}
      else if(points.size===1){pane.scrollLeft+=old.x-p.x;pane.scrollTop+=old.y-p.y;}
    };
    const up=(e:PointerEvent)=>{
      const p=points.get(e.pointerId);if(!p)return;points.delete(e.pointerId);pinch=null;
      if(e.type==="pointerup"&&!points.size&&!moved&&e.pointerType!=="mouse"){
        const now=Date.now();if(tap&&now-tap.time<320&&distance(tap.p,p)<35){zoomAt(current.current>1.05?1:2,p);tap=null;}else tap={time:now,p};
      }
      if(pane.hasPointerCapture(e.pointerId))pane.releasePointerCapture(e.pointerId);
    };
    const wheel=(e:WheelEvent)=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();zoomAt(current.current*Math.exp(-e.deltaY*.002),{x:e.clientX,y:e.clientY});};
    pane.addEventListener("pointerdown",down);pane.addEventListener("pointermove",move);pane.addEventListener("pointerup",up);pane.addEventListener("pointercancel",up);pane.addEventListener("lostpointercapture",up);pane.addEventListener("wheel",wheel,{passive:false});
    return()=>{pane.removeEventListener("pointerdown",down);pane.removeEventListener("pointermove",move);pane.removeEventListener("pointerup",up);pane.removeEventListener("pointercancel",up);pane.removeEventListener("lostpointercapture",up);pane.removeEventListener("wheel",wheel);for(const id of points.keys())if(pane.hasPointerCapture(id))pane.releasePointerCapture(id);anchor.current=null;};
  },[paneRef,setZoom,pan]);
}
