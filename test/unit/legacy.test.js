import { runLegacy, suitesIn } from '../legacy.js';

runLegacy([...suitesIn('test/unit/doors'), ...suitesIn('test/unit'), ...suitesIn('test/unit/macros')]);
