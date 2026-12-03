import { act, screen, waitFor, within } from '@testing-library/react';
import { get } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import { fixtureData, fixtureOfx } from './fixture';
import { renderApp, renders, rendersDuring } from './renderApp';

const tab = (name: string) => screen.getByRole('button', { name });
const opRows = () =>
  screen
    .getAllByRole('button', { name: /^(Hide operation|Show operation|Masquer l’opération|Afficher l’opération)$/ })
    .map((b) => b.closest('tr')!);

describe('app shell', () => {
  it('shows the empty state without data', async () => {
    await renderApp(null);
    expect(await screen.findByText(/Add an extract|Add extract/i)).toBeInTheDocument();
  });

  it('keeps the current tab and options in the URL', async () => {
    const { user } = await renderApp(fixtureData());
    await user.click(tab('Categories'));
    await user.click(screen.getByRole('radio', { name: '% of income' }));
    expect(new URLSearchParams(location.search)).toEqual(new URLSearchParams('tab=categories&catMode=pct'));
  });

  it('restores options from the URL', async () => {
    await renderApp(fixtureData(), '/?tab=brands&bQ=spot');
    expect(tab('Brands')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('spot');
  });
});

describe('overview render budget', () => {
  it('renders the expense donut and monthly chart once on load', async () => {
    await renderApp(fixtureData());
    expect(screen.getByText('Expenses by category')).toBeInTheDocument();
    expect(renders('CategoryBreakdown')).toBe(1);
    expect(renders('MonthlyChart')).toBe(1);
  });

  it('does not redraw charts when unrelated shell state changes', async () => {
    const { user } = await renderApp(fixtureData());
    const themeButton = screen.getByRole('button', { name: /Theme:/ });
    expect(await rendersDuring('Shell', () => user.click(themeButton))).toBeGreaterThan(0);
    expect(await rendersDuring('CategoryBreakdown', () => user.click(themeButton))).toBe(0);
    expect(await rendersDuring('MonthlyChart', () => user.click(themeButton))).toBe(0);
  });
});

describe('operations render budget', () => {
  it('re-renders only the operation that was hidden', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=operations');
    const rows = opRows();
    expect(rows.length).toBe(97);
    const first = rows[0]!;
    const delta = await rendersDuring('OperationRow', () => user.click(within(first).getByRole('button', { name: 'Hide operation' })));
    expect(delta).toBe(1);
    expect(within(first).getByRole('button', { name: 'Show operation' })).toBeInTheDocument();
  });

  it('does not re-render rows still shown while typing a search', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=operations');
    const delta = await rendersDuring('OperationRow', () => user.type(screen.getByRole('textbox', { name: /Search label/ }), 'spotify'));
    expect(delta).toBe(0);
    await waitFor(() => expect(opRows()).toHaveLength(12));
  });

  it.each([
    ['en', '175', 12],
    ['en', '-175', 12],
    ['en', '€175.00', 12],
    ['fr', '175,00', 12],
    ['fr', '175,00 €', 12],
    ['fr', '-175,00 €', 12],
  ])('finds operations by amount as displayed (%s, "%s")', async (lang, query, count) => {
    localStorage.setItem('comptes-lang', lang);
    const { user } = await renderApp(fixtureData(), '/?tab=operations');
    await user.type(screen.getByRole('textbox', { name: /Search label|Rechercher libellé/ }), query);
    await waitFor(() => expect(opRows()).toHaveLength(count));
  });

  it('applies a category picked on one operation to the whole merchant', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=operations');
    await user.type(screen.getByRole('textbox', { name: /Search label|Rechercher libellé/ }), 'boulangerie');
    // The search is deferred (useDeferredValue): under load the filtered rows land after typing ends.
    await waitFor(() => expect(opRows()).toHaveLength(12));
    const select = within(opRows()[0]!).getByRole('combobox', { name: 'Category' });
    await user.click(select);
    await user.selectOptions(select, 'leisure');
    await waitFor(() => opRows().forEach((r) => expect(within(r).getByRole('combobox', { name: 'Category' })).toHaveValue('leisure')));
    expect(opRows()).toHaveLength(12);
    await waitFor(async () => {
      const saved = await get('comptes-app-data');
      expect(Object.values(saved?.overrides.merchantCategory ?? {})).toEqual(['leisure']);
      expect(saved?.overrides.opCategory).toEqual({});
    });
  });

  it('narrows to one month and steps between months', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=operations');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Period' }), 'm2026-03');
    expect(opRows()).toHaveLength(9);
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('combobox', { name: 'Period' })).toHaveValue('m2026-04');
    expect(opRows()).toHaveLength(8);
    expect(new URLSearchParams(location.search).get('period')).toBe('m2026-04');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Period' }), 'm2026-12');
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    for (const name of ['Overview', 'Categories', 'Brands']) await user.click(tab(name));
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeEnabled();
  });

  it('flags a period that goes past the last operation', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=categories');
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Period' }), 'm2026-12');
    expect(screen.getByRole('note')).toHaveTextContent('Month not over yet: operations known up to');
  });

  it('renders category options only when a select is focused', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=operations');
    const select = within(opRows()[0]!).getByRole('combobox', { name: 'Category' });
    expect(within(select).getAllByRole('option')).toHaveLength(1);
    await user.click(select);
    expect(within(select).getAllByRole('option').length).toBeGreaterThan(20);
  });
});

describe('brands', () => {
  it('re-categorises one brand without re-rendering the other cards', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=brands');
    const card = screen.getByText('Spotify').closest('.glass') as HTMLElement;
    const select = within(card).getByRole('combobox', { name: 'Category' });
    await user.click(select);
    const delta = await rendersDuring('BrandCard', () => user.selectOptions(select, 'leisure'));
    expect(delta).toBe(1);
    await waitFor(async () => expect((await get('comptes-app-data'))?.overrides.merchantCategory).toEqual({ 'B:spotify': 'leisure' }));
  });

  it('names recurring checks once for every month', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=brands');
    const card = screen.getByText('Recurring checks').closest('section')!;
    const row = within(card)
      .getByText(/Check of/)
      .closest('li')!;
    expect(within(row).getByText(/12×/)).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Rename' }));
    const input = within(row).getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'Shared workshop{Enter}');
    expect(within(card).getByText('Shared workshop')).toBeInTheDocument();
  });
});

describe('categories render budget', () => {
  it('switching € / % redraws the chart, not the table rows', async () => {
    const { user } = await renderApp(fixtureData(), '/?tab=categories');
    const rows = renders('CategoryRow');
    expect(rows).toBeGreaterThan(0);
    const chart = await rendersDuring('StackChart', () => user.click(screen.getByRole('radio', { name: '% of income' })));
    expect(chart).toBe(1);
    expect(renders('CategoryRow')).toBe(rows);
  });

  it('shows tax sub-labels for the selected category', async () => {
    await renderApp(fixtureData(), '/?tab=categories&cat=taxes');
    expect(await screen.findByText('Taxe foncière')).toBeInTheDocument();
  });
});

describe('persistence', () => {
  it('saves UI state with app data and restores it on reload', async () => {
    const first = await renderApp(fixtureData());
    await first.user.click(tab('Brands'));
    await act(() => new Promise((r) => setTimeout(r, 500)));
    expect((await get('comptes-app-data'))?.ui).toEqual({ tab: 'brands' });
    first.unmount();
    await renderApp('keep');
    expect(tab('Brands')).toHaveAttribute('aria-current', 'page');
  });
});

describe('extract import', () => {
  const upload = async (text: string) => {
    const { user, container } = await renderApp(fixtureData());
    const input = container.querySelector<HTMLInputElement>('input[accept^=".ofx"]')!;
    await user.upload(input, new File([text], 'next.ofx', { type: 'application/x-ofx' }));
  };

  it('skips operations re-exported under new bank ids and trusts the overlap', async () => {
    await upload(fixtureOfx().replaceAll('<FITID>F', '<FITID>G'));
    expect(await screen.findByRole('status')).toHaveTextContent(/0 new operations, 97 already known · overlap .* \(100% confidence\)/);
    expect(screen.getByRole('alert')).toHaveTextContent('97 known operations came with a different bank id');
  });

  it('warns with a confidence score when the overlap does not match', async () => {
    await upload(fixtureOfx().replaceAll('<FITID>F', '<FITID>H').replaceAll('<NAME>', '<NAME>OTHER '));
    expect(await screen.findByRole('alert')).toHaveTextContent(/suspicious overlap .* only 0\/97 operations found again \(0% confidence\)/);
  });
});
