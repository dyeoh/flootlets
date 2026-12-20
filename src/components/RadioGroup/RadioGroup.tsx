/*
 * RadioGroup: choose exactly one of a few visible options, e.g. delivery or
 * pickup. Arrow keys move between options, as screen-reader users expect.
 */
import * as KRadioGroup from '@kobalte/core/radio-group';
import { For, Show } from 'solid-js';

import { cn } from '../../lib/utils';
import {
  descriptionClass,
  errorClass,
  fieldClass,
  type FieldProps,
  labelClass,
  validationState,
} from '../Field/field';

/** One choice in a {@link RadioGroup}. */
export interface RadioOption {
  /** What the form submits and `onChange` reports when this is picked. */
  value: string;
  /** What the user reads, and the radio's accessible name. */
  label: string;
  /** A line under the label, read out with it: "Pos Laju, 2–4 days". */
  description?: string;
  /** Shown but can't be picked, such as a sold-out size. */
  disabled?: boolean;
}

/** Props for {@link RadioGroup}: the shared field props, plus the choices. */
export interface RadioGroupProps extends FieldProps {
  /** The choices, in order. */
  options: RadioOption[];
  /** The picked value, when you hold the state; pair it with `onChange`. */
  value?: string;
  /** The value picked at first, when the group holds its own state. */
  defaultValue?: string;
  /** Called with the value the user picks. */
  onChange?: (value: string) => void;
  /**
   * How the choices are laid out; arrow keys move between them either way.
   * @defaultValue `'vertical'`
   */
  orientation?: 'vertical' | 'horizontal';
}

/**
 * One choice from a few, all visible at once. The group is labelled, arrow
 * keys move between choices, and the value submits with a form. For a long
 * list, use `Select`.
 *
 * @example
 * ```tsx
 * <RadioGroup
 *   label="How do you want it?"
 *   options={[
 *     { value: 'delivery', label: 'Delivery', description: 'Pos Laju, 2–4 days' },
 *     { value: 'pickup', label: 'Pickup' },
 *   ]}
 *   defaultValue="delivery"
 * />
 * ```
 */
export function RadioGroup(props: RadioGroupProps) {
  return (
    <KRadioGroup.Root
      data-slot="radio-group"
      class={cn(fieldClass, props.class)}
      data-required={props.required ? '' : undefined}
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={props.onChange}
      orientation={props.orientation ?? 'vertical'}
      name={props.name}
      required={props.required}
      disabled={props.disabled}
      validationState={validationState(props.error)}
    >
      <KRadioGroup.Label class={labelClass(props.hideLabel)}>{props.label}</KRadioGroup.Label>
      <Show when={props.description}>
        <KRadioGroup.Description class={descriptionClass}>
          {props.description}
        </KRadioGroup.Description>
      </Show>
      <div
        class="flex flex-col gap-3 data-[orientation=horizontal]:flex-row data-[orientation=horizontal]:flex-wrap data-[orientation=horizontal]:gap-6"
        data-orientation={props.orientation ?? 'vertical'}
      >
        <For each={props.options}>
          {(option) => (
            <KRadioGroup.Item
              value={option.value}
              disabled={option.disabled}
              class="flex flex-col gap-1.5 data-disabled:opacity-50"
            >
              <div class="flex items-center gap-3">
                {/* The real input is visually hidden; its keyboard focus shows on the circle. */}
                <KRadioGroup.ItemInput class="peer" />
                <KRadioGroup.ItemControl class="grid size-4 shrink-0 place-items-center rounded-full border border-input bg-background shadow-xs transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring data-checked:border-primary data-invalid:border-destructive dark:bg-input/30">
                  <KRadioGroup.ItemIndicator class="size-2 rounded-full bg-primary" />
                </KRadioGroup.ItemControl>
                <KRadioGroup.ItemLabel class="text-sm leading-none font-medium select-none">
                  {option.label}
                </KRadioGroup.ItemLabel>
              </div>
              <Show when={option.description}>
                <KRadioGroup.ItemDescription class={cn(descriptionClass, 'ps-7')}>
                  {option.description}
                </KRadioGroup.ItemDescription>
              </Show>
            </KRadioGroup.Item>
          )}
        </For>
      </div>
      <KRadioGroup.ErrorMessage class={errorClass}>{props.error}</KRadioGroup.ErrorMessage>
    </KRadioGroup.Root>
  );
}
