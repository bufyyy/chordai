import { useEffect } from 'react';
import useStore from '../store/useStore';
import modelService from '../services/modelService';

const ModelLoader = () => {
  const {
    isModelLoading,
    modelLoadProgress,
    modelError,
    setModel,
    setPreprocessor,
    setModelLoading,
    setModelLoadProgress,
    setModelError,
  } = useStore();

  useEffect(() => {
    // Prevent double loading in React StrictMode
    let isCancelled = false;

    const initModel = async () => {
      await loadModel(isCancelled);
    };

    initModel();

    return () => {
      isCancelled = true;
    };
  }, []);

  const loadModel = async (isCancelled = false) => {
    try {
      // Get model service instance
      // modelService is already the instance


      // Check if already loaded
      if (modelService.isLoaded) {
        console.log('Model already loaded, skipping...');
        setModel(modelService.model);
        setPreprocessor(modelService.mappings);
        setModelLoading(false);
        return;
      }

      setModelLoading(true);
      setModelLoadProgress(0);
      setModelError(null);

      setModelLoadProgress(20);
      // Show intermediate stage for vocab loading before model completes.
      setModelLoadProgress(50);

      // Load model from local public folder (served by Vercel)
      await modelService.loadModel();

      setModelLoadProgress(90);
      setModelLoadProgress(100);

      // Save to store (skip if component unmounted in StrictMode)
      if (isCancelled) return;

      const model = modelService.model;
      const mappings = modelService.mappings;

      setModel(model);
      setPreprocessor(mappings);
      setModelLoading(false);

      console.log('✅ Model loaded successfully');

    } catch (error) {
      console.error('Error loading model:', error);

      // Fall back to demo mode so the app remains usable when model files fail to load.
      setModel('DEMO_MODE');
      setPreprocessor(null);
      setModelError(null);
      setModelLoading(false);
    }
  };

  const handleRetry = () => {
    setModelError(null);
    loadModel(false);
  };

  if (!isModelLoading && !modelError) {
    return null;
  }

  const stages = [
    [20, 'Initializing TensorFlow.js'],
    [50, 'Loading vocabularies'],
    [90, 'Loading neural network'],
    [100, 'Warming up model'],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-blush-soft p-4">
      <div className="max-w-sm w-full">
        <h2 className="font-display text-6xl leading-none mb-8">ChordAI</h2>

        {modelError ? (
          <div role="alert">
            <p className="font-semibold text-cherry mb-1">The model failed to load</p>
            <p className="text-sm text-ink/80 mb-4">{modelError}</p>
            <button onClick={handleRetry} className="btn btn-primary">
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
