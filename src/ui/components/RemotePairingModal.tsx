import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { buildControllerPairingUrl } from '../../network/RemoteHostBridge';
import type { RemoteStatusEvent } from '../../types/remote';
import { useGameServices } from '../context/GameContext';

interface RemotePairingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MODE_LABELS: Record<RemoteStatusEvent['mode'], string> = {
  disconnected: 'Desconectado',
  signaling: 'Aguardando celular...',
  webrtc_p2p: 'Conectado via WebRTC P2P',
  ws_relay: 'Conectado via WebSocket Relay',
  error: 'Erro de conexão',
};

export const RemotePairingModal: React.FC<RemotePairingModalProps> = ({ isOpen, onClose }) => {
  const { remoteBridge } = useGameServices();
  const [status, setStatus] = useState<RemoteStatusEvent>(() => remoteBridge.getStatus());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return remoteBridge.onStatus(setStatus);
  }, [remoteBridge]);

  useEffect(() => {
    if (!isOpen) return;
    if (!remoteBridge.getStatus().roomCode) {
      void remoteBridge.startSession();
    }
  }, [isOpen, remoteBridge]);

  const pairingUrl = status.roomCode ? buildControllerPairingUrl(status.roomCode) : '';

  useEffect(() => {
    if (!pairingUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    void QRCode.toDataURL(pairingUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#100D1C', light: '#FFF1D0' },
    }).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [pairingUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!pairingUrl) return;
    try {
      await navigator.clipboard.writeText(pairingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleNewCode = () => {
    void remoteBridge.startSession();
  };

  const handleDisconnect = () => {
    remoteBridge.stopSession();
    onClose();
  };

  return (
    <div className="pause-menu-panel" role="dialog" aria-label="Parear Celular">
      <div className="pause-menu-card remote-pairing-card">
        <div className="grimoire-header">
          <span className="webcam-title">USAR CELULAR COMO CONTROLE / CÂMERA</span>
          <button type="button" className="arcane-btn combat-menu-btn" onClick={onClose}>
            FECHAR
          </button>
        </div>

        <p className="pause-menu-sub">
          Escaneie o QR Code no celular para usar a câmera e/ou controles na tela sem instalar nada.
        </p>

        <div className="remote-pairing-body">
          <div className="remote-qr-box">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Code para conectar celular" className="remote-qr-img" />
            ) : (
              <div className="remote-qr-loading">Gerando QR...</div>
            )}
          </div>

          <div className="remote-pairing-info">
            <div className="prog-stat-card">
              <small>Código da Sala</small>
              <strong>{status.roomCode ?? '------'}</strong>
            </div>

            <div className="remote-status-pill">
              <span>{MODE_LABELS[status.mode]}</span>
              {status.latencyMs !== null && <strong>{status.latencyMs} ms</strong>}
            </div>

            {status.error && <p className="remote-error-text">{status.error}</p>}

            <div className="remote-url-box">
              <input
                type="text"
                readOnly
                value={pairingUrl}
                aria-label="URL de pareamento"
                onFocus={(e) => e.currentTarget.select()}
              />
              <button type="button" className="arcane-btn" onClick={handleCopy}>
                {copied ? 'Copiado!' : 'Copiar'}
              </button>
            </div>
          </div>
        </div>

        <div className="start-actions-row">
          <button type="button" className="arcane-btn" onClick={handleNewCode}>
            Gerar Novo Código
          </button>
          {status.roomCode && (
            <button type="button" className="arcane-btn danger" onClick={handleDisconnect}>
              Encerrar Pareamento
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
