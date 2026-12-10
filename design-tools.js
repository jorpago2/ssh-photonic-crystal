import {tools as spectrum} from './design-spectrum-tools.js?v=37';
import {tools as profiles} from './design-profile-tools.js?v=37';
import {tools as edges} from './design-edge-tools.js?v=37';
import {tools as boundary} from './design-boundary-tools.js?v=37';
import {tools as tolerance} from './design-tolerance-tools.js?v=34';
import {tools as family} from './design-family.js?v=37';

import {topology} from './design-topology.js?v=40';

export const tools={...topology,...spectrum,...profiles,...edges,...boundary,...tolerance,...family};
