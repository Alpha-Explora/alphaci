import { criteriaLines } from '@/features/checklists/model/criteria-rules';

it('reads one result per line, without the marks people type', () => {
  expect(
    criteriaLines('- The order is confirmed\r\n\n2. The card is saved').map(
      ({ text }) => text,
    ),
  ).toEqual(['The order is confirmed', 'The card is saved']);
});

it('marks Given, When and Then, and starts a group at each later Given', () => {
  expect(
    criteriaLines('given a card\nWHEN I pay\nThen it works\nGiven no card'),
  ).toEqual([
    { keyword: 'Given', text: 'a card', startsGroup: false },
    { keyword: 'When', text: 'I pay', startsGroup: false },
    { keyword: 'Then', text: 'it works', startsGroup: false },
    { keyword: 'Given', text: 'no card', startsGroup: true },
  ]);
});

it('leaves words that only start like a keyword', () => {
  expect(criteriaLines('Andorra is in the list')[0]).toMatchObject({
    keyword: null,
    text: 'Andorra is in the list',
  });
});
