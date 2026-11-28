import { PASSWORD_RESET_URL } from '../src/lib/passwordRecoveryConfig';
export function createPasswordResetFlow(client, href) {
  let phase = 'checking', busy = false;
  const url = new URL(href), hash = new URLSearchParams(url.hash.slice(1));
  return {
    get phase() { return phase; },
    async verify() {
      if (phase !== 'checking') return phase === 'ready';
      const access_token = hash.get('access_token'), refresh_token = hash.get('refresh_token');
      if (hash.get('error') || url.searchParams.has('error') || hash.get('type') !== 'recovery' || !access_token || !refresh_token) { phase = 'invalid'; return false; }
      try {
        const { error } = await client.auth.setSession({ access_token, refresh_token });
        if (error) throw error;
        const { data, error: userError } = await client.auth.getUser();
        if (userError || !data?.user?.id) throw Error('invalid');
        phase = 'ready'; return true;
      } catch { phase = 'invalid'; return false; }
    },
    async change(password, confirmation) {
      if (busy) throw Error('Attendi il salvataggio in corso.');
      if (phase !== 'ready') throw Error('Richiedi una nuova email di recupero.');
      if (password.length < 8) throw Error('Scegli una password di almeno 8 caratteri.');
      if (password !== confirmation) throw Error('Le due password non coincidono.');
      busy = true;
      try {
        const { error } = await client.auth.updateUser({ password });
        if (error) {
          if ([401,403].includes(error.status)) { phase = 'invalid'; throw Error('Il link è scaduto. Richiedi una nuova email.'); }
          throw Error(error.code === 'weak_password' ? 'Scegli una password più sicura e diversa da quelle comuni.' : 'Password non aggiornata. Riprova fra poco.');
        }
        phase = 'success';
        // This client has no stored session: never sign out the app or another browser account.
        try { await client.auth.signOut({ scope: 'local' }); } catch {}
      } finally { busy = false; }
    },
    async request(email) {
      if (busy) throw Error('Attendi la richiesta in corso.');
      const address = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw Error('Inserisci un indirizzo email valido.');
      busy = true;
      try {
        const { error } = await client.auth.resetPasswordForEmail(address, { redirectTo: PASSWORD_RESET_URL });
        if (error) throw Error(error.status === 429 ? 'Attendi un minuto e riprova.' : 'Non riesco a inviare l’email. Riprova fra poco.');
      } finally { busy = false; }
    }
  };
}
