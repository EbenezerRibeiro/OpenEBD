import { useState } from 'react';
import { CloudDownload, KeyRound, X } from 'lucide-react';
import { decodificarConvite, type ConviteEquipePayload } from '../domain/invite.ts';
import { reconciliarPosSync } from '../domain/sync.ts';
import { normalizarTursoHttpUrl, sincronizarComTurso } from '../domain/turso.ts';
import { calcularDatasTrimestre, criarTrimestre, isNotDeleted } from '../domain/business.ts';
import { criarClasse } from '../domain/attendance.ts';
import { useApp } from '../context/AppContext.tsx';
import { useCamadaVoltar } from '../utils/voltar.ts';

function extrairServidor(url?: string): string {
  try {
    return url ? new URL(normalizarTursoHttpUrl(url)).host : '';
  } catch {
    return '';
  }
}

export function InviteAcceptModal({
  textoInicial = '',
  onClose,
  onAccepted,
}: {
  /** Link recebido de fora do app: é apenas preenchido, quem aceita é o usuário. */
  textoInicial?: string;
  onClose: () => void;
  onAccepted: (convite: ConviteEquipePayload) => void;
}) {
  const { state, updateState } = useApp();
  useCamadaVoltar(true, onClose);
  const [texto, setTexto] = useState(textoInicial);
  const [pinDigitado, setPinDigitado] = useState('');
  const [cienteEnvio, setCienteEnvio] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const lido = texto.trim() ? decodificarConvite(texto) : null;
  const previa = lido?.success ? lido.convite : null;
  const servidor = previa?.tursoToken ? extrairServidor(previa.tursoUrl) : '';
  const trocaServidor = servidor !== '' && servidor !== extrairServidor(state.byobSync?.url);
  const qtdPessoas = state.pessoas.filter(isNotDeleted).length;
  const temDadosLocais = state.trimestres.some(isNotDeleted) || qtdPessoas > 0;
  const enviaDadosLocais = trocaServidor && temDadosLocais;
  // Um convite não pode servir de atalho para o PIN já configurado neste aparelho.
  const pinExigido =
    previa?.cargo === 'secretaria' || trocaServidor
      ? (state.igreja.pinSecretaria ?? state.igreja.pinProfessores)
      : previa
        ? state.igreja.pinProfessores
        : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);

    const decoded = decodificarConvite(texto);
    if (!decoded.success) {
      setErro(decoded.error);
      return;
    }

    const convite = decoded.convite;
    if (pinExigido && pinDigitado !== pinExigido) {
      setPinDigitado('');
      setErro('PIN incorreto. Digite o PIN configurado neste aparelho.');
      return;
    }
    if (enviaDadosLocais && !cienteEnvio) {
      setErro('Confirme o envio dos dados deste aparelho para continuar.');
      return;
    }
    setCarregando(true);

    try {
      let nextState = state;
      if (!temDadosLocais) {
        nextState = {
          ...nextState,
          igreja: { ...nextState.igreja, nome: convite.igreja || state.igreja.nome },
        };
      }

      // Se o convite incluir credenciais Turso, já baixa os dados da igreja automaticamente
      if (convite.tursoUrl && convite.tursoToken) {
        const resSync = await sincronizarComTurso(
          nextState,
          convite.tursoUrl,
          convite.tursoToken,
        );
        if (!resSync.success) {
          setErro(
            `Convite lido, mas não foi possível baixar os dados da nuvem: ${resSync.error}`,
          );
          setCarregando(false);
          return;
        }
        nextState = resSync.state;
      }

      // Garante um trimestre e a classe do convite caso o dispositivo esteja zerado (modo offline)
      if (nextState.trimestres.filter(isNotDeleted).length === 0) {
        const hoje = new Date();
        const datas = calcularDatasTrimestre(
          hoje.getFullYear(),
          Math.floor(hoje.getMonth() / 3) + 1,
        );
        nextState = {
          ...nextState,
          trimestres: [
            ...nextState.trimestres,
            criarTrimestre({
              ...datas,
              ativo: true,
            }),
          ],
        };
      }

      if (
        convite.classeId &&
        convite.classeNome &&
        !nextState.classes.some((c) => c.id === convite.classeId && isNotDeleted(c))
      ) {
        const cls = criarClasse({ nome: convite.classeNome });
        cls.id = convite.classeId;
        nextState = {
          ...nextState,
          classes: [...nextState.classes, cls],
        };
      }

      const recebido = nextState;
      await updateState((atual) => reconciliarPosSync(state, atual, recebido));
      onAccepted(convite);
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div
      className="janela-fundo fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[2px] px-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant p-6 flex flex-col gap-4 shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Entrar com Convite
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Cole a mensagem ou o link de convite enviado pela secretaria no WhatsApp.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full hover:bg-surface-container flex items-center justify-center text-on-surface-variant"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <textarea
          rows={4}
          autoFocus
          value={texto}
          onChange={(e) => {
            setErro(null);
            setCienteEnvio(false);
            setTexto(e.target.value);
          }}
          placeholder="Cole aqui a mensagem do WhatsApp ou o código openebd://convite?data=..."
          className="w-full rounded-xl border border-outline-variant bg-surface-container-low p-3 font-mono text-label-sm text-on-surface focus:border-apple-blue focus:outline-none"
        />

        {previa && (
          <dl className="rounded-xl bg-surface-container-low border border-outline-variant px-3.5 py-3 font-body text-body-sm text-on-surface flex flex-col gap-1">
            <div>
              <dt className="inline text-on-surface-variant">Igreja: </dt>
              <dd className="inline break-words">{previa.igreja}</dd>
            </div>
            <div>
              <dt className="inline text-on-surface-variant">Acesso: </dt>
              <dd className="inline">
                {previa.nome} ({previa.cargo === 'secretaria' ? 'Secretaria' : 'Professor'})
              </dd>
            </div>
            {servidor && (
              <div>
                <dt className="inline text-on-surface-variant">Servidor dos dados: </dt>
                <dd className="inline break-all font-mono text-label-sm">{servidor}</dd>
              </div>
            )}
          </dl>
        )}

        {enviaDadosLocais && (
          <label className="flex items-start gap-2.5 rounded-xl bg-warning-container text-on-warning-container px-3.5 py-3 font-body text-body-sm cursor-pointer">
            <input
              type="checkbox"
              checked={cienteEnvio}
              onChange={(e) => setCienteEnvio(e.target.checked)}
              className="mt-1 shrink-0"
            />
            <span>
              Os dados deste aparelho ({qtdPessoas} pessoa(s), pedidos, finanças e PINs) serão
              enviados para <strong className="break-all">{servidor}</strong>. Só continue se o
              convite veio da sua igreja.
            </span>
          </label>
        )}

        {pinExigido && (
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pinDigitado}
            onChange={(e) => setPinDigitado(e.target.value.replace(/\D/g, ''))}
            aria-label="PIN deste aparelho"
            placeholder="PIN deste aparelho"
            className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-body-md text-on-surface"
          />
        )}

        {erro && (
          <p className="font-label text-label-sm text-error bg-error-container/50 rounded-xl px-3 py-2">
            {erro}
          </p>
        )}

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={carregando}
            className="min-h-10 px-4 rounded-full border border-outline-variant font-label text-label-md text-on-surface-variant"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={carregando || !texto.trim() || (enviaDadosLocais && !cienteEnvio)}
            className="min-h-10 px-5 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <CloudDownload className="w-4 h-4" />
            {carregando ? 'Conectando...' : 'Entrar agora'}
          </button>
        </div>
      </form>
    </div>
  );
}
