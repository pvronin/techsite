import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTelegramPreferencePreset,
  escapeTelegramHtml,
  getAllowedTelegramEventsForRole,
  isTelegramEventAllowedForRole,
  resolveTelegramPreferences,
  toggleTelegramPreference,
} from './telegram';

test('getAllowedTelegramEventsForRole scopes events accurately by user role', () => {
  const adminEvents = getAllowedTelegramEventsForRole('admin');
  const warehouseEvents = getAllowedTelegramEventsForRole('warehouse_keeper');
  const customerEvents = getAllowedTelegramEventsForRole('customer');

  assert.equal(adminEvents.length, 13);
  assert.ok(warehouseEvents.some((e) => e.key === 'low_stock'));
  assert.ok(warehouseEvents.some((e) => e.key === 'order_created'));
  assert.equal(
    warehouseEvents.some((e) => e.key === 'sensitive_login'),
    false
  );
  assert.deepEqual(
    customerEvents.map((e) => e.key),
    ['my_order_updates', 'my_stock_alerts']
  );
});

test('toggleTelegramPreference toggles individual event independently and blocks unauthorized roles', () => {
  const initialAdmin = resolveTelegramPreferences('admin', null);
  assert.equal(initialAdmin.sensitive_login, true);
  assert.equal(initialAdmin.order_created, true);

  const toggledOff = toggleTelegramPreference('admin', initialAdmin, 'sensitive_login');
  assert.equal(toggledOff.changed, true);
  assert.equal(toggledOff.enabled, false);
  assert.equal(toggledOff.preferences.sensitive_login, false);
  assert.equal(toggledOff.preferences.order_created, true);

  const toggledBackOn = toggleTelegramPreference(
    'admin',
    toggledOff.preferences,
    'sensitive_login'
  );
  assert.equal(toggledBackOn.changed, true);
  assert.equal(toggledBackOn.enabled, true);
  assert.equal(toggledBackOn.preferences.sensitive_login, true);

  const customerAttempt = toggleTelegramPreference('customer', null, 'sensitive_login');
  assert.equal(customerAttempt.changed, false);
  assert.equal(customerAttempt.preferences.sensitive_login, false);
  assert.equal(isTelegramEventAllowedForRole('customer', 'my_order_updates'), true);
});

test('applyTelegramPreferencePreset applies all, orders_only, and none presets cleanly', () => {
  const noneAdmin = applyTelegramPreferencePreset('admin', 'none');
  assert.equal(
    Object.values(noneAdmin).every((v) => v === false),
    true
  );

  const ordersOnlyAdmin = applyTelegramPreferencePreset('admin', 'orders_only');
  assert.equal(ordersOnlyAdmin.order_created, true);
  assert.equal(ordersOnlyAdmin.order_status_changed, true);
  assert.equal(ordersOnlyAdmin.my_order_updates, true);
  assert.equal(ordersOnlyAdmin.sensitive_login, false);

  const allCustomer = applyTelegramPreferencePreset('customer', 'all');
  assert.equal(allCustomer.my_order_updates, true);
  assert.equal(allCustomer.my_stock_alerts, true);
  assert.equal(allCustomer.order_created, false);
});

test('escapeTelegramHtml escapes &, <, and > safely', () => {
  assert.equal(
    escapeTelegramHtml('<script>alert("x") & y</script>'),
    '&lt;script&gt;alert("x") &amp; y&lt;/script&gt;'
  );
});
