import { normalizeText as strip } from '@toolbox/merchant-lookup';
import type { CategoryId } from './types';

export interface Brand {
  id: string;
  name: string;
  domain?: string;
  category: CategoryId;
  /** Category used when the brand pays you (e.g. employer). Otherwise positive amounts net the expense category. */
  incomeCategory?: CategoryId;
  /** Regex sources tested (case-insensitive) against normalized NAME then MEMO. */
  patterns: string[];
}

const b = (
  id: string,
  name: string,
  domain: string | undefined,
  category: CategoryId,
  patterns: string[],
  incomeCategory?: CategoryId,
): Brand => ({ id, name, domain, category, patterns, incomeCategory });

export const BRANDS: Brand[] = [
  // Groceries
  b('intermarche', 'Intermarché', 'intermarche.com', 'groceries', ['\\bINTERMARCHE\\b', '\\bINTERM\\b', '\\bITM\\b']),
  b('carrefour', 'Carrefour', 'carrefour.fr', 'groceries', ['CARREFOUR']),
  b('auchan', 'Auchan', 'auchan.fr', 'groceries', ['\\bAUCHAN\\b']),
  b('leclerc', 'E.Leclerc', 'e.leclerc', 'groceries', ['\\bLECLERC\\b', '\\bE\\.?LECLERC\\b']),
  b('lidl', 'Lidl', 'lidl.fr', 'groceries', ['\\bLIDL\\b']),
  b('aldi', 'Aldi', 'aldi.fr', 'groceries', ['\\bALDI\\b']),
  b('casino', 'Casino', 'groupe-casino.fr', 'groceries', ['\\bCASINO\\b']),
  b('monoprix', 'Monoprix', 'monoprix.fr', 'groceries', ['MONOPRIX']),
  b('franprix', 'Franprix', 'franprix.fr', 'groceries', ['FRANPRIX']),
  b('super-u', 'Système U', 'magasins-u.com', 'groceries', ['\\bSUPER U\\b', '\\bHYPER U\\b', '\\bU EXPRESS\\b', '\\bMAGASINS U\\b']),
  b('biocoop', 'Biocoop', 'biocoop.fr', 'groceries', ['BIOCOOP']),
  b('picard', 'Picard', 'picard.fr', 'groceries', ['\\bPICARD\\b']),
  b('grand-frais', 'Grand Frais', 'grandfrais.com', 'groceries', ['GRAND FRAIS']),
  b('naturalia', 'Naturalia', 'naturalia.fr', 'groceries', ['NATURALIA']),
  b('rewe', 'REWE', 'rewe.de', 'groceries', ['\\bREWE\\b']),
  b('marie-blachere', 'Marie Blachère', 'marieblachere.com', 'bakery', ['MARIE BLACHERE']),
  b('paul', 'Paul', 'paul.fr', 'bakery', ['^PAUL\\b']),
  // Delivery & restaurants
  b('deliveroo', 'Deliveroo', 'deliveroo.fr', 'delivery', ['DELIVEROO']),
  b('uber-eats', 'Uber Eats', 'ubereats.com', 'delivery', ['UBER ?\\*? ?EATS']),
  b('just-eat', 'Just Eat', 'just-eat.fr', 'delivery', ['JUST ?EAT']),
  b('starbucks', 'Starbucks', 'starbucks.com', 'restaurants', ['STARBUCKS']),
  b('mcdonalds', "McDonald's", 'mcdonalds.fr', 'restaurants', ['MC ?DONALD', '\\bMCDO\\b']),
  b('burger-king', 'Burger King', 'burgerking.fr', 'restaurants', ['BURGER KING']),
  b('kfc', 'KFC', 'kfc.fr', 'restaurants', ['\\bKFC\\b']),
  b('columbus', 'Columbus Café', 'columbuscafe.com', 'restaurants', ['COLUMBUS CAFE']),
  b('domino', "Domino's", 'dominos.fr', 'restaurants', ['DOMINO']),
  b('subway', 'Subway', 'subway.com', 'restaurants', ['\\bSUBWAY\\b']),
  // Shopping
  b('amazon-prime', 'Amazon Prime', 'amazon.fr', 'subscriptions', ['AMAZON PRIME', 'PRIME VIDEO']),
  b('amazon-digital', 'Amazon Digital', 'amazon.fr', 'subscriptions', ['AMZ DIGITAL', 'AUDIBLE', 'KINDLE']),
  b('amazon', 'Amazon', 'amazon.fr', 'shopping', ['AMAZON', '\\bAMZN\\b']),
  b('paypal', 'PayPal', 'paypal.com', 'shopping', ['PAYPAL']),
  b('leboncoin', 'leboncoin', 'leboncoin.fr', 'shopping', ['LEBONCOIN', 'LE BON COIN']),
  b('vinted', 'Vinted', 'vinted.fr', 'shopping', ['VINTED']),
  b('aliexpress', 'AliExpress', 'aliexpress.com', 'shopping', ['ALIEXPRESS']),
  b('cdiscount', 'Cdiscount', 'cdiscount.com', 'shopping', ['CDISCOUNT']),
  b('etsy', 'Etsy', 'etsy.com', 'shopping', ['\\bETSY\\b']),
  b('action', 'Action', 'action.com', 'shopping', ['^ACTION\\b(?! CONTRE LA FAIM| LOGEMENT)']),
  b('heinemann', 'Heinemann Duty Free', 'heinemann-dutyfree.com', 'shopping', ['HEINEMANN']),
  b('linvosges', 'Linvosges', 'linvosges.com', 'shopping', ['LINVOSGES']),
  b('cultura', 'Cultura', 'cultura.com', 'leisure', ['CULTURA']),
  b('fnac', 'Fnac', 'fnac.com', 'electronics', ['\\bFNAC\\b']),
  b('darty', 'Darty', 'darty.com', 'electronics', ['\\bDARTY\\b']),
  b('boulanger', 'Boulanger', 'boulanger.com', 'electronics', ['BOULANGER\\.COM', '^BOULANGER\\b(?! ?ST)']),
  b('apple-bill', 'Apple Services', 'apple.com', 'subscriptions', ['APPLE\\.COM/BILL', 'ITUNES']),
  b('apple', 'Apple', 'apple.com', 'electronics', ['^APPLE\\b']),
  b('materiel-net', 'Materiel.net', 'materiel.net', 'electronics', ['MATERIEL\\.NET']),
  b('ldlc', 'LDLC', 'ldlc.com', 'electronics', ['\\bLDLC\\b']),
  b('caseking', 'Caseking', 'caseking.de', 'electronics', ['CASEKING']),
  b('garmin', 'Garmin', 'garmin.com', 'electronics', ['GARMIN']),
  b('mpb', 'MPB', 'mpb.com', 'electronics', ['\\bMPB\\b']),
  b('sonoff', 'SONOFF', 'sonoff.tech', 'electronics', ['SONOFF']),
  b('core-devices', 'Core Devices', 'repebble.com', 'electronics', ['CORE DEVICES', 'REPEBBLE']),
  b('samsung', 'Samsung', 'samsung.com', 'electronics', ['SAMSUNG']),
  // Clothing & sport
  b('decathlon', 'Decathlon', 'decathlon.fr', 'clothing', ['DECATHLON']),
  b('patagonia', 'Patagonia', 'patagonia.com', 'clothing', ['PATAGONIA']),
  b('jules', 'Jules', 'jules.com', 'clothing', ['^JULES\\b']),
  b('gemo', 'Gémo', 'gemo.fr', 'clothing', ['^GEMO\\b']),
  b('eurodif', 'Eurodif', 'eurodif.com', 'clothing', ['EURODIF']),
  b('zara', 'Zara', 'zara.com', 'clothing', ['^ZARA\\b']),
  b('hm', 'H&M', 'hm.com', 'clothing', ['^H ?& ?M\\b', '^H ET M\\b']),
  b('uniqlo', 'Uniqlo', 'uniqlo.com', 'clothing', ['UNIQLO']),
  b('kiabi', 'Kiabi', 'kiabi.com', 'clothing', ['KIABI']),
  b('nike', 'Nike', 'nike.com', 'clothing', ['^NIKE\\b']),
  b('intersport', 'Intersport', 'intersport.fr', 'clothing', ['INTERSPORT']),
  b('go-sport', 'Go Sport', 'go-sport.com', 'clothing', ['GO SPORT']),
  // Home & DIY
  b('leroy-merlin', 'Leroy Merlin', 'leroymerlin.fr', 'home-diy', ['LEROY MERLIN', 'ADEO\\*']),
  b('ikea', 'IKEA', 'ikea.com', 'home-diy', ['\\bIKEA\\b']),
  b('castorama', 'Castorama', 'castorama.fr', 'home-diy', ['CASTORAMA']),
  b('brico-depot', 'Brico Dépôt', 'bricodepot.fr', 'home-diy', ['BRICO ?DEPOT']),
  b('bricomarche', 'Bricomarché', 'bricomarche.com', 'home-diy', ['BRICOMARCHE']),
  b('lfbrico', 'LF Brico', undefined, 'home-diy', ['LFBRICO']),
  b('jardiland', 'Jardiland', 'jardiland.com', 'home-diy', ['JARDILAND']),
  b('botanic', 'Botanic', 'botanic.com', 'home-diy', ['BOTANIC']),
  b('maisons-du-monde', 'Maisons du Monde', 'maisonsdumonde.com', 'home-diy', ['MAISONS DU MONDE']),
  b('but', 'BUT', 'but.fr', 'home-diy', ['^BUT\\b']),
  b('conforama', 'Conforama', 'conforama.fr', 'home-diy', ['CONFORAMA']),
  b('miliboo', 'Miliboo', 'miliboo.com', 'home-diy', ['MILIBOO']),
  // Housing / utilities / telecom
  b('ekwateur', 'ekWateur', 'ekwateur.fr', 'utilities', ['EKWATEUR']),
  b('edf', 'EDF', 'edf.fr', 'utilities', ['\\bEDF\\b']),
  b('engie', 'Engie', 'engie.fr', 'utilities', ['ENGIE']),
  b('savelys', 'Savelys', 'savelys.fr', 'utilities', ['SAVELYS']),
  b('totalenergies-power', 'TotalEnergies Électricité', 'totalenergies.fr', 'utilities', [
    'TOTAL ?ENERGIES ELEC',
    'TOTALENERGIES ELECTRICITE',
  ]),
  b('veolia', 'Veolia', 'veolia.com', 'utilities', ['VEOLIA']),
  b('suez', 'Suez', 'suez.com', 'utilities', ['\\bSUEZ\\b']),
  b('orange', 'Orange', 'orange.fr', 'telecom', ['ORANGE SA', '^ORANGE\\b']),
  b('free', 'Free', 'free.fr', 'telecom', ['FREE MOBILE', 'FREE TELECOM', '^FREE\\b']),
  b('sfr', 'SFR', 'sfr.fr', 'telecom', ['\\bSFR\\b']),
  b('bouygues', 'Bouygues Telecom', 'bouyguestelecom.fr', 'telecom', ['BOUYGUES TEL']),
  b('ovh', 'OVHcloud', 'ovhcloud.com', 'subscriptions', ['OVH']),
  b('gandi', 'Gandi', 'gandi.net', 'subscriptions', ['\\bGANDI\\b']),
  b('smartloc', 'Smartloc', 'smartloc.fr', 'housing', ['SMARTLOC']),
  b('syndic', 'Co-ownership (syndic)', undefined, 'housing', ['^SDC\\b', 'SYNDIC']),
  b('action-logement', 'Action Logement', 'actionlogement.fr', 'housing', ['ACTION LOGEMENT']),
  // Subscriptions / digital
  b('spotify', 'Spotify', 'spotify.com', 'subscriptions', ['SPOTIFY']),
  b('mediapart', 'Mediapart', 'mediapart.fr', 'subscriptions', ['MEDIAPART']),
  b('basic-fit', 'Basic-Fit', 'basic-fit.com', 'subscriptions', ['BASIC ?-?FIT']),
  b('netflix', 'Netflix', 'netflix.com', 'subscriptions', ['NETFLIX']),
  b('disney', 'Disney+', 'disneyplus.com', 'subscriptions', ['DISNEY']),
  b('deezer', 'Deezer', 'deezer.com', 'subscriptions', ['DEEZER']),
  b('youtube', 'YouTube', 'youtube.com', 'subscriptions', ['YOUTUBE']),
  b('google', 'Google', 'google.com', 'subscriptions', ['GOOGLE']),
  b('microsoft', 'Microsoft', 'microsoft.com', 'subscriptions', ['MICROSOFT', '\\bMSFT\\b', 'XBOX']),
  b('anthropic', 'Anthropic', 'anthropic.com', 'subscriptions', ['ANTHROPIC', 'CLAUDE\\.AI']),
  b('openai', 'OpenAI', 'openai.com', 'subscriptions', ['OPENAI', 'CHATGPT']),
  b('github', 'GitHub', 'github.com', 'subscriptions', ['GITHUB']),
  b('autodesk', 'Autodesk', 'autodesk.com', 'subscriptions', ['AUTODESK']),
  b('adobe', 'Adobe', 'adobe.com', 'subscriptions', ['ADOBE'], 'salary'),
  b('uber-one', 'Uber One', 'uber.com', 'subscriptions', ['UBER ?\\*? ?ONE']),
  b('canal', 'Canal+', 'canalplus.com', 'subscriptions', ['CANAL ?\\+', 'CANALPLUS']),
  b('playstation', 'PlayStation', 'playstation.com', 'leisure', ['PLAYSTATION', '\\bPSN\\b']),
  b('steam', 'Steam', 'steampowered.com', 'leisure', ['STEAM']),
  b('nintendo', 'Nintendo', 'nintendo.com', 'leisure', ['NINTENDO']),
  // Transport / car / travel
  b('uber', 'Uber', 'uber.com', 'transport', ['^UBER\\b']),
  b('bolt', 'Bolt', 'bolt.eu', 'transport', ['^BOLT\\b']),
  b('sncf', 'SNCF', 'sncf-connect.com', 'transport', ['SNCF', 'OUIGO']),
  b('db', 'Deutsche Bahn', 'bahn.de', 'transport', ['DB VERTRIEB', 'DEUTSCHE BAHN']),
  b('ratp', 'RATP', 'ratp.fr', 'transport', ['\\bRATP\\b']),
  b('t2c', 'T2C', 't2c.fr', 'transport', ['\\bT2C\\b']),
  b('prestopark', 'Presto Park', undefined, 'transport', ['PRESTOPARK']),
  b('indigo', 'Indigo', 'group-indigo.com', 'transport', ['INDIGO']),
  b('aliae', 'ALIAE (toll)', 'aliae.com', 'transport', ['ALIAE']),
  b('aprr', 'APRR (toll)', 'aprr.fr', 'transport', ['\\bAPRR\\b']),
  b('vinci-autoroutes', 'Vinci Autoroutes', 'vinci-autoroutes.com', 'transport', ['VINCI AUTO', '\\bASF\\b']),
  b('sanef', 'Sanef', 'sanef.com', 'transport', ['SANEF']),
  b('feu-vert', 'Feu Vert', 'feuvert.fr', 'car', ['FEU VERT']),
  b('norauto', 'Norauto', 'norauto.fr', 'car', ['NORAUTO']),
  b('midas', 'Midas', 'midas.fr', 'car', ['\\bMIDAS\\b']),
  b('dekra', 'Dekra', 'dekra-norisko.fr', 'car', ['DEKRA']),
  b('total', 'TotalEnergies', 'totalenergies.fr', 'car', ['^TOTAL\\b', 'TOTALENERGIES']),
  b('esso', 'Esso', 'esso.fr', 'car', ['\\bESSO\\b']),
  b('shell', 'Shell', 'shell.fr', 'car', ['\\bSHELL\\b']),
  b('bp', 'BP', 'bp.com', 'car', ['^BP\\b']),
  b('agip', 'Agip / Eni', 'eni.com', 'car', ['\\bAGIP\\b', '\\bENI\\b']),
  b('air-france', 'Air France', 'airfrance.fr', 'travel', ['AIR FRANCE']),
  b('easyjet', 'easyJet', 'easyjet.com', 'travel', ['EASYJET']),
  b('ryanair', 'Ryanair', 'ryanair.com', 'travel', ['RYANAIR']),
  b('airbnb', 'Airbnb', 'airbnb.fr', 'travel', ['AIRBNB']),
  b('booking', 'Booking.com', 'booking.com', 'travel', ['BOOKING']),
  // Health / insurance / bank / taxes
  b('mercer', 'Mercer (mutuelle)', 'mercer.com', 'health', ['MERCER', 'MARSH HEALTH']),
  b('doctolib', 'Doctolib', 'doctolib.fr', 'health', ['DOCTOLIB']),
  b('ameli', 'Assurance Maladie', 'ameli.fr', 'health', ['\\bCPAM\\b', 'AMELI']),
  b('maif', 'MAIF', 'maif.fr', 'insurance', ['\\bMAIF\\b']),
  b('macif', 'MACIF', 'macif.fr', 'insurance', ['MACIF']),
  b('axa', 'AXA', 'axa.fr', 'insurance', ['\\bAXA\\b']),
  b('pacifica', 'Pacifica (Crédit Agricole)', 'credit-agricole.fr', 'insurance', ['PACIFICA', 'ASSURANCE HABITATION', 'CAAE PRET']),
  b('caci', 'CACI (borrower insurance)', undefined, 'insurance', ['CACI NON LIFE', 'CACI GARANTIE']),
  b('ca-fees', 'Crédit Agricole', 'credit-agricole.fr', 'bank-fees', ['OFFRE COMPTE', 'COTISATION CARTE', 'FRAIS CARTE']),
  b('dgfip', 'Impôts (DGFiP)', 'impots.gouv.fr', 'taxes', [
    'DGFIP',
    'DIRECTION GENERALE DES FINANCES',
    'FINANCES PUBLIQUES',
    'TRESOR PUBLIC',
  ]),
  b('ants', 'ANTS', 'ants.gouv.fr', 'taxes', ['\\bANTS\\b']),
  b('la-poste', 'La Poste', 'laposte.fr', 'shopping', ['LA ?POSTE']),
  b('dhl', 'DHL', 'dhl.com', 'shopping', ['\\bDHL\\b']),
  // Donations / memberships / misc
  b('helloasso', 'HelloAsso', 'helloasso.com', 'donations', ['HELLOASSO']),
  b('fondation-de-france', 'Fondation de France', 'fondationdefrance.org', 'donations', ['FONDATION DE FRANCE']),
  b('benevity', 'Benevity', 'benevity.com', 'donations', ['BENEVITY']),
  b('action-contre-la-faim', 'Action contre la Faim', 'actioncontrelafaim.org', 'donations', ['ACTION CONTRE LA FAIM']),
  b('glady', 'Glady', 'glady.com', 'shopping', ['GLADY']),
  b('pluxee', 'Pluxee', 'pluxee.fr', 'restaurants', ['PLUXEE']),
  b('payplug', 'PayPlug', 'payplug.com', 'shopping', ['PAYPLUG']),
];

const compiled = BRANDS.map((brand) => ({ brand, res: brand.patterns.map((p) => new RegExp(p, 'i')) }));

export const BRAND_BY_ID: Record<string, Brand> = Object.fromEntries(BRANDS.map((x) => [x.id, x]));

export function matchBrand(name: string, memo = ''): Brand | undefined {
  const cleaned = strip(name)
    .replace(/^(CARTE\s+)?X\d{4}\s+|^CB\s+|^PRLV(\s+SEPA)?\s+|^\d{5,}\s+/, '')
    .replace(/^(SP|SQ|SUMUP|MP|ZTL|IZ|STRIPE)(\s*\*\s*|\s+)/, '');
  for (const text of [cleaned, strip(memo)]) {
    if (!text) continue;
    for (const { brand, res } of compiled) if (res.some((r) => r.test(text))) return brand;
  }
  return undefined;
}

export { strip as normalizeText };
