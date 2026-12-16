import assert from 'node:assert/strict'
import test from 'node:test'
import SummaryBillingService from '../model/services/summaryBillingService.js'

globalThis.logger = globalThis.logger || { info() {}, warn() {}, error() {}, mark() {} }

const event = { group_id: 10001, user_id: 10002, message_id: 10003, sender: { nickname: '测试用户' } }

function makeConfig(itemId) {
  return {
    enabled: true,
    itemId,
    itemName: '测试服务',
    itemAliases: [],
    defaultCostFavor: 3,
    exemptMaster: true,
    chargeCached: false,
    chargeFailed: false,
    allowWhenUnavailable: false,
    respectIrisBaseEnable: true,
    limit: { enabled: false, maxUses: 0, periodHours: 24, scope: 'groupUser', countCached: false, countFailed: false, countMaster: false }
  }
}

function makeShop(item, payments) {
  return {
    registerType: () => ({ ok: true }),
    registerItem: () => ({ ok: true, item }),
    getItemById: () => item,
    isPlatformEnabled: () => true,
    isItemEnabled: () => true,
    previewPayment: async options => ({ ok: true, item, quantity: options.quantity || 1 }),
    payItem: async options => {
      payments.push(options)
      return {
        ok: true,
        item,
        quantity: options.quantity || 1,
        costFavor: item.billingMode === 'metered' ? 4 : 3,
        favor: 97
      }
    },
    refundTransaction: async () => ({ ok: true })
  }
}

function makeBilling(item, shop) {
  const billing = new SummaryBillingService({
    useIrisPayment: true,
    configKey: 'tokenBillingTest',
    featureName: '测试',
    serviceKey: 'token_test',
    defaultItemId: item.id,
    defaultItemName: item.name
  })
  billing.getConfig = () => makeConfig(item.id)
  billing.loadShop = async () => shop
  return billing
}

test('fixed-price Iris payments defer settlement and report actual token usage', async () => {
  const item = { id: 'baike:test-fixed', name: '固定服务', costFavor: 3, unit: '次', sellable: true, allowDirectCharge: true }
  const payments = []
  const billing = makeBilling(item, makeShop(item, payments))
  const usage = { promptTokens: 123, completionTokens: 45, totalTokens: 168 }

  const pending = await billing.charge(event, { feature: 'fixed' })
  assert.ok(pending.pendingPayment)
  assert.equal(payments.length, 0)

  const settled = await billing.settle(pending, usage)
  assert.equal(settled.ok, true)
  assert.equal(settled.costFavor, 3)
  assert.deepEqual(settled.tokenUsage, usage)
  assert.deepEqual(payments[0].meta.tokenUsage, usage)
  assert.equal(payments[0].count, 1)
})

test('metered Iris payments use total Token quantity and reject incomplete accounting', async () => {
  const item = {
    id: 'baike:test-metered', name: '按量服务', costFavor: 2, amount: 1000,
    billingMode: 'metered', unit: 'Token', sellable: true, allowDirectCharge: true
  }
  const payments = []
  const billing = makeBilling(item, makeShop(item, payments))

  const missingUsage = await billing.charge({ ...event, message_id: 10004 }, { feature: 'metered' })
  const rejected = await billing.settle(missingUsage, null)
  assert.equal(rejected.code, 'usage_missing')
  assert.equal(payments.length, 0)

  const usage = { promptTokens: 1600, completionTokens: 400, totalTokens: 2000 }
  const pending = await billing.charge({ ...event, message_id: 10005 }, { feature: 'metered' })
  const settled = await billing.settle(pending, usage)
  assert.equal(settled.ok, true)
  assert.equal(payments[0].quantity, 2000)
  assert.equal(payments[0].count, undefined)
  assert.deepEqual(payments[0].meta.tokenUsage, usage)
})
