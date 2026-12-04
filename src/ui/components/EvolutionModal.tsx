import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SEAL_DEFINITIONS, gestureToSeal } from '../../config/seals';
import type { RewardCard } from '../../systems/ProgressionSystem';
import type { RewardOfferEvent } from '../../types/events';
import type { RecognizedGesture } from '../../types/vision';
import { useGameServices } from '../context/GameContext';

export const EvolutionModal: React.FC = () => {
  const { eventBus } = useGameServices();
  const [offer, setOffer] = useState<RewardOfferEvent | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const lastGestureRef = useRef<RecognizedGesture>('none');

  const confirmCard = useCallback(
    (card: RewardCard | undefined) => {
      if (!card) return;
      setOffer(null);
      eventBus.emit('reward:chosen', card);
    },
    [eventBus],
  );

  useEffect(() => {
    const unsubOffer = eventBus.on('reward:offer', (evt) => {
      lastGestureRef.current = evt.initialGesture;
      setSelectedIndex(0);
      setOffer(evt);
    });
    const unsubOver = eventBus.on('game:over', () => {
      setOffer(null);
    });
    return () => {
      unsubOffer();
      unsubOver();
    };
  }, [eventBus]);

  useEffect(() => {
    if (!offer) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === '1' && offer.cards.length >= 1) {
        setSelectedIndex(0);
      } else if (e.key === '2' && offer.cards.length >= 2) {
        setSelectedIndex(1);
      } else if (e.key === '3' && offer.cards.length >= 3) {
        setSelectedIndex(2);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        confirmCard(offer.cards[selectedIndex] ?? offer.cards[0]);
      }
    };

    const unsubVision = eventBus.on('vision:frame', (snap) => {
      const effective: RecognizedGesture = snap.handDetected ? snap.stableGesture : 'none';
      if (effective === lastGestureRef.current) return;
      lastGestureRef.current = effective;

      if (effective === 'open_palm') {
        confirmCard(offer.cards[selectedIndex] ?? offer.cards[0]);
        return;
      }

      if (offer.mode === 'forced') return;
      const element = gestureToSeal(effective);
      if (!element) return;
      const idx = ['fire', 'ice', 'lightning'].indexOf(element);
      if (idx >= 0 && idx < offer.cards.length) {
        setSelectedIndex(idx);
      }
    });

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unsubVision();
    };
  }, [offer, selectedIndex, eventBus, confirmCard]);

  if (!offer) return null;

  const selectedCard = offer.cards[selectedIndex] ?? offer.cards[0];
  const gestureHints = ['☝️ (1)', '3️⃣ (2)', '🤙 (3)'];

  return (
    <div className="evolution-overlay" role="dialog" aria-label="Escolha de Evolução">
      <div className="evolution-modal-card">
        <div className="grimoire-header">
          <span className="webcam-title">
            {offer.mode === 'shrine'
              ? 'ALTAR ELEMENTAL'
              : offer.mode === 'secret_cache'
                ? 'TESOURO OCULTO'
                : offer.isBossRoom
                  ? 'BENÇÃO DO GUARDIÃO'
                  : 'EVOLUÇÃO ARCANA'}
          </span>
          <span className="sanctuary-level-pill">
            Andar {offer.floor} · Sala {offer.roomNumber}/{offer.totalRoomsInFloor}
          </span>
        </div>

        <div className="evolution-cards-grid">
          {offer.cards.map((card, idx) => {
            const isSelected = idx === selectedIndex;
            const elementColor = card.element ? SEAL_DEFINITIONS[card.element].cssColor : undefined;
            return (
              <button
                key={card.id}
                type="button"
                className={`evolution-card-btn ${isSelected ? 'is-selected' : ''}`}
                style={elementColor && isSelected ? { borderColor: elementColor } : undefined}
                onClick={() => setSelectedIndex(idx)}
                onDoubleClick={() => confirmCard(card)}
              >
                <div className="evolution-card-head">
                  <strong>{card.title}</strong>
                  <span className="evolution-card-key">{gestureHints[idx] ?? idx + 1}</span>
                </div>
                <p>{card.description}</p>
              </button>
            );
          })}
        </div>

        <div className="evolution-confirm-bar">
          <div className="evolution-selected-summary">
            <strong>{selectedCard?.title}</strong>
            <span>Selecione com 1/2/3 ou gestos · Confirme com Enter ou 🖐️</span>
          </div>
          <button
            type="button"
            className="sanctuary-cta sanctuary-cta-sm"
            onClick={() => confirmCard(selectedCard)}
          >
            Confirmar Escolha (Enter / 🖐️)
          </button>
        </div>
      </div>
    </div>
  );
};
