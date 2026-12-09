import { rule as noBooleanStatusState } from './no-boolean-status-state.mjs';
import { rule as noCryptoRandomUuid } from './no-crypto-random-uuid.mjs';
import { rule as noInlineComponentProps } from './no-inline-component-props.mjs';
import { rule as noInvariantInComponents } from './no-invariant-in-components.mjs';
import { rule as noLegacyReactApis } from './no-legacy-react-apis.mjs';
import { rule as noSmoothScroll } from './no-smooth-scroll.mjs';
import { rule as noStateFromProps } from './no-state-from-props.mjs';
import { rule as noUncachedIntlFormatter } from './no-uncached-intl-formatter.mjs';
import { rule as preferComponentProps } from './prefer-component-props.mjs';
import { rule as preferComponentRef } from './prefer-component-ref.mjs';
import { rule as preferReactNamedImports } from './prefer-react-named-imports.mjs';
import { rule as visibleTextInName } from './visible-text-in-name.mjs';

export default {
  meta: { name: 'data-app' },
  rules: {
    'no-boolean-status-state': noBooleanStatusState,
    'no-crypto-random-uuid': noCryptoRandomUuid,
    'no-inline-component-props': noInlineComponentProps,
    'no-invariant-in-components': noInvariantInComponents,
    'no-legacy-react-apis': noLegacyReactApis,
    'no-smooth-scroll': noSmoothScroll,
    'no-state-from-props': noStateFromProps,
    'no-uncached-intl-formatter': noUncachedIntlFormatter,
    'prefer-component-props': preferComponentProps,
    'prefer-component-ref': preferComponentRef,
    'prefer-react-named-imports': preferReactNamedImports,
    'visible-text-in-name': visibleTextInName,
  },
};
