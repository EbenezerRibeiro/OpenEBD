import { useState } from 'react';
import { CloudDownload, KeyRound, X } from 'lucide-react';
import { decodificarConvite, type ConviteEquipePayload } from '../domain/invite.ts';
import { sincronizarComTurso } from '../domain/turso.ts';
import { criarTrimestre, isNotDeleted } from '../domain/business.ts';
import { criarClasse } from '../domain/attendance.ts';
import { saveAppState } from '../storage/db.ts';
import { useApp } from '../context/AppContext.tsx';

export function InviteAcceptModal({
  onClose,
  onAccepted,
}: {
  onClose: () => void;
  onAccepted: (convite: ConviteEquipePayload) => void;
}) {
  const { state, updateState } = useApp();
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);

    const decoded = decodificarConvite(texto);
    if (!decoded.success) {
      setErro(decoded.error);
      return;
    }

    const convite = decoded.convite;
    setCarregando(true);

    try {
      let nextState = {
        ...state,
        igreja: {
          ...state.igreja,
          nome: convite.igreja || state.igreja.nome,
        },
      };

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
        const ano = hoje.getFullYear();
        const num = Math.floor(hoje.getMonth() / 3) + 1;
        const limite = new Date(hoje.getTime() + 15 * 86400000).toISOString().slice(0, 10);
        nextState = {
          ...nextState,
          trimestres: [
            ...nextState.trimestres,
            criarTrimestre({
              nome: `${num}º Trimestre ${ano}`,
              ano,
              numero: num,
              dataLimitePedido: limite,
              dataPrevisaoChegada: '',
              dataInicioAulas: '',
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

      await saveAppState(nextState);
      await updateState(() => nextState);
      onAccepted(convite);
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[2px] px-4"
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
            setTexto(e.target.value);
          }}
          placeholder="Cole aqui a mensagem do WhatsApp ou o código openebd://convite?data=..."
          className="w-full rounded-xl border border-outline-variant bg-surface-container-low p-3 font-mono text-label-sm text-on-surface focus:border-apple-blue focus:outline-none"
        />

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
            disabled={carregando || !texto.trim()}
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
