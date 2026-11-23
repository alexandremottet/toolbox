import { describe, expect, it } from 'vitest';
import {
  commonsLogoLookup,
  LOOKUP_VERSION,
  lookupMerchant,
  nameSimilarity,
  searchLogos,
  type LogoSearchProvider,
  type LookupProvider,
} from '../src/index';

const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('merchant lookup', () => {
  it('merges provider hits and survives a failing provider', async () => {
    const a: LookupProvider = { id: 'a', label: 'A', resolve: async () => ({ source: 'a', name: 'Shop', naf: '10.71C', score: 1 }) };
    const b: LookupProvider = { id: 'b', label: 'B', resolve: async () => ({ source: 'b', domain: 'shop.fr', score: 1 }) };
    const broken: LookupProvider = { id: 'c', label: 'C', resolve: async () => Promise.reject(new Error('down')) };
    const r = await lookupMerchant({ merchantKey: 'M:SHOP', text: 'SHOP' }, () => respond({}), [broken, a, b]);
    expect(r).toMatchObject({
      status: 'found',
      name: 'Shop',
      domain: 'shop.fr',
      naf: '10.71C',
      sources: ['a', 'b'],
      version: LOOKUP_VERSION,
    });
    const none = await lookupMerchant({ merchantKey: 'M:X', text: 'X' }, () => respond({}), [broken]);
    expect(none.status).toBe('error');
  });
  it('asks missing providers again with the official name', async () => {
    const register: LookupProvider = { id: 'r', label: 'R', resolve: async () => ({ source: 'r', name: 'Boulangerie Paul', score: 1 }) };
    const seen: string[] = [];
    const logo: LookupProvider = {
      id: 'l',
      label: 'L',
      resolve: async (q) => (seen.push(q.text), q.text === 'Boulangerie Paul' ? { source: 'l', logo: 'paul.png', score: 1 } : undefined),
    };
    const r = await lookupMerchant({ merchantKey: 'M:BOUL PAUL', text: 'BOUL PAUL' }, () => respond({}), [register, logo]);
    expect(seen).toEqual(['BOUL PAUL', 'Boulangerie Paul']);
    expect(r).toMatchObject({ name: 'Boulangerie Paul', logo: 'paul.png' });
  });
  it('picks a Commons logo only when the file name covers the merchant', async () => {
    const pages = (title: string) => ({
      query: { pages: { 1: { title: `File:${title}`, index: 1, imageinfo: [{ url: 'x', thumburl: `t/${title}` }] } } },
    });
    const ok = await commonsLogoLookup.resolve({ merchantKey: 'k', text: 'SPOTIFY' }, () => respond(pages('Spotify logo.svg')));
    expect(ok?.logo).toBe('t/Spotify logo.svg');
    const variant = await commonsLogoLookup.resolve({ merchantKey: 'k', text: 'SPOTIFY' }, () =>
      respond(pages('Spotify New Full Logo RGB Green.png')),
    );
    expect(variant?.logo).toBeDefined();
    for (const [text, title] of [
      ['LE PORTEMINE', 'Pencil logo.svg'],
      ['CLERMONT', 'Wiki Loves Clermont-Ferrand Logo.png'],
      ['STATION', 'TD Station Logo - Transparent.png'],
    ] as const)
      expect(await commonsLogoLookup.resolve({ merchantKey: 'k', text }, () => respond(pages(title)))).toBeUndefined();
  });
  it('scores names tolerant to truncation and legal forms', () => {
    expect(nameSimilarity('BOUL PAU', 'SARL Boulangerie Paul')).toBe(1);
    expect(nameSimilarity('CARREFOUR', 'Auchan')).toBe(0);
  });
});

describe('logo search', () => {
  it('collects candidates only from configured providers', async () => {
    const free: LogoSearchProvider = {
      id: 'f',
      label: 'F',
      requires: [],
      search: async (q) => [{ url: `u/${q.name}`, title: 't', source: 'f', embeddable: true }],
    };
    const keyed: LogoSearchProvider = {
      id: 'k',
      label: 'K',
      requires: ['googleApiKey'],
      search: async () => [{ url: 'k', title: 'k', source: 'k', embeddable: false }],
    };
    const r = await searchLogos({ name: 'acme' }, () => respond({}), {}, [free, keyed]);
    expect(r.candidates.map((c) => c.url)).toEqual(['u/acme']);
  });
});
