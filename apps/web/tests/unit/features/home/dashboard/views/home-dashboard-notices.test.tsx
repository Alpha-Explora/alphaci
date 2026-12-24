import { renderToStaticMarkup } from 'react-dom/server';

import { DashboardErrorNotice } from '../../../../../../src/features/home/dashboard/views/home-dashboard-notices';

describe('Home error notice', () => {
  it('announces a session or sign-out error', () => {
    const html = renderToStaticMarkup(
      <DashboardErrorNotice message="Sign out failed." />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Sign out failed.');
  });

  it('takes no room when there is none', () => {
    expect(renderToStaticMarkup(<DashboardErrorNotice message={null} />)).toBe(
      '',
    );
  });
});
