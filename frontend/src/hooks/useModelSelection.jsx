import { createContext, useContext } from 'react';

// AGOS runs one forecast model. There is no model picker: everyone sees the
// same predictions. The three trained algorithms are still listed here because
// the staff Model page compares them, and the backend registry
// (app/config/settings.py MODEL_REGISTRY) uses the same keys.
export const MODEL_OPTIONS = [
  { key: 'gru',  label: 'GRU',  fullLabel: 'GRU Encoder-Decoder',  color: '#0ea5e9' },
  { key: 'lstm', label: 'LSTM', fullLabel: 'LSTM Encoder-Decoder', color: '#fbbf24' },
  { key: 'cnn',  label: 'CNN',  fullLabel: 'CNN Encoder-Decoder',  color: '#a78bfa' },
];

// The model in use. Matches the backend's default (FLOOD_DEFAULT_MODEL).
const ACTIVE_MODEL_KEY = 'gru';
const activeModel = MODEL_OPTIONS.find((m) => m.key === ACTIVE_MODEL_KEY);

const value = {
  modelKey: ACTIVE_MODEL_KEY,
  activeModel,
  options: MODEL_OPTIONS,
};

const ModelSelectionContext = createContext(value);

export function ModelSelectionProvider({ children }) {
  return (
    <ModelSelectionContext.Provider value={value}>
      {children}
    </ModelSelectionContext.Provider>
  );
}

export const useModelSelection = () => useContext(ModelSelectionContext);
