/*
 * Dialog: a modal window for focused tasks or confirmations ("Remove this
 * item?"). Built on Kobalte's Dialog: focus moves in and is trapped, Escape and
 * clicking outside close it, focus returns to where it was, the page behind
 * doesn't scroll, and it's labelled by its title.
 */
import * as KDialog from '@kobalte/core/dialog';
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { Show } from 'solid-js';

import { closeButtonClass } from '../../lib/classes';
import { XIcon } from '../../lib/icons';
import { cn } from '../../lib/utils';
import { Button, type ButtonAsButtonProps } from '../Button/Button';

export const dialogVariants = cva(
  'pointer-events-auto grid max-h-[calc(100dvh-2rem)] w-full gap-4 overflow-auto rounded-lg border bg-background p-6 text-foreground shadow-lg data-expanded:animate-pop-in motion-reduce:animate-none',
  {
    variants: {
      size: { sm: 'max-w-sm', default: 'max-w-lg', lg: 'max-w-3xl' },
    },
    defaultVariants: { size: 'default' },
  },
);

/**
 * Button props for the dialog's trigger. The few that Kobalte's trigger reads
 * itself (`disabled`, `type`, `tabindex`, `ref`) take its plain types: a
 * boolean or a string, without the `false` / `""` forms Solid's own types use
 * for "leave the attribute off". `onClick` is Kobalte's: it opens the dialog.
 */
type DialogTriggerButtonProps = Omit<ButtonAsButtonProps, keyof KDialog.DialogTriggerCommonProps> &
  Partial<Omit<KDialog.DialogTriggerCommonProps<HTMLButtonElement>, 'onClick'>>;

export interface DialogProps extends VariantProps<typeof dialogVariants> {
  /** The dialog's heading; also its accessible name. */
  title: string;
  description?: JSX.Element;
  children?: JSX.Element;
  /** Actions at the bottom, e.g. Cancel and Confirm. */
  footer?: JSX.Element;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * A button that opens the dialog, e.g. { children: 'Remove', variant: 'destructive' }.
   * Leave it out to open the dialog yourself with `open`.
   */
  trigger?: DialogTriggerButtonProps;
  /** Close button label, for translation. */
  closeLabel?: string;
  class?: string;
}

export function Dialog(props: DialogProps) {
  return (
    // eslint-disable-next-line flootlets/require-data-slot -- KDialog.Root renders no element; the dialog's element is KDialog.Content below, which has data-slot="dialog"
    <KDialog.Root
      open={props.open}
      defaultOpen={props.defaultOpen}
      onOpenChange={props.onOpenChange}
    >
      <Show when={props.trigger}>
        {(trigger) => <KDialog.Trigger as={Button} {...trigger()} />}
      </Show>
      <KDialog.Portal>
        <KDialog.Overlay
          data-slot="dialog-overlay"
          // eslint-disable-next-line better-tailwindcss/no-restricted-classes -- the scrim dims whatever is behind it in either theme, as shadcn/ui's does; a theme variable for it would add to the public theme
          class="fixed inset-0 z-50 bg-black/50 data-expanded:animate-fade-in motion-reduce:animate-none"
        />
        <div class="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4">
          <KDialog.Content
            data-slot="dialog"
            data-size={props.size ?? 'default'}
            class={cn(dialogVariants({ size: props.size }), props.class)}
          >
            <header class="flex items-start justify-between gap-4">
              <KDialog.Title class="m-0 text-lg leading-tight font-semibold">
                {props.title}
              </KDialog.Title>
              <KDialog.CloseButton
                class={closeButtonClass}
                aria-label={props.closeLabel ?? 'Close'}
              >
                <XIcon />
              </KDialog.CloseButton>
            </header>
            <Show when={props.description}>
              <KDialog.Description class="-mt-2 text-sm text-muted-foreground">
                {props.description}
              </KDialog.Description>
            </Show>
            <Show when={props.children}>
              <div data-slot="dialog-body">{props.children}</div>
            </Show>
            <Show when={props.footer}>
              <footer
                data-slot="dialog-footer"
                class="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end"
              >
                {props.footer}
              </footer>
            </Show>
          </KDialog.Content>
        </div>
      </KDialog.Portal>
    </KDialog.Root>
  );
}
