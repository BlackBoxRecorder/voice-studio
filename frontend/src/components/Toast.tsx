interface ToastProps {
  message: string | null;
  isVisible: boolean;
}

export function Toast({ message, isVisible }: ToastProps) {
  if (!message) return null;
  return (
    <div class={`toast ${isVisible ? 'show' : ''}`}>{message}</div>
  );
}
