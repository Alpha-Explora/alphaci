import { Suspense } from 'react';

import { OAuthLoginView } from '@/features/auth/login';
import { PipelineLoader } from '@/shared/layout/pipeline-loader';

export default function LoginPage() {
  return (
    <Suspense fallback={<PipelineLoader label="Preparing your sign in" />}>
      <OAuthLoginView
        mode="login"
        title="Sign in to AlphaCI"
        subtitle="Use your company GitHub account. Access opens once your organization membership is confirmed."
      />
    </Suspense>
  );
}
