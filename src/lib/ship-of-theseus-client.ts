import { COMPONENT_COUNT, DEFAULT_SHIP_STATE, normalizeShipState, replacePart, setOverhaul, shipStateFromQuery, shipStateToQuery, type ShipState } from './ship-of-theseus-state';
export interface ShipController { getState(): ShipState; subscribe(fn:(s:ShipState)=>void):()=>void; set(s:ShipState):void; destroy():void }
export function mountShipControls(root:HTMLElement):ShipController {
 let state=shipStateFromQuery(new URL(location.href).searchParams);
 const listeners=new Set<(s:ShipState)=>void>();
 const slider=root.querySelector<HTMLInputElement>('[data-parts]')!;
 const stepButton=root.querySelector<HTMLButtonElement>('[data-step]')!;
 const update=()=>{
  const percent=Math.round(state.replaced/COMPONENT_COUNT*100);
  const regime=percent===0?'original':percent===100?'complete':'overhaul';
  slider.value=String(percent);
  root.querySelector('[data-parts-output]')!.textContent=`${percent}%`;
  root.querySelector('[data-material-a]')!.textContent=`${100-percent}%`;
  root.querySelector('[data-material-b]')!.textContent=`${percent}%`;
  const banner=root.querySelector<HTMLElement>('[data-banner]');
  banner?.setAttribute('data-regime', regime);
  root.querySelector('[data-ship-banner-tag]')!.textContent=percent===0?'[0% OVERHAUL]':percent===100?'[FULL OVERHAUL]':`[${percent}% OVERHAUL]`;
  root.querySelector('[data-ship-banner-text]')!.textContent=percent===100
   ? 'Ship A keeps continuous service · Ship B holds all 20 original parts'
   : percent===0
    ? 'Ship A keeps all original matter · Ship B is an empty ghost frame'
    : `Ship A keeps ${100-percent}% original matter · Ship B holds ${percent}%`;
  const hwLed=root.querySelector<HTMLElement>('[data-hw-led]');
  if(hwLed) hwLed.dataset.state=regime==='original'?'original':regime==='complete'?'complete':'overhaul';
  const hwParts=root.querySelector<HTMLElement>('[data-hw-parts]');
  if(hwParts) hwParts.textContent=`PARTS ${state.replaced}/${COMPONENT_COUNT}`;
  const hwA=root.querySelector<HTMLElement>('[data-hw-material-a]');
  if(hwA) hwA.textContent=`MATTER A ${100-percent}%`;
  const hwB=root.querySelector<HTMLElement>('[data-hw-material-b]');
  if(hwB) hwB.textContent=`MATTER B ${percent}%`;
  root.querySelector('[data-ship-status]')!.textContent=percent===100
   ? 'Both ships now exist: A preserves continuous service; B contains all 20 original blueprint parts.'
   : percent===0
    ? 'At 0%: Ship A holds the original matter; Ship B is an empty ghost frame.'
    : `${percent}% replaced: ${state.replaced} original ${state.replaced === 1 ? 'component has' : 'components have'} migrated into Ship B’s matching slots.`;
  stepButton.disabled=state.replaced===COMPONENT_COUNT;
  const query=shipStateToQuery(state), url=new URL(location.href);url.search=query.toString();history.replaceState(null,'',url);
  listeners.forEach(fn=>fn(state));
 };
 const set=(next:ShipState)=>{state=normalizeShipState(next);update()};
 slider.addEventListener('input',()=>set(setOverhaul(state,Number(slider.value))));
 stepButton.addEventListener('click',()=>{
  const next=Array.from({length:COMPONENT_COUNT},(_,index)=>index).find(index=>!state.replacedParts.includes(index));
  if(next!==undefined)set(replacePart({...state,mode:'step'},next));
 });
 root.querySelector('[data-reset]')!.addEventListener('click',()=>set(DEFAULT_SHIP_STATE));
 update();
 return {getState:()=>state,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},set,destroy(){listeners.clear()}};
}
