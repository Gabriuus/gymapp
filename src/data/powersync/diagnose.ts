import { env } from '@/services/env';
import { supabase } from '@/services/supabase';

/**
 * Diagnóstico do sync: manda o token da sessão atual ao PowerSync (o mesmo destino do sync) e
 * devolve a resposta do servidor em texto. Mostra por que a conexão é recusada (JWT, audiência,
 * Sync Config não publicada...), que o cliente do PowerSync resume como "Connection aborted".
 */
export async function diagnoseSync(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error) return `Sessão: ${error.message}`;
  if (!data.session) return 'Sem sessão ativa.';
  try {
    const response = await fetch(`${env.powersyncUrl}/write-checkpoint2.json?client_id=diagnostico`, {
      headers: { Authorization: `Token ${data.session.access_token}` },
    });
    const body = await response.text();
    return `PowerSync HTTP ${response.status}: ${body.slice(0, 300)}`;
  } catch (e) {
    return `Falha de rede ao chamar o PowerSync: ${e instanceof Error ? e.message : String(e)}`;
  }
}
