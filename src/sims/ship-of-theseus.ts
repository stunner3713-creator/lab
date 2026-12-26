import type { ShipController } from '../lib/ship-of-theseus-client';
import { COMPONENT_COUNT, replacePart } from '../lib/ship-of-theseus-state';
export function mountShipStage(canvas:HTMLCanvasElement, controller:ShipController){
 const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('Canvas 2D context unavailable');
 const style=getComputedStyle(canvas), bg=style.getPropertyValue('--color-viewport').trim(), text=style.getPropertyValue('--color-text-secondary').trim(), border=style.getPropertyValue('--color-border-strong').trim(), old=style.getPropertyValue('--color-ship-original').trim(), newer=style.getPropertyValue('--color-ship-replacement').trim();
 let width=0,height=0,raf=0; const dpr=()=>Math.min(devicePixelRatio||1,2);
 const draw=()=>{ const box=canvas.getBoundingClientRect(); if(box.width===0||box.height===0)return; const ratio=dpr(); if(width!==box.width||height!==box.height){width=box.width;height=box.height;canvas.width=Math.floor(width*ratio);canvas.height=Math.floor(height*ratio)} ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);ctx.lineWidth=1;
  const narrow=width<560, left=narrow?width*.07:width*.08, right=narrow?width*.93:width*.92, top=narrow?height*.16:height*.2, shipW=right-left, scale=Math.min(shipW/460,1.3);
  const state=controller.getState();ctx.font=`${Math.max(10,11*scale)}px ui-monospace, monospace`;ctx.fillStyle=text;ctx.fillText('A · ACTIVE HULL / 40 COMPONENTS',left,top-12);
  // Trireme side profile: keel, hull rails, mast, rudder, oars.
  const hullY=top+62*scale;ctx.strokeStyle=border;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(left,hullY);ctx.lineTo(right,hullY);ctx.lineTo(right-20*scale,hullY+48*scale);ctx.quadraticCurveTo((left+right)/2,hullY+76*scale,left+18*scale,hullY+48*scale);ctx.closePath();ctx.stroke();
  ctx.beginPath();ctx.moveTo(left+25*scale,hullY+51*scale);ctx.lineTo(right-22*scale,hullY+51*scale);ctx.stroke();ctx.beginPath();ctx.moveTo((left+right)/2,hullY);ctx.lineTo((left+right)/2,hullY-95*scale);ctx.lineTo((left+right)/2+50*scale,hullY-15*scale);ctx.closePath();ctx.stroke();
  ctx.beginPath();ctx.moveTo(right-18*scale,hullY+35*scale);ctx.lineTo(right+4*scale,hullY+64*scale);ctx.moveTo(left+14*scale,hullY+49*scale);ctx.lineTo(left+2*scale,hullY+58*scale);ctx.stroke();
  const parts=COMPONENT_COUNT; const span=shipW-50*scale; for(let i=0;i<parts;i++){ const x=left+25*scale+(i+.5)*span/parts; const y=hullY+8*scale+Math.sin((i/parts)*Math.PI)*32*scale; const replaced=state.replacedParts.includes(i);ctx.strokeStyle=replaced?newer:old;ctx.lineWidth=Math.max(2,3*scale);ctx.beginPath();ctx.moveTo(x-3*scale,y);ctx.lineTo(x+3*scale,y+7*scale);ctx.stroke(); }
  // Secondary yard contains only discarded originals, rebuilt into a schematic hull.
  const bayY=narrow?height*.68:height*.65;ctx.strokeStyle=border;ctx.setLineDash([4,4]);ctx.strokeRect(left,bayY,shipW,height-bayY-20);ctx.setLineDash([]);ctx.fillStyle=text;ctx.fillText(`B · REASSEMBLY YARD / ${state.replaced} ORIGINALS`,left+8,bayY+17);
  const by=bayY+(height-bayY)*.58;ctx.beginPath();ctx.moveTo(left+24,by);ctx.lineTo(right-24,by);ctx.lineTo(right-38,by+20);ctx.quadraticCurveTo((left+right)/2,by+34,left+38,by+20);ctx.closePath();ctx.strokeStyle=border;ctx.stroke();for(const i of state.replacedParts){const x=left+38+(i+.5)*(shipW-76)/Math.max(1,COMPONENT_COUNT);ctx.strokeStyle=old;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,by+4);ctx.lineTo(x,by+16);ctx.stroke()}
  ctx.fillStyle=text;ctx.font='10px ui-monospace, monospace';ctx.fillText('KEEL',left,hullY+83*scale);ctx.fillText('MAST',left+shipW*.49,hullY-101*scale);ctx.fillText('OARS · HULL PLANKS · RUDDER',left+shipW*.52,hullY+84*scale);
 };
 const resize=new ResizeObserver(()=>draw());resize.observe(canvas);const unsub=controller.subscribe(draw);const click=(e:MouseEvent)=>{if(controller.getState().mode!=='step')return;const r=canvas.getBoundingClientRect(), left=r.width<560?r.width*.07:r.width*.08, shipW=r.width*(r.width<560?.86:.84), index=Math.floor(((e.clientX-r.left-left-25)/Math.max(1,shipW-50))*COMPONENT_COUNT);controller.set(replacePart(controller.getState(),Math.max(0,Math.min(COMPONENT_COUNT-1,index))))};canvas.addEventListener('click',click);draw();
 return {destroy(){cancelAnimationFrame(raf);resize.disconnect();unsub();canvas.removeEventListener('click',click)}};
}
