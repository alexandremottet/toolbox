import { normalizeText } from './brands';
import { firstMatch, type Rule } from '@toolbox/rules';
import type { CategoryId, Operation, SubLabelRule } from './types';

/** Default French sub-labels; stored in app data so they can be edited. */
export const DEFAULT_SUBLABEL_RULES: SubLabelRule[] = [
  { id: 'tax-property', category: 'taxes', label: 'Taxe foncière', pattern: 'IMPOT TF|TAXE FONCIERE|TAXES FONCIERES' },
  { id: 'tax-housing', category: 'taxes', label: "Taxe d'habitation", pattern: 'IMPOT TH|TAXE D.?HABITATION' },
  { id: 'tax-credit', category: 'taxes', label: "Crédit d'impôt", pattern: 'CREDIMPOT|CREDIT D.?IMPOT' },
  {
    id: 'tax-income',
    category: 'taxes',
    label: 'Impôt sur le revenu',
    pattern: 'IMPOT REVENU|IMPOT SUR LE REVENU|PRELEVEMENT A LA SOURCE|\\bPAS\\b',
  },
  { id: 'tax-fine', category: 'taxes', label: 'Amendes', pattern: 'AMENDE|ANTAI' },
  { id: 'tax-vehicle', category: 'taxes', label: 'Carte grise', pattern: '\\bANTS\\b|CARTE GRISE|CERTIFICAT IMMATRICULATION' },
  { id: 'ins-home', category: 'insurance', label: 'Habitation', pattern: 'ASSURANCE HABITATION|MULTIRISQUE' },
  { id: 'ins-loan', category: 'insurance', label: 'Emprunteur', pattern: 'EMPRUNTEUR|CAAE PRET|CACI' },
  { id: 'ins-car', category: 'insurance', label: 'Auto', pattern: 'ASSURANCE AUTO|\\bAUTO\\b.*ASSUR' },
  { id: 'housing-loan', category: 'housing', label: 'Prêt immobilier', pattern: 'REMBOURSEMENT DE PRET|ECHEANCE PRET' },
  { id: 'housing-condo', category: 'housing', label: 'Copropriété', pattern: '^SDC\\b|SYNDIC' },
];

const compile = (rules: SubLabelRule[]) =>
  rules.flatMap((r) => {
    try {
      return [{ category: r.category, re: new RegExp(r.pattern, 'i'), label: r.label }];
    } catch {
      return [];
    }
  });

/** Build a sub-label resolver: per-op override first, then first matching rule of the op category. */
export function subLabelResolver(rules: SubLabelRule[], overrides: Record<string, string>) {
  const compiled = compile(rules);
  return (op: Operation, category: CategoryId): string | undefined => {
    if (op.id in overrides) return overrides[op.id] || undefined;
    const text = normalizeText(`${op.name} ${op.memo}`);
    const applicable: Rule<string, string>[] = compiled
      .filter((r) => r.category === category)
      .map((r) => ({ when: (t) => r.re.test(t), then: r.label }));
    return firstMatch(applicable, text);
  };
}
