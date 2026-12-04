import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import './PageGuide.css';

export function PageGuide({
  stepIndex,
  steps,
  label,
  stepLabel,
  titleId,
  descriptionId,
  closeLabel,
  onClose,
  onMove,
}) {
  const [measurement, setMeasurement] = useState(null);
  const [measuredStep, setMeasuredStep] = useState(null);
  const nextButtonRef = useRef(null);
  const step = steps[stepIndex];
  const spotlightRect = measurement?.stepIndex === stepIndex && measurement.target === step?.target
    ? measurement.rect
    : null;

  useLayoutEffect(() => {
    if (!step) return undefined;

    const target = document.querySelector(step.target);
    if (!target) return undefined;

    target.scrollIntoView?.({ block: 'center', inline: 'nearest' });

    const updateSpotlight = () => {
      const bounds = target.getBoundingClientRect();
      const left = Math.min(Math.max(8, bounds.left - 7), window.innerWidth - 16);
      const top = Math.min(Math.max(8, bounds.top - 7), window.innerHeight - 16);
      const right = Math.max(left + 1, Math.min(window.innerWidth - 8, bounds.right + 7));
      const bottom = Math.max(top + 1, Math.min(window.innerHeight - 8, bounds.bottom + 7));
      const popoverWidth = Math.max(1, Math.min(380, window.innerWidth - 32));
      const popoverHeight = 230;

      setMeasurement({
        stepIndex,
        target: step.target,
        rect: {
          left,
          top,
          right,
          bottom,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          popoverLeft: Math.min(
            Math.max(16, left),
            Math.max(16, window.innerWidth - popoverWidth - 16),
          ),
          popoverTop: bottom + popoverHeight + 16 <= window.innerHeight
            ? bottom + 16
            : Math.max(16, top - popoverHeight - 16),
          popoverWidth,
        },
      });
      setMeasuredStep(stepIndex);
    };

    updateSpotlight();
    window.addEventListener('resize', updateSpotlight);
    document.addEventListener('scroll', updateSpotlight, true);
    return () => {
      window.removeEventListener('resize', updateSpotlight);
      document.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [step, stepIndex]);

  useEffect(() => {
    if (measuredStep === stepIndex) {
      nextButtonRef.current?.focus();
    }
  }, [measuredStep, stepIndex]);

  if (!spotlightRect || !step) return null;

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const controls = Array.from(
      event.currentTarget.querySelectorAll('button:not(:disabled)'),
    );
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <div className="page-guide" aria-label={label}>
      <div
        className="page-guide__shade"
        style={{ top: 0, left: 0, width: spotlightRect.viewportWidth, height: spotlightRect.top }}
        aria-hidden="true"
      />
      <div
        className="page-guide__shade"
        style={{
          top: spotlightRect.top,
          left: 0,
          width: spotlightRect.left,
          height: spotlightRect.bottom - spotlightRect.top,
        }}
        aria-hidden="true"
      />
      <div
        className="page-guide__shade"
        style={{
          top: spotlightRect.top,
          left: spotlightRect.right,
          width: spotlightRect.viewportWidth - spotlightRect.right,
          height: spotlightRect.bottom - spotlightRect.top,
        }}
        aria-hidden="true"
      />
      <div
        className="page-guide__shade"
        style={{
          top: spotlightRect.bottom,
          left: 0,
          width: spotlightRect.viewportWidth,
          height: spotlightRect.viewportHeight - spotlightRect.bottom,
        }}
        aria-hidden="true"
      />
      <div
        className="page-guide__spotlight"
        style={{
          top: spotlightRect.top,
          left: spotlightRect.left,
          width: spotlightRect.right - spotlightRect.left,
          height: spotlightRect.bottom - spotlightRect.top,
        }}
        aria-hidden="true"
      />
      <section
        className="page-guide__card"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onKeyDown={handleKeyDown}
        style={{
          top: spotlightRect.popoverTop,
          left: spotlightRect.popoverLeft,
          width: spotlightRect.popoverWidth,
        }}
      >
        <header className="page-guide__header">
          <span>{stepLabel} · {stepIndex + 1} OF {steps.length}</span>
          <button type="button" onClick={onClose} aria-label={closeLabel}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <h2 id={titleId}>{step.title}</h2>
        <p id={descriptionId}>{step.description}</p>
        <footer>
          <button type="button" className="page-guide__skip" onClick={onClose}>
            Skip guide
          </button>
          <div>
            <button
              type="button"
              className="page-guide__back"
              onClick={() => onMove(-1)}
              disabled={stepIndex === 0}
            >
              <ArrowLeft size={14} aria-hidden="true" />Back
            </button>
            <button
              ref={nextButtonRef}
              type="button"
              className="page-guide__next"
              onClick={() => onMove(1)}
            >
              {stepIndex === steps.length - 1 ? 'Finish' : 'Next'}
              {stepIndex < steps.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
