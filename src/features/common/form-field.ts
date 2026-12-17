/** A text field's value, or "" if the form has no such text field. */
export function readField(form: FormData, fieldName: string) {
  const value = form.get(fieldName);
  if (typeof value === "string") {
    return value;
  }
  return "";
}
