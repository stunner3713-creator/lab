import { handleSegmentedKeydown } from './segmented-control';
import { DEFAULT_SHIP_STATE, normalizeShipState, setOverhaul, shipIdentityScores, shipStateFromQuery, shipStateToQuery, triggerReassembly, type ShipState } from './ship-of-theseus-state';
export interface ShipController { getState(): ShipState; subscribe(fn:(s:ShipState)=>void):()=>void; set(s:ShipState):void; destroy():void }
export function mountShipControls(root:HTMLElement):ShipController {
 let state=shipStateFromQuery(new URL(location.href).searchParams); const listeners=new Set<(s:ShipState)=>void>();
 const slider=root.querySelector<HTMLInputElement>('[data-parts]')!; const mode=root.querySelector<HTMLElement>('[data-ship-mode-group]')!;
 const update=()=>{ const scores=shipIdentityScores(state); slider.value=String(state.replaced); root.querySelector('[data-parts-output]')!.textContent=`${state.replaced} / 40`; root.querySelector('[data-continuity]')!.textContent=String(scores.continuity); root.querySelector('[data-material]')!.textContent=String(scores.materialOrigin); root.querySelector('[data-ship-status]')!.textContent=state.reassembly?'Reassembly paradox: Ship B now contains all 40 original components. Identity remains criterion dependent.':`Ship A: ${scores.originalParts} original components · Ship B: ${state.replaced===40?'ready for reassembly':'awaiting reassembly'}`;
  const reassembleButton = root.querySelector<HTMLButtonElement>('[data-reassemble]'); if (reassembleButton) reassembleButton.disabled = state.replaced !== 40;
  mode.querySelectorAll<HTMLButtonElement>('[role=radio]').forEach(b=>{const on=b.dataset.value===state.mode;b.setAttribute('aria-checked',String(on));b.tabIndex=on?0:-1}); const q=shipStateToQuery(state); const url=new URL(location.href);url.search=q.toString();history.replaceState(null,'',url);listeners.forEach(f=>f(state)); };
 const set=(s:ShipState)=>{state=normalizeShipState(s);update()};
 slider.addEventListener('input',()=>set(setOverhaul(state,Number(slider.value))));
 mode.addEventListener('click',e=>{const b=(e.target as HTMLElement).closest<HTMLButtonElement>('[role=radio]');if(b?.dataset.value)set({...state,mode:b.dataset.value==='step'?'step':'gradual'})});
 mode.addEventListener('keydown',e=>handleSegmentedKeydown(e,Array.from(mode.querySelectorAll<HTMLButtonElement>('[role=radio]')),b=>{if(b.dataset.value)set({...state,mode:b.dataset.value==='step'?'step':'gradual'})}));
 root.querySelector('[data-reassemble]')!.addEventListener('click',()=>set(triggerReassembly(state)));
 root.querySelector('[data-reset]')!.addEventListener('click',()=>set(DEFAULT_SHIP_STATE));
 update(); return {getState:()=>state,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},set,destroy(){listeners.clear()}};
}
