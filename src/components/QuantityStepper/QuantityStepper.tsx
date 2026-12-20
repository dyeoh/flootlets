/*
 * QuantityStepper: choose how many of something, e.g. in a cart row.
 * Built on Kobalte's NumberField: the input is a spinbutton (arrow keys, Page
 * Up/Down, Home/End), −/+ disable themselves at the limits, and you can type
 * a number. Fixes from earlier projects: the input is labelled, `max` is
 * respected, and button presses are announced (focus is on the button then,
 * so the spinbutton's own announcement wouldn't be heard). Disabled, the whole
 * stepper dims, number included, and shows the not-allowed cursor. The field
 * is only as wide as its content, so its box lines up with the stepper.
 */
import * as KNumberField from '@kobalte/core/number-field';
import { createSignal, Show } from 'solid-js';

import { MinusIcon, PlusIcon } from '../../lib/icons';
import { cn } from '../../lib/utils';
import {
  descriptionClass,
  errorClass,
  fieldClass,
  type FieldProps,
  labelClass,
  validationState,
} from '../Field/field';

// −/+ dim at a limit, but not again when the whole field is disabled and
// already dimmed. They keep pointer events, so the disabled cursor shows.
const triggerClass =
  'grid size-9 place-items-center rounded-md text-foreground transition-colors group-data-[size=sm]/stepper:size-8 enabled:hover:bg-accent enabled:hover:text-accent-foreground not-in-data-disabled:disabled:opacity-50';

export interface QuantityStepperProps extends FieldProps {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** Lowest allowed quantity. Defaults to 1; removing an item is a separate action. */
  min?: number;
  /** Highest allowed quantity, e.g. the stock left. */
  max?: number;
  step?: number;
  size?: 'sm' | 'default';
  /** Labels for the − and + buttons, for translation. */
  labels?: { decrement?: string; increment?: string };
}

export function QuantityStepper(props: QuantityStepperProps) {
  const [announcement, setAnnouncement] = createSignal('');
  let input: HTMLInputElement | undefined;

  // The last value reported to the caller. Typing can ask for the value that
  // is already there ("2" over 2), and a caller that writes every report back
  // (a cart re-rendering its rows) must not be sent in a loop by it.
  let reported: number | undefined;
  /** The quantity showing now. Read from event handlers only, never while rendering. */
  const shown = () => props.value ?? reported ?? props.defaultValue ?? props.min ?? 1;

  // Kobalte's `onChange` fires when the visitor asks for another value (a
  // button, a key, typing) and hands over a number from the buttons or the
  // typed text. `onRawValueChange` is no use here: since Kobalte 2 it reports
  // what is shown, which for a controlled value only moves once the caller has
  // answered.
  const change = (next: string | number) => {
    const value = next === '' ? NaN : Number(next);
    if (Number.isNaN(value) || value === shown()) return;
    reported = value;
    props.onChange?.(value);
    // Typing in the focused spinbutton is already announced; button presses aren't.
    if (typeof document !== 'undefined' && document.activeElement !== input) {
      setAnnouncement(`${props.label}: ${value}`);
    }
  };

  return (
    <KNumberField.Root
      data-slot="quantity-stepper"
      class={cn(fieldClass, 'group/stepper w-fit max-w-full', props.class)}
      data-size={props.size ?? 'default'}
      data-required={props.required ? '' : undefined}
      // `value` is Kobalte's controlled prop; a default
      // applies only when uncontrolled, or it would override the caller's value.
      value={props.value}
      defaultValue={props.value === undefined ? (props.defaultValue ?? props.min ?? 1) : undefined}
      onChange={change}
      minValue={props.min ?? 1}
      maxValue={props.max}
      step={props.step ?? 1}
      format={false}
      name={props.name}
      required={props.required}
      disabled={props.disabled}
      validationState={validationState(props.error)}
    >
      <KNumberField.Label class={labelClass(props.hideLabel)}>{props.label}</KNumberField.Label>
      <div class="inline-flex w-fit items-stretch rounded-md border border-input bg-transparent shadow-xs group-data-disabled/stepper:opacity-50 group-data-invalid/stepper:border-2 group-data-invalid/stepper:border-destructive focus-within:border-ring dark:bg-input/30">
        <KNumberField.DecrementTrigger
          class={triggerClass}
          aria-label={props.labels?.decrement ?? `Decrease ${props.label.toLowerCase()}`}
        >
          <MinusIcon class="size-4" />
        </KNumberField.DecrementTrigger>
        <KNumberField.Input
          class="w-[3.5ch] min-w-10 bg-transparent text-center text-sm font-medium tabular-nums focus-visible:-outline-offset-2"
          inputMode="numeric"
          ref={input}
        />
        <KNumberField.IncrementTrigger
          class={triggerClass}
          aria-label={props.labels?.increment ?? `Increase ${props.label.toLowerCase()}`}
        >
          <PlusIcon class="size-4" />
        </KNumberField.IncrementTrigger>
      </div>
      <KNumberField.HiddenInput />
      <Show when={props.description}>
        <KNumberField.Description class={descriptionClass}>
          {props.description}
        </KNumberField.Description>
      </Show>
      <KNumberField.ErrorMessage class={errorClass}>{props.error}</KNumberField.ErrorMessage>
      <span class="sr-only" aria-live="polite">
        {announcement()}
      </span>
    </KNumberField.Root>
  );
}
