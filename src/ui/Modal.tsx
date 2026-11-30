import { useRef, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './dialog';
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const previousFocus = useRef(document.activeElement as HTMLElement | null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          previousFocus.current?.focus();
        }}
        className={`mobile-sheet max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere] rounded-2xl border bg-card ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <DialogHeader>
          <DialogTitle className="pr-7 text-xl">{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
