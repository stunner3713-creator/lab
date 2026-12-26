import { DEFAULT_SHIP_STATE, normalizeShipState, replacePart, setOverhaul, shipStateFromQuery, shipStateToQuery, type ShipState } from './ship-of-theseus-state';
export interface ShipController { getState(): ShipState; subscribe(fn:(s:ShipState)=>void):()=>void; set(s:ShipState):void; destroy():void }
export function mountShipControls(root:HTMLElement):ShipController {
 let state=shipStateFromQuery(new URL(location.href).searchParams);
 const listeners=new Set<(s:ShipState)=>void>();
 const slider=root.querySelector<HTMLInputElement>('[data-parts]')!;
 const stepButton=root.querySelector<HTMLButtonElement>('[data-step]')!;
 const update=()=>{
  const percent=Math.round(state.replaced/30*100);
  slider.value=String(percent);
  root.querySelector('[data-parts-output]')!.textContent=`${percent}%`;
  root.querySelector('[data-continuity]')!.textContent='100%';
  root.querySelector('[data-material-a]')!.textContent=`${100-percent}%`;
  root.querySelector('[data-continuity-b]')!.textContent='0%';
  root.querySelector('[data-material-b]')!.textContent=`${percent}%`;
  root.querySelector('[data-ship-status]')!.textContent=percent===100
   ? 'Both ships now exist: A preserves continuous service; B contains all 30 original components.'
   : percent===0
    ? 'At 0%: Ship A holds the original matter; Ship B is an empty ghost frame.'
    : `${percent}% replaced: ${state.replaced} original components have migrated into Ship B’s matching slots.`;
  stepButton.disabled=state.replaced===30;
  const query=shipStateToQuery(state), url=new URL(location.href);url.search=query.toString();history.replaceState(null,'',url);
  listeners.forEach(fn=>fn(state));
 };
 const set=(next:ShipState)=>{state=normalizeShipState(next);update()};
 slider.addEventListener('input',()=>set(setOverhaul(state,Number(slider.value))));
 stepButton.addEventListener('click',()=>{
  const next=Array.from({length:30},(_,index)=>index).find(index=>!state.replacedParts.includes(index));
  if(next!==undefined)set(replacePart({...state,mode:'step'},next));
 });
 root.querySelector('[data-reset]')!.addEventListener('click',()=>set(DEFAULT_SHIP_STATE));
 update();
 return {getState:()=>state,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},set,destroy(){listeners.clear()}};
}
