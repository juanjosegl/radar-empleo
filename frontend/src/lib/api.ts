import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// Tipos del contrato de la API NestJS: si el backend cambia una respuesta, el panel deja de compilar.
import type { ErrorResponse, JobsResponse, Profile, SaveSettingsResponse, SettingsResponse } from '../../../backend/src/contract.ts';
import { CONFIG } from '../config.ts';

export type { PanelJob, Profile, Skill } from '../../../backend/src/contract.ts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly errors: string[],
  ) {
    super(errors.join('. ') || `HTTP ${status}`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${CONFIG.apiUrl}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (body as Partial<ErrorResponse>).errors ?? []);
  return body as T;
}

export const useJobs = () => useQuery({ queryKey: ['jobs'], queryFn: () => request<JobsResponse>('/jobs'), staleTime: 60_000 });

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => request<SettingsResponse>('/settings'), staleTime: Infinity });

export function useSaveProfile(token: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (profile: Profile) =>
      request<SaveSettingsResponse>('/settings', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(profile),
      }),
    onSuccess: ({ profile }) => client.setQueryData<SettingsResponse>(['settings'], (old) => old && { ...old, profile }),
  });
}
