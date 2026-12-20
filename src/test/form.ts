// Helpers for form-component tests.

/** The fields a native form would submit, as a plain object: what a server would receive. */
export const submitted = (form: HTMLFormElement) => Object.fromEntries(new FormData(form));
