import React, { useEffect, useRef, useState } from 'react';
import { GESTURE_DISPLAY_NAMES } from '../../config/seals';
import type { RemoteStatusEvent } from '../../types/remote';
import type { CameraStatusEvent } from '../../types/vision';
import { useGameServices } from '../context/GameContext';

const STATUS_LABELS: Record<CameraStatusEvent['status'], string> = {
  idle: 'Inativa',
  requesting: 'Iniciando...',
  active: 'Ativa',
  denied: 'Negada',
  error: 'Erro',
  stopped: 'Desligada',
};

export const WebcamPanel: React.FC<{ onOpenRemotePairing?: () => void }> = ({
  onOpenRemotePairing,
}) => {
  const { visionService, eventBus, overlayCanvas, remoteBridge } = useGameServices();
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<HTMLSpanElement>(null);
  const motionRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<CameraStatusEvent['status']>(
    visionService.isRunning() ? 'active' : 'idle',
  );
  const [claheEnabled, setClaheEnabled] = useState(() => visionService.isClaheEnabled());
  const [remoteStatus, setRemoteStatus] = useState<RemoteStatusEvent>(() =>
    remoteBridge.getStatus(),
  );

  useEffect(() => {
    return remoteBridge.onStatus(setRemoteStatus);
  }, [remoteBridge]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    overlayCanvas.className = 'webcam-canvas';
    host.innerHTML = '';
    host.appendChild(overlayCanvas);
  }, [overlayCanvas]);

  useEffect(() => {
    const unsubStatus = eventBus.on('vision:status', (evt) => {
      setStatus(evt.status);
    });
    const unsubFrame = eventBus.on('vision:frame', (snap) => {
      if (gestureRef.current) {
        gestureRef.current.textContent = snap.handDetected
          ? GESTURE_DISPLAY_NAMES[snap.stableGesture]
          : 'Sem mão';
      }
      if (motionRef.current) {
        const pct = Math.min(100, Math.round(snap.motionEnergy * 100));
        motionRef.current.style.width = `${pct}%`;
      }
    });
    return () => {
      unsubStatus();
      unsubFrame();
    };
  }, [eventBus]);

  const handleToggleClahe = () => {
    const next = !visionService.isClaheEnabled();
    visionService.setClaheEnabled(next);
    setClaheEnabled(next);
  };

  const handleToggleCamera = async () => {
    if (visionService.isRunning()) {
      visionService.stop();
    } else {
      await visionService.start().catch(() => {});
    }
  };

  return (
    <aside className="webcam-panel">
      <div className="webcam-header">
        <span className="webcam-title">VISÃO ARCANA</span>
        <span className={`webcam-badge ${remoteStatus.peerConnected ? 'status-active' : `status-${status}`}`}>
          {remoteStatus.peerConnected
            ? remoteStatus.mode === 'webrtc_p2p'
              ? 'Celular P2P'
              : 'Celular WS'
            : STATUS_LABELS[status]}
        </span>
      </div>
      <div className="webcam-viewport">
        <div ref={canvasHostRef} className="webcam-canvas-host" />
        {status !== 'active' && (
          <div className="webcam-placeholder">
            <span>
              {remoteStatus.peerConnected
                ? `Celular conectado (${remoteStatus.latencyMs ?? '--'} ms)`
                : `Câmera ${STATUS_LABELS[status]}`}
            </span>
          </div>
        )}
      </div>
      <div className="webcam-meta">
        <span ref={gestureRef} className="webcam-gesture">
          Sem mão
        </span>
        <div className="webcam-motion-track">
          <div ref={motionRef} className="webcam-motion-bar" />
        </div>
      </div>
      <div className="webcam-controls">
        <button
          type="button"
          className={`arcane-btn ${claheEnabled ? 'active' : ''}`}
          onClick={handleToggleClahe}
        >
          {claheEnabled ? 'CLAHE: ON' : 'CLAHE: OFF'}
        </button>
        <button type="button" className="arcane-btn" onClick={handleToggleCamera}>
          {status === 'active' ? 'Desligar' : 'Ligar'}
        </button>
      </div>
      {onOpenRemotePairing && (
        <button
          type="button"
          className={`arcane-btn webcam-remote-btn ${remoteStatus.peerConnected ? 'active' : ''}`}
          onClick={onOpenRemotePairing}
        >
          {remoteStatus.peerConnected ? `Celular (${remoteStatus.roomCode})` : 'Usar Celular (QR)'}
        </button>
      )}
    </aside>
  );
};
