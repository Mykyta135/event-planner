'use client';

import TextField, { type TextFieldProps } from '@mui/material/TextField';
import { type Control, type FieldPath, type FieldValues, useController } from 'react-hook-form';

type FormTextFieldProps<TValues extends FieldValues, TTransformed> = Omit<
  TextFieldProps,
  'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'error'
> & {
  control: Control<TValues, unknown, TTransformed>;
  name: FieldPath<TValues>;
};

/** An MUI text field bound to react-hook-form; the field's error replaces the helper text. */
export function FormTextField<TValues extends FieldValues, TTransformed>({
  control,
  name,
  helperText,
  ...textFieldProps
}: FormTextFieldProps<TValues, TTransformed>) {
  const {
    field: { ref, ...field },
    fieldState: { error },
  } = useController({ control, name });

  return (
    <TextField
      {...textFieldProps}
      {...field}
      // The input, not the wrapper, gets the ref, so a failed submit focuses the first bad field.
      inputRef={ref}
      error={Boolean(error)}
      helperText={error?.message ?? helperText}
    />
  );
}
