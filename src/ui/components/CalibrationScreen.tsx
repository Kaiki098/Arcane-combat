import React, { useEffect, useRef, useState } from 'react';
import { GESTURE_DISPLAY_NAMES } from '../../config/seals';
import type { RecognizedGesture } from '../../types/vision';
import { useGameServices } from '../context/GameContext';

interface CalibrationStep {
  gesture: RecognizedGesture;
  title: string;
  subtitle: string;
}

const STEPS: readonly CalibrationStep[] = [
  { gesture: 'one_finger', title: 'Selo de Fogo', subtitle: 'Indicador levantado' },
  { gesture: 'open_palm', title: 'Lançar Magia', subtitle: 'Mão aberta, dedos estendidos' },
  { gesture: 'closed_fist', title: 'Reiniciar / Dissipar', subtitle: 'Feche todos os dedos' },
];

const HOLD_REQUIRED_MS = 1400;

export const CalibrationScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { visionService, eventBus } = useGameServices();
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [completed, setCompleted] = useState<boolean[]>([false, false, false]);
  const [running, setRunning] = useState(() => visionService.isRunning());
  const gestureTextRef = useRef<HTMLSpanElement>(null);
  const holdStartRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubStatus = eventBus.on('vision:status', (evt) => {
      setRunning(evt.status === 'active');
    });
    const unsubFrame = eventBus.on('vision:frame', (snap) => {
      if (gestureTextRef.current) {
        gestureTextRef.current.textContent = snap.handDetected
          ? GESTURE_DISPLAY_NAMES[snap.stableGesture]
          : 'Nenhuma mão detectada';
      }

      const target = STEPS[stepIndex];
      if (!target || completed[stepIndex]) return;

      if (snap.handDetected && snap.stableGesture === target.gesture) {
        const now = performance.now();
        if (holdStartRef.current === null) holdStartRef.current = now;
        const pct = Math.min(100, Math.round(((now - holdStartRef.current) / HOLD_REQUIRED_MS) * 100));
        setProgress(pct);
        if (pct >= 100) {
          holdStartRef.current = null;
          setCompleted((prev) => {
            const next = [...prev];
            next[stepIndex] = true;
            return next;
          });
          if (stepIndex < STEPS.length - 1) {
            setStepIndex((i) => i + 1);
            setProgress(0);
          }
        }
      } else {
        holdStartRef.current = null;
        setProgress(0);
      }
    });

    return () => {
      unsubStatus();
      unsubFrame();
    };
  }, [eventBus, stepIndex, completed]);

  const toggleCamera = async () => {
    if (visionService.isRunning()) {
      visionService.stop();
    } else {
      await visionService.start().catch(() => {});
    }
  };

  const currentStep = STEPS[stepIndex];
  const allDone = completed.every(Boolean);

  return (
    <section className="sanctuary-screen calibration-screen">
      <div className="sanctuary-hero-card">
        <div className="grimoire-header">
          <span className="webcam-title">CALIBRAÇÃO DE GESTOS</span>
          <button type="button" className="arcane-btn" onClick={toggleCamera}>
            {running ? 'Desligar Webcam' : 'Ligar Webcam'}
          </button>
        </div>

        <div className="calibration-steps-row">
          {STEPS.map((s, idx) => (
            <button
              key={s.gesture}
              type="button"
              className={`arcane-btn ${idx === stepIndex ? 'active' : ''}`}
              onClick={() => {
                holdStartRef.current = null;
                setProgress(0);
                setStepIndex(idx);
              }}
            >
              {completed[idx] ? '✓ ' : `${idx + 1}. `}
              {s.title}
            </button>
          ))}
        </div>

        <div className="calibration-focus-box">
          <h3>{currentStep.title}</h3>
          <p>{currentStep.subtitle}</p>
          <p className="calibration-detected">
            Gesto detectado: <strong ref={gestureTextRef}>Aguardando...</strong>
          </p>
          <div className="calibration-progress-track">
            <div className="calibration-progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="start-actions-row">
          <button type="button" className="sanctuary-cta" onClick={onDone}>
            {allDone ? 'CALIBRAÇÃO CONCLUÍDA — INICIAR' : 'ENTRAR NA TORRE'}
          </button>
        </div>
      </div>
    </section>
  );
};
