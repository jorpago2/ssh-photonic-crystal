self.onmessage = async ({ data }) => {
 try {
  const { solveWaveguide } = await import('./vendor/mode-solver/solver');
  const result = solveWaveguide(data);
  self.postMessage({ result: {backend:result.backend, formulation:result.formulation, xUm:result.xUm, yUm:result.yUm, xEdgesUm:result.xEdgesUm, yEdgesUm:result.yEdgesUm, nx:result.nx, ny:result.ny, dxUm:result.dxUm, dyUm:result.dyUm, warnings:result.warnings, modes:result.modes.map(m=>({neff:m.effectiveIndex, imaginary:m.effectiveIndexImaginary, residual:m.residual, polarization:m.polarization, xFraction:m.xPolarizedElectricFraction, fields:m.complexFields}))}});
 } catch(e) { self.postMessage({error:e instanceof Error?e.message:String(e)}); }
};

