/*
 * Checkbox: a labelled yes/no choice, e.g. "Send me offers". Built on
 * Kobalte's Checkbox, with a real (visually hidden) <input> for forms.
 */
import * as KCheckbox from '@kobalte/core/checkbox';
import { Show } from 'solid-js';

import { CheckIcon } from '../../lib/icons';
import { cn } from '../../lib/utils';
import {
  descriptionClass,
  errorClass,
  fieldClass,
  type FieldProps,
  validationState,
} from '../Field/field';

/** Props for {@link Checkbox}: the shared field props, minus `hideLabel`. */
export interface CheckboxProps extends Omit<FieldProps, 'hideLabel'> {
  /** Whether it is checked, when you hold the state; pair it with `onChange`. */
  checked?: boolean;
  /** Whether it starts checked, when the checkbox holds its own state. */
  defaultChecked?: boolean;
  /** Called with the new state each time the user toggles it. */
  onChange?: (checked: boolean) => void;
  /**
   * Value submitted with the form when checked, as a native checkbox does.
   * @defaultValue `'on'`
   */
  value?: string;
}

/**
 * A labelled yes/no choice. Clicking the label toggles it, an `error` is
 * announced with it, and a hidden native `<input>` submits it with a form.
 * The label is always visible: a checkbox without one is a guess.
 *
 * @example
 * ```tsx
 * <Checkbox label="Send me offers" name="offers" onChange={setOffers} />
 * ```
 */
export function Checkbox(props: CheckboxProps) {
  return (
    <KCheckbox.Root
      data-slot="checkbox"
      class={cn(fieldClass, 'data-disabled:opacity-50', props.class)}
      checked={props.checked}
      defaultChecked={props.defaultChecked}
      onChange={props.onChange}
      name={props.name}
      value={props.value}
      required={props.required}
      disabled={props.disabled}
      validationState={validationState(props.error)}
    >
      <div class="flex items-center gap-3">
        {/* The real input is visually hidden; its keyboard focus shows on the box. */}
        <KCheckbox.Input class="peer" />
        <KCheckbox.Control class="grid size-4 shrink-0 place-items-center rounded-[4px] border border-input bg-background text-primary-foreground shadow-xs transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary data-invalid:border-destructive dark:bg-input/30">
          <KCheckbox.Indicator>
            <CheckIcon class="size-3.5" />
          </KCheckbox.Indicator>
        </KCheckbox.Control>
        <KCheckbox.Label class="text-sm leading-none font-medium select-none">
          {props.label}
        </KCheckbox.Label>
      </div>
      <Show when={props.description}>
        <KCheckbox.Description class={cn(descriptionClass, 'ps-7')}>
          {props.description}
        </KCheckbox.Description>
      </Show>
      <KCheckbox.ErrorMessage class={cn(errorClass, 'ps-7')}>{props.error}</KCheckbox.ErrorMessage>
    </KCheckbox.Root>
  );
}
