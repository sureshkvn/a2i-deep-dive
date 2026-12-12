import type { z } from 'zod';
import {
  PROFILE_SURFACE_ID,
  type A2uiMessage,
  type CatalogVariant,
  type Customer,
  type FieldErrors,
} from '@a2i/contracts';
import type { FormService } from '../forms/FormService.js';
import { a2ui, ui } from './messages.js';
import { cardViewModel, profileCardComponents } from './profileCard.view.js';
import { errorsToTree, type EditViewStrategy } from './strategies/EditViewStrategy.js';
import { BasicCatalogStrategy } from './strategies/BasicCatalogStrategy.js';
import { ValidatedFormStrategy } from './strategies/ValidatedFormStrategy.js';

/**
 * Builds every A2UI message sequence for the `customer-profile` surface.
 * The surface has one slot (`root`) that holds either the card or the edit view.
 */
export class ProfileSurface<S extends z.ZodObject> {
  private readonly strategies: Record<CatalogVariant, EditViewStrategy> = {
    custom: new ValidatedFormStrategy(),
    basic: new BasicCatalogStrategy(),
  };

  constructor(
    private readonly form: FormService<S>,
    readonly surfaceId: string = PROFILE_SURFACE_ID,
  ) {}

  strategy(variant: CatalogVariant): EditViewStrategy {
    return this.strategies[variant];
  }

  /** First render: create the surface with the card in the slot. */
  open(customer: Customer, variant: CatalogVariant): A2uiMessage[] {
    return [
      a2ui.createSurface(this.surfaceId, this.strategy(variant).catalogId),
      a2ui.updateComponents(this.surfaceId, [ui.column('root', ['card']), ...profileCardComponents()]),
      a2ui.updateDataModel(this.surfaceId, '/', {
        customer,
        view: cardViewModel(customer, variant),
        form: {},
      }),
    ];
  }

  /** Swap the edit view into the slot, with fresh prefill and the current record version. */
  edit(customerId: string, version: number, values: z.infer<S>, variant: CatalogVariant): A2uiMessage[] {
    const strategy = this.strategy(variant);
    const input = { service: this.form, customerId, version, values, surfaceId: this.surfaceId };
    return [
      a2ui.updateDataModel(this.surfaceId, '/form', strategy.formData(input)),
      a2ui.updateComponents(this.surfaceId, [ui.column('root', ['edit']), ...strategy.components(input)]),
    ];
  }

  /** Swap the card back in. With a customer, the card's bound data is refreshed too. */
  card(customer: Customer | undefined, variant: CatalogVariant): A2uiMessage[] {
    const messages: A2uiMessage[] = [];
    if (customer) {
      messages.push(
        a2ui.updateDataModel(this.surfaceId, '/customer', customer),
        a2ui.updateDataModel(this.surfaceId, '/view', cardViewModel(customer, variant)),
      );
    }
    messages.push(
      a2ui.updateDataModel(this.surfaceId, '/form', {}),
      a2ui.updateComponents(this.surfaceId, [ui.column('root', ['card'])]),
    );
    return messages;
  }

  /** Basic variant only: errors are shown by Text components bound to `/form/errors/*`. */
  errors(fieldErrors: FieldErrors): A2uiMessage[] {
    return [a2ui.updateDataModel(this.surfaceId, '/form/errors', errorsToTree(fieldErrors))];
  }
}
