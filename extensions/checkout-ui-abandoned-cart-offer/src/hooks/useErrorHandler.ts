import { useState, useCallback } from "react";
import { config } from "../Config";

export function useErrorHandler() {
  const [showError, setShowError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const handleError = useCallback((error: unknown, fallbackMessage: string = 'An error occurred') => {
    const message = error instanceof Error ? error.message : fallbackMessage;
    setErrorMessage(message);
    setShowError(true);

    const timer = setTimeout(() => {
      setShowError(false);
      setErrorMessage('');
    }, config.error_display_duration);

    return () => clearTimeout(timer);
  }, []);

  const clearError = useCallback(() => {
    setShowError(false);
    setErrorMessage('');
  }, []);

  return {
    showError,
    errorMessage,
    handleError,
    clearError
  };
}
