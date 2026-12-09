import { redirect } from 'next/navigation';
import { getAuthFormError } from '@/lib/email-auth';
import SignUpForm from './sign-up-form';

export default async function SignUpPage({ searchParams }) {
  const params = await searchParams;
  if (Object.hasOwn(params, 'password') || Object.hasOwn(params, 'confirmPassword')) {
    redirect('/sign-up');
  }
  return <SignUpForm submitError={getAuthFormError(params.authError)} />;
}
