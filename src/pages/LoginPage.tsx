import { useEffect, useMemo } from 'react';
import { useIntl } from 'react-intl';
import { SignInForm } from '@yaotu/auth';
import { useLocation } from 'wouter';

import { useAuth } from '@/context/AuthContext';
import { guideLoginContinuation, readRedirectParam } from '@/lib/authRedirects';
import {
  getCanonicalVerifyEmailPath,
  useYaoTuAuthRuntime,
} from '@/lib/yaotuAuthRuntime';

const DEFAULT_REDIRECT = '/become-guide';

const LoginPage = () => {
  const intl = useIntl();
  const runtime = useYaoTuAuthRuntime();
  const { completeAuthSession, user } = useAuth();
  const [, setLocation] = useLocation();
  const redirectTo = useMemo(() => readRedirectParam(DEFAULT_REDIRECT), []);

  useEffect(() => {
    if (!user) return;
    setLocation(redirectTo ?? DEFAULT_REDIRECT);
  }, [redirectTo, setLocation, user]);

  return (
    <>
      <SignInForm
        {...runtime}
        redirectTo={redirectTo}
        readRedirectParam={false}
        signUpPath="/signup"
        forgotPasswordPath="/forgot-password"
        defaultRedirectPath="/become-guide"
        guideRedirectPath="/become-guide"
        onAuthenticated={async (result) => {
          await completeAuthSession(result);
        }}
        onEmailVerificationRequired={() => {
          window.location.assign(getCanonicalVerifyEmailPath(guideLoginContinuation(redirectTo, DEFAULT_REDIRECT)));
        }}
      />
      <div className="mx-auto w-full max-w-md px-4 pb-8 text-sm leading-normal text-stone-600 dark:text-gray-300">
        <p className="font-medium text-stone-700 dark:text-gray-200">
          {intl.formatMessage({ id: 'auth.loginPrompt.newToYaoTu', defaultMessage: 'New to YaoTu?' })}
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <a
            href="/early-access"
            className="font-semibold text-primary underline-offset-2 hover:text-primary/90 hover:underline"
          >
            {intl.formatMessage({
              id: 'auth.loginPrompt.joinTravelerWaitlist',
              defaultMessage: 'Join Traveler Waitlist',
            })}
          </a>
          <a
            href="/become-guide"
            className="font-semibold text-primary underline-offset-2 hover:text-primary/90 hover:underline"
          >
            {intl.formatMessage({ id: 'auth.loginPrompt.becomeGuide', defaultMessage: 'Become a Guide' })}
          </a>
        </div>
      </div>
    </>
  );
};

export default LoginPage;
