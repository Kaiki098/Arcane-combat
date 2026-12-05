import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GESTURE_DISPLAY_NAMES, SEAL_DEFINITIONS } from '../../config/seals';
import { normalizeRoomCode } from '../../network/RemoteProtocol';
import { StateDiffEncoder } from '../../network/StateDiffEncoder';
import { WebRtcSignalingTransport } from '../../network/WebRtcSignalingTransport';
import { EventBus } from '../../systems/EventBus';
import type { ExploreAction } from '../../types/game';
import type { RemoteStatusEvent } from '../../types/remote';
import type { CameraStatus, RecognizedGesture } from '../../types/vision';
import { CameraManager } from '../../vision/CameraManager';
import { GestureRecognizer } from '../../vision/GestureRecognizer';
import { HandTracker } from '../../vision/HandTracker';
import { OpenCvProcessor } from '../../vision/OpenCvProcessor';
import { VisionOverlay } from '../../vision/VisionOverlay';
import { VisionService } from '../../vision/VisionService';

const MODE_LABELS: Record<RemoteStatusEvent['mode'], string> = {
  disconnected: 'Desconectado',
  signaling: 'Conectando ao PC/TV...',
  webrtc_p2p: 'P2P WebRTC',
  ws_relay: 'Relay WebSocket',
  error: 'Erro de conexão',
};

export const MobileControllerApp: React.FC<{ initialRoomCode: string }> = ({
  initialRoomCode,
}) => {
  const cleanCode = normalizeRoomCode(initialRoomCode) ?? initialRoomCode.toUpperCase();
  const [roomCode, setRoomCode] = useState(cleanCode);
  const [inputCode, setInputCode] = useState(cleanCode);
  const [status, setStatus] = useState<RemoteStatusEvent>({
    mode: 'disconnected',
    roomCode: cleanCode,
    peerConnected: false,
    latencyMs: null,
  });
  const [camStatus, setCamStatus] = useState<CameraStatus>('idle');
  const [camError, setCamError] = useState<string | null>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [claheEnabled, setClaheEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<'dpad' | 'seals'>('dpad');

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const gestureTextRef = useRef<HTMLSpanElement>(null);

  const services = useMemo(() => {
    const eventBus = new EventBus();
    const camera = new CameraManager();
    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = 240;
    overlayCanvas.height = 180;

    const visionService = new VisionService({
      camera,
      processor: new OpenCvProcessor(),
      tracker: new HandTracker(),
      recognizer: new GestureRecognizer(),
      overlay: new VisionOverlay(overlayCanvas),
      eventBus,
    });
    const transport = new WebRtcSignalingTransport();
    const encoder = new StateDiffEncoder();

    return { eventBus, camera, overlayCanvas, visionService, transport, encoder };
  }, []);

  useEffect(() => {
    document.body.classList.remove('in-sanctuary', 'in-combat');
    document.body.classList.add('in-mobile-controller');

    const host = canvasHostRef.current;
    if (host) {
      services.overlayCanvas.className = 'mobile-cam-canvas';
      host.innerHTML = '';
      host.appendChild(services.overlayCanvas);
    }
  }, [services]);

  useEffect(() => {
    const unsubStatus = services.transport.onStatus(setStatus);
    const unsubCamStatus = services.eventBus.on('vision:status', (evt) => {
      setCamStatus(evt.status);
      if (evt.status === 'error' || evt.status === 'denied') {
        setCamError(evt.message ?? 'Permissão de câmera indisponível.');
      } else {
        setCamError(null);
      }
    });
    const unsubFrame = services.eventBus.on('vision:frame', (snap) => {
      if (gestureTextRef.current) {
        gestureTextRef.current.textContent = snap.handDetected
          ? GESTURE_DISPLAY_NAMES[snap.stableGesture]
          : 'Aguardando mão...';
      }
      const pkt = services.encoder.encode(snap);
      if (pkt) {
        services.transport.send(pkt);
      }
    });

    void services.transport.connect(roomCode, 'controller');

    return () => {
      unsubStatus();
      unsubCamStatus();
      unsubFrame();
      services.visionService.stop();
      services.transport.disconnect();
    };
  }, [roomCode, services]);

  const toggleCamera = async () => {
    setCamError(null);
    if (services.visionService.isRunning()) {
      services.visionService.stop();
      services.transport.send({ t: 'g', g: 'none' });
    } else {
      try {
        await services.visionService.start();
      } catch (err) {
        setCamError(err instanceof Error ? err.message : 'Falha ao iniciar câmera.');
      }
    }
  };

  const toggleFacing = async () => {
    const next = facing === 'user' ? 'environment' : 'user';
    setFacing(next);
    services.camera.setFacingMode(next);
    if (services.visionService.isRunning()) {
      services.visionService.stop();
      await services.visionService.start().catch(() => {});
    }
  };

  const toggleClahe = () => {
    const next = !services.visionService.isClaheEnabled();
    services.visionService.setClaheEnabled(next);
    setClaheEnabled(next);
  };

  const sendExplore = (action: ExploreAction) => {
    services.transport.send({ t: 'e', a: action });
  };

  const sendTouchGesture = (gesture: RecognizedGesture) => {
    if (gestureTextRef.current) {
      gestureTextRef.current.textContent =
        gesture === 'none' ? 'Pronto' : `Touch: ${GESTURE_DISPLAY_NAMES[gesture]}`;
    }
    services.transport.send({ t: 'g', g: gesture });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeRoomCode(inputCode);
    if (normalized) {
      setRoomCode(normalized);
    }
  };

  return (
    <div className="mobile-controller-root">
      <header className="mobile-ctrl-header">
        <div>
          <span className="sanctuary-brand">ARCANE CONTROLE</span>
          <small className="mobile-ctrl-sub">
            Sala {roomCode} · {MODE_LABELS[status.mode]}
            {status.latencyMs !== null ? ` (${status.latencyMs}ms)` : ''}
          </small>
        </div>
        <span
          className={`webcam-badge ${status.peerConnected ? 'status-active' : 'status-requesting'}`}
        >
          {status.peerConnected ? 'Conectado' : 'Pareando'}
        </span>
      </header>

      <section className="mobile-cam-section">
        <div className="mobile-cam-viewport">
          <div ref={canvasHostRef} className="mobile-cam-host" />
          {camStatus !== 'active' && (
            <div className="mobile-cam-placeholder">
              <p>{camError ?? 'Ligue a câmera ou use os botões touch abaixo'}</p>
              <button type="button" className="sanctuary-cta sanctuary-cta-sm" onClick={toggleCamera}>
                LIGAR CÂMERA DO CELULAR
              </button>
            </div>
          )}
        </div>

        <div className="mobile-cam-bar">
          <span ref={gestureTextRef} className="webcam-gesture">
            Aguardando mão...
          </span>
          <div className="mobile-cam-actions">
            <button type="button" className="arcane-btn" onClick={toggleFacing}>
              {facing === 'user' ? 'Frontal' : 'Traseira'}
            </button>
            <button
              type="button"
              className={`arcane-btn ${claheEnabled ? 'active' : ''}`}
              onClick={toggleClahe}
            >
              CLAHE
            </button>
            {camStatus === 'active' && (
              <button type="button" className="arcane-btn danger" onClick={toggleCamera}>
                Parar
              </button>
            )}
          </div>
        </div>
      </section>

      <nav className="mobile-tabs-bar" aria-label="Modo de controle">
        <button
          type="button"
          className={`arcane-btn ${activeTab === 'dpad' ? 'active' : ''}`}
          onClick={() => setActiveTab('dpad')}
        >
          Exploração (D-Pad)
        </button>
        <button
          type="button"
          className={`arcane-btn ${activeTab === 'seals' ? 'active' : ''}`}
          onClick={() => setActiveTab('seals')}
        >
          Selos Touch (Combate)
        </button>
      </nav>

      {activeTab === 'dpad' ? (
        <section className="mobile-dpad-grid" aria-label="Controles de movimento">
          <button type="button" className="arcane-btn" onClick={() => sendExplore('turn_left')}>
            ↶ Girar Esq
          </button>
          <button type="button" className="sanctuary-cta" onClick={() => sendExplore('forward')}>
            ↑ Avançar
          </button>
          <button type="button" className="arcane-btn" onClick={() => sendExplore('turn_right')}>
            ↷ Girar Dir
          </button>
          <button type="button" className="arcane-btn" onClick={() => sendExplore('strafe_left')}>
            ← Passo
          </button>
          <button type="button" className="arcane-btn" onClick={() => sendExplore('backward')}>
            ↓ Recuar
          </button>
          <button type="button" className="arcane-btn" onClick={() => sendExplore('strafe_right')}>
            Passo →
          </button>
          <button
            type="button"
            className="arcane-btn mobile-disarm-wide"
            onClick={() => sendExplore('disarm')}
          >
            ✦ Dissipar Armadilha / Interagir
          </button>
        </section>
      ) : (
        <section className="mobile-seals-grid" aria-label="Botões de selos elementais">
          {(['fire', 'ice', 'lightning'] as const).map((el) => {
            const def = SEAL_DEFINITIONS[el];
            return (
              <button
                key={el}
                type="button"
                className="arcane-btn mobile-seal-btn"
                style={{ borderColor: def.cssColor }}
                onPointerDown={() => sendTouchGesture(def.gesture)}
                onPointerUp={() => sendTouchGesture('none')}
                onPointerCancel={() => sendTouchGesture('none')}
              >
                <span>{def.glyph}</span>
                <strong>{def.name}</strong>
              </button>
            );
          })}
          <button
            type="button"
            className="sanctuary-cta mobile-cast-btn"
            onPointerDown={() => sendTouchGesture('open_palm')}
            onPointerUp={() => sendTouchGesture('none')}
            onPointerCancel={() => sendTouchGesture('none')}
          >
            🖐️ LANÇAR MAGIA
          </button>
          <button
            type="button"
            className="arcane-btn danger"
            onPointerDown={() => sendTouchGesture('closed_fist')}
            onPointerUp={() => sendTouchGesture('none')}
            onPointerCancel={() => sendTouchGesture('none')}
          >
            ✊ Reiniciar Selos
          </button>
        </section>
      )}

      <form className="mobile-room-switch" onSubmit={handleJoinRoom}>
        <input
          type="text"
          maxLength={12}
          value={inputCode}
          onChange={(e) => setInputCode(e.target.value.toUpperCase())}
          aria-label="Trocar código da sala"
        />
        <button type="submit" className="arcane-btn">
          Reconectar
        </button>
      </form>
    </div>
  );
};
