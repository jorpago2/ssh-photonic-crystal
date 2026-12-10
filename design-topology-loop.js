import {fmt} from './design-toolkit.js?v=34';

// Two illustrative paths with the same centre. The second explicitly drops
// endpoint identification on the full parameter interval [-pi, pi].
// Its open arc is a drawing, not the band structure of an aperiodic stack.
export function loopState(step,allowCut){
  const centre=.5+Math.max(0,Math.min(1,(step-25)/50));
  const opening=allowCut?Math.min(step,25,100-step)/100:0;
  const angle=Math.PI*(1-opening);
  const x=centre+Math.cos(angle),y=opening?Math.sin(angle):0;
  const distance=Math.hypot(x,y);
  // On this symmetric path the closest points to zero are the endpoints.
  // The phase goes through zero on the positive real axis halfway along it.
  const turns=distance===0?null:Math.atan2(y,x)/Math.PI;
  return {centre,opening,x,y,distance,turns,winding:opening?null:turns};
}

function plot(s){
  const R=89,O=104,C=O+R*s.centre,Y=119,X=O+R*s.x,dy=R*s.y;
  const open=s.opening>0;
  const description=open?'Open arc. The endpoints are separated and the winding number is undefined.':
    s.distance===0?'The closed circle passes through zero. Its winding number is undefined.':
    s.winding?'The circle encloses zero. W equals one.':'Zero lies outside the circle. W equals zero.';
  const shape=open?`<path d="M${X} ${Y+dy} A${R} ${R} 0 1 0 ${X} ${Y-dy}"/>`:
    `<circle cx="${C}" cy="${Y}" r="${R}"/>`;
  // A square marks the start at -pi, a triangle the end at +pi.
  const endpoints=`<rect x="${X-7}" y="${Y+dy-7}" width="14" height="14" fill="#0072b2" stroke="white"/>
    <path d="M${X} ${Y-dy-8}l8 14h-16Z" fill="#ba4e00" stroke="white" stroke-width="1.2"/>`;
  return `<svg viewBox="0 0 374 238" role="img" aria-label="${description}" font-size="15" fill="#203549">
    <rect x="1" y="1" width="372" height="236" fill="white" stroke="#516373"/>
    <path d="M13 ${Y}H362M${O} 224V12" stroke="#90a0ac"/>
    <text x="${O+7}" y="21">Im q</text><text x="362" y="109" text-anchor="end">Re q</text>
    <g fill="none" stroke="#0072b2" stroke-width="3.2">${shape}</g>
    <path d="M${C+7} ${Y-R-5}l-12 5 12 5z" fill="#0072b2"/>
    <path d="M${C-4} ${Y-4}l8 8m-8 0l8 -8" stroke="#263b4d" stroke-width="1.7"/>
    ${endpoints}
    <circle cx="${O}" cy="${Y}" r="4.3" fill="#15293c" stroke="white" stroke-width="1"/>
    <text x="${O-7}" y="${Y+22}" text-anchor="end">0</text>
  </svg>`;
}

function readout(s){
  const title=s.opening?'Open curve. W is undefined.':
    s.distance===0?'The curve crosses zero. W is undefined.':`Closed curve. W = ${s.winding}.`;
  const detail=s.opening?`The endpoints are ${fmt(2*s.y)} apart. The phase changes by ${fmt(s.turns)} turns along the arc. This value can vary continuously while the ends are free.`:
    s.distance===0?'The endpoints coincide at zero, where the phase of q is undefined. In the matched reference this is where the first gap closes.':
    s.winding?'The endpoints coincide to the left of zero. The curve makes one full turn around the origin.':
    'The endpoints coincide to the right of zero. The net phase change around the origin is zero.';
  return `<p class="loop-state"><strong>${title}</strong></p><p>${detail}</p>`;
}

export function loopDemo(){
  return `<details class="loop-demo">
    <summary>What happens if we cut the loop and let its ends separate?</summary>
    <p>In a periodic crystal, the two ends of the Brillouin zone describe the same Bloch phase. In our convention q(−π) and q(π) must therefore coincide. Imagine a rubber band around a pin at zero. What changes if we cut the band?</p>
    <p>Both drawings start with the same circle. We move its centre from 0.5 to 1.5. In one drawing we keep the ends joined. In the other we separate them, move them past the pin and join them again.</p>
    <div class="loop-buttons" role="group" aria-label="Stages of the loop demonstration">
      <button type="button" data-loop-step="0">Start</button>
      <button type="button" data-loop-step="25">Separate the ends</button>
      <button type="button" data-loop-step="50">Pass the origin</button>
      <button type="button" data-loop-step="100">Rejoin</button>
    </div>
    <div class="origin-controls"><label for="loopStep">Deformation</label>
      <input id="loopStep" type="range" min="0" max="100" step="1" value="50">
      <output for="loopStep" id="loopProgress"></output>
    </div>
    <p class="loop-key"><span>● Origin</span><span><b>■</b> Start at −π</span><span><b>▲</b> End at π</span><span>× Centre</span></p>
    <div class="plot-grid">
      <div><h3>Ends stay together</h3><div id="loopClosed"></div></div>
      <div><h3>Ends can separate</h3><div id="loopCut"></div></div>
    </div>
    <p id="loopLesson" aria-live="polite"></p>
    <p><strong>What would breaking periodicity do in a waveguide?</strong> If successive spacings vary without a repeating period, a single Bloch phase no longer describes the whole stack. The open arc illustrates what happens when we drop the closure condition. Its shape is chosen for this demonstration. It does not predict the response of an aperiodic waveguide or change the classification above.</p>
    <p><a href="?group=topology&amp;tool=asymmetry#view=design">Try a physical change to the films</a>. We keep the crystal periodic and vary the two film thicknesses independently. Can the two bands stay apart as the spacings are exchanged?</p>
    <details class="mode-criteria"><summary>How are the two paths drawn?</summary>
      <p>In both plots θ runs from −π to π. We keep the radius equal to one. The closed path is q(θ) = ρ + exp(iθ). In the second plot we use q(θ) = ρ + exp[i(1 − a)θ].</p>
      <p>First a grows from 0 to 0.25 at fixed ρ = 0.5. Next ρ increases to 1.5 while a stays fixed. Finally a returns to zero. While the ends are apart their separation is 2 sin(πa). During the middle stage they pass above and below zero.</p>
      <p>Moving the Bloch wavevector slider in the crystal calculation only traces part of a curve that still closes over a full zone. Here the two endpoint values differ even after we have traversed the entire parameter interval.</p>
    </details>
  </details>`;
}

export function bindLoop(host){
  const get=id=>host.querySelector('#'+id),slider=get('loopStep');
  const buttons=host.querySelectorAll('[data-loop-step]');
  slider.oninput=()=>{
    const step=Number(slider.value),closed=loopState(step,false),cut=loopState(step,true);
    const stage=step===0?'Initial circle':step<25?'Opening the loop':step<=75?'Moving the centre':step<100?'Closing the loop':'Rejoined circle';
    slider.setAttribute('aria-valuetext',stage+', centre '+fmt(closed.centre));
    get('loopProgress').textContent=`ρ = ${fmt(closed.centre)}`;
    for(const button of buttons)button.setAttribute('aria-pressed',String(Number(button.dataset.loopStep)===step));
    get('loopClosed').innerHTML=plot(closed)+readout(closed);
    get('loopCut').innerHTML=plot(cut)+readout(cut);
    get('loopLesson').textContent=step===0?'Both curves enclose zero. The square and triangle overlap because the endpoints coincide.':
      step===50?'At this instant the closed curve touches zero. The two free ends pass on opposite sides, so the open curve avoids zero.':
      step===100?'Both curves now have W = 0. One passed through zero. The other avoided zero by giving up closure along the way.':
      `The closest distance to zero is ${fmt(closed.distance)} for the closed path and ${fmt(cut.distance)} for the path with free ends.`;
  };
  for(const button of buttons)button.onclick=()=>{slider.value=button.dataset.loopStep;slider.oninput();};
  slider.oninput();
}
