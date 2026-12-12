import { Catalog, basicCatalog } from '@a2ui/web_core/v1_0';
import type { ReactCatalogComponent } from '@a2ui/react';
import { BASIC_CATALOG_ID, PROFILE_CATALOG_ID } from '@a2i/contracts';
import { Card, Column, Divider, Row } from './basic/layout.js';
import { Text } from './basic/Text.js';
import { Button } from './basic/Button.js';
import { ChoicePicker, TextField } from './basic/inputs.js';
import { ValidatedForm } from './ValidatedForm/ValidatedForm.js';

/**
 * Our React implementations of the basic components the spike uses. They are
 * styled with the --cp-* design tokens, which is what makes brand themes apply
 * to the basic-catalog variant too.
 */
const basicComponents = [Text, Column, Row, Card, Divider, Button, TextField, ChoicePicker];

/** The official basic catalog's functions (required, email, regex, length, formatString, ...). */
const basicFunctions = [...basicCatalog.functions.values()];

/** Basic-catalog variant: the official catalog id, rendered by our React components. */
export const basicReactCatalog = new Catalog<ReactCatalogComponent>(
  BASIC_CATALOG_ID,
  '1.0',
  basicComponents as ReactCatalogComponent[],
  basicFunctions,
);

/** Custom variant: the basic components plus ValidatedForm. Agents can use nothing else. */
export const profileCatalog = new Catalog<ReactCatalogComponent>(
  PROFILE_CATALOG_ID,
  '1.0',
  [...basicComponents, ValidatedForm] as ReactCatalogComponent[],
  basicFunctions,
);

export const catalogs = [profileCatalog, basicReactCatalog];
