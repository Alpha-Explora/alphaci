import { groupStories } from './story-import.rules';

describe('groupStories', () => {
  it('groups rows by Feature name, whatever the case and spaces', () => {
    expect(
      groupStories([
        { feature: 'Checkout', title: ' Pay by card ', priority: 'high' },
        { feature: 'Refunds', title: 'Ask for a refund' },
        {
          feature: ' checkout ',
          title: 'Save a card',
          acceptanceCriteria: ' The card is listed ',
          dueDate: '2027-01-31',
        },
      ]),
    ).toEqual({
      features: [
        {
          name: 'Checkout',
          stories: [
            {
              title: 'Pay by card',
              acceptanceCriteria: null,
              priority: 'high',
              dueDate: null,
            },
            {
              title: 'Save a card',
              acceptanceCriteria: 'The card is listed',
              priority: null,
              dueDate: '2027-01-31',
            },
          ],
        },
        {
          name: 'Refunds',
          stories: [
            {
              title: 'Ask for a refund',
              acceptanceCriteria: null,
              priority: null,
              dueDate: null,
            },
          ],
        },
      ],
    });
  });

  it('names the first row that cannot be imported', () => {
    const good = { feature: 'Checkout', title: 'Pay by card' };
    expect(groupStories([good, { feature: ' ', title: 'x' }])).toEqual({
      problem: 'blank',
      index: 1,
    });
    expect(groupStories([{ ...good, dueDate: '2027-02-31' }])).toEqual({
      problem: 'date',
      index: 0,
    });
    expect(
      groupStories([good, { feature: 'checkout', title: 'PAY BY CARD' }]),
    ).toEqual({ problem: 'duplicate', index: 1 });
  });
});
