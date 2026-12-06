'use client';
import dynamic from 'next/dynamic';
const Viewer = dynamic(()=>import('./Viewer'),{ssr:false,loading:()=> <p>Loading verification workspace…</p>});
export default function Page(){return <Viewer/>}
