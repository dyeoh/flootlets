/*
 * Toasts: short, temporary messages like "Added to cart". Put one <Toaster />
 * in your app, then call toast({ title }) from anywhere. Built on Kobalte's
 * toast: the toaster is a live region, so toasts are announced; hovering or
 * focusing pauses them; they can be swiped or closed away.
 *
 * Toasts disappear, so never put anything there a shopper must act on. Use
 * an Alert for that.
 */
import * as KToast from '@kobalte/core/toast';
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { createSignal, onSettled, Show } from 'solid-js';

import { closeButtonClass } from '../../lib/classes';
import { XIcon } from '../../lib/icons';

/** A coloured start border marks the variant; the title says what happened. */
export const toastVariants = cva(
  'flex items-start gap-3 rounded-lg border border-s-4 bg-popover p-4 text-sm text-popover-foreground shadow-lg data-closed:animate-fade-out data-opened:animate-pop-in data-[swipe=end]:animate-slide-out-right data-[swipe=move]:translate-x-(--kb-toast-swipe-move-x) motion-reduce:animate-none',
  {
    variants: {
      variant: {
        default: 'border-s-input',
        destructive: 'border-s-destructive',
        success: 'border-s-success',
        warning: 'border-s-warning',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

/** What {@link toast} shows, and for how long. */
export interface ToastOptions extends VariantProps<typeof toastVariants> {
  /** The message, read out when the toast appears: "Added to cart". */
  title: string;
  /** A second line with detail: "Kuih Lapis × 2". */
  description?: string;
  /**
   * Milliseconds before it hides.
   * @defaultValue the {@link Toaster}'s `duration`
   */
  duration?: number;
  /** Stay until closed, for something the user must act on. */
  persistent?: boolean;
  /**
   * Label of the × close button, for translation.
   * @defaultValue `'Close'`
   */
  closeLabel?: string;
}

/**
 * Shows a toast: a short, announced message that hides by itself. Needs one
 * {@link Toaster} on the page.
 *
 * @returns The toast's id, for `toast.dismiss(id)`.
 *
 * @example
 * ```tsx
 * const id = toast({ title: 'Saving…', persistent: true });
 * await save();
 * toast.dismiss(id);
 * toast({ title: 'Saved', variant: 'success' });
 * ```
 */
export function toast(options: ToastOptions): number {
  return KToast.toaster.show((props) => (
    <KToast.Root
      toastId={props.toastId}
      data-slot="toast"
      data-variant={options.variant ?? 'default'}
      class={toastVariants({ variant: options.variant })}
      duration={options.duration}
      persistent={options.persistent}
    >
      <div class="grid min-w-0 flex-1 gap-1">
        <KToast.Title class="font-medium">{options.title}</KToast.Title>
        <Show when={options.description}>
          <KToast.Description class="text-muted-foreground">
            {options.description}
          </KToast.Description>
        </Show>
      </div>
      <KToast.CloseButton class={closeButtonClass} aria-label={options.closeLabel ?? 'Close'}>
        <XIcon />
      </KToast.CloseButton>
    </KToast.Root>
  ));
}

/** Hides a toast early. */
toast.dismiss = (id: number) => KToast.toaster.dismiss(id);
/** Hides every toast. */
toast.clear = () => KToast.toaster.clear();

/** Props for {@link Toaster}. */
export interface ToasterProps {
  /**
   * Milliseconds a toast stays visible.
   * @defaultValue `5000`
   */
  duration?: number;
  /**
   * How many toasts show at once; the rest queue.
   * @defaultValue `3`
   */
  limit?: number;
  /**
   * Name of the region, read by screen readers.
   * @defaultValue `'Notifications'`
   */
  label?: string;
  /**
   * Not rendered: toasts come only from {@link toast}. Accepted so existing
   * callers keep compiling.
   */
  children?: JSX.Element;
}

/**
 * Where toasts appear. Render exactly one, near the end of the page.
 *
 * @example
 * ```tsx
 * <body>
 *   <App />
 *   <Toaster label="Notifikasi" />
 * </body>
 * ```
 *
 * It mounts only in the browser: Kobalte's toast region can't render on the
 * server, and toasts only ever come from interactions anyway. Server and first
 * browser render are both empty, so hydration always matches; the region then
 * appears straight away, before any toast could be shown.
 */
export function Toaster(props: ToasterProps) {
  const [mounted, setMounted] = createSignal(false);
  // Runs in the browser only, after the first (empty) render has settled.
  onSettled(() => {
    setMounted(true);
  });
  return (
    <Show when={mounted()}>
      <ToastRegion {...props} />
    </Show>
  );
}

function ToastRegion(props: ToasterProps) {
  return (
    <KToast.Region
      data-slot="toaster"
      duration={props.duration ?? 5000}
      limit={props.limit ?? 3}
      aria-label={props.label ?? 'Notifications'}
      swipeDirection="right"
    >
      <KToast.List class="fixed end-0 bottom-0 z-[100] m-0 flex max-h-screen w-[min(24rem,100vw)] list-none flex-col gap-2 p-4 outline-none" />
    </KToast.Region>
  );
}
