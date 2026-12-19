import type { UseQueryResult } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { JobsResponse } from '../../../backend/src/contract.ts';
import i18n from '../i18n/index.ts';
import { job } from '../test/fixtures.ts';
import { JobsPanel } from './JobsPanel.tsx';

const data: JobsResponse = {
  updatedAt: '2026-12-19T00:00:00Z',
  stale: false,
  source: { name: 'Get on Board', url: 'https://www.getonbrd.com' },
  jobs: [job(1, { score: 92, title: 'Full Stack NestJS', skills: ['NestJS', 'React'] }), job(2, { score: 65, title: 'Backend Java', skills: ['Java'] })],
};
const query = { isPending: false, isError: false, isSuccess: true, data } as UseQueryResult<JobsResponse>;

describe('JobsPanel', () => {
  it('muestra las ofertas y las filtra por tecnología', async () => {
    await i18n.changeLanguage('es');
    render(<JobsPanel query={query} />);
    expect(screen.getByText('2 de 2 ofertas')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Java' }));
    expect(screen.getByText('1 de 2 ofertas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Backend Java' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Full Stack NestJS' })).not.toBeInTheDocument();
  });

  it('traduce el desglose del puntaje al cambiar de idioma', async () => {
    await i18n.changeLanguage('en');
    render(<JobsPanel query={query} />);
    const card = screen.getByRole('link', { name: 'Full Stack NestJS' }).closest('li')!;
    expect(within(card).getByText('100% remote')).toBeInTheDocument();
    expect(within(card).getByText('+20')).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'Score 92 out of 100' })).toBeInTheDocument();
  });
});
