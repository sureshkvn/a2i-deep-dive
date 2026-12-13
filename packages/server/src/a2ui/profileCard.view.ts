import { TOOLS, type A2uiComponent, type CatalogVariant, type Customer } from '@a2i/contracts';
import { fmt, path, ui } from './messages.js';

/**
 * The read-only card. Uses only basic-catalog components, so it renders
 * the same way in both catalog variants. Every value is bound to the data
 * model; after a save the server sends `updateDataModel` and nothing else
 * in the card changes.
 */
export function profileCardComponents(): A2uiComponent[] {
  return [
    ui.card('card', 'card_body'),
    ui.column('card_body', ['card_title', 'card_address', 'card_email', 'card_phone', 'card_divider', 'card_actions']),
    ui.text('card_title', fmt('## ${/customer/fullName}')),
    ui.text('card_address', path('/view/addressText')),
    ui.text('card_email', fmt('**Email** ${/customer/email}')),
    ui.text('card_phone', fmt('**Phone** ${/customer/phone}')),
    ui.divider('card_divider'),
    ui.row('card_actions', ['card_orders', 'card_edit'], { justify: 'end' }),
    // Opens a SECOND surface (`order-history`) in this same iframe.
    ui.button('card_orders', 'card_orders_label', {
      name: TOOLS.showOrders,
      context: { customerId: path('/customer/id') },
    }),
    ui.text('card_orders_label', 'Recent orders'),
    ui.button(
      'card_edit',
      'card_edit_label',
      {
        name: TOOLS.switchView,
        context: { customerId: path('/customer/id'), catalog: path('/view/catalog'), view: 'edit' },
      },
      { variant: 'primary' },
    ),
    ui.text('card_edit_label', 'Edit profile'),
  ];
}

/** Presentation values derived for the card (kept next to the raw customer record). */
export function cardViewModel(customer: Customer, catalog: CatalogVariant) {
  const a = customer.address;
  const street = [a.line1, a.line2].filter(Boolean).join(', ');
  return {
    addressText: `${street}, ${a.city}, ${a.state} ${a.postalCode}`,
    catalog,
  };
}
