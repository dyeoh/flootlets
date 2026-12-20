/*
 * TextField and TextArea: labelled text inputs with help text and errors,
 * built on Kobalte's TextField (labels, descriptions and aria-invalid wired up).
 */
import * as KTextField from '@kobalte/core/text-field';
import type { JSX } from '@solidjs/web';
import { type ComponentProps, omit, Show } from 'solid-js';

import { cn } from '../../lib/utils';
import {
  descriptionClass,
  errorClass,
  fieldClass,
  type FieldProps,
  inputClass,
  labelClass,
  validationState,
} from '../Field/field';

const FIELD_KEYS = [
  'label',
  'hideLabel',
  'description',
  'error',
  'required',
  'disabled',
  'name',
  'class',
  'value',
  'defaultValue',
  'onChange',
] as const;

interface TextValueProps {
  /** The text, when you hold the state; pair it with `onChange`. */
  value?: string;
  /** The starting text, when the field holds its own state. */
  defaultValue?: string;
  /** Called with the whole text on every change (not with an event). */
  onChange?: (value: string) => void;
}

/**
 * Props for {@link TextField}: the shared field props, plus any `<input>`
 * attribute (`type`, `autocomplete`, `inputmode`…).
 */
export interface TextFieldProps
  extends
    FieldProps,
    TextValueProps,
    Omit<JSX.InputHTMLAttributes<HTMLInputElement>, keyof FieldProps | keyof TextValueProps> {}

/**
 * A labelled single-line text input. Attributes it doesn't handle itself
 * (`type`, `autocomplete`, `inputmode`…) go to the `<input>`; the description
 * and error are linked to it, and an error marks it invalid.
 *
 * @example
 * ```tsx
 * <TextField
 *   label="Email"
 *   type="email"
 *   autocomplete="email"
 *   error={errors().email}
 *   onChange={setEmail}
 * />
 * ```
 */
export function TextField(props: TextFieldProps) {
  const input = omit(props, ...FIELD_KEYS);
  return (
    <KTextField.Root
      data-slot="text-field"
      class={cn(fieldClass, props.class)}
      data-required={props.required ? '' : undefined}
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={props.onChange}
      name={props.name}
      required={props.required}
      disabled={props.disabled}
      validationState={validationState(props.error)}
    >
      <KTextField.Label class={labelClass(props.hideLabel)}>{props.label}</KTextField.Label>
      {/* Solid types event targets precisely; Kobalte's polymorphic parts use Element. */}
      <KTextField.Input
        class={inputClass()}
        {...(input as ComponentProps<typeof KTextField.Input>)}
      />
      <Show when={props.description}>
        <KTextField.Description class={descriptionClass}>
          {props.description}
        </KTextField.Description>
      </Show>
      <KTextField.ErrorMessage class={errorClass}>{props.error}</KTextField.ErrorMessage>
    </KTextField.Root>
  );
}

/** Props for {@link TextArea}: the shared field props, plus any `<textarea>` attribute. */
export interface TextAreaProps
  extends
    FieldProps,
    TextValueProps,
    Omit<JSX.TextareaHTMLAttributes<HTMLTextAreaElement>, keyof FieldProps | keyof TextValueProps> {
  /** Grow with the text instead of scrolling. */
  autoResize?: boolean;
}

/**
 * A labelled multi-line text input, such as for order notes.
 *
 * @example
 * ```tsx
 * <TextArea label="Order notes" name="notes" autoResize />
 * ```
 */
export function TextArea(props: TextAreaProps) {
  const textarea = omit(props, ...FIELD_KEYS, 'autoResize');
  return (
    <KTextField.Root
      data-slot="text-area"
      class={cn(fieldClass, props.class)}
      data-required={props.required ? '' : undefined}
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={props.onChange}
      name={props.name}
      required={props.required}
      disabled={props.disabled}
      validationState={validationState(props.error)}
    >
      <KTextField.Label class={labelClass(props.hideLabel)}>{props.label}</KTextField.Label>
      <KTextField.TextArea
        class={inputClass('h-auto min-h-24 resize-y py-2')}
        autoResize={props.autoResize}
        {...(textarea as ComponentProps<typeof KTextField.TextArea>)}
      />
      <Show when={props.description}>
        <KTextField.Description class={descriptionClass}>
          {props.description}
        </KTextField.Description>
      </Show>
      <KTextField.ErrorMessage class={errorClass}>{props.error}</KTextField.ErrorMessage>
    </KTextField.Root>
  );
}
