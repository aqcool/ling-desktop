export type ComposerConfigPicker = "mode" | "permissions" | "model" | "thought";

export function resolveComposerConfigPickerState(
  current: ComposerConfigPicker | null,
  picker: ComposerConfigPicker,
  open: boolean,
): ComposerConfigPicker | null {
  if (open) {
    return picker;
  }
  return current === picker ? null : current;
}
