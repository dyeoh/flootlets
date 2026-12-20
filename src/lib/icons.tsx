/*
 * The few icons the components need, drawn like lucide's (24px grid, 2px
 * stroke, currentColor). Components, never shared JSX constants: Solid JSX
 * creates real DOM nodes, so one hoisted <svg> rendered twice would be moved.
 * Sized by the parent's [&_svg] rules or a size-* class; always decorative.
 */
import type { JSX } from '@solidjs/web';
import { omit } from 'solid-js';

type IconProps = JSX.SvgSVGAttributes<SVGSVGElement>;

function Icon(props: IconProps) {
  const rest = omit(props, 'children');
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {props.children}
    </svg>
  );
}

/**
 * A tick: Checkbox's checked state and Select's picked option.
 *
 * @example
 * ```tsx
 * <CheckIcon class="size-4" />
 * ```
 */
export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 6 9 17l-5-5" />
    </Icon>
  );
}

/**
 * A downward chevron: Select's trigger, turned over while the list is open.
 */
export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  );
}

/**
 * A right chevron: "next" in Carousel and Pagination, mirrored on right-to-left pages.
 */
export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 18 6-6-6-6" />
    </Icon>
  );
}

/**
 * A left chevron: "previous" in Carousel and Pagination, mirrored on right-to-left pages.
 */
export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m15 18-6-6 6-6" />
    </Icon>
  );
}

/**
 * A minus sign: QuantityStepper's decrease button.
 */
export function MinusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h14" />
    </Icon>
  );
}

/**
 * A plus sign: QuantityStepper's increase button.
 */
export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </Icon>
  );
}

/**
 * A cross: the close buttons of Alert, Toast and Dialog.
 */
export function XIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Icon>
  );
}

/**
 * Three dots: the gaps in Pagination's page numbers.
 */
export function EllipsisIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </Icon>
  );
}
