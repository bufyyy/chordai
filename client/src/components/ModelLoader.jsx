import { useEffect } from 'react';
import useStore from '../store/useStore';
import modelService from '../services/modelService';

const ModelLoader = () => {
  const {
    isModelLoading,
    modelLoadProgress,
    modelError,
    setModel,
    setModelLoading,
    setModelLoadProgress,
    setModelError,
  } = useStore();

  // modelService.loadModel is shared and idempotent, so a StrictMode double run is harmless.
  const loadModel = async () => {
    try {
      setModelLoading(true);
      setModelError(null);
      await modelService.loadModel((fraction) => setModelLoadProgress(Math.round(fraction * 100)));
      setModel(modelService.model);
      setModelLoading(false);
    } catch (error) {
      console.error('Error loading model:', error);
      // Nothing can be generated without the model: show the error screen with Retry.
      setModelError(error?.message || 'Check your connection and try again.');
      setModelLoading(false);
    }
  };

  useEffect(() => {
    loadModel();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  if (!isModelLoading && !modelError) {
    return null;
  }

  const stages = [
    [10, 'Loading TensorFlow.js'],
    [100, 'Downloading the neural network'],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-blush-soft p-4">
      <div className="max-w-sm w-full">
        <h2 className="font-display text-6xl leading-none mb-8">ChordAI</h2>

        {modelError ? (
          <div role="alert">
            <p className="font-semibold text-cherry mb-1">The model failed to load</p>
            <p className="text-sm text-ink/80 mb-4">{modelError}</p>
            <button onClick={loadModel} className="btn btn-primary">
              Retry
            </button>
          </div>
        ) : (
          <div>
            <div className="flex justify-between text-sm font-semibold mb-2">
              <span>Loading model…</span>
              <span className="tabular-nums">{modelLoadProgress}%</span>
            </div>
            <div className="h-4 rounded-full border-2 border-ink bg-white overflow-hidden">
              <div
                className="h-full bg-sun border-r-2 border-ink transition-all duration-300 ease-out"
                style={{ width: `${modelLoadProgress}%` }}
              />
            </div>

            <ul className="mt-5 space-y-1 text-sm">
              {stages.map(([at, label]) => (
                <li key={label} className={modelLoadProgress >= at ? '' : 'text-ink/60'}>
                  {modelLoadProgress >= at ? '✓' : '○'} {label}
                </li>
              ))}
            </ul>

            <p className="mt-6 text-sm text-ink/80">Later visits load faster thanks to the browser cache.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ModelLoader;
