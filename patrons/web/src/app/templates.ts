import type { Template } from '../sheet/model';
import { equerrePlate, equerrePlateSym } from '../templates/equerre-plate';
import { gabaritGoussets } from '../templates/gabarit-goussets';

/** Add a template: a folder under src/templates exporting a `Template`, listed here. */
export const TEMPLATES: Template[] = [equerrePlate, equerrePlateSym, gabaritGoussets];
