// A geometric diagnostic on the computed 2D field, not a bulk invariant.
export function classifyLocalization(mode, xEdges, yEdges, width, height) {
  const components=['Ex','Ey','Ez'].map(k=>mode.fields[k]);
  const overlap=(a,b,c,d)=>Math.max(0,Math.min(b,d)-Math.max(a,c));
  let outer=0,center=0;
  for(let j=0;j<yEdges.length-1;j++) {
    const dy=overlap(yEdges[j],yEdges[j+1],-height/2,height/2);
    if(!dy)continue;
    for(let i=0;i<xEdges.length-1;i++) {
      const a=xEdges[i],b=xEdges[i+1];
      const edgeWidth=overlap(a,b,-width/2,-width/4)+overlap(a,b,width/4,width/2);
      const centerWidth=overlap(a,b,-width/4,width/4);
      if(!edgeWidth&&!centerWidth)continue;
      let intensity=0;
      for(const field of components) {
        const real=field.real[j][i],imag=field.imaginary[j][i];
        if(!Number.isFinite(real)||!Number.isFinite(imag))return {kind:'undetermined',ratio:null};
        intensity+=real*real+imag*imag;
      }
      outer+=intensity*edgeWidth*dy;
      center+=intensity*centerWidth*dy;
    }
  }
  if(outer+center<=0)return {kind:'undetermined',ratio:null};
  return {kind:outer>center?'edge-localized':'bulk-like',ratio:center>0?outer/center:Infinity};
}
