import { blochVector, measureSpin, precessSpin, spinProbabilities, type SpinAxis, type SpinState } from '../physics/quantum-spin';
import { handleSegmentedKeydown } from './segmented-control';
import { parseQuantumSpinState, serializeQuantumSpinState } from './quantum-spin-state';

const rad = Math.PI / 180;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function mountQuantumSpin(root: HTMLElement, canvas: HTMLCanvasElement) {
  let baseState: SpinState = { theta: Math.PI / 2, phi: Math.PI / 2 };
  let state: SpinState = { ...baseState };
  let elapsedNs = 0;
  const fieldTesla = 1e-3;
  let axis: SpinAxis = 'z';
  let hits = 0;
  let upHits = 0;
  let sequence = 'Single analyzer mode · current axis Z';
  let visible = false;
  let frame = 0;
  const context = canvas.getContext('2d')!;
  const q = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector);
  const thetaInput = q<HTMLInputElement>('[data-angle="theta"]')!;
  const phiInput = q<HTMLInputElement>('[data-angle="phi"]')!;
  const timeInput = q<HTMLInputElement>('[data-precession-time]')!;
  let destroyed = false;

  function scheduleDraw() {
    if (visible && !frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
  }
  function draw() {
    if (destroyed || !canvas.isConnected) return;
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, box.width); const h = Math.max(1, box.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-viewport').trim(); context.fillRect(0, 0, w, h);
    const split = w * .53;
    const left = split / 2; const top = h / 2;
    const radius = Math.max(25, Math.min(split * .32, h * .39));
    const tokens = getComputedStyle(document.documentElement);
    const text = tokens.getPropertyValue('--color-text').trim();
    const muted = tokens.getPropertyValue('--color-text-secondary').trim();
    const accent = tokens.getPropertyValue('--color-accent').trim();
    const border = tokens.getPropertyValue('--color-border-strong').trim();
    context.strokeStyle = border; context.lineWidth = 1;
    context.beginPath(); context.arc(left, top, radius, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.ellipse(left, top, radius, radius * .32, 0, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.moveTo(left - radius, top); context.lineTo(left + radius, top); context.moveTo(left, top-radius); context.lineTo(left, top+radius); context.stroke();
    const v = blochVector(state); const px = left + radius * .86 * v.x; const py = top - radius * .86 * v.z;
    context.strokeStyle = accent; context.lineWidth = 3; context.beginPath(); context.moveTo(left, top); context.lineTo(px, py); context.stroke();
    context.fillStyle = accent; context.beginPath(); context.arc(px, py, 5, 0, Math.PI * 2); context.fill();
    context.fillStyle = text; context.font = '12px ui-monospace, monospace'; context.fillText('BLOCH STATE', 14, 22); context.fillText('|ψ⟩', px + 8, py - 7);
    const rightX = split + (w-split)/2; const cy = h/2; const cr = Math.max(14, Math.min((w-split)*.15, h*.22));
    context.fillStyle = muted; context.font = '11px ui-monospace, monospace'; context.textAlign='center'; context.fillText('SCHEMATIC · SPIN INDEPENDENT', rightX, cy-cr-26);
    for(let i=0;i<42;i++){ const a=i*2.399; const rr=cr*Math.sqrt((i+.5)/42); const x=rightX+Math.cos(a)*rr; const y=cy+Math.sin(a)*rr; context.globalAlpha=.12+.52*(1-rr/cr); context.fillStyle=accent; context.beginPath(); context.arc(x,y,2.1,0,Math.PI*2); context.fill(); }
    context.globalAlpha=1; context.strokeStyle=border;context.beginPath();context.arc(rightX,cy,cr,0,Math.PI*2);context.stroke();
    const dx=split+(w-split)*.79; context.strokeStyle=muted;context.beginPath();context.moveTo(rightX+cr+5,cy);context.lineTo(dx-5,cy);context.stroke();
    context.fillStyle=muted;context.fillText('ANALYZER → DETECTOR', (rightX+dx)/2,cy-10);
    context.strokeStyle=muted;context.beginPath();context.moveTo(dx,cy-cr*.75);context.lineTo(dx,cy+cr*.75);context.stroke();
    context.fillStyle=accent; for(let i=0;i<Math.min(upHits,18);i++){const yy=cy-cr*.63+(i%6)*(cr*.42/5);context.beginPath();context.arc(dx+((i%3)-1)*5,yy,2.5,0,Math.PI*2);context.fill();}
    context.fillStyle=text; for(let i=0;i<Math.min(hits-upHits,18);i++){const yy=cy+cr*.21+(i%6)*(cr*.42/5);context.beginPath();context.arc(dx+((i%3)-1)*5,yy,2.5,0,Math.PI*2);context.fill();}
    context.fillStyle=muted;context.fillText(`EVENTS ${hits} · +${axis.toUpperCase()} ${upHits} / −${axis.toUpperCase()} ${hits-upHits}`,rightX,cy+cr+22);context.textAlign='start';
  }
  function update() {
    const p = spinProbabilities(state, axis); const entropy = [p.up,p.down].reduce((s,x)=>s-(x ? x*Math.log2(x) : 0),0);
    const zProbabilities = spinProbabilities(state, 'z');
    q<HTMLOutputElement>('[data-theta-readout]')!.value = `${(state.theta/rad).toFixed(1)}°`;
    q<HTMLOutputElement>('[data-phi-readout]')!.value = `${(state.phi/rad).toFixed(1)}°`;
    q<HTMLOutputElement>('[data-time-readout]')!.value = `${elapsedNs.toFixed(1)} ns`;
    q<HTMLOutputElement>('[data-prob-up]')!.value = zProbabilities.up.toFixed(3); q<HTMLOutputElement>('[data-prob-down]')!.value=zProbabilities.down.toFixed(3);
    q<HTMLOutputElement>('[data-entropy]')!.value=`${entropy.toFixed(3)} bit`;
    q<HTMLOutputElement>('[data-clicks]')!.value=String(hits);
    q<HTMLOutputElement>('[data-eigenstate]')!.value=entropy<1e-8?`${p.up>.5?'+':'−'}${axis.toUpperCase()} EIGENSTATE`:'SUPERPOSITION';
    q<HTMLElement>('[data-sequence-status]')!.textContent=sequence;
    const url=new URL(window.location.href); serializeQuantumSpinState(url.searchParams,{spin:baseState,axis,elapsedNs});history.replaceState(null,'',url);
    scheduleDraw();
  }
  const onAngles = () => { baseState={theta:Number(thetaInput.value)*rad,phi:Number(phiInput.value)*rad}; state=precessSpin(baseState,elapsedNs*1e-9,fieldTesla); update(); };
  const onTime = () => { elapsedNs=Number(timeInput.value); state=precessSpin(baseState,elapsedNs*1e-9,fieldTesla); update(); };
  thetaInput.addEventListener('input',onAngles); phiInput.addEventListener('input',onAngles);
  timeInput.addEventListener('input',onTime);
  const axisGroup=q<HTMLElement>('[data-axis-group]')!; const axisButtons=Array.from(axisGroup.querySelectorAll<HTMLButtonElement>('[data-axis]'));
  axisGroup.addEventListener('keydown',(event)=>handleSegmentedKeydown(event,axisButtons,(button)=>{axis=button.dataset.axis as SpinAxis;axisButtons.forEach((el)=>{el.setAttribute('aria-checked',String(el===button));el.tabIndex=el===button?0:-1;});update();}));
  axisGroup.addEventListener('click',(event)=>{const target=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-axis]');if(!target)return;axis=target.dataset.axis as SpinAxis;axisButtons.forEach((el)=>{el.setAttribute('aria-checked',String(el===target));el.tabIndex=el===target?0:-1;});update();});
  const presetGroup=q<HTMLElement>('[data-preset-group]')!;const presetButtons=Array.from(presetGroup.querySelectorAll<HTMLButtonElement>('[data-preset]'));
  const selectPreset=(t:HTMLButtonElement)=>{const preset=t.dataset.preset;const values:Record<string,[number,number]>={0:[0,0],1:[180,0],plus:[90,0],minus:[90,180],equal:[90,90]};[thetaInput.value,phiInput.value]=values[preset??'equal'].map(String);onAngles();presetButtons.forEach((el)=>{el.setAttribute('aria-checked',String(el===t));el.tabIndex=el===t?0:-1;});};
  presetGroup.addEventListener('keydown',(event)=>handleSegmentedKeydown(event,presetButtons,selectPreset));
  presetGroup.addEventListener('click',(event)=>{const t=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-preset]');if(t)selectPreset(t);});
  q<HTMLElement>('[data-action="measure"]')!.addEventListener('click',()=>{const result=measureSpin(state,axis);state=result.state;baseState={...state};elapsedNs=0;timeInput.value='0';thetaInput.value=String(Math.round(state.theta/rad));phiInput.value=String(Math.round(state.phi/rad));hits++;if(result.outcome===1)upHits++;update();});
  q<HTMLElement>('[data-action="stream"]')!.addEventListener('click',()=>{let up=0;for(let i=0;i<1000;i++)if(measureSpin(state,axis).outcome===1)up++;hits+=1000;upHits+=up;update();});
  q<HTMLElement>('[data-action="sequence"]')!.addEventListener('click',()=>{let finalUp=0;for(let i=0;i<1000;i++){let current=state;for(const a of ['z','x','z'] as const)current=measureSpin(current,a).state;if(Math.cos(current.theta)>.5)finalUp++;}hits+=1000;upHits+=finalUp;sequence=`Z → X → Z · final +Z ${finalUp}/1000 (${(finalUp/10).toFixed(1)}%)`;update();});
  q<HTMLElement>('[data-action="reset"]')!.addEventListener('click',()=>{hits=0;upHits=0;sequence='Single analyzer mode · current axis Z';update();});
  canvas.addEventListener('pointerdown',(event)=>{canvas.setPointerCapture(event.pointerId);});
  canvas.addEventListener('pointermove',(event)=>{if((event.buttons&1)===0)return;const rect=canvas.getBoundingClientRect();const split=rect.width*.53;const cx=split/2;const cy=rect.height/2;const radius=Math.max(25,Math.min(split*.32,rect.height*.39));if(Math.hypot(event.clientX-rect.left-cx,event.clientY-rect.top-cy)>radius*1.1)return;const nx=clamp((event.clientX-rect.left-cx)/radius,-1,1);const nz=clamp(-(event.clientY-rect.top-cy)/radius,-1,1);baseState.theta=Math.acos(clamp(nz,-1,1));baseState.phi=nx<0?Math.PI:0;thetaInput.value=String(Math.round(baseState.theta/rad));phiInput.value=String(Math.round(baseState.phi/rad));state=precessSpin(baseState,elapsedNs*1e-9,fieldTesla);update();});
  const url=new URL(window.location.href);const restored=parseQuantumSpinState(url.searchParams);baseState=restored.spin;elapsedNs=restored.elapsedNs;axis=restored.axis;thetaInput.value=String(baseState.theta/rad);phiInput.value=String(baseState.phi/rad);timeInput.value=String(elapsedNs);state=precessSpin(baseState,elapsedNs*1e-9,fieldTesla);axisButtons.forEach((el)=>{el.setAttribute('aria-checked',String(el.dataset.axis===axis));el.tabIndex=el.dataset.axis===axis?0:-1;});update();
  const observer=new IntersectionObserver((entries)=>{visible=entries.some(e=>e.isIntersecting);scheduleDraw();},{threshold:.01});observer.observe(canvas);
  const resizeObserver=new ResizeObserver(scheduleDraw);resizeObserver.observe(canvas);
  const onVisibility=()=>{visible=!document.hidden&&canvas.getBoundingClientRect().bottom>0&&canvas.getBoundingClientRect().top<window.innerHeight;scheduleDraw();};document.addEventListener('visibilitychange',onVisibility);
  return {destroy(){destroyed=true;if(frame)cancelAnimationFrame(frame);observer.disconnect();resizeObserver.disconnect();document.removeEventListener('visibilitychange',onVisibility);thetaInput.removeEventListener('input',onAngles);phiInput.removeEventListener('input',onAngles);timeInput.removeEventListener('input',onTime);}};
}
