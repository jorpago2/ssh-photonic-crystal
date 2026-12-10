import {bulkTools} from './design-topology-bulk.js?v=39';
import {gapTools} from './design-topology-gap.js?v=39';
import {edgeTools} from './design-topology-edge.js?v=39';
import {bicTools} from './design-topology-bic.js?v=39';

export const topology={...bulkTools,...gapTools,...edgeTools,...bicTools};
export const topologyRoutes=Object.fromEntries(Object.entries(topology).map(([id,t])=>[id,t.route]));
export const bulkOnly=id=>['phase','transition','bandgap'].includes(id);
