import { ROLES, signupSchema } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { Button, Input, SegmentedControl, useToast } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { AuthPanel, FormAlert } from './AuthPanel.jsx';
import { pathAfterLogin } from './redirects.js';
import { useSignup } from './useAuth.js';

const FIELDS = ['fullName', 'email', 'password', 'role', 'phone'];

const ROLE_OPTIONS = [
  { value: ROLES.CUSTOMER, label: 'Rent a car' },
  { value: ROLES.DEALER, label: 'List my fleet' },
];

const ROLE_HINTS = {
  [ROLES.CUSTOMER]: 'Book cars from dealerships across Pakistan.',
  [ROLES.DEALER]: 'Set up your dealership next, then add your cars.',
};

export function SignupPage() {
  useDocumentTitle('Sign up');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const signup = useSignup();
  const [formError, setFormError] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      role: params.get('role') === ROLES.DEALER ? ROLES.DEALER : ROLES.CUSTOMER,
      fullName: '',
      email: '',
      password: '',
      phone: '',
    },
  });
  const role = useWatch({ control, name: 'role' });

  const onSubmit = (values) => {
    setFormError(null);
    signup.mutate(values, {
      onSuccess: ({ user }) => {
        toast.success('Your account is ready.');
        navigate(pathAfterLogin(user, params.get('next')), { replace: true });
      },
      onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
    });
  };

  return (
    <AuthPanel
      title="Create your account"
      description={ROLE_HINTS[role]}
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-accent-fg underline-offset-4 hover:underline"
            data-testid="signup-login-link"
          >
            Log in
          </Link>
        </>
      }
    >
      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-5"
        data-testid="signup-form"
      >
        <FormAlert message={formError} testId="signup-error" />
        <Controller
          name="role"
          control={control}
          render={({ field }) => (
            <SegmentedControl
              label="I want to"
              name="signup-role"
              options={ROLE_OPTIONS}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Input
          label="Full name"
          autoComplete="name"
          error={errors.fullName?.message}
          data-testid="signup-full-name"
          {...register('fullName')}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          data-testid="signup-email"
          {...register('email')}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="8-64 characters with at least one letter and one number."
          error={errors.password?.message}
          data-testid="signup-password"
          {...register('password')}
        />
        <Input
          label="Phone (optional)"
          type="tel"
          autoComplete="tel"
          hint="For example +92 300 1234567."
          error={errors.phone?.message}
          data-testid="signup-phone"
          {...register('phone')}
        />
        <Button type="submit" fullWidth loading={signup.isPending} data-testid="signup-submit">
          Create account
        </Button>
      </form>
    </AuthPanel>
  );
}
