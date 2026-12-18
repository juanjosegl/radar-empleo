import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm';
import type { ScoredJob } from './score.ts';

export const MAX_JOBS_PER_RUN = 10; // la primera ejecución encuentra decenas de ofertas: no inundar el chat
const MAX_MESSAGE_LENGTH = 4000; // Telegram admite 4096 caracteres por mensaje

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function formatJob(job: ScoredJob): string {
  return [
    `<b>[${job.score}] ${escapeHtml(job.title)}</b>`,
    escapeHtml(job.company),
    `Por qué: ${escapeHtml(job.reasons.join(' | '))}`,
    `<a href="${escapeHtml(job.url)}">Ver oferta en Get on Board</a>`,
  ].join('\n');
}

// Agrupa las ofertas en el menor número de mensajes posible.
export function buildMessages(jobs: ScoredJob[], panelUrl?: string): string[] {
  const shown = jobs.slice(0, MAX_JOBS_PER_RUN);
  const blocks = shown.map(formatJob);
  if (jobs.length > shown.length) {
    const rest = `Y ${jobs.length - shown.length} ofertas más con puntaje alto`;
    blocks.push(panelUrl ? `${rest} en <a href="${escapeHtml(panelUrl)}">el panel</a>.` : `${rest}.`);
  }

  const messages: string[] = [];
  let current = `Radar de empleo: ${jobs.length} ${jobs.length === 1 ? 'oferta nueva' : 'ofertas nuevas'}`;
  for (const block of blocks) {
    if (current.length + block.length + 2 > MAX_MESSAGE_LENGTH) {
      messages.push(current);
      current = block;
    } else {
      current += `\n\n${block}`;
    }
  }
  messages.push(current);
  return messages;
}

const ssm = new SSMClient({});
let config: { token: string; chatId: string } | undefined;

// Se lee una vez por arranque en frío; el token nunca se registra en los logs.
async function getConfig() {
  if (config) return config;
  const tokenName = process.env.TELEGRAM_TOKEN_PARAM!;
  const chatIdName = process.env.TELEGRAM_CHAT_ID_PARAM!;
  const res = await ssm.send(new GetParametersCommand({ Names: [tokenName, chatIdName], WithDecryption: true }));
  const value = (name: string) => res.Parameters?.find((p) => p.Name === name)?.Value;
  const token = value(tokenName);
  const chatId = value(chatIdName);
  if (!token || !chatId) throw new Error(`Faltan parámetros en SSM: ${res.InvalidParameters?.join(', ')}`);
  config = { token, chatId };
  return config;
}

export async function sendTelegram(messages: string[]): Promise<void> {
  const { token, chatId } = await getConfig();
  for (const text of messages) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }),
    });
    // El mensaje de error no incluye la URL porque contiene el token.
    if (!res.ok) throw new Error(`Telegram respondió ${res.status}: ${await res.text()}`);
  }
}
