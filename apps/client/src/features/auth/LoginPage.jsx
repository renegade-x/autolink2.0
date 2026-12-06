import { loginSchema } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { Button, Checkbox, FormAlert, Input, useToast } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { AuthPanel } from './AuthPanel.jsx';
import { pathAfterLogin } from './redirects.js';
import { useLogin } from './useAuth.js';

const FIELDS = ['email', 'password'];

export function LoginPage() {
  useDocumentTitle('Log in');
  const [params] = useSearchParams();
  const next = params.get('next');
  const navigate = useNavigate();
  const toast = useToast();
  const login = useLogin();
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: false },
  });

  const onSubmit = (values) => {
    setFormError(null);
    login.mutate(values, {
      onSuccess: ({ user }) => {
        toast.success(`Welcome back, ${user.fullName.split(' ')[0]}.`);
        navigate(pathAfterLogin(user, next), { replace: true });
      },
      onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
    });
  };

  const signupHref = next ? `/signup?next=${encodeURIComponent(next)}` : '/signup';
  return (
    <AuthPanel
      title="Log in"
      description="Welcome back. Sign in to book cars and manage your trips."
      footer={
        <>
          New to AutoLink?{' '}
          <Link
            to={signupHref}
            className="font-semibold text-accent-fg underline-offset-4 hover:underline"
            data-testid="login-signup-link"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-5"
        data-testid="login-form"
      >
        <FormAlert message={formError} testId="login-error" />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          data-testid="login-email"
          {...register('email')}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          data-testid="login-password"
          {...register('password')}
        />
        <Checkbox
          label="Remember me for 30 days"
          data-testid="login-remember"
          {...register('remember')}
        />
        <Button type="submit" fullWidth loading={login.isPending} data-testid="login-submit">
          Log in
        </Button>
      </form>
    </AuthPanel>
  );
}
