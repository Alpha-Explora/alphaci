const FEATURES = [
  'Checkout with saved cards',
  'Product search and filters',
  'Delivery and pickup scheduling',
  'Account and sign-in',
  'Returns and refunds',
  'Loyalty points',
  'Store administration',
  'Reports for the head office and the branches',
];

const STORIES = [
  'As a shopper, I can pay with a saved card',
  'As a shopper, I can remove a saved card from my account settings page',
  'As a shopper, I can see why my card was declined',
  'As a shopper, I can filter by size and colour',
  'As a shopper, I can see which products are out of stock before I open them',
  'As a shopper, I can change the delivery address before the parcel leaves the warehouse',
  'As a rider, I can take a photo as proof of delivery',
  'As a shopper, I can keep my cart after I sign in',
  'As a shopper, I can change my mobile number with a code sent to the old number',
  'As a shopper, I can print a return label',
  'As a support agent, I can refuse a refund with a reason the shopper can read',
  'As a finance officer, I can see all refunds of a month',
  'As a shopper, I can see when my points expire',
  'As a marketer, I can run a double points weekend',
  'As an admin, I can import products from a spreadsheet',
  'As an admin, I can see who changed a price',
  'As a manager, I can see sales by branch',
  'As a manager, I can see which vouchers were used most often and by which customers',
];

const DAY = 24 * 60 * 60_000;

function pick<T>(values: readonly T[], index: number): T {
  return values[index % values.length] as T;
}

export function fullBoardFeatures(people: readonly [string, string]) {
  return FEATURES.map((name, feature) => ({
    kind: 'functional' as const,
    name,
    items: Array.from({ length: 9 }, (_, story) => ({
      title: pick(STORIES, feature * 5 + story),
      acceptanceCriteria:
        'Given a saved card\nWhen I pay\nThen the order is confirmed\nAnd I get a receipt by email',
      progress: pick(
        ['todo', 'todo', 'in_progress', 'done'] as const,
        feature + story,
      ),
      priority: pick(
        [null, 'high', null, 'urgent', null, 'medium'] as const,
        feature * 2 + story,
      ),
      assigneeId: pick([people[0], people[1], null], feature + story),
      dueDate:
        story % 3 === 0
          ? new Date(Date.now() + (story - 2) * 4 * DAY)
              .toISOString()
              .slice(0, 10)
          : null,
    })),
  }));
}
