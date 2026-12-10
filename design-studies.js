import {participationTools} from './design-participation-tools.js?v=46';
import {orderingTool} from './design-ordering.js?v=45';
import {trimTool} from './design-trim.js?v=46';
import {coatSlopeTool} from './design-coat-slope.js?v=45';

export const studies={...participationTools,ordering:orderingTool,trim:trimTool,coatSlope:coatSlopeTool};
export const studyRoutes=Object.fromEntries(Object.entries(studies).map(([id,t])=>[id,t.route]));
