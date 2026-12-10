import {participationTools} from './design-participation-tools.js?v=54';
import {orderingTool} from './design-ordering.js?v=54';
import {trimTool} from './design-trim.js?v=54';
import {coatSlopeTool} from './design-coat-slope.js?v=54';

export const studies={...participationTools,ordering:orderingTool,trim:trimTool,coatSlope:coatSlopeTool};
export const studyRoutes=Object.fromEntries(Object.entries(studies).map(([id,t])=>[id,t.route]));
