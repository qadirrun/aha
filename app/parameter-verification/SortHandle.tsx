"use client";
import {useEffect,useRef,type PointerEvent as ReactPointerEvent} from "react";
type Props={id:string;name:string;disabled:boolean;canDrop:(source:string,target:string,after:boolean)=>boolean;onDrop:(source:string,target:string,after:boolean)=>void};
export default function SortHandle(props:Props){
  const latest=useRef(props);latest.current=props;
  const cleanup=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>cleanup.current?.(),[]);
  useEffect(()=>{if(props.disabled)cleanup.current?.();},[props.disabled]);
  function start(e:ReactPointerEvent<HTMLButtonElement>){
    if(props.disabled||e.button!==0||!e.isPrimary)return;
    e.preventDefault();e.stopPropagation();cleanup.current?.();
    const handle=e.currentTarget, pointer=e.pointerId;
    const source=handle.closest<HTMLElement>("tr[data-pv-sort-id]"), scroll=handle.closest<HTMLElement>(".pv-table-scroll");
    if(!source||!scroll)return;
    const origin={x:e.clientX,y:e.clientY};let x=origin.x,y=origin.y,started=false,frame=0;
    let target:HTMLElement|null=null,after=false;
    function clearTarget(){target?.classList.remove("pv-sort-before","pv-sort-after");target=null;}
    function locate(){
      clearTarget();
      const row=document.elementFromPoint(x,y)?.closest<HTMLElement>("tr[data-pv-sort-id]");
      if(!row||!scroll!.contains(row))return;
      const rect=row.getBoundingClientRect(), nextAfter=y>rect.top+rect.height/2;
      if(!latest.current.canDrop(props.id,row.dataset.pvSortId!,nextAfter))return;
      target=row;after=nextAfter;row.classList.add(after?"pv-sort-after":"pv-sort-before");
    }
    function tick(){
      if(started){const r=scroll!.getBoundingClientRect();if(x>=r.left&&x<=r.right){const speed=y<r.top+40?-Math.min(18,Math.max(0,(r.top+40-y)/2)):y>r.bottom-40?Math.min(18,Math.max(0,(y-r.bottom+40)/2)):0;if(speed)scroll!.scrollTop+=speed;}locate();}
      frame=requestAnimationFrame(tick);
    }
    function move(ev:PointerEvent){if(ev.pointerId!==pointer)return; x=ev.clientX;y=ev.clientY;if(!started&&Math.hypot(x-origin.x,y-origin.y)>=5){started=true;source!.classList.add("pv-sort-source");}if(started){ev.preventDefault();locate();}}
    function end(ev:PointerEvent){if(ev.pointerId!==pointer)return;x=ev.clientX;y=ev.clientY;if(started)locate();const dest=target?.dataset.pvSortId;const side=after;finish();if(dest&&!latest.current.disabled)latest.current.onDrop(props.id,dest,side);}
    function cancel(ev:PointerEvent){if(ev.pointerId===pointer)finish();}
    function key(ev:KeyboardEvent){if(ev.key==="Escape")finish();}
    function finish(){cancelAnimationFrame(frame);clearTarget();source!.classList.remove("pv-sort-source");handle.removeEventListener("pointermove",move);handle.removeEventListener("pointerup",end);handle.removeEventListener("pointercancel",cancel);handle.removeEventListener("lostpointercapture",cancel);window.removeEventListener("keydown",key);if(handle.hasPointerCapture(pointer))handle.releasePointerCapture(pointer);cleanup.current=null;}
    cleanup.current=finish;handle.addEventListener("pointermove",move);handle.addEventListener("pointerup",end);handle.addEventListener("pointercancel",cancel);handle.addEventListener("lostpointercapture",cancel);window.addEventListener("keydown",key);handle.setPointerCapture(pointer);frame=requestAnimationFrame(tick);
  }
  return <button type="button" className="pv-sort-handle" disabled={props.disabled} title="Drag to reorder; Alt+Up/Down to move" aria-label={`Reorder ${props.name||"parameter"}`} onPointerDown={start} onClick={e=>e.stopPropagation()} onKeyDown={e=>{
    if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();const row=e.currentTarget.closest('tr');const after=e.key==='ArrowDown';const other=(after?row?.nextElementSibling:row?.previousElementSibling) as HTMLElement|null;const id=other?.dataset.pvSortId;if(id&&props.canDrop(props.id,id,after))props.onDrop(props.id,id,after);
  }}>⠿</button>;
}
