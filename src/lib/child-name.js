const CHILD_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

export function assertValidChildName(name) {
  const isString = typeof name === "string";
  const isValid = isString && CHILD_NAME_PATTERN.test(name);

  if (isValid) {
    return;
  }

  const error = new Error(
    'Invalid child name. Use letters, numbers, ".", "_" or "-", and start with a letter or number.'
  );
  error.code = "INVALID_CHILD_NAME";
  throw error;
}
