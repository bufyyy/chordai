import { useState, useEffect } from 'react';
import { isOnboardingCompleted, completeOnboarding } from '../utils/storage';
import useModal from '../hooks/useModal';

/**
 * Tutorial/Onboarding component
 * Shows a step-by-step guide for first-time users
 */
function Tutorial() {
  const [isOpen, setIsOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const dialogRef = useModal(isOpen);

  useEffect(() => {
    // Show tutorial if not completed
    if (!isOnboardingCompleted()) {
      setTimeout(() => setIsOpen(true), 1000);
    }
  }, []);

  const steps = [
    {
      title: 'Welcome to ChordAI',
      color: 'bg-sun',
      description:
        'Generate chord progressions with a neural network. Here is how it works, in four steps.',
      icon: (
        <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
          />
        </svg>
      ),
    },
    {
      title: 'Choose your parameters',
      color: 'bg-powder',
      description:
        'Set your genre, adventure level, chord count, and octave (optionally a start chord) to customize the generation.',
      icon: (
        <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
          />
        </svg>
      ),
    },
    {
      title: 'Generate and listen',
      color: 'bg-mint',
      description:
        'Click "Generate progression" to create one. Use the player to listen, change the tempo and try other instruments.',
      icon: (
        <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      ),
    },
    {
      title: 'Save and export',
      color: 'bg-blush',
      description:
        'Star your favorites, revisit your history, or export MIDI. Shortcuts: Space plays and stops, Ctrl+Z undoes, L opens the library, Ctrl+S opens settings.',
      icon: (
        <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"
          />
        </svg>
      ),
    },
  ];

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSkip = () => {
    completeOnboarding();
    setIsOpen(false);
  };

  const handleClose = () => {
    completeOnboarding();
    setIsOpen(false);
  };

  if (!isOpen) return null;

  const step = steps[currentStep];

  return (
    <div className="fixed inset-0 z-200 flex items-center justify-center p-4 bg-ink/50 animate-fade-in">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Tutorial"
        className="outline-hidden bg-white rounded-[28px] border-2 border-ink shadow-hard p-8 max-w-lg w-full animate-scale-in"
      >
        <div className="flex items-center justify-between mb-8">
          <div className="flex gap-2">
            {steps.map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentStep(index)}
                className={`h-2.5 rounded-full transition-all ${
                  index === currentStep ? 'w-8 bg-ink' : 'w-2.5 bg-ink/20 hover:bg-ink/40'
                }`}
                aria-label={`Go to step ${index + 1}`}
              />
            ))}
          </div>
          <span className="text-sm text-ink/70">
            Step {currentStep + 1} of {steps.length}
          </span>
        </div>

        <div className={`w-20 h-20 rounded-full border-2 border-ink ${step.color} flex items-center justify-center mb-6`}>
          {step.icon}
        </div>

        <h2 className="font-display text-3xl mb-3">{step.title}</h2>
        <p className="text-lg leading-relaxed mb-8">{step.description}</p>

        <div className="flex flex-wrap gap-3">
          {currentStep > 0 && (
            <button onClick={handlePrev} className="btn px-5 py-3">
              Previous
            </button>
          )}
          <button onClick={handleSkip} className="btn px-5 py-3 border-transparent">
            Skip tutorial
          </button>
          <button onClick={handleNext} className="btn btn-primary px-6 py-3 ml-auto">
            {currentStep < steps.length - 1 ? 'Next' : 'Get started'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default Tutorial;
