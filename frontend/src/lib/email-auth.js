import { z } from 'zod';

export const passwordLoginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  rememberMe: z.boolean().default(true),
});

export const signUpSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[0-9]/, 'Include at least one number'),
  confirmPassword: z.string(),
}).refine((values) => values.password === values.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

const formErrors = new Map([
  ['invalid-input', 'Check the form fields and try again.'],
  ['password-mismatch', 'Passwords do not match.'],
  ['INVALID_EMAIL_OR_PASSWORD', 'The email or password is incorrect.'],
  ['EMAIL_NOT_VERIFIED', 'Verify your email before signing in.'],
  ['USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', 'An account already exists for this email. Sign in or reset your password.'],
  ['BOT_VERIFICATION_FAILED', 'Complete human verification and try again.'],
  ['rate-limited', 'Too many attempts. Try again later.'],
  ['unavailable', 'Unable to complete the request right now. Please try again.'],
]);

export function getAuthFormError(code) {
  return formErrors.get(code);
}
