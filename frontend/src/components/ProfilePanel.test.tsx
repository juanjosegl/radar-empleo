import { QueryClient, QueryClientProvider, type UseQueryResult } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SettingsResponse } from '../../../backend/src/contract.ts';
import { DEFAULT_PROFILE } from '../../../backend/src/lib/score.ts';
import i18n from '../i18n/index.ts';
import { ProfilePanel } from './ProfilePanel.tsx';

const settings: SettingsResponse = { profile: DEFAULT_PROFILE, categories: { programming: 'Programación' } };
const query = { isPending: false, isError: false, isSuccess: true, data: settings } as UseQueryResult<SettingsResponse>;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ProfilePanel', () => {
  it('guarda, cuenta el recálculo contra el reloj y recarga las ofertas al terminar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await i18n.changeLanguage('es');
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ profile: body, refreshing: true }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient();
    const refetch = vi.spyOn(client, 'refetchQueries').mockResolvedValue();

    render(
      <QueryClientProvider client={client}>
        <ProfilePanel query={query} session={{ access: 'token', email: 'yo@example.com' }} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText('Puntaje mínimo para avisar por Telegram'), { target: { value: '61' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar y volver a puntuar' })));

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).threshold).toBe(61);
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ authorization: 'Bearer token' });

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(screen.getByText(/Volviendo a puntuar las ofertas · 3[45] s/)).toBeInTheDocument();
    expect(refetch).not.toHaveBeenCalled();

    await act(async () => vi.advanceTimersByTimeAsync(36_000));
    expect(refetch).toHaveBeenCalledWith({ queryKey: ['jobs'] }, { throwOnError: true });
    expect(screen.getByText('Listo: las ofertas ya están puntuadas con el perfil nuevo.')).toBeInTheDocument();
  });
});

describe('ProfilePanel sin sesión', () => {
  afterEach(() => localStorage.clear());

  it('aplica el perfil en el navegador, sin llamar a la API', async () => {
    await i18n.changeLanguage('es');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const onApplied = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProfilePanel query={query} session={null} onApplied={onApplied} />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Perfil del autor')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Puntaje para destacar una oferta'), { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: 'Puntuar ofertas con este perfil' }));

    await vi.waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(JSON.parse(localStorage.getItem('radar.profile') ?? '{}').threshold).toBe(70);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
