import { router } from '../trpc';
import { createExternal2FAEndpointRoute } from './create-external-2fa-endpoint';
import { createWebhookRoute } from './create-webhook';
import { deleteExternal2FAEndpointRoute } from './delete-external-2fa-endpoint';
import { deleteWebhookRoute } from './delete-webhook';
import { editWebhookRoute } from './edit-webhook';
import { findWebhookCallsRoute } from './find-webhook-calls';
import { getExternal2FAEndpointRoute } from './get-external-2fa-endpoint';
import { getTeamWebhooksRoute } from './get-team-webhooks';
import { getWebhookByIdRoute } from './get-webhook-by-id';
import { resendWebhookCallRoute } from './resend-webhook-call';
import { testExternal2FAEndpointRoute } from './test-external-2fa-endpoint';
import { testWebhookRoute } from './test-webhook';
import { updateExternal2FAEndpointRoute } from './update-external-2fa-endpoint';

/**
 * Note: The order of the routes is important for public API routes.
 *
 * Example: GET /webhook/call must appear before GET /webhook/{id}
 */
export const webhookRouter = router({
  calls: {
    find: findWebhookCallsRoute,
    resend: resendWebhookCallRoute,
  },

  external2FAEndpoint: {
    get: getExternal2FAEndpointRoute,
    create: createExternal2FAEndpointRoute,
    update: updateExternal2FAEndpointRoute,
    delete: deleteExternal2FAEndpointRoute,
    test: testExternal2FAEndpointRoute,
  },

  getTeamWebhooks: getTeamWebhooksRoute,
  createWebhook: createWebhookRoute,
  editWebhook: editWebhookRoute,
  deleteWebhook: deleteWebhookRoute,
  testWebhook: testWebhookRoute,
  getWebhookById: getWebhookByIdRoute,
});
